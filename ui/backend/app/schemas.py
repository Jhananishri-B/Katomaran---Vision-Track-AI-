from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class VideoItem(BaseModel):
    id: str
    filename: str
    size_bytes: int
    created_at: str
    source_type: Literal["upload", "sample"]
    status: str = "available"
    path_name: str
    browser_playable: bool = True
    duration_s: float | None = None
    resolution: str | None = None
    fps: float | None = None


class JobCreate(BaseModel):
    source_type: Literal["video", "rtsp"]
    video_id: str | None = None
    rtsp_url: str | None = None
    config_name: str = "config_final_candidate.json"


class JobItem(BaseModel):
    id: str
    status: Literal["Queued", "Running", "Completed", "Failed", "Stopped"]
    source_name: str
    source_type: str
    video_id: str | None = None
    config_name: str
    created_at: str
    started_at: str | None = None
    finished_at: str | None = None
    elapsed_seconds: float | None = None
    return_code: int | None = None
    output_location: str = ""
    summary: dict[str, Any] = Field(default_factory=dict)
    warning: str | None = None
    is_reference: bool = False


class ReferenceRunItem(BaseModel):
    id: str
    label: str
    source_name: str
    category: Literal["dataset", "benchmark"]
    status: str
    output_location: str
    visitors: int | None = None
    entries: int | None = None
    exits: int | None = None
    fps: float | None = None
    is_reference: bool = True


class StopResponse(BaseModel):
    id: str
    status: str
    message: str


class RtspValidateRequest(BaseModel):
    rtsp_url: str


class RtspValidateResponse(BaseModel):
    valid: bool
    normalized_url: str | None = None
    detail: str
