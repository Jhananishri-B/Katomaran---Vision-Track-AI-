from __future__ import annotations

import json
import mimetypes
import os
import re
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

import cv2
from fastapi import HTTPException, UploadFile

from ..config import (
    ALLOWED_UPLOAD_EXTENSIONS,
    FINAL_CANDIDATE_OUT_DIR,
    FULL_DATASET_RESULTS_DIR,
    JOBS_ROOT,
    MAX_UPLOAD_BYTES,
    PROJECT_ROOT,
    UPLOADS_ROOT,
    ensure_storage,
)

SAFE_ID = re.compile(r"^[a-zA-Z0-9_-]+$")
SAFE_FILENAME_CHARS = re.compile(r"[^a-zA-Z0-9._-]")
BROWSER_PLAYABLE_EXTS = {".mp4", ".webm", ".m4v", ".mov"}
MEDIA_TYPES = {
    ".mp4": "video/mp4",
    ".m4v": "video/mp4",
    ".webm": "video/webm",
    ".mov": "video/quicktime",
    ".avi": "video/x-msvideo",
    ".mkv": "video/x-matroska",
}


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def safe_id(value: str) -> str:
    if not SAFE_ID.fullmatch(value):
        raise HTTPException(status_code=400, detail="Invalid identifier")
    return value


def sanitize_filename(raw_name: str) -> str:
    base = Path(raw_name or "").name
    stem = SAFE_FILENAME_CHARS.sub("_", Path(base).stem).strip("._") or "video"
    suffix = Path(base).suffix.lower()
    return f"{stem[:120]}{suffix}"


def probe_video_file(path: Path) -> dict:
    """Verify the file can be opened and decoded by OpenCV and read basic metadata."""
    cap = cv2.VideoCapture(str(path))
    if not cap.isOpened():
        cap.release()
        raise HTTPException(status_code=415, detail="Video file could not be opened by OpenCV decoder")
    try:
        ok, _ = cap.read()
        if not ok:
            raise HTTPException(status_code=415, detail="Video file contains no decodable frames")
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
        fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
        frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        duration_s = round(frames / fps, 2) if frames > 0 and fps > 0 else None
        return {
            "resolution": f"{width}x{height}" if width > 0 and height > 0 else None,
            "fps": round(fps, 3) if fps > 0 else None,
            "duration_s": duration_s,
        }
    finally:
        cap.release()


def validate_rtsp_url(raw_url: str | None) -> str:
    if not raw_url or not isinstance(raw_url, str):
        raise HTTPException(status_code=400, detail="An rtsp:// URL is required")
    url = raw_url.strip()
    if any(ch in url for ch in ("\n", "\r", "\t", " ")):
        raise HTTPException(status_code=400, detail="RTSP URL must not contain whitespace or control characters")
    parsed = urlparse(url)
    if parsed.scheme.lower() not in {"rtsp", "rtsps"} or not parsed.netloc:
        raise HTTPException(status_code=400, detail="A valid rtsp:// or rtsps:// URL with a host is required")
    return url


def upload_path(video_id: str) -> Path:
    safe_id(video_id)
    path = UPLOADS_ROOT / video_id
    if not path.is_dir():
        raise HTTPException(status_code=404, detail="Uploaded video not found")
    files = [p for p in path.iterdir() if p.is_file() and not p.name.endswith(".meta.json")]
    if len(files) != 1:
        raise HTTPException(status_code=404, detail="Uploaded video is unavailable")
    return files[0]


