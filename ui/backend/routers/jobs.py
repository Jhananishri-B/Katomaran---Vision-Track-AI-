import os
import uuid
import subprocess
import threading
import shutil
from pathlib import Path
from typing import List, Literal

from fastapi import APIRouter, HTTPException, BackgroundTasks
from pydantic import BaseModel

router = APIRouter()

# Base directory for all job related data
BASE_STORAGE = Path(__file__).resolve().parents[1] / "storage"
UPLOADS_DIR = BASE_STORAGE / "uploads"
JOBS_DIR = BASE_STORAGE / "jobs"

# Ensure directories exist
for d in (UPLOADS_DIR, JOBS_DIR):
    d.mkdir(parents=True, exist_ok=True)

from enum import Enum

class JobStatus(str, Enum):
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    STOPPED = "stopped"

class JobInfo(BaseModel):
    job_id: str
    video_id: str
    status: JobStatus
    start_time: str | None = None
    end_time: str | None = None
    output_dir: str

# In-memory registry of jobs
_jobs = {}
_processes = {}

def _run_job(job_id: str, video_path: str, config_path: str, output_dir: Path):
    """Execute run.py as a subprocess and capture logs."""
    import sys
    cmd = [
        sys.executable,
        "run.py",
        "--source",
        str(video_path),
        "--config",
        str(config_path),
        "--out",
        str(output_dir),
    ]
    # Store logs
    stdout_path = output_dir / "stdout.log"
    stderr_path = output_dir / "stderr.log"
    with open(stdout_path, "w") as out_f, open(stderr_path, "w") as err_f:
        proc = subprocess.Popen(
            cmd,
            cwd=Path(__file__).resolve().parents[2],  # project root
            stdout=out_f,
            stderr=err_f,
        )
    _processes[job_id] = proc
    _jobs[job_id]["status"] = JobStatus.RUNNING
    _jobs[job_id]["start_time"] = ""  # could fill with datetime.now().isoformat()
    proc.wait()
    # Update status based on exit code
    if proc.returncode == 0:
        _jobs[job_id]["status"] = JobStatus.COMPLETED
    else:
        _jobs[job_id]["status"] = JobStatus.FAILED
    _jobs[job_id]["end_time"] = ""
    # Cleanup process entry
    _processes.pop(job_id, None)

@router.post("/jobs", response_model=JobInfo)
async def create_job(video_id: str, background_tasks: BackgroundTasks):
    # Locate video file
    video_file = None
    for f in os.listdir(UPLOADS_DIR):
        if f.startswith(video_id + "_"):
            video_file = UPLOADS_DIR / f
            break
    if not video_file:
        raise HTTPException(status_code=404, detail="Video not found")
    job_id = str(uuid.uuid4())
    job_dir = JOBS_DIR / f"job_{job_id}"
    (job_dir / "input").mkdir(parents=True, exist_ok=True)
    (job_dir / "output").mkdir(parents=True, exist_ok=True)
    # Copy video to input dir
    shutil.copy2(video_file, job_dir / "input" / video_file.name)
    job_record = {
        "job_id": job_id,
        "video_id": video_id,
        "status": JobStatus.QUEUED,
        "start_time": None,
        "end_time": None,
        "output_dir": str(job_dir),
    }
    _jobs[job_id] = job_record
    # Launch background task to run the pipeline
    background_tasks.add_task(
        _run_job,
        job_id,
        str(job_dir / "input" / video_file.name),
        str(Path(__file__).resolve().parents[2] / "config_final_candidate.json"),
        job_dir / "output",
    )
    return JobInfo(**job_record)

@router.get("/jobs", response_model=List[JobInfo])
async def list_jobs():
    return [JobInfo(**j) for j in _jobs.values()]

@router.get("/jobs/{job_id}", response_model=JobInfo)
async def get_job(job_id: str):
    if job_id not in _jobs:
        raise HTTPException(status_code=404, detail="Job not found")
    return JobInfo(**_jobs[job_id])

@router.get("/jobs/{job_id}/logs")
async def get_job_logs(job_id: str):
    job = _jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    out_path = Path(job["output_dir"]).parent / "stdout.log"
    err_path = Path(job["output_dir"]).parent / "stderr.log"
    logs = {
        "stdout": out_path.read_text() if out_path.exists() else "",
        "stderr": err_path.read_text() if err_path.exists() else "",
    }
    return logs

@router.post("/jobs/{job_id}/stop")
async def stop_job(job_id: str):
    proc = _processes.get(job_id)
    if not proc:
        raise HTTPException(status_code=404, detail="Job not running")
    proc.terminate()
    _jobs[job_id]["status"] = JobStatus.STOPPED
    return {"detail": "Job stopped"}
