# Katomaran Visitor Counter

## Overview

Counts unique visitors in a video file or a live RTSP stream by their faces, and logs when each one enters and leaves. Each frame goes through a pipeline:

- **Face detection** – YOLOv8n-face (ONNX) with 5 landmarks
- **Tracking** – IoU‑based tracker
- **Alignment** – quality assessment and cropping
- **Embedding** – ArcFace (InsightFace `w600k_mbf`)
- **Recognition** – cosine similarity matching against a SQLite gallery
- **Visitor registration** – new faces are added to the gallery
- **Event generation** – entry/exit timestamps are emitted

All processing runs on the CPU with **ONNX Runtime** and **OpenCV**.

---

## Architecture Diagram

```mermaid
flowchart TD
    subgraph Frontend[React Frontend]
        FE[UI Components]
        API[API Service]
    end
    subgraph Backend[FastAPI Backend]
        BE[Job Scheduler]
        PROC[run.py Subprocess]
        DB[SQLite DB]
        MET[metrics.json]
        LOG[logs/]
    end
    subgraph Pipeline[AI Pipeline]
        DET[YOLO Detector]
        TRK[Tracker]
        ALN[Alignment]
        REC[ArcFace Recognizer]
        STORE[Store Service]
    end
    FE -->|calls| API
    API --> BE
    BE -->|spawns| PROC
    PROC --> DET
    DET --> TRK
    TRK --> ALN
    ALN --> REC
    REC --> STORE
    STORE --> DB
    STORE --> MET
    STORE --> LOG
```

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | React 18, Vite, Tailwind CSS |
| **Backend** | FastAPI, Uvicorn |
| **AI Pipeline** | Python 3.11+, ONNX Runtime, OpenCV, NumPy |
| **Database** | SQLite (visitors.db) |
| **Models** | YOLOv8n‑face (ONNX), InsightFace `w600k_mbf` (ONNX) |
| **Packaging** | pip, requirements.txt |

---

## System Requirements

- Windows 11 (64‑bit) – development & evaluation were performed on this OS.
- Python 3.11 or 3.12 (64‑bit).
- Node.js ≥ 18 (for the React dev server).
- At least **8 GB** free RAM (peak memory ≈ 1.9 GB during benchmark).
- `ffmpeg` on `PATH` (required by `eval.py` for video concatenation).

---

## Installation

```bash
# Clone the repository (if not already)
git clone <repo-url>
cd Katomaran

# Python environment
python -m venv .venv
# Windows activation
.venv\Scripts\activate
# Install Python dependencies
pip install -r requirements.txt

# Download ONNX model files (hash‑checked)
python scripts/download_models.py
```

### Frontend setup (React)

```bash
cd ui/frontend
npm install   # installs Vite, React, Tailwind, etc.
```

---

## Running the Full Stack

1. **Start the FastAPI backend** (from the project root or `ui/backend`).
   ```powershell
   cd ui/backend
   ..\..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
   ```
2. **Start the React dev server** in a second terminal:
   ```bash
   cd ui/frontend
   npm run dev
   ```
3. Open a browser at `http://127.0.0.1:5173`.
   - The UI shows a job submission form, live job list, log viewer, and visitor statistics.
   - API docs are available at `http://127.0.0.1:8000/docs` (Swagger UI).

---

## CLI Usage (Standalone Pipeline)

The core processing entry point is `run.py`.

```bash
python run.py \
    --source video_datasets/video_sample1.mp4 \
    --config config_final_candidate.json \
    --out output/video_sample1/
```

- `--source` can be a local video file **or** an `rtsp://` stream URL.
- `--out` is the directory where all artifacts (metrics, events, crops, SQLite DB) are written.
- The process writes `metrics.json` on graceful termination (Ctrl+C or SIGTERM).

### Evaluation (Scorecard)

```bash
python eval.py \
    --source video_datasets/video_sample1.mp4 \
    --config config_final_candidate.json \
    --out evaluation/video_sample1/
```

