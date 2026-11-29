from __future__ import annotations

import importlib.util
import json
import os
import shutil
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, PlainTextResponse, Response, StreamingResponse
import cv2

from .config import FINAL_CONFIG, PROJECT_ROOT, STORAGE_ROOT, ensure_storage, python_executable
from .schemas import JobCreate, JobItem, ReferenceRunItem, RtspValidateRequest, RtspValidateResponse, StopResponse, VideoItem
from .services.data import (
    build_analysis_report,
    event_rows,
    export_events_csv,
    export_events_json,
    job_metrics,
    list_reference_runs,
    parse_evaluation_videos,
    parse_report_summary,
    visitor_rows,
)
from .services.jobs import job_manager
from .services.storage import (
    delete_upload,
    get_video,
    is_reference_run,
    job_log,
    list_videos,
    safe_crop_path,
    save_upload,
    validate_rtsp_url,
    video_media_type,
)

app = FastAPI(title="Visitor Counter Analytics API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup() -> None:
    ensure_storage()


def _dir_size_bytes(path: Path) -> int:
    if not path.exists():
        return 0
    return sum(p.stat().st_size for p in path.rglob("*") if p.is_file())


@app.get("/api/health")
def health() -> dict:
    ensure_storage()
    detector_ok = (PROJECT_ROOT / "models/yolov8n-face.onnx").is_file()
    recognizer_ok = (PROJECT_ROOT / "models/w600k_mbf.onnx").is_file()
    pipeline_ok = (PROJECT_ROOT / "run.py").is_file()
    config_ok = FINAL_CONFIG.is_file()
    cv2_ok = importlib.util.find_spec("cv2") is not None
    ort_ok = importlib.util.find_spec("onnxruntime") is not None
    py_exec = python_executable()
    disk = shutil.disk_usage(STORAGE_ROOT)
    return {
        "status": "ok" if (pipeline_ok and config_ok and detector_ok and recognizer_ok) else "degraded",
        "pipeline_available": pipeline_ok,
        "config_available": config_ok,
        "models_available": detector_ok and recognizer_ok,
        "detector_model_available": detector_ok,
        "recognizer_model_available": recognizer_ok,
        "opencv_available": cv2_ok,
        "onnxruntime_available": ort_ok,
        "python_executable": py_exec,
        "active_job_id": job_manager.active_job_id(),
        "can_launch_pipeline": pipeline_ok and config_ok and detector_ok and recognizer_ok and os.path.exists(py_exec),
        "storage": {
            "managed_root": STORAGE_ROOT.relative_to(PROJECT_ROOT).as_posix(),
            "used_mb": round(_dir_size_bytes(STORAGE_ROOT) / (1024 * 1024), 2),
            "free_gb": round(disk.free / (1024 ** 3), 2),
        },
    }


@app.post("/api/videos/upload", response_model=VideoItem)
async def upload_video(file: UploadFile = File(...)) -> dict:
    return await save_upload(file)


@app.get("/api/videos", response_model=list[VideoItem])
def videos() -> list[dict]:
    return list_videos()


@app.get("/api/videos/{video_id}", response_model=VideoItem)
def video(video_id: str) -> dict:
    return get_video(video_id)[0]


@app.get("/api/videos/{video_id}/stream")
def stream_video(video_id: str, request: Request) -> Response:
    _, path = get_video(video_id)
    file_size = path.stat().st_size
    media_type = video_media_type(path)
    range_header = request.headers.get("range")
    if not range_header:
        return FileResponse(path, media_type=media_type, headers={"Accept-Ranges": "bytes"})

    # Support single byte-range requests so browser <video> players can seek smoothly.
    units, _, spec = range_header.partition("=")
    if units.strip().lower() != "bytes" or "-" not in spec:
        raise HTTPException(status_code=416, detail="Invalid Range header")
    start_str, _, end_str = spec.split(",")[0].strip().partition("-")
    start = int(start_str) if start_str else 0
    end = int(end_str) if end_str else file_size - 1
    end = min(end, file_size - 1)
    if start < 0 or start > end or start >= file_size:
        raise HTTPException(status_code=416, detail="Requested range not satisfiable")

    chunk_len = end - start + 1

    def iterfile():
        with path.open("rb") as handle:
            handle.seek(start)
            remaining = chunk_len
            while remaining > 0:
                data = handle.read(min(1024 * 1024, remaining))
                if not data:
                    break
                remaining -= len(data)
                yield data

    headers = {
        "Content-Range": f"bytes {start}-{end}/{file_size}",
        "Accept-Ranges": "bytes",
        "Content-Length": str(chunk_len),
    }
    return StreamingResponse(iterfile(), status_code=206, media_type=media_type, headers=headers)


@app.get("/api/videos/{video_id}/frame")
def video_frame(
    video_id: str,
    t: float = Query(0.0, ge=0.0),
    max_width: int = Query(1280, ge=160, le=3840),
) -> Response:
    """Decode and return a single JPEG frame at timestamp `t` (seconds) via OpenCV.

    Used as a universal fallback when the browser cannot natively decode a codec
    such as HEVC/H.265 inside <video>.
    """
    _, path = get_video(video_id)
    cap = cv2.VideoCapture(str(path))
    if not cap.isOpened():
        raise HTTPException(status_code=500, detail="Could not open video file")
    try:
        orig_w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
        orig_h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
        fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        duration_s = (total_frames / fps) if (fps > 0 and total_frames > 0) else 0.0

        target_t = min(max(0.0, t), max(0.0, duration_s - 0.05)) if duration_s > 0 else max(0.0, t)
        cap.set(cv2.CAP_PROP_POS_MSEC, target_t * 1000.0)
        ok, frame = cap.read()
        if not ok or frame is None:
            # Fallback to frame 0 if seeking past end
            cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
            ok, frame = cap.read()
        if not ok or frame is None:
            raise HTTPException(status_code=500, detail="Could not decode video frame")

        h, w = frame.shape[:2]
        if w > max_width:
            scale = max_width / w
            frame = cv2.resize(frame, (max_width, max(1, int(round(h * scale)))), interpolation=cv2.INTER_AREA)

        encoded_ok, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 82])
        if not encoded_ok:
            raise HTTPException(status_code=500, detail="Failed to encode frame")

        return Response(
            content=buf.tobytes(),
            media_type="image/jpeg",
            headers={
                "Cache-Control": "public, max-age=60",
                "X-Video-Width": str(orig_w),
                "X-Video-Height": str(orig_h),
                "Access-Control-Expose-Headers": "X-Video-Width, X-Video-Height",
            },
        )
    finally:
        cap.release()


