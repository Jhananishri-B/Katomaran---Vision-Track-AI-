import os
import json
from pathlib import Path
from fastapi import APIRouter, HTTPException
from typing import List

router = APIRouter()

def get_job_output_dir(job_id: str) -> Path:
    # Jobs stored under storage/jobs/job_<id>
    base = Path(__file__).resolve().parents[1] / "storage" / "jobs"
    job_dir = base / f"job_{job_id}" / "output"
    if not job_dir.is_dir():
        raise HTTPException(status_code=404, detail="Job output not found")
    return job_dir

@router.get("/jobs/{job_id}/summary")
async def job_summary(job_id: str):
    out_dir = get_job_output_dir(job_id)
    metrics_path = out_dir / "metrics.json"
    if not metrics_path.is_file():
        raise HTTPException(status_code=404, detail="Metrics not found")
    return json.loads(metrics_path.read_text())

@router.get("/jobs/{job_id}/metrics")
async def job_metrics(job_id: str):
    # Alias for summary
    return await job_summary(job_id)

@router.get("/jobs/{job_id}/events")
async def job_events(job_id: str):
    out_dir = get_job_output_dir(job_id)
    events_path = out_dir / "events.jsonl"
    if not events_path.is_file():
        raise HTTPException(status_code=404, detail="Events file not found")
    # Return as list of JSON objects
    events = []
    with open(events_path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                events.append(json.loads(line))
    return events

@router.get("/jobs/{job_id}/visitors")
async def job_visitors(job_id: str):
    out_dir = get_job_output_dir(job_id)
    db_path = out_dir / "visitors.db"
    if not db_path.is_file():
        raise HTTPException(status_code=404, detail="Visitors DB not found")
    import sqlite3
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    cur.execute("SELECT * FROM faces")
    rows = [dict(row) for row in cur.fetchall()]
    conn.close()
    return rows

@router.get("/jobs/{job_id}/crops/{crop_name}")
async def job_crop(job_id: str, crop_name: str):
    out_dir = get_job_output_dir(job_id)
    crop_path = out_dir / "crops" / crop_name
    if not crop_path.is_file():
        raise HTTPException(status_code=404, detail="Crop not found")
    # FastAPI can return FileResponse, but to keep simple, return path string
    return {"path": str(crop_path)}