`eval.py` runs `run.py` as a subprocess, measures wall‑time, FPS, CPU usage, memory, and validates output consistency. The resulting `scorecard.json` (and human‑readable `scorecard.txt`) are stored in the `--out` directory.

---

## Configuration (`config_final_candidate.json`)

| Key | Meaning |
|-----|---------|
| `detection_frame_skip` | Run detection on every N‑th frame (1 = every frame) |
| `det_input_size` | Detector input size in pixels (multiple of 32) |
| `det_conf` | Minimum detector confidence |
| `min_face_px` | Minimum face size (short side) to keep |
| `track_max_age_s` | Seconds a track lives without a matching detection |
| `match_threshold` | Cosine similarity threshold for identity matching |
| `registration_min_quality` | Minimum crop quality (0‑1) for new visitor registration |
| `exit_grace_s` | Grace period before emitting an exit event |
| `num_threads` | Recognizer/OpenCV thread count (final config = 2) |
| `detector_intra_op_threads` | Detector ONNX Runtime intra‑op threads (final config = 4) |
| `models` | Relative paths to `yolov8n-face.onnx` and `w600k_mbf.onnx` |

The final validated configuration uses the values shown above (see `config_final_candidate.json`).

---

## Output Directory Structure (`--out`)

```
<out>/
├─ events.jsonl            # one JSON object per entry/exit event
├─ events.log              # human‑readable log of pipeline steps
├─ visitors.db             # SQLite DB with face embeddings & events
├─ metrics.json            # performance numbers (FPS, latency, CPU, etc.)
├─ logs/
│   ├─ entries/YYYY-MM-DD/<face_id>_entry_<video_time>.jpg
│   └─ exits/YYYY-MM-DD/<face_id>_exit_<video_time>.jpg
└─ ... (any additional artefacts)
```

---

## Benchmark Results

The validated benchmark used `video_sample1.mp4` and the final configuration.

| Metric | Baseline | Final Candidate |
|--------|----------|-----------------|
| **Pipeline time** | 35.6 s | **9.92 s** |
| **External wall time** | 38.4 s | **12.00 s** |
| **Average FPS** | 6.74 | **24.20** |
| **CPU time** | 365.4 s | **75.1 s** |
| **Peak RSS** | 1,811 MB | **1,863 MB** |
| **Visitors / entry / exit** | 6 / 6 / 6 | 6 / 6 / 6 |

Full evaluation across the 23‑video dataset is summarized in `RESULTS.md` (overall FPS ≈ 14.7, total pipeline seconds ≈ 2,261). See `FULL_DATASET_RESULTS.md` for per‑video details.

---

## Model Licences

- **`w600k_mbf.onnx`** – InsightFace pretrained model, **non‑commercial research only**. See https://github.com/deepinsight/insightface#license.
- **`yolov8n-face.onnx`** – YOLOv8‑face by derronqi (GPL‑3.0), exported via https://github.com/hpc203/yolov8-face-landmarks-opencv-dnn.

---

## Known Limitations & Zero‑Event Videos

Two videos (`video_06` and `video_10`) produced zero events despite successful decoding. Investigation in `ZERO_EVENT_INVESTIGATION.md` shows that low‑quality, side‑facing, or partially occluded faces often fail the registration quality gate before recognition. These cases are flagged as *FAIL* in the evaluator but do not indicate a pipeline crash.

---

## Development & Testing

- **Run unit tests** (if any) via `pytest` after activating the virtual environment.
- **End‑to‑end validation**: start both backend and frontend, submit a job through the UI, and verify that `metrics.json`, `events.jsonl`, and `visitors.db` appear in the designated output folder.
- **Error handling**: the backend stores job states in SQLite; see `ui/backend/app/main.py` and `ui/backend/services/job_service.py` for the implementation.

---

## Contributing

1. Fork the repository.
2. Create a feature branch: `git checkout -b feature/your‑idea`.
3. Install pre‑commit hooks (optional) for linting and formatting.
4. Submit a Pull Request with a clear description of the change and any required migrations.

---

## Attribution

This project is a part of a hackathon run by  
https://katomaran.com