@app.delete("/api/videos/{video_id}")
def delete_video(video_id: str) -> dict:
    item, _ = get_video(video_id)
    if item["source_type"] != "upload":
        raise HTTPException(status_code=400, detail="Dataset samples cannot be deleted")
    for job in job_manager.list():
        if job.get("source_type") == "video" and job.get("status") in {"Queued", "Running"}:
            if job.get("video_id") == video_id or job.get("source_name") == item["filename"]:
                raise HTTPException(status_code=409, detail="Video is currently being processed")
    delete_upload(video_id)
    return {"deleted": video_id}


@app.post("/api/rtsp/validate", response_model=RtspValidateResponse)
def validate_rtsp(request: RtspValidateRequest) -> dict:
    try:
        normalized = validate_rtsp_url(request.rtsp_url)
        return {"valid": True, "normalized_url": normalized, "detail": "RTSP URL format is valid"}
    except HTTPException as exc:
        return {"valid": False, "normalized_url": None, "detail": str(exc.detail)}


@app.post("/api/jobs", response_model=JobItem, status_code=202)
def create_job(request: JobCreate) -> dict:
    return job_manager.create(request.source_type, request.video_id, request.rtsp_url, request.config_name)


@app.get("/api/jobs", response_model=list[JobItem])
def jobs() -> list[dict]:
    return job_manager.list()


@app.get("/api/reference-runs", response_model=list[ReferenceRunItem])
def reference_runs() -> list[dict]:
    return list_reference_runs()


@app.get("/api/jobs/{job_id}", response_model=JobItem)
def job(job_id: str) -> dict:
    return job_manager.get(job_id)


@app.get("/api/jobs/{job_id}/logs", response_class=PlainTextResponse)
def logs(job_id: str, tail: int = Query(500, ge=1, le=5000)) -> str:
    path = job_log(job_id)
    if not path.exists():
        return ""
    return "\n".join(path.read_text(encoding="utf-8", errors="replace").splitlines()[-tail:])


@app.post("/api/jobs/{job_id}/stop", response_model=StopResponse)
def stop_job(job_id: str) -> dict:
    state = job_manager.stop(job_id)
    return {"id": job_id, "status": state["status"], "message": "Process terminated safely"}