def _read_video_meta(path: Path) -> dict:
    meta_path = path.parent / f"{path.name}.meta.json"
    if meta_path.is_file():
        try:
            return json.loads(meta_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            pass
    return {}


def video_record(path: Path, source_type: str, video_id: str, active_sources: set[str] | None = None) -> dict:
    stat = path.stat()
    meta = _read_video_meta(path) if source_type == "upload" else {}
    status = "processing" if active_sources and (video_id in active_sources or path.name in active_sources) else "available"
    return {
        "id": video_id,
        "filename": path.name,
        "size_bytes": stat.st_size,
        "created_at": datetime.fromtimestamp(stat.st_mtime, timezone.utc).isoformat(timespec="seconds"),
        "source_type": source_type,
        "status": status,
        "path_name": path.relative_to(PROJECT_ROOT).as_posix(),
        "browser_playable": path.suffix.lower() in BROWSER_PLAYABLE_EXTS,
        "duration_s": meta.get("duration_s"),
        "resolution": meta.get("resolution"),
        "fps": meta.get("fps"),
    }


def _active_job_sources() -> set[str]:
    active: set[str] = set()
    if not JOBS_ROOT.exists():
        return active
    for directory in JOBS_ROOT.iterdir():
        state_file = directory / "job.json"
        if directory.is_dir() and state_file.is_file():
            try:
                state = json.loads(state_file.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            if state.get("status") in {"Queued", "Running"}:
                if state.get("video_id"):
                    active.add(state["video_id"])
                if state.get("source_name"):
                    active.add(state["source_name"])
    return active


def list_videos() -> list[dict]:
    ensure_storage()
    active_sources = _active_job_sources()
    items: list[dict] = []
    for directory in sorted(UPLOADS_ROOT.iterdir() if UPLOADS_ROOT.exists() else [], reverse=True):
        if directory.is_dir():
            files = [p for p in directory.iterdir() if p.is_file() and not p.name.endswith(".meta.json")]
            if len(files) == 1:
                items.append(video_record(files[0], "upload", directory.name, active_sources))
    dataset = PROJECT_ROOT / "video_datasets"
    if dataset.exists():
        for path in sorted(dataset.iterdir()):
            if path.is_file() and path.suffix.lower() in ALLOWED_UPLOAD_EXTENSIONS:
                items.append(video_record(path, "sample", f"sample_{path.stem}", active_sources))
    return items


def get_video(video_id: str) -> tuple[dict, Path]:
    safe_id(video_id)
    for item in list_videos():
        if item["id"] == video_id:
            path = UPLOADS_ROOT / video_id / item["filename"] if item["source_type"] == "upload" else PROJECT_ROOT / item["path_name"]
            return item, path.resolve()
    raise HTTPException(status_code=404, detail="Video not found")


async def save_upload(file: UploadFile) -> dict:
    ensure_storage()
    raw_name = Path(file.filename or "").name
    suffix = Path(raw_name).suffix.lower()
    if not raw_name or suffix not in ALLOWED_UPLOAD_EXTENSIONS:
        raise HTTPException(status_code=415, detail=f"Unsupported video extension: {suffix or 'none'}")
    filename = sanitize_filename(raw_name)
    video_id = f"upload_{uuid.uuid4().hex[:16]}"
    directory = UPLOADS_ROOT / video_id
    directory.mkdir(parents=True, exist_ok=False)
    destination = directory / filename
    total = 0
    try:
        with destination.open("wb") as handle:
            while chunk := await file.read(1024 * 1024):
                total += len(chunk)
                if total > MAX_UPLOAD_BYTES:
                    raise HTTPException(status_code=413, detail="Video exceeds the 500 MB upload limit")
                handle.write(chunk)
        if total == 0:
            raise HTTPException(status_code=400, detail="Uploaded video is empty")
        meta = probe_video_file(destination)
        (directory / f"{filename}.meta.json").write_text(json.dumps(meta), encoding="utf-8")
    except Exception:
        shutil.rmtree(directory, ignore_errors=True)
        raise
    return video_record(destination, "upload", video_id)


def delete_upload(video_id: str) -> None:
    path = upload_path(video_id)
    shutil.rmtree(path.parent)


def video_media_type(path: Path) -> str:
    return MEDIA_TYPES.get(path.suffix.lower()) or mimetypes.guess_type(path.name)[0] or "application/octet-stream"


def reference_run_map() -> dict[str, Path]:
    mapping: dict[str, Path] = {}
    if FULL_DATASET_RESULTS_DIR.is_dir():
        for entry in sorted(FULL_DATASET_RESULTS_DIR.iterdir()):
            if entry.is_dir() and re.fullmatch(r"video_\d+", entry.name):
                mapping[f"ref_{entry.name}"] = entry.resolve()
    if FINAL_CANDIDATE_OUT_DIR.is_dir():
        mapping["ref_final_candidate"] = FINAL_CANDIDATE_OUT_DIR.resolve()
    return mapping


def is_reference_run(run_id: str) -> bool:
    return run_id in reference_run_map()


def job_directory(job_id: str) -> Path:
    safe_id(job_id)
    directory = JOBS_ROOT / job_id
    if not directory.exists():
        raise HTTPException(status_code=404, detail="Job not found")
    return directory


def job_output(job_id: str) -> Path:
    safe_id(job_id)
    ref_map = reference_run_map()
    if job_id in ref_map:
        return ref_map[job_id]
    return job_directory(job_id) / "output"


def job_log(job_id: str) -> Path:
    safe_id(job_id)
    ref_map = reference_run_map()
    if job_id in ref_map:
        return ref_map[job_id] / "events.log"
    return job_directory(job_id) / "logs" / "process.log"


def load_job_state(job_id: str) -> dict:
    path = job_directory(job_id) / "job.json"
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=500, detail=f"Job state is unreadable: {exc}") from exc


def save_job_state(job_id: str, state: dict) -> None:
    path = JOBS_ROOT / job_id / "job.json"
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(state, indent=2), encoding="utf-8")
    os.replace(temporary, path)


def safe_crop_path(job_id: str, crop_name: str) -> Path:
    if not crop_name or Path(crop_name).is_absolute():
        raise HTTPException(status_code=404, detail="Crop not found")
    output = job_output(job_id).resolve()
    candidate = (output / crop_name).resolve()
    if output not in candidate.parents or not candidate.is_file():
        raise HTTPException(status_code=404, detail="Crop not found")
    return candidate
