<!-- ═══════════════ 3D ANIMATED HEADER ═══════════════ -->
<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=venom&height=260&color=gradient&customColorList=12,14,18,24&text=Katomaran&fontSize=80&fontColor=ffffff&animation=fadeIn&fontAlignY=38&desc=Visitor%20Counter%20%E2%80%A2%20Face-Based%20Unique%20Visitor%20Analytics&descSize=20&descAlignY=62&stroke=ffffff&strokeWidth=1" alt="Katomaran Visitor Counter banner" width="100%"/>
</p>

<p align="center">
  <a href="https://git.io/typing-svg">
    <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=22&duration=3000&pause=800&color=A855F7&center=true&vCenter=true&width=700&lines=Detect+%E2%86%92+Track+%E2%86%92+Recognize+%E2%86%92+Count;Entry+%26+Exit+events+for+every+unique+face;100%25+CPU+%E2%80%A2+ONNX+Runtime+%E2%80%A2+24+FPS" alt="Typing animation"/>
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.11%20|%203.12-3776AB?style=for-the-badge&logo=python&logoColor=white" />
  <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" />
  <img src="https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black" />
  <img src="https://img.shields.io/badge/ONNX_Runtime-005CED?style=for-the-badge&logo=onnx&logoColor=white" />
  <img src="https://img.shields.io/badge/OpenCV-5C3EE8?style=for-the-badge&logo=opencv&logoColor=white" />
  <img src="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/FPS-24.2-ff6b6b?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Speed--up-3.6×-f59e0b?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Runs%20on-CPU%20only-10b981?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Hackathon-Katomaran-a855f7?style=for-the-badge" />
</p>

---

## 🎬 Demo Video

<p align="center">
  <a href="https://www.youtube.com/watch?v=_uTkZd-xSMI" target="_blank">
    <img src="https://img.youtube.com/vi/_uTkZd-xSMI/maxresdefault.jpg" alt="Watch the Katomaran Visitor Counter demo on YouTube" width="720" style="border-radius:12px;"/>
  </a>
</p>

<p align="center">
  <a href="https://www.youtube.com/watch?v=_uTkZd-xSMI">
    <img src="https://img.shields.io/badge/▶%20Watch%20on%20YouTube-FF0000?style=for-the-badge&logo=youtube&logoColor=white" />
  </a>
</p>

---

## ✨ Overview

**Katomaran Visitor Counter** counts **unique visitors** in a video file or a live **RTSP** stream using their faces, and logs exactly when each person **enters** and **leaves**.

<table align="center">
  <tr>
    <td align="center">🔍<br/><b>Face Detection</b><br/><sub>YOLOv8n-face (ONNX)<br/>+ 5 landmarks</sub></td>
    <td align="center">🎯<br/><b>Tracking</b><br/><sub>IoU-based tracker</sub></td>
    <td align="center">📐<br/><b>Alignment</b><br/><sub>Quality check<br/>& cropping</sub></td>
  </tr>
  <tr>
    <td align="center">🧬<br/><b>Embedding</b><br/><sub>ArcFace<br/>InsightFace w600k_mbf</sub></td>
    <td align="center">🧠<br/><b>Recognition</b><br/><sub>Cosine similarity vs.<br/>SQLite gallery</sub></td>
    <td align="center">📝<br/><b>Events</b><br/><sub>Visitor registration +<br/>entry/exit timestamps</sub></td>
  </tr>
</table>

> ⚡ Everything runs on the **CPU** with **ONNX Runtime** and **OpenCV**. No GPU needed.

---

## 🏗️ Architecture

```mermaid
flowchart TD
    subgraph Frontend["🎨 React Frontend"]
        FE[UI Components]
        API[API Service]
    end
    subgraph Backend["⚙️ FastAPI Backend"]
        BE[Job Scheduler]
        PROC[run.py Subprocess]
        DB[(SQLite DB)]
        MET[metrics.json]
        LOG[logs/]
    end
    subgraph Pipeline["🤖 AI Pipeline"]
        DET[YOLO Detector]
        TRK[Tracker]
        ALN[Alignment]
        REC[ArcFace Recognizer]
        STORE[Store Service]
    end
    FE -->|calls| API --> BE
    BE -->|spawns| PROC --> DET --> TRK --> ALN --> REC --> STORE
    STORE --> DB
    STORE --> MET
    STORE --> LOG

    classDef fe fill:#61DAFB,stroke:#0b7285,color:#000,stroke-width:2px;
    classDef be fill:#10b981,stroke:#065f46,color:#fff,stroke-width:2px;
    classDef ai fill:#a855f7,stroke:#581c87,color:#fff,stroke-width:2px;
    class FE,API fe;
    class BE,PROC,DB,MET,LOG be;
    class DET,TRK,ALN,REC,STORE ai;
```

