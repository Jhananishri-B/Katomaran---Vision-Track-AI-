import json
import os
from pathlib import Path
from fastapi import APIRouter, HTTPException

router = APIRouter()

PROJECT_ROOT = Path(__file__).resolve().parents[2]

@router.get("/evaluation/summary")
async def evaluation_summary():
    # Read FULL_DATASET_RESULTS.md as plain text
    summary_path = PROJECT_ROOT / "FULL_DATASET_RESULTS.md"
    if not summary_path.is_file():
        raise HTTPException(status_code=404, detail="Full dataset results not found")
    return {"summary_md": summary_path.read_text(encoding="utf-8")}

@router.get("/evaluation/videos")
async def evaluation_videos():
    # Return list of video evaluation details from ZERO_EVENT_INVESTIGATION.md
    zero_path = PROJECT_ROOT / "ZERO_EVENT_INVESTIGATION.md"
    if not zero_path.is_file():
        raise HTTPException(status_code=404, detail="Zero event investigation not found")
    return {"zero_event_md": zero_path.read_text(encoding="utf-8")}
