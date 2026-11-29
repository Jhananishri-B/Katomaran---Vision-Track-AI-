from __future__ import annotations

import csv
import json
import re
import sqlite3
from collections import Counter
from io import StringIO
from pathlib import Path
from typing import Any

from fastapi import HTTPException

from ..config import FINAL_CONFIG, FULL_DATASET_RESULTS_DIR, FULL_DATASET_RESULTS_MD, PROJECT_ROOT
from .storage import is_reference_run, job_output, reference_run_map, utc_now


def read_jsonl(path: Path) -> list[dict]:
    if not path.exists():
        return []
    rows = []
    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            item = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(item, dict):
            rows.append(item)
    return rows


def db_connection(job_id: str) -> sqlite3.Connection:
    path = job_output(job_id) / "visitors.db"
    if not path.exists():
        raise HTTPException(status_code=404, detail="Job database is not available")
    connection = sqlite3.connect(f"file:{path.as_posix()}?mode=ro", uri=True)
    connection.row_factory = sqlite3.Row
    return connection


def event_rows(job_id: str) -> list[dict]:
    output = job_output(job_id)
    rows = read_jsonl(output / "events.jsonl")
    for row in rows:
        row["job_id"] = job_id
        crop = row.get("crop")
        if crop and not Path(crop).is_absolute():
            candidate = (output / crop).resolve()
            row["crop_available"] = output.resolve() in candidate.parents and candidate.is_file()
        else:
            row["crop_available"] = False
    return rows


def visitor_rows(job_id: str) -> list[dict]:
    events = event_rows(job_id)
    grouped: dict[int, dict[str, Any]] = {}
    for event in events:
        fid = int(event["face_id"])
        item = grouped.setdefault(
            fid,
            {
                "face_id": fid,
                "entries": 0,
                "exits": 0,
                "first_observed_time": None,
                "last_observed_time": None,
                "crops": [],
                "crop_details": [],
            },
        )
        kind = event.get("event")
        if kind == "entry":
            item["entries"] += 1
        elif kind == "exit":
            item["exits"] += 1
        t = float(event.get("video_time_s", 0))
        item["first_observed_time"] = t if item["first_observed_time"] is None else min(item["first_observed_time"], t)
        item["last_observed_time"] = t if item["last_observed_time"] is None else max(item["last_observed_time"], t)
        if event.get("crop"):
            item["crops"].append(event["crop"])
            item["crop_details"].append(
                {
                    "crop": event["crop"],
                    "event": kind,
                    "video_time_s": t,
                    "available": bool(event.get("crop_available")),
                }
            )
    with db_connection(job_id) as db:
        # Never select or expose the raw embedding BLOB column.
        for row in db.execute("SELECT face_id, created_video_s, created_at FROM faces ORDER BY face_id"):
            fid = int(row["face_id"])
            item = grouped.setdefault(
                fid,
                {
                    "face_id": fid,
                    "entries": 0,
                    "exits": 0,
                    "first_observed_time": None,
                    "last_observed_time": None,
                    "crops": [],
                    "crop_details": [],
                },
            )
            item["registration_video_time"] = row["created_video_s"]
            item["registration_timestamp"] = row["created_at"]
    return sorted(grouped.values(), key=lambda item: item["face_id"])


def _read_json_optional(path: Path) -> dict:
    if not path.is_file():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, json.JSONDecodeError) as exc:
        return {"error": f"{path.name} is not valid JSON: {exc}"}