---

## 🧰 Tech Stack

<p align="center">
  <img src="https://skillicons.dev/icons?i=react,vite,tailwind,python,fastapi,opencv,sqlite,nodejs,windows&perline=9" alt="Tech stack icons"/>
</p>

| Layer | Technology |
|:------|:-----------|
| 🎨 **Frontend** | React 18 · Vite · Tailwind CSS |
| ⚙️ **Backend** | FastAPI · Uvicorn |
| 🤖 **AI Pipeline** | Python 3.11+ · ONNX Runtime · OpenCV · NumPy |
| 🗄️ **Database** | SQLite (`visitors.db`) |
| 🧬 **Models** | YOLOv8n-face (ONNX) · InsightFace `w600k_mbf` (ONNX) |
| 📦 **Packaging** | pip · `requirements.txt` |

---

## 📋 System Requirements

- 🪟 **Windows 11 (64-bit)**: development & evaluation were performed on this OS
- 🐍 **Python 3.11 or 3.12** (64-bit)
- 🟢 **Node.js ≥ 18** (for the React dev server)
- 💾 **8 GB** free RAM (peak ≈ 1.9 GB during benchmark)
- 🎞️ **`ffmpeg`** on `PATH` (required by `eval.py` for video concatenation)

---

## 🚀 Installation

```bash
# Clone the repository
git clone <repo-url>
cd Katomaran

# Python environment
python -m venv .venv
.venv\Scripts\activate          # Windows
pip install -r requirements.txt

# Download ONNX models (hash-checked)
python scripts/download_models.py
```

<details>
<summary><b>🎨 Frontend setup (React)</b></summary>

```bash
cd ui/frontend
npm install
```
</details>

---

## ▶️ Running the Full Stack

**1️⃣ Start the FastAPI backend**
```powershell
cd ui/backend
..\..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**2️⃣ Start the React dev server** (new terminal)
```bash
cd ui/frontend
npm run dev
```

**3️⃣ Open the app**

| Service | URL |
|:--------|:----|
| 🖥️ Web UI | http://127.0.0.1:5173 |
| 📚 API Docs (Swagger) | http://127.0.0.1:8000/docs |

The UI gives you a job submission form, live job list, log viewer and visitor statistics.

---

## 💻 CLI Usage (Standalone Pipeline)

```bash
python run.py \
    --source video_datasets/video_sample1.mp4 \
    --config config_final_candidate.json \
    --out output/video_sample1/
```

- `--source`: local video file **or** an `rtsp://` stream URL
- `--out`: directory for all artifacts (metrics, events, crops, SQLite DB)
- `metrics.json` is written on graceful termination (Ctrl+C or SIGTERM)

### 📊 Evaluation (Scorecard)

```bash
python eval.py \
    --source video_datasets/video_sample1.mp4 \
    --config config_final_candidate.json \
    --out evaluation/video_sample1/
```

`eval.py` runs `run.py` as a subprocess, measures wall-time, FPS, CPU usage and memory, and validates output consistency. Results are saved as `scorecard.json` and `scorecard.txt`.

---

## ⚙️ Configuration

<details>
<summary><b>Click to expand <code>config_final_candidate.json</code> keys</b></summary>

