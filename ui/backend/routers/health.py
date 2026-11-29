from fastapi import APIRouter
from fastapi import HTTPException
import importlib
import cv2
from pathlib import Path

router = APIRouter()

PROJECT_ROOT = Path(__file__).resolve().parents[2]

@router.get("/health")
async def health_check():
    # Check that run.py exists
    run_path = PROJECT_ROOT / "run.py"
    if not run_path.is_file():
        raise HTTPException(status_code=500, detail="run.py not found")
    # Check config file
    cfg_path = PROJECT_ROOT / "config_final_candidate.json"
    if not cfg_path.is_file():
        raise HTTPException(status_code=500, detail="config_final_candidate.json not found")
    # Check models directory
    models_dir = PROJECT_ROOT / "models"
    if not models_dir.is_dir():
        raise HTTPException(status_code=500, detail="models directory not found")
    # Verify OpenCV import works
    try:
        _ = cv2.__version__
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"OpenCV import failed: {e}")
    # Verify storage dirs
    storage_root = PROJECT_ROOT / "ui" / "backend" / "storage"
    if not storage_root.is_dir():
        raise HTTPException(status_code=500, detail="storage directory missing")
    uploads = storage_root / "uploads"
    jobs = storage_root / "jobs"
    if not uploads.is_dir() or not jobs.is_dir():
        raise HTTPException(status_code=500, detail="storage subdirectories missing")
    return {"status": "ok"}
