# VisionTrack — React + FastAPI Visitor Analytics UI

Full-stack web application wrapping the existing CPU-based AI visitor counting pipeline (`run.py`, `vcount/`, and `config_final_candidate.json`) without duplicating or modifying detection, alignment, recognition, tracking, or visit logic.

## Architecture

```text
React + Vite + Tailwind (ui/frontend)
        │  REST API (Axios, JSON, Range video streaming, JPEG crops)
        ▼
FastAPI + Uvicorn (ui/backend)
        │  subprocess.Popen([python, "run.py", "--source", ..., "--config", "config_final_candidate.json", "--out", ...])
        ▼
Existing CPU Pipeline (run.py + vcount/)
        │  writes visitors.db, events.jsonl, events.log, metrics.json, logs/entries|exits/*.jpg
        ▼
Isolated Job Storage (ui/backend/storage/jobs/job_<id>/output/)
```

- **Managed uploads**: `ui/backend/storage/uploads/`
- **Isolated job runs**: `ui/backend/storage/jobs/job_<id>/{input,output,logs}/`
- **Read-only reference inspection**: Existing `full_dataset_results/` and `final_candidate_out/` can be inspected read-only without modifying benchmark artifacts.

## Quick Start

### 1. Backend (FastAPI)

Run from `ui/backend` using the project's existing Python environment (`.venv`) so `cv2`, `onnxruntime`, `numpy`, and `psutil` are available to both FastAPI and `run.py` subprocesses:

```powershell
cd ui/backend
..\..\.venv\Scripts\python.exe -m pip install -r requirements.txt
..\..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Or if `.venv` is already activated:

```bash
cd ui/backend
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### 2. Frontend (React + Vite)

```bash
cd ui/frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173` in your browser.