def job_metrics(job_id: str) -> dict:
    output = job_output(job_id)
    metrics = _read_json_optional(output / "metrics.json")
    scorecard = _read_json_optional(output / "scorecard.json")
    runtime = _read_json_optional(output / "runtime.json")

    speed = scorecard.get("speed") if isinstance(scorecard.get("speed"), dict) else {}
    latency = scorecard.get("latency_ms") if isinstance(scorecard.get("latency_ms"), dict) else {}
    cpu = scorecard.get("cpu") if isinstance(scorecard.get("cpu"), dict) else {}
    memory = scorecard.get("memory_mb") if isinstance(scorecard.get("memory_mb"), dict) else {}

    avg_fps = metrics.get("fps") if metrics.get("fps") is not None else speed.get("fps")
    pipeline_s = metrics.get("wall_s")
    external_wall_s = speed.get("wall_s_end_to_end")
    external_wall_source = "scorecard.json" if external_wall_s is not None else None
    if external_wall_s is None and runtime.get("wall_s_end_to_end") is not None:
        external_wall_s = runtime["wall_s_end_to_end"]
        external_wall_source = "subprocess_monitor"

    cpu_s = cpu.get("cpu_s")
    cpu_source = "scorecard.json" if cpu_s is not None else None
    if cpu_s is None and runtime.get("cpu_s") is not None:
        cpu_s = runtime["cpu_s"]
        cpu_source = "subprocess_monitor"

    peak_mb = memory.get("peak")
    peak_source = "scorecard.json" if peak_mb is not None else None
    if peak_mb is None and runtime.get("peak_rss_mb") is not None:
        peak_mb = runtime["peak_rss_mb"]
        peak_source = "subprocess_monitor"

    p50 = latency.get("p50") if latency.get("p50") is not None else metrics.get("latency_ms_p50")
    p95 = latency.get("p95") if latency.get("p95") is not None else metrics.get("latency_ms_p95")
    p_max = latency.get("max") if latency.get("max") is not None else metrics.get("latency_ms_max")
    fps_by_tenth = metrics.get("fps_by_tenth") if isinstance(metrics.get("fps_by_tenth"), list) else []

    return {
        "job_id": job_id,
        "is_reference": is_reference_run(job_id),
        "metrics": metrics,
        "scorecard": scorecard,
        "runtime": runtime,
        "resolved": {
            "fps": avg_fps,
            "pipeline_wall_s": pipeline_s,
            "external_wall_s": external_wall_s,
            "external_wall_source": external_wall_source,
            "cpu_s": cpu_s,
            "cpu_source": cpu_source,
            "avg_cores": cpu.get("avg_cores") if cpu.get("avg_cores") is not None else runtime.get("avg_cores"),
            "peak_memory_mb": peak_mb,
            "peak_memory_source": peak_source,
            "latency_ms_p50": p50,
            "latency_ms_p95": p95,
            "latency_ms_max": p_max,
            "frames_read": metrics.get("frames_read") if metrics.get("frames_read") is not None else speed.get("frames_read"),
            "frames_processed": metrics.get("frames_processed") if metrics.get("frames_processed") is not None else speed.get("frames_processed"),
            "fps_by_tenth": fps_by_tenth,
            "has_metrics_json": bool(metrics and "error" not in metrics),
            "has_scorecard_json": bool(scorecard and "error" not in scorecard),
            "has_runtime_json": bool(runtime and "error" not in runtime),
        },
    }


