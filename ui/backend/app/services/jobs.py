from __future__ import annotations

import json
import os
import signal
import subprocess
import threading
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

import psutil
from fastapi import HTTPException

from ..config import ALLOWED_CONFIGS, FINAL_CONFIG, JOBS_ROOT, PROJECT_ROOT, ensure_storage, python_executable
from .data import summarize_partial_output, validate_output
from .storage import (
    get_video,
    load_job_state,
    save_job_state,
    utc_now,
    validate_rtsp_url,
)


def _compute_live_elapsed(state: dict) -> dict:
    enriched = dict(state)
    if enriched.get("status") == "Running" and enriched.get("started_at") and enriched.get("elapsed_seconds") is None:
        try:
            started = datetime.fromisoformat(enriched["started_at"])
            enriched["elapsed_seconds"] = round(max(0.0, (datetime.now(timezone.utc) - started).total_seconds()), 2)
        except ValueError:
            pass
    return enriched


class JobManager:
    def __init__(self) -> None:
        ensure_storage()
        self._lock = threading.RLock()
        self._processes: dict[str, subprocess.Popen] = {}
        self._threads: dict[str, threading.Thread] = {}
        self._recover_stale_jobs()

    def _recover_stale_jobs(self) -> None:
        """Mark any Queued/Running job left over from a previous server instance as Failed."""
        if not JOBS_ROOT.exists():
            return
        for directory in JOBS_ROOT.iterdir():
            state_path = directory / "job.json"
            if not directory.is_dir() or not state_path.is_file():
                continue
            try:
                state = json.loads(state_path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            if state.get("status") in {"Queued", "Running"}:
                state["status"] = "Failed"
                state["finished_at"] = state.get("finished_at") or utc_now()
                state["warning"] = "Interrupted by backend restart before completion"
                try:
                    state["summary"] = summarize_partial_output(directory.name)
                except Exception:
                    pass
                save_job_state(directory.name, state)

    def _active(self) -> bool:
        for directory in JOBS_ROOT.iterdir() if JOBS_ROOT.exists() else []:
            state_path = directory / "job.json"
            if not directory.is_dir() or not state_path.is_file():
                continue
            try:
                state = json.loads(state_path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            if state.get("status") in {"Queued", "Running"}:
                return True
        return False

    def active_job_id(self) -> str | None:
        with self._lock:
            for directory in JOBS_ROOT.iterdir() if JOBS_ROOT.exists() else []:
                state_path = directory / "job.json"
                if not directory.is_dir() or not state_path.is_file():
                    continue
                try:
                    state = json.loads(state_path.read_text(encoding="utf-8"))
                except (OSError, json.JSONDecodeError):
                    continue
                if state.get("status") in {"Queued", "Running"}:
                    return state.get("id")
        return None

    def create(self, source_type: str, video_id: str | None, rtsp_url: str | None, config_name: str) -> dict:
        with self._lock:
            if self._active():
                raise HTTPException(status_code=409, detail="Another CPU-heavy analysis job is already active")
            if config_name not in ALLOWED_CONFIGS:
                raise HTTPException(status_code=400, detail="Only config_final_candidate.json is enabled")
            if not (PROJECT_ROOT / "run.py").is_file():
                raise HTTPException(status_code=500, detail="Pipeline entrypoint run.py is missing")
            if not FINAL_CONFIG.is_file():
                raise HTTPException(status_code=500, detail="Default configuration config_final_candidate.json is missing")

            if source_type == "video":
                if not video_id:
                    raise HTTPException(status_code=400, detail="video_id is required")
                video, source_path = get_video(video_id)
                source_arg = str(source_path)
                source_name = video["filename"]
                resolved_video_id = video["id"]
            else:
                validated_url = validate_rtsp_url(rtsp_url)
                source_arg = validated_url
                source_name = validated_url
                resolved_video_id = None

            job_id = f"job_{uuid.uuid4().hex[:12]}"
            directory = JOBS_ROOT / job_id
            (directory / "input").mkdir(parents=True)
            (directory / "output").mkdir()
            (directory / "logs").mkdir()
            output_location = (directory / "output").relative_to(PROJECT_ROOT).as_posix()
            state = {
                "id": job_id,
                "status": "Queued",
                "source_name": source_name,
                "source_type": source_type,
                "video_id": resolved_video_id,
                "config_name": config_name,
                "created_at": utc_now(),
                "started_at": None,
                "finished_at": None,
                "elapsed_seconds": None,
                "return_code": None,
                "output_location": output_location,
                "summary": {},
                "warning": None,
                "is_reference": False,
            }
            save_job_state(job_id, state)
            thread = threading.Thread(
                target=self._run,
                args=(job_id, source_arg),
                name=f"visitor-job-{job_id}",
                daemon=True,
            )
            self._threads[job_id] = thread
            thread.start()
            return state

    def _sample_process(self, pid: int, stop_event: threading.Event, result: dict) -> None:
        try:
            proc = psutil.Process(pid)
        except psutil.Error:
            return
        peak_rss = 0
        last_cpu = 0.0
        while not stop_event.is_set():
            rss = 0
            cpu = 0.0
            try:
                for p in [proc] + proc.children(recursive=True):
                    try:
                        rss += p.memory_info().rss
                        c = p.cpu_times()
                        cpu += c.user + c.system
                    except psutil.Error:
                        pass
            except psutil.Error:
                break
            peak_rss = max(peak_rss, rss)
            last_cpu = max(last_cpu, cpu)
            stop_event.wait(0.25)
        result["peak_rss_mb"] = round(peak_rss / (1024 * 1024)) if peak_rss > 0 else None
        result["cpu_s"] = round(last_cpu, 1) if last_cpu > 0 else None

    def _run(self, job_id: str, source: str) -> None:
        with self._lock:
            state = load_job_state(job_id)
            if state.get("status") == "Stopped":
                return
            state["status"] = "Running"
            state["started_at"] = utc_now()
            save_job_state(job_id, state)

        log_path = JOBS_ROOT / job_id / "logs" / "process.log"
        output_dir = JOBS_ROOT / job_id / "output"
        command = [
            python_executable(),
            "-u",
            str(PROJECT_ROOT / "run.py"),
            "--source",
            source,
            "--config",
            str(FINAL_CONFIG),
            "--out",
            str(output_dir),
        ]
        started = time.perf_counter()
        sampler_stop = threading.Event()
        sample_result: dict = {}
        sampler_thread: threading.Thread | None = None

        try:
            creationflags = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
            kwargs: dict = {
                "cwd": PROJECT_ROOT,
                "stdout": subprocess.PIPE,
                "stderr": subprocess.STDOUT,
                "text": True,
                "bufsize": 1,
                "creationflags": creationflags,
            }
            if os.name != "nt":
                kwargs["start_new_session"] = True
            process = subprocess.Popen(command, **kwargs)
            with self._lock:
                self._processes[job_id] = process
            sampler_thread = threading.Thread(
                target=self._sample_process,
                args=(process.pid, sampler_stop, sample_result),
                daemon=True,
            )
            sampler_thread.start()

            with log_path.open("w", encoding="utf-8") as log:
                log.write("$ " + " ".join(command) + "\n")
                log.flush()
                if process.stdout:
                    for line in process.stdout:
                        log.write(line)
                        log.flush()
            return_code = process.wait()
            wall_s = round(time.perf_counter() - started, 2)
            sampler_stop.set()
            if sampler_thread:
                sampler_thread.join(timeout=2)

            if sample_result:
                avg_cores = round(sample_result["cpu_s"] / wall_s, 2) if sample_result.get("cpu_s") and wall_s > 0 else None
                runtime_payload = {
                    "wall_s_end_to_end": wall_s,
                    "cpu_s": sample_result.get("cpu_s"),
                    "avg_cores": avg_cores,
                    "peak_rss_mb": sample_result.get("peak_rss_mb"),
                    "source": "subprocess_monitor",
                }
                (output_dir / "runtime.json").write_text(json.dumps(runtime_payload, indent=2), encoding="utf-8")

            with self._lock:
                state = load_job_state(job_id)
                if state.get("status") == "Stopped":
                    state["return_code"] = return_code if return_code is not None else -1
                    state["summary"] = summarize_partial_output(job_id)
                elif return_code == 0:
                    try:
                        summary = validate_output(job_id)
                        state["summary"] = summary
                        state["status"] = "Completed"
                        if summary.get("zero_event"):
                            state["warning"] = "Completed with 0 registered visitors and 0 events."
                    except Exception as exc:
                        state["status"] = "Failed"
                        state["warning"] = str(exc)
                else:
                    state["status"] = "Failed"
                    state["warning"] = f"run.py exited with code {return_code}"
                    state["summary"] = summarize_partial_output(job_id)
                state["return_code"] = return_code
                state["finished_at"] = utc_now()
                state["elapsed_seconds"] = wall_s
                save_job_state(job_id, state)
        except Exception as exc:
            sampler_stop.set()
            with self._lock:
                state = load_job_state(job_id)
                if state.get("status") != "Stopped":
                    state["status"] = "Failed"
                    state["warning"] = str(exc)
                state["finished_at"] = utc_now()
                state["elapsed_seconds"] = round(time.perf_counter() - started, 2)
                save_job_state(job_id, state)
        finally:
            with self._lock:
                self._processes.pop(job_id, None)
                self._threads.pop(job_id, None)

    def stop(self, job_id: str) -> dict:
        with self._lock:
            state = load_job_state(job_id)
            if state["status"] not in {"Queued", "Running"}:
                return _compute_live_elapsed(state)
            state["status"] = "Stopped"
            state["warning"] = "Stopped by user before completion"
            save_job_state(job_id, state)
            process = self._processes.get(job_id)
            thread = self._threads.get(job_id)

        if process and process.poll() is None:
            if os.name == "nt":
                try:
                    process.send_signal(signal.CTRL_BREAK_EVENT)
                    process.wait(timeout=3)
                except Exception:
                    subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"], check=False, capture_output=True)
            else:
                try:
                    os.killpg(os.getpgid(process.pid), signal.SIGTERM)
                    process.wait(timeout=5)
                except Exception:
                    try:
                        os.killpg(os.getpgid(process.pid), signal.SIGKILL)
                    except ProcessLookupError:
                        pass

        if thread and thread.is_alive():
            thread.join(timeout=5)

        with self._lock:
            final_state = load_job_state(job_id)
            if not final_state.get("summary"):
                final_state["summary"] = summarize_partial_output(job_id)
            if not final_state.get("finished_at"):
                final_state["finished_at"] = utc_now()
            save_job_state(job_id, final_state)
            return final_state

    def list(self) -> list[dict]:
        ensure_storage()
        rows = []
        for directory in JOBS_ROOT.iterdir():
            state_path = directory / "job.json"
            if directory.is_dir() and state_path.is_file():
                try:
                    state = json.loads(state_path.read_text(encoding="utf-8"))
                    rows.append(_compute_live_elapsed(state))
                except (OSError, json.JSONDecodeError):
                    pass
        rows.sort(key=lambda item: item.get("created_at", ""), reverse=True)
        return rows

    def get(self, job_id: str) -> dict:
        return _compute_live_elapsed(load_job_state(job_id))


job_manager = JobManager()
