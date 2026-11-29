from __future__ import annotations

import json
import os
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[3]
UI_ROOT = PROJECT_ROOT / "ui"
STORAGE_ROOT = UI_ROOT / "backend" / "storage"
UPLOADS_ROOT = STORAGE_ROOT / "uploads"
JOBS_ROOT = STORAGE_ROOT / "jobs"
def _resolve_existing(*candidates: Path) -> Path:
    for candidate in candidates:
        if candidate.exists():
            return candidate
    return candidates[0]


FINAL_CONFIG = PROJECT_ROOT / "config_final_candidate.json"
FULL_DATASET_RESULTS_MD = _resolve_existing(
    PROJECT_ROOT / "FULL_DATASET_RESULTS.md",
    PROJECT_ROOT / "result files" / "FULL_DATASET_RESULTS.md",
)
FULL_DATASET_RESULTS_DIR = _resolve_existing(
    PROJECT_ROOT / "full_dataset_results",
    PROJECT_ROOT / "result files" / "full_dataset_results",
)
FINAL_CANDIDATE_OUT_DIR = _resolve_existing(
    PROJECT_ROOT / "final_candidate_out",
    PROJECT_ROOT / "result files" / "final_candidate_out",
)
MAX_UPLOAD_BYTES = 500 * 1024 * 1024
ALLOWED_UPLOAD_EXTENSIONS = {".mp4", ".avi", ".mov", ".mkv", ".m4v", ".webm"}
ALLOWED_CONFIGS = ("config_final_candidate.json",)


def ensure_storage() -> None:
    UPLOADS_ROOT.mkdir(parents=True, exist_ok=True)
    JOBS_ROOT.mkdir(parents=True, exist_ok=True)


def load_config(path: Path = FINAL_CONFIG) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def python_executable() -> str:
    env_python = os.environ.get("PYTHON_EXECUTABLE")
    if env_python:
        return env_python
    win_venv = PROJECT_ROOT / ".venv" / "Scripts" / "python.exe"
    if win_venv.is_file():
        return str(win_venv)
    posix_venv = PROJECT_ROOT / ".venv" / "bin" / "python"
    if posix_venv.is_file():
        return str(posix_venv)
    return sys.executable