def validate_output(job_id: str) -> dict:
    output = job_output(job_id)
    metrics_path = output / "metrics.json"
    db_path = output / "visitors.db"
    if not metrics_path.is_file() or not db_path.is_file():
        raise RuntimeError("Pipeline exited without metrics.json and visitors.db")
    try:
        metrics_data = json.loads(metrics_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise RuntimeError(f"Invalid metrics.json produced: {exc}") from exc

    events = event_rows(job_id)
    with db_connection(job_id) as db:
        integrity = db.execute("PRAGMA quick_check").fetchone()[0]
        if integrity != "ok":
            raise RuntimeError(f"SQLite integrity check failed: {integrity}")
        db_events = db.execute("SELECT face_id, event, video_time_s, crop FROM events ORDER BY id").fetchall()
        faces = db.execute("SELECT COUNT(*) AS count FROM faces").fetchone()["count"]
    json_keys = Counter((e.get("face_id"), e.get("event"), round(float(e.get("video_time_s", -1)), 2), e.get("crop")) for e in events)
    db_keys = Counter((r["face_id"], r["event"], round(float(r["video_time_s"]), 2), r["crop"]) for r in db_events)
    visitors_count = int(faces)
    return {
        "events": len(events),
        "visitors": visitors_count,
        "entry_events": sum(e.get("event") == "entry" for e in events),
        "exit_events": sum(e.get("event") == "exit" for e in events),
        "sqlite_jsonl_consistent": json_keys == db_keys,
        "sqlite_integrity": integrity,
        "missing_crops": sum(1 for e in events if not e.get("crop_available")),
        "frames_processed": metrics_data.get("frames_processed"),
        "fps": metrics_data.get("fps"),
        "wall_s": metrics_data.get("wall_s"),
        "zero_event": visitors_count == 0 and len(events) == 0,
    }


def summarize_partial_output(job_id: str) -> dict:
    """Safely inspect partial output after a stop without assuming completion."""
    output = job_output(job_id)
    summary: dict[str, Any] = {
        "events": 0,
        "visitors": 0,
        "entry_events": 0,
        "exit_events": 0,
        "sqlite_integrity": "absent",
        "sqlite_jsonl_consistent": True,
        "missing_crops": 0,
    }
    db_path = output / "visitors.db"
    events = event_rows(job_id)
    summary["events"] = len(events)
    summary["entry_events"] = sum(e.get("event") == "entry" for e in events)
    summary["exit_events"] = sum(e.get("event") == "exit" for e in events)
    summary["missing_crops"] = sum(1 for e in events if not e.get("crop_available"))
    if db_path.is_file():
        try:
            with db_connection(job_id) as db:
                integrity = db.execute("PRAGMA quick_check").fetchone()[0]
                faces = db.execute("SELECT COUNT(*) AS count FROM faces").fetchone()["count"]
                db_events = db.execute("SELECT face_id, event, video_time_s, crop FROM events ORDER BY id").fetchall()
            json_keys = Counter((e.get("face_id"), e.get("event"), round(float(e.get("video_time_s", -1)), 2), e.get("crop")) for e in events)
            db_keys = Counter((r["face_id"], r["event"], round(float(r["video_time_s"]), 2), r["crop"]) for r in db_events)
            summary["sqlite_integrity"] = integrity
            summary["visitors"] = int(faces)
            summary["sqlite_jsonl_consistent"] = json_keys == db_keys
        except sqlite3.Error as exc:
            summary["sqlite_integrity"] = f"error: {exc}"
    return summary


def list_reference_runs() -> list[dict]:
    items: list[dict] = []
    for run_id, directory in reference_run_map().items():
        scorecard = _read_json_optional(directory / "scorecard.json")
        metrics = _read_json_optional(directory / "metrics.json")
        output_check = scorecard.get("output_check") if isinstance(scorecard.get("output_check"), dict) else {}
        speed = scorecard.get("speed") if isinstance(scorecard.get("speed"), dict) else {}
        events = read_jsonl(directory / "events.jsonl")
        entries = sum(1 for e in events if e.get("event") == "entry")
        exits = sum(1 for e in events if e.get("event") == "exit")
        if run_id == "ref_final_candidate":
            label = "final_candidate_out (Representative Benchmark)"
            category = "benchmark"
            source_name = scorecard.get("source") or "video_sample1.mp4"
            status = "PASS" if output_check.get("passed", True) else "FAIL"
        else:
            short = run_id.removeprefix("ref_")
            source_name = scorecard.get("source") or short
            passed = output_check.get("passed")
            status = "PASS" if passed else ("FAIL" if passed is False else "Completed")
            label = f"{short} · {source_name}"
            category = "dataset"
        visitors_count = output_check.get("visitors")
        if visitors_count is None and (directory / "visitors.db").is_file():
            try:
                with sqlite3.connect(f"file:{(directory / 'visitors.db').as_posix()}?mode=ro", uri=True) as db:
                    visitors_count = int(db.execute("SELECT COUNT(*) FROM faces").fetchone()[0])
            except sqlite3.Error:
                visitors_count = None
        items.append(
            {
                "id": run_id,
                "label": label,
                "source_name": source_name,
                "category": category,
                "status": status,
                "output_location": directory.relative_to(PROJECT_ROOT).as_posix(),
                "visitors": visitors_count,
                "entries": entries,
                "exits": exits,
                "fps": metrics.get("fps") if metrics.get("fps") is not None else speed.get("fps"),
                "is_reference": True,
            }
        )
    return items


def parse_report_summary() -> dict:
    report = FULL_DATASET_RESULTS_MD.read_text(encoding="utf-8")
    values: dict[str, Any] = {}
    patterns = {
        "videos": r"\| Videos evaluated \| (\d+) \|",
        "passed": r"\| Successful evaluations \| (\d+) \|",
        "failed": r"\| Failed evaluations \| (\d+) \|",
        "frames": r"\| Frames processed \| ([\d,]+) \|",
        "pipeline_seconds": r"\| Pipeline processing time \| ([\d.]+) s \|",
        "aggregate_fps": r"\| Aggregate processing FPS \| ([\d.]+) FPS \|",
        "visitors": r"\| Registered visitors across runs \| (\d+) \|",
        "entries": r"\| Entry events \| (\d+) \|",
        "exits": r"\| Exit events \| (\d+) \|",
        "average_peak_mb": r"\| Average peak RSS \| ([\d.,]+) MB \|",
        "max_peak_mb": r"\| Maximum peak RSS \| ([\d,]+) MB \|",
        "arcface_observations": r"\| ArcFace observations from logs \| ([\d,]+) \|",
    }
    for key, pattern in patterns.items():
        match = re.search(pattern, report)
        if match:
            raw = match.group(1).replace(",", "")
            values[key] = float(raw) if "." in raw else int(raw)

    values["representative_benchmark"] = {
        "video": "video_sample1.mp4",
        "original_fps": 6.74,
        "optimized_fps": 24.20,
        "improvement_x": 3.59,
        "original_pipeline_s": 35.6,
        "optimized_pipeline_s": 9.92,
        "original_wall_s": 38.4,
        "optimized_wall_s": 12.00,
        "original_cpu_s": 365.4,
        "optimized_cpu_s": 75.1,
        "original_peak_mb": 1811,
        "optimized_peak_mb": 1863,
        "visitors": 6,
        "entries": 6,
        "exits": 6,
    }
    values["zero_event_details"] = [
        {
            "result_id": "video_06",
            "reference_run_id": "ref_video_06",
            "source_video": "record_20250620_184605.mp4",
            "frames": 1502,
            "track_starts": 10,
            "tracks_lost_without_id": 10,
            "embedding_entries": 0,
            "visitors": 0,
            "events": 0,
            "evaluator_status": "FAIL",
            "problem": "no events in events.jsonl",
            "diagnosis": "Mostly empty mall corridor with distant, seated, side-on subjects at the far-right edge (33-36px wide). Tracks started but failed the face-quality gate (min 0.5) before ArcFace embedding.",
        },
        {
            "result_id": "video_10",
            "reference_run_id": "ref_video_10",
            "source_video": "record_20250620_185008.mp4",
            "frames": 1502,
            "track_starts": 22,
            "tracks_lost_without_id": 22,
            "embedding_entries": 0,
            "visitors": 0,
            "events": 0,
            "evaluator_status": "FAIL",
            "problem": "no events in events.jsonl",
            "diagnosis": "Corridor with seated edge subjects and a person walking away from the camera. Predominantly back-facing, side-facing, or transient crops failed frontalness/landmark quality before ArcFace embedding.",
        },
    ]
    values["zero_event_videos"] = ["video_06", "video_10"]
    values["report_path"] = "FULL_DATASET_RESULTS.md"
    values["investigation_path"] = "ZERO_EVENT_INVESTIGATION.md"
    return values


def parse_evaluation_videos() -> list[dict]:
    report = FULL_DATASET_RESULTS_MD.read_text(encoding="utf-8")
    rows = []
    in_table = False
    for line in report.splitlines():
        if line.startswith("| # | Input | Output |"):
            in_table = True
            continue
        if in_table and not line.startswith("|"):
            break
        if not in_table or line.startswith("|---"):
            continue
        cells = [c.strip() for c in line.strip("|").split("|")]
        if len(cells) != 13 or not cells[0].isdigit():
            # Wait: let's check split("|") length carefully!
            pass
        if len(cells) >= 13 and cells[0].isdigit():
            output_name = cells[2].replace("[", "").split("]")[0]
            ref_id = f"ref_{output_name}"
            scorecard = _read_json_optional((FULL_DATASET_RESULTS_DIR / output_name / "scorecard.json"))
            oc = scorecard.get("output_check") if isinstance(scorecard.get("output_check"), dict) else {}
            rows.append(
                {
                    "index": int(cells[0]),
                    "input": cells[1],
                    "output": output_name,
                    "reference_run_id": ref_id,
                    "pipeline_seconds": float(cells[3]),
                    "external_seconds": float(cells[4]),
                    "fps": float(cells[5]),
                    "cpu_seconds": float(cells[6]),
                    "average_cores": float(cells[7]),
                    "peak_mb": int(cells[8]),
                    "visitors": int(cells[9]),
                    "entries": int(cells[10]),
                    "exits": int(cells[11]),
                    "result": cells[12].replace("*", ""),
                    "problems": oc.get("problems", []),
                    "frames": scorecard.get("video_frames"),
                }
            )
    return rows


def export_events_csv(job_id: str) -> str:
    events = event_rows(job_id)
    fields = ["job_id", "face_id", "event", "video_time_s", "bbox", "crop", "crop_available"]
    output = StringIO()
    writer = csv.DictWriter(output, fieldnames=fields)
    writer.writeheader()
    for event in events:
        writer.writerow({key: json.dumps(event.get(key)) if key == "bbox" else event.get(key, "") for key in fields})
    return output.getvalue()


def export_events_json(job_id: str) -> str:
    events = event_rows(job_id)
    return json.dumps({"job_id": job_id, "exported_at": utc_now(), "total": len(events), "events": events}, indent=2)


def build_analysis_report(job_id: str, job_state: dict | None = None) -> dict:
    events = event_rows(job_id)
    visitors = visitor_rows(job_id)
    metrics_bundle = job_metrics(job_id)
    return {
        "generated_at": utc_now(),
        "job_id": job_id,
        "job": job_state,
        "summary": {
            "registered_visitors": len(visitors),
            "total_events": len(events),
            "entry_events": sum(1 for e in events if e.get("event") == "entry"),
            "exit_events": sum(1 for e in events if e.get("event") == "exit"),
        },
        "metrics": metrics_bundle["resolved"],
        "visitors": visitors,
        "events": events,
    }
