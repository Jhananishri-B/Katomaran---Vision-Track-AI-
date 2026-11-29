import os
import sys
import uuid
import shutil
import subprocess
from pathlib import Path
from typing import Dict, Any

# Global in‑memory store for jobs (simple for this prototype)
_jobs: Dict[str, Dict[str, Any]] = {}
_processes: Dict[str, subprocess.Popen] = {}
# Ensure only one active heavy job runs unless explicitly allowed
_single_job_running = False

# Paths
PROJECT_ROOT = Path(__file__).resolve().parents[2]  # ui/backend -> project root
STORAGE_ROOT = PROJECT_ROOT / "ui" / "backend" / "storage"
UPLOADS_DIR = STORAGE_ROOT / "uploads"
JOBS_DIR = STORAGE_ROOT / "jobs"
CONFIG_PATH = PROJECT_ROOT / "config_final_candidate.json"
RUN_SCRIPT = PROJECT_ROOT / "run.py"

def _ensure_dirs():
    for d in (UPLOADS_DIR, JOBS_DIR):
        d.mkdir(parents=True, exist_ok=True)

_ensure_dirs()

def _invoke_run(source: Path, out_dir: Path) -> subprocess.Popen:
    """Launch run.py as a subprocess.
    Returns the Popen object – caller is responsible for waiting/termination.
    """
    cmd = [sys.executable, str(RUN_SCRIPT), "--source", str(source), "--config", str(CONFIG_PATH), "--out", str(out_dir)]
    # Capture stdout/stderr to files inside out_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    stdout_path = out_dir / "stdout.log"
    stderr_path = out_dir / "stderr.log"
    stdout_f = open(stdout_path, "w", encoding="utf-8")
    stderr_f = open(stderr_path, "w", encoding="utf-8")
    proc = subprocess.Popen(
        cmd,
        cwd=str(PROJECT_ROOT),
        stdout=stdout_f,
        stderr=stderr_f,
    )
    # Keep file handles alive via proc attribute to close later
    proc.stdout_f = stdout_f
    proc.stderr_f = stderr_f
    return proc

def create_job(video_id: str | None = None, rtsp_url: str | None = None) -> Dict[str, Any]:
    """Create a new processing job.
    Exactly one of ``video_id`` or ``rtsp_url`` must be supplied.
    Returns a dict compatible with the API response model.
    """
    global _single_job_running
    if (video_id is None) == (rtsp_url is None):
        raise ValueError("Provide either video_id or rtsp_url, not both or none")
    # Prevent concurrent heavy jobs by default
    if _single_job_running:
        raise RuntimeError("A processing job is already running")
    # Resolve source path
    if video_id:
        # locate uploaded video file
        for f in os.listdir(UPLOADS_DIR):
            if f.startswith(video_id + "_"):
                source_path = UPLOADS_DIR / f
                break
        else:
            raise FileNotFoundError("Uploaded video not found")
    else:
        source_path = Path(rtsp_url)
    job_id = str(uuid.uuid4())
    job_dir = JOBS_DIR / f"job_{job_id}"
    input_dir = job_dir / "input"
    output_dir = job_dir / "output"
    input_dir.mkdir(parents=True, exist_ok=True)
    output_dir.mkdir(parents=True, exist_ok=True)
    # Copy video file into input (for RTSP we just store the URL in a text file)
    if video_id:
        shutil.copy2(source_path, input_dir / source_path.name)
        run_source = input_dir / source_path.name
    else:
        # store the URL for reference
        (input_dir / "rtsp.txt").write_text(rtsp_url)
        run_source = Path(rtsp_url)
    # Record initial job metadata
    job_record = {
        "job_id": job_id,
        "video_id": video_id,
        "rtsp_url": rtsp_url,
        "status": "queued",
        "start_time": None,
        "end_time": None,
        "output_dir": str(output_dir),
    }
    _jobs[job_id] = job_record
    # Launch the pipeline in background
    proc = _invoke_run(run_source, output_dir)
    _processes[job_id] = proc
    _single_job_running = True
    job_record["status"] = "running"
    job_record["start_time"] = ""  # could be datetime.now().isoformat()
    return job_record

def get_job(job_id: str) -> Dict[str, Any]:
    if job_id not in _jobs:
        raise KeyError("Job not found")
    return _jobs[job_id]

def list_jobs() -> list[Dict[str, Any]]:
    return list(_jobs.values())

def get_job_logs(job_id: str) -> Dict[str, str]:
    job = get_job(job_id)
    out_dir = Path(job["output_dir"]).parent  # logs live next to output dir
    stdout_path = out_dir / "stdout.log"
    stderr_path = out_dir / "stderr.log"
    return {
        "stdout": stdout_path.read_text(encoding="utf-8") if stdout_path.exists() else "",
        "stderr": stderr_path.read_text(encoding="utf-8") if stderr_path.exists() else "",
    }

def stop_job(job_id: str) -> None:
    proc = _processes.get(job_id)
    if not proc:
        raise RuntimeError("Job not running")
    proc.terminate()
    proc.wait()
    # close log files
    proc.stdout_f.close()
    proc.stderr_f.close()
    _jobs[job_id]["status"] = "stopped"
    _processes.pop(job_id, None)
    global _single_job_running
    _single_job_running = False

def finalize_job(job_id: str, returncode: int) -> None:
    """Update job record after the subprocess exits.
    This is called internally when the background task detects completion.
    """
    job = _jobs.get(job_id)
    if job:
        job["status"] = "completed" if returncode == 0 else "failed"
        job["end_time"] = ""  # datetime.now().isoformat()
        global _single_job_running
        _single_job_running = False
        # Clean up process entry if present
        _processes.pop(job_id, None)
"