@app.get("/api/jobs/{job_id}/summary")
def summary(job_id: str) -> dict:
    if is_reference_run(job_id):
        refs = {r["id"]: r for r in list_reference_runs()}
        ref = refs[job_id]
        return {
            "job": ref,
            "summary": {
                "visitors": ref["visitors"],
                "entry_events": ref["entries"],
                "exit_events": ref["exits"],
                "events": (ref["entries"] or 0) + (ref["exits"] or 0),
                "fps": ref["fps"],
            },
        }
    state = job_manager.get(job_id)
    return {"job": state, "summary": state.get("summary", {})}


@app.get("/api/jobs/{job_id}/events")
def events(
    job_id: str,
    event_type: str | None = Query(None, pattern="^(entry|exit)$"),
    face_id: int | None = None,
    search: str | None = None,
    min_time: float | None = None,
    max_time: float | None = None,
    sort_order: str = Query("asc", pattern="^(asc|desc)$"),
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
) -> dict:
    rows = event_rows(job_id)
    if event_type:
        rows = [row for row in rows if row.get("event") == event_type]
    if face_id is not None:
        rows = [row for row in rows if row.get("face_id") == face_id]
    if search and search.strip():
        needle = search.strip().lstrip("#")
        rows = [row for row in rows if needle in str(row.get("face_id", ""))]
    if min_time is not None:
        rows = [row for row in rows if float(row.get("video_time_s", 0)) >= min_time]
    if max_time is not None:
        rows = [row for row in rows if float(row.get("video_time_s", 0)) <= max_time]
    rows.sort(key=lambda row: float(row.get("video_time_s", 0)), reverse=(sort_order == "desc"))
    entries_count = sum(1 for r in rows if r.get("event") == "entry")
    exits_count = sum(1 for r in rows if r.get("event") == "exit")
    unique_faces = len({r.get("face_id") for r in rows if r.get("face_id") is not None})
    return {
        "total": len(rows),
        "entries_count": entries_count,
        "exits_count": exits_count,
        "unique_faces": unique_faces,
        "items": rows[offset : offset + limit],
        "offset": offset,
        "limit": limit,
    }


@app.get("/api/jobs/{job_id}/visitors")
def visitors(job_id: str) -> dict:
    rows = visitor_rows(job_id)
    return {"total": len(rows), "items": rows}


@app.get("/api/jobs/{job_id}/metrics")
def metrics(job_id: str) -> dict:
    return job_metrics(job_id)


@app.get("/api/jobs/{job_id}/crops/{crop_name:path}")
def crop(job_id: str, crop_name: str) -> FileResponse:
    path = safe_crop_path(job_id, crop_name)
    return FileResponse(path, media_type="image/jpeg" if path.suffix.lower() in {".jpg", ".jpeg"} else "image/png")


@app.get("/api/jobs/{job_id}/events.csv")
def events_csv(job_id: str) -> PlainTextResponse:
    return PlainTextResponse(
        export_events_csv(job_id),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={job_id}-events.csv"},
    )


@app.get("/api/jobs/{job_id}/events.json")
def events_json(job_id: str) -> PlainTextResponse:
    return PlainTextResponse(
        export_events_json(job_id),
        media_type="application/json",
        headers={"Content-Disposition": f"attachment; filename={job_id}-events.json"},
    )


@app.get("/api/jobs/{job_id}/report")
def analysis_report(job_id: str) -> PlainTextResponse:
    job_state = None if is_reference_run(job_id) else job_manager.get(job_id)
    payload = build_analysis_report(job_id, job_state)
    return PlainTextResponse(
        json.dumps(payload, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": f"attachment; filename={job_id}-report.json"},
    )


@app.get("/api/evaluation/summary")
def evaluation_summary() -> dict:
    return parse_report_summary()


@app.get("/api/evaluation/videos")
def evaluation_videos() -> list[dict]:
    return parse_evaluation_videos()


@app.get("/api/config")
def config() -> dict:
    data = json.loads(FINAL_CONFIG.read_text(encoding="utf-8"))
    data["config_name"] = FINAL_CONFIG.name
    data["read_only"] = True
    data["execution_provider"] = "CPUExecutionProvider"
    data["image_queue_capacity"] = 8
    model_files = {}
    model_sizes_mb = {}
    for key, value in data["models"].items():
        model_path = PROJECT_ROOT / value
        exists = model_path.is_file()
        model_files[key] = exists
        model_sizes_mb[key] = round(model_path.stat().st_size / (1024 * 1024), 2) if exists else None
    data["model_files"] = model_files
    data["model_sizes_mb"] = model_sizes_mb
    return data