| Key | Meaning |
|:----|:--------|
| `detection_frame_skip` | Run detection on every N-th frame (1 = every frame) |
| `det_input_size` | Detector input size in pixels (multiple of 32) |
| `det_conf` | Minimum detector confidence |
| `min_face_px` | Minimum face size (short side) to keep |
| `track_max_age_s` | Seconds a track lives without a matching detection |
| `match_threshold` | Cosine similarity threshold for identity matching |
| `registration_min_quality` | Minimum crop quality (0–1) for new visitor registration |
| `exit_grace_s` | Grace period before emitting an exit event |
| `num_threads` | Recognizer/OpenCV thread count (final = 2) |
| `detector_intra_op_threads` | Detector ONNX Runtime intra-op threads (final = 4) |
| `models` | Relative paths to `yolov8n-face.onnx` and `w600k_mbf.onnx` |

</details>

---

## 📁 Output Directory Structure

```
<out>/
├─ 📄 events.jsonl      # one JSON object per entry/exit event
├─ 📄 events.log        # human-readable log of pipeline steps
├─ 🗄️ visitors.db       # SQLite DB with face embeddings & events
├─ 📈 metrics.json      # FPS, latency, CPU, etc.
└─ 📂 logs/
    ├─ entries/YYYY-MM-DD/<face_id>_entry_<video_time>.jpg
    └─ exits/YYYY-MM-DD/<face_id>_exit_<video_time>.jpg
```

---

## 🏆 Benchmark Results

Validated on `video_sample1.mp4` with the final configuration.

| Metric | 🐢 Baseline | 🚀 Final Candidate |
|:-------|:-----------:|:------------------:|
| **Pipeline time** | 35.6 s | **9.92 s** |
| **External wall time** | 38.4 s | **12.00 s** |
| **Average FPS** | 6.74 | **24.20** |
| **CPU time** | 365.4 s | **75.1 s** |
| **Peak RSS** | 1,811 MB | **1,863 MB** |
| **Visitors / Entry / Exit** | 6 / 6 / 6 | 6 / 6 / 6 |

<p align="center">
  <img src="https://img.shields.io/badge/3.6×_faster-FPS_6.74_→_24.20-10b981?style=for-the-badge" />
  <img src="https://img.shields.io/badge/CPU_time-−79%25-f59e0b?style=for-the-badge" />
</p>

📚 Full 23-video evaluation: see [`RESULTS.md`](RESULTS.md) (overall FPS ≈ 14.7, total pipeline ≈ 2,261 s) and [`FULL_DATASET_RESULTS.md`](FULL_DATASET_RESULTS.md) for per-video details.

---

## ⚠️ Known Limitations

Two videos (`video_06` and `video_10`) produced **zero events** despite successful decoding. Per [`ZERO_EVENT_INVESTIGATION.md`](ZERO_EVENT_INVESTIGATION.md), low-quality, side-facing or partially occluded faces often fail the registration quality gate before recognition. These are flagged as *FAIL* in the evaluator but **do not indicate a pipeline crash**.

---

## 🧪 Development & Testing

- ✅ **Unit tests:** run `pytest` after activating the virtual environment
- 🔁 **End-to-end:** start backend + frontend, submit a job in the UI, and confirm `metrics.json`, `events.jsonl` and `visitors.db` appear in the output folder
- 🛡️ **Error handling:** job states are stored in SQLite, see `ui/backend/app/main.py` and `ui/backend/services/job_service.py`

---

## 📜 Model Licences

| Model | Licence |
|:------|:--------|
| `w600k_mbf.onnx` | InsightFace pretrained, **non-commercial research only**. [License](https://github.com/deepinsight/insightface#license) |
| `yolov8n-face.onnx` | YOLOv8-face by derronqi (**GPL-3.0**), exported via [hpc203/yolov8-face-landmarks-opencv-dnn](https://github.com/hpc203/yolov8-face-landmarks-opencv-dnn) |

---

## 🤝 Contributing

1. 🍴 Fork the repository
2. 🌿 Create a feature branch: `git checkout -b feature/your-idea`
3. 🧹 (Optional) Install pre-commit hooks for linting and formatting
4. 📬 Open a Pull Request with a clear description and any required migrations

---

## 🙌 Attribution

<p align="center">
  This project is part of a hackathon run by<br/>
  <a href="https://katomaran.com"><img src="https://img.shields.io/badge/Katomaran-katomaran.com-a855f7?style=for-the-badge&logo=googlechrome&logoColor=white" /></a>
</p>

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&height=140&color=gradient&customColorList=12,14,18,24&section=footer" width="100%"/>
</p>
