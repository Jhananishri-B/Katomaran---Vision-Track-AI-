import uuid
import os
from fastapi import APIRouter, HTTPException, UploadFile, File
from pydantic import BaseModel
from typing import List

router = APIRouter()

STORAGE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "storage"))
UPLOADS_DIR = os.path.join(STORAGE_DIR, "uploads")

os.makedirs(UPLOADS_DIR, exist_ok=True)

class VideoInfo(BaseModel):
    video_id: str
    filename: str
    size_bytes: int
    upload_time: str

def get_video_path(video_id: str) -> str:
    for fname in os.listdir(UPLOADS_DIR):
        if fname.startswith(video_id + "_"):
            return os.path.join(UPLOADS_DIR, fname)
    raise FileNotFoundError

@router.post("/videos/upload", response_model=VideoInfo)
async def upload_video(file: UploadFile = File(...)):
    # Validate file size (optional) and save with unique prefix
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Empty file uploaded")
    video_id = str(uuid.uuid4())
    safe_name = os.path.basename(file.filename)
    stored_name = f"{video_id}_{safe_name}"
    file_path = os.path.join(UPLOADS_DIR, stored_name)
    with open(file_path, "wb") as out_f:
        out_f.write(content)
    stats = os.stat(file_path)
    return VideoInfo(
        video_id=video_id,
        filename=safe_name,
        size_bytes=stats.st_size,
        upload_time=str(stats.st_ctime)
    )

@router.get("/videos", response_model=List[VideoInfo])
async def list_videos():
    videos = []
    for fname in os.listdir(UPLOADS_DIR):
        if "_" in fname:
            video_id, original_name = fname.split("_", 1)
            path = os.path.join(UPLOADS_DIR, fname)
            stats = os.stat(path)
            videos.append(
                VideoInfo(
                    video_id=video_id,
                    filename=original_name,
                    size_bytes=stats.st_size,
                    upload_time=str(stats.st_ctime)
                )
            )
    return videos

@router.get("/videos/{video_id}")
async def get_video(video_id: str):
    try:
        path = get_video_path(video_id)
        return {"path": path}
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Video not found")

@router.delete("/videos/{video_id}")
async def delete_video(video_id: str):
    try:
        path = get_video_path(video_id)
        os.remove(path)
        return {"detail": "Deleted"}
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Video not found")
