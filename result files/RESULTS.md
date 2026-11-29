# Results and Technical Validation

## A. Project overview

This project counts unique visitors in a video or live stream using face detection, tracking, face embeddings, gallery matching, and visit state. It is designed for CPU-only execution with ONNX Runtime and OpenCV. Local video files and URL-like live sources are supported; the documented live-stream use case is RTSP, as implemented by [vcount/source.py](./vcount/source.py).

```mermaid
flowchart LR
    A[MP4 or RTSP] --> B[Frame decode]
    B --> C[Detection frame skip]
    C --> D[YOLOv8n-face + landmarks]
    D --> E[Face-size filter]
    E --> F[IoU tracker]
    F --> G[112x112 alignment and quality gate]
    G --> H[ArcFace embedding]
    H --> I[Gallery match or registration]
    I --> J[Visit entry/exit state]
    J --> K[SQLite, JSONL, log, images]
```

## B. Optimization journey

| Stage | Change | Measured result and validation |
|---|---|---|
| Initial baseline | Original implementation on `video_sample1.mp4`. | 35.6 s pipeline, 6.74 FPS, 365.4 CPU-s, 1,811 MB peak RSS, 6 visitors, 6 entries, 6 exits. Evaluator PASS. |
| Detector session reuse | Load the detector ONNX Runtime session once and reuse it. | The first experiment also changed detector session/thread settings and regressed to 225.45 s / 1.06 FPS. Detector settings were then isolated so default detector SessionOptions were preserved; session reuse and exact event behavior were validated. |
| Gallery retention fix | Enforce the configured `max_per_id` while retaining the registration embedding and recent samples. | A 20-sample test with `max_per_id=8` retained exactly 8 embeddings per identity. This was a correctness and bounded-memory fix; no standalone speed claim is made. |
| Recognizer thread benchmark | Tested recognizer `num_threads` values 0, 1, 2, 4, and 8. | `num_threads=2` was selected from measured results; the validated reference was 16.00 s pipeline time and 15.00 FPS with exact event equality. |
| Asynchronous image writing | Added a bounded worker queue for crops and diagnostic frames. | `async_image_out/`: 12.28 s pipeline time, 19.54 FPS, 149.2 CPU-s, 1,843 MB peak RSS. All 21 image files were byte-identical to the synchronous reference and events matched exactly. |
| Reusable detector letterbox canvas | Reused the fixed-size detector workspace. | `detector_preprocess_out/`: 11.37 s, 21.11 FPS, 140.7 CPU-s, 1,854 MB peak RSS. Raw detections, event records, paths, image hashes, SQLite rows, and JSONL matched. |
| Detector thread benchmark | Tested detector intra-op threads 1, 2, 4, and 8 while recognizer threads stayed at 2. | Detector intra-op 4: 9.49 s, 25.30 FPS, 71.8 CPU-s, 1,856 MB peak RSS, exact raw detection and event equality. Eight threads gave only about 0.8% higher FPS with substantially more CPU. |
| Final combined candidate | Combined session reuse, gallery retention, recognizer 2, bounded image writing, canvas reuse, and detector intra-op 4. | `final_candidate_out/`: 9.92 s pipeline, 12.00 s external time, 24.20 FPS, 75.1 CPU-s, 1,863 MB peak RSS, 6 visitors, and 12 events. Evaluator PASS and exact representative event equality. |

The first detector-session experiment is retained as evidence that a session-reuse change must not silently alter the detector's original session configuration.

## C. Original versus optimized performance

This is a representative-video comparison using `video_sample1.mp4`, not the aggregate 23-video benchmark.

| Metric | Original baseline | Final optimized candidate |
|---|---:|---:|
| Pipeline time | 35.6 s | 9.92 s |
| External wall time | 38.4 s | 12.00 s |
| Average FPS | 6.74 | 24.20 |
| CPU time | 365.4 s | 75.1 s |
| Peak RAM | 1,811 MB | 1,863 MB |
| Visitors | 6 | 6 |
| Entry events | 6 | 6 |
| Exit events | 6 | 6 |

FPS improvement is `24.20 / 6.74 = 3.59x`, approximately 3.59x faster by FPS. Peak RAM increased by 52 MB in this comparison. The final candidate scorecard records 12 of 12 baseline events matching and evaluator PASS.

## D. Full dataset evaluation

All 23 MP4 files in [video_datasets/](./video_datasets/) were processed sequentially with [config_final_candidate.json](./config_final_candidate.json), one output directory per video under [full_dataset_results/](./full_dataset_results/).

| Metric | Verified result |
|---|---:|
| Total videos | 23 |
| Evaluator PASS | 21 |
| Zero-event evaluator FAIL | 2 |
| Total frames processed | 33,284 |
| Aggregate pipeline time | 2,261.16 s |
| Aggregate FPS | 14.72 |
| Total registered visitors | 50 |
| Entry events | 50 |
| Exit events | 50 |
| Maximum peak RAM | 1,861 MB |
| ArcFace observations | 1,298 |
| Runtime crashes | 0 |
| Video decoding failures | 0 |
| Image-writing errors | 0 |
| Storage consistency errors | 0 |

Aggregate FPS is `33,284 / 2,261.16 = 14.72 FPS`. It is lower than the representative 24.20 FPS because the aggregate includes the longer 2688x1520 recordings and different visual workloads. It must not be substituted for the representative benchmark. The complete per-video table is in [FULL_DATASET_RESULTS.md](./FULL_DATASET_RESULTS.md).

