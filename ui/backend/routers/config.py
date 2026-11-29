import json
import os
from pathlib import Path
from fastapi import APIRouter, HTTPException

router = APIRouter()

PROJECT_ROOT = Path(__file__).resolve().parents[2]

@router.get("/config")
async def get_config():
    config_path = PROJECT_ROOT / "config_final_candidate.json"
    if not config_path.is_file():
        raise HTTPException(status_code=404, detail="Config file not found")
    return json.loads(config_path.read_text())
