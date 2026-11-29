# Visitor Counter FastAPI Backend

Modular FastAPI service that manages video uploads, validates OpenCV decodability, launches `run.py` in isolated job directories, and serves SQLite (`visitors.db`), JSONL (`events.jsonl`), metrics (`metrics.json` / `scorecard.json`), face crops, and verified evaluation report data.

## Startup

Use the root project `.venv` Python environment:

```powershell
cd ui/backend
..\..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

API documentation is available at `http://127.0.0.1:8000/docs` while running.

## Endpoints

- `GET /api/health` — Backend, `run.py`, model weights, dependency, and storage health
- `POST /api/videos/upload` — Upload and OpenCV-validate video files (max 500 MB)
- `GET /api/videos` / `GET /api/videos/{video_id}` / `GET /api/videos/{video_id}/stream` / `DELETE /api/videos/{video_id}`
- `POST /api/rtsp/validate` — Validate `rtsp://` or `rtsps://` URLs
- `POST /api/jobs` / `GET /api/jobs` / `GET /api/jobs/{job_id}` / `GET /api/jobs/{job_id}/logs` / `POST /api/jobs/{job_id}/stop`
- `GET /api/reference-runs` — List read-only `full_dataset_results/` and `final_candidate_out/` runs
- `GET /api/jobs/{job_id}/summary`, `/events`, `/visitors`, `/metrics`, `/crops/{crop_name}`
- `GET /api/jobs/{job_id}/events.csv`, `/events.json`, `/report`
- `GET /api/evaluation/summary` & `GET /api/evaluation/videos`
- `GET /api/config` — Read-only `config_final_candidate.json`