## Hardware and Benchmark Environment

The inspected benchmark machine and software environment are:

| Item | Verified value |
|---|---|
| CPU | GenuineIntel 13th Gen Intel(R) Core(TM) i7-13620H |
| Physical CPU cores | 10 |
| Logical CPU processors | 16 |
| Installed RAM | 16,858,472,448 bytes (approximately 15.70 GiB / 16.86 GB decimal) |
| Operating system | Microsoft Windows 11 Home Single Language, 64-bit, version 10.0.26200, build 26200 |
| Python | 3.11.15, 64-bit CPython |
| ONNX Runtime | 1.31.1 |
| OpenCV | 4.14.0 |
| Execution provider used by the application | `CPUExecutionProvider` |

The model loader explicitly selects `CPUExecutionProvider`; GPU acceleration was not used for the reported benchmarks. The installed runtime reported additional provider availability, but those providers were not selected. The evaluator's 16 logical-processor measurement agrees with the direct system inspection.

## E. Zero-event investigation

The two evaluator failures are `video_06` (`record_20250620_184605.mp4`) and `video_10` (`record_20250620_185008.mp4`). Both were fully decoded and all 1,502 frames were processed. Detector and tracker activity occurred, and tracks were created, but no identity was registered and no entry or exit event was generated.

The preserved logs show 10 track starts and 10 track losses for `video_06`, and 22 track starts and 22 track losses for `video_10`; all losses have `face_id=None`. Both have zero `embedding track=` lines, zero registered faces, zero database events, and empty `events.jsonl`.

The investigation indicates that detected crops likely failed the quality gate before ArcFace recognition. The gate combines detector score, face size, sharpness, and frontalness and uses the configured minimum quality of 0.5. Per-detection quality values were not persisted, so this is a code-supported hypothesis, not a definitive ground-truth explanation.

The evaluator reports an empty event file as FAIL. This is not evidence of a runtime crash, decode failure, image-writing error, or storage inconsistency. The actual ground-truth visitor count for these two videos has not been independently verified. See [ZERO_EVENT_INVESTIGATION.md](./ZERO_EVENT_INVESTIGATION.md).

## F. Event consistency and output validation

The optimization stages and final candidate validation included:

- Exact event-record comparison against the original baseline on the representative video.
- SQLite event rows matched JSONL event records.
- Persisted events had corresponding event-log lines.
- Entry and exit crop paths matched records and decoded successfully.
- Diagnostic full-frame PNGs and crop outputs were validated.
- Asynchronous image output was byte-identical to the synchronous reference where hashes were compared.
- Detector raw outputs, post-filter observations, paths, and image hashes matched in preprocessing validation.
- The final representative run passed the evaluator; 21 of 23 full-dataset runs passed.
- The bounded image worker was drained before shutdown, with no image-writing errors.

Illustrative schema example, not necessarily copied from the final dataset:

```json
{"face_id":7,"event":"entry","video_time_s":12.48,"bbox":[412,188,498,290],"crop":"logs/entries/2026-12-01/7_entry_12.48.jpg"}
```

## G. Final configuration

[config_final_candidate.json](./config_final_candidate.json) contains:

```json
{
  "num_threads": 2,
  "detector_intra_op_threads": 4,
  "detection_frame_skip": 2,
  "det_input_size": 640,
  "det_conf": 0.5,
  "min_face_px": 32,
  "track_max_age_s": 1.0,
  "exit_grace_s": 2.0,
  "registration_min_quality": 0.5,
  "match_threshold": 0.4,
  "models": {
    "detector": "models/yolov8n-face.onnx",
    "recognizer": "models/w600k_mbf.onnx"
  }
}
```

The detector uses `CPUExecutionProvider`, detector intra-op threads 4, default detector inter-op behavior, and 640x640 input. The recognizer uses `num_threads=2`. Detection runs every second frame; face confidence is 0.5, minimum face size is 32 pixels, track age is 1.0 seconds, exit grace is 2.0 seconds, registration quality is 0.5, and gallery match threshold is 0.4. The image queue capacity is 8 in [vcount/store.py](./vcount/store.py), not in the JSON file.

## H. Known limitations

- CPU-only execution has performance and memory constraints.
- Face quality, size, sharpness, landmarks, and viewing angle affect identity registration.
- Distant, side-facing, back-facing, or partially occluded faces may be detected but rejected before ArcFace recognition.
- The evaluator treats empty event files as failures even when no usable face passes the quality gate.
- Ground-truth identity/count accuracy has not been independently established for every video.
- The scorecard validates structural consistency and completeness; it does not provide labeled identity accuracy.
- Results can vary with CPU load, thermal state, storage, and video-decoding conditions even on the same hardware.

## Submission readiness and reproducibility

The project contains [README.md](./README.md), [requirements.txt](./requirements.txt), [config_final_candidate.json](./config_final_candidate.json), [run.py](./run.py), [eval.py](./eval.py), [vcount/](./vcount/), [scripts/](./scripts/), and [tests/](./tests/). Model download and SHA-256 verification are in [scripts/download_models.py](./scripts/download_models.py).

Model files are under `models/` and ignored by the current `.gitignore`; they should be downloaded during setup rather than committed. Generated output directories, temporary profiling files, databases, logs, and sample images should not be committed unless the submission explicitly requests evidence artifacts. The current workspace Git metadata reports the project directory as untracked under the parent Git root; no commit, push, or remote-setting change was made. Before submission, stage only the intended source, documentation, configuration, scripts, and tests.
