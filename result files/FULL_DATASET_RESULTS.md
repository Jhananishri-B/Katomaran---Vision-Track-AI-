# Full Dataset Evaluation Results

## Configuration and command

All 23 videos were processed sequentially using [config_final_candidate.json](./config_final_candidate.json): detector intra-op threads 4, recognizer threads 2, detection frame skip 2, detector input 640x640, CPUExecutionProvider, and image queue capacity 8.

Command used for every video:

```powershell
python eval.py --source <video> --config config_final_candidate.json --out full_dataset_results/video_XX --baseline baseline.json
```

No source files, model weights, thresholds, or production configuration values were changed.

## Dataset inventory

All 23 MP4 files opened successfully through OpenCV and all metadata-described frames decoded successfully.

| # | Filename | Resolution | Frames | FPS | Duration |
|---:|---|---:|---:|---:|---:|
| 1 | record_20250620_183903.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 2 | record_20250620_184049.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 3 | record_20250620_184302.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 4 | record_20250620_184403.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 5 | record_20250620_184504.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 6 | record_20250620_184605.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 7 | record_20250620_184705.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 8 | record_20250620_184807.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 9 | record_20250620_184907.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 10 | record_20250620_185008.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 11 | record_20250620_185109.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 12 | record_20250620_185210.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 13 | record_20250620_190324.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 14 | record_20250620_190425.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 15 | record_20250620_190525.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 16 | record_20250620_190626.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 17 | record_20250620_190727.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 18 | record_20250620_190828.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 19 | record_20250620_190928.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 20 | record_20250620_191029.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 21 | record_20250620_191129.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 22 | record_20250620_191230.mp4 | 2688x1520 | 1502 | 25.033 | 60.00 s |
| 23 | video_sample1.mp4 | 3840x2160 | 240 | 29.970 | 8.01 s |

## Per-video performance and events

Each output directory is under [full_dataset_results/](./full_dataset_results/) and contains its scorecard, metrics, database, JSONL, event log, crops, and diagnostic images.

| # | Input | Output | Pipeline s | External s | FPS | CPU s | Cores | Peak MB | Visitors | Entry | Exit | Result |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 1 | record_20250620_183903.mp4 | [video_01](./full_dataset_results/video_01/) | 115.96 | 117.77 | 12.95 | 530.0 | 4.50 | 943 | 6 | 6 | 6 | PASS |
| 2 | record_20250620_184049.mp4 | [video_02](./full_dataset_results/video_02/) | 126.02 | 127.52 | 11.92 | 534.4 | 4.19 | 935 | 2 | 2 | 2 | PASS |
| 3 | record_20250620_184302.mp4 | [video_03](./full_dataset_results/video_03/) | 103.24 | 104.62 | 14.55 | 461.5 | 4.41 | 926 | 1 | 1 | 1 | PASS |
| 4 | record_20250620_184403.mp4 | [video_04](./full_dataset_results/video_04/) | 91.46 | 92.98 | 16.42 | 415.5 | 4.47 | 935 | 2 | 2 | 2 | PASS |
| 5 | record_20250620_184504.mp4 | [video_05](./full_dataset_results/video_05/) | 99.35 | 100.80 | 15.12 | 445.9 | 4.42 | 938 | 1 | 1 | 1 | PASS |
| 6 | record_20250620_184605.mp4 | [video_06](./full_dataset_results/video_06/) | 109.07 | 110.47 | 13.77 | 471.9 | 4.27 | 930 | 0 | 0 | 0 | FAIL* |
| 7 | record_20250620_184705.mp4 | [video_07](./full_dataset_results/video_07/) | 101.44 | 103.23 | 14.81 | 447.0 | 4.33 | 933 | 1 | 1 | 1 | PASS |
| 8 | record_20250620_184807.mp4 | [video_08](./full_dataset_results/video_08/) | 83.06 | 84.59 | 18.08 | 414.7 | 4.90 | 937 | 9 | 9 | 9 | PASS |
| 9 | record_20250620_184907.mp4 | [video_09](./full_dataset_results/video_09/) | 92.99 | 94.45 | 16.15 | 414.2 | 4.39 | 935 | 1 | 1 | 1 | PASS |
| 10 | record_20250620_185008.mp4 | [video_10](./full_dataset_results/video_10/) | 103.81 | 105.04 | 14.47 | 454.8 | 4.33 | 931 | 0 | 0 | 0 | FAIL* |
| 11 | record_20250620_185109.mp4 | [video_11](./full_dataset_results/video_11/) | 101.89 | 103.34 | 14.74 | 455.8 | 4.41 | 945 | 1 | 1 | 1 | PASS |
| 12 | record_20250620_185210.mp4 | [video_12](./full_dataset_results/video_12/) | 83.90 | 85.90 | 17.90 | 424.7 | 4.94 | 934 | 3 | 3 | 3 | PASS |
| 13 | record_20250620_190324.mp4 | [video_13](./full_dataset_results/video_13/) | 91.81 | 93.15 | 16.36 | 418.9 | 4.50 | 938 | 3 | 3 | 3 | PASS |
| 14 | record_20250620_190425.mp4 | [video_14](./full_dataset_results/video_14/) | 99.62 | 100.99 | 15.08 | 452.0 | 4.48 | 944 | 2 | 2 | 2 | PASS |
| 15 | record_20250620_190525.mp4 | [video_15](./full_dataset_results/video_15/) | 107.21 | 110.03 | 14.01 | 474.4 | 4.31 | 937 | 1 | 1 | 1 | PASS |
| 16 | record_20250620_190626.mp4 | [video_16](./full_dataset_results/video_16/) | 107.04 | 108.35 | 14.03 | 469.5 | 4.33 | 936 | 1 | 1 | 1 | PASS |
| 17 | record_20250620_190727.mp4 | [video_17](./full_dataset_results/video_17/) | 109.64 | 111.40 | 13.70 | 480.8 | 4.32 | 937 | 2 | 2 | 2 | PASS |
| 18 | record_20250620_190828.mp4 | [video_18](./full_dataset_results/video_18/) | 106.21 | 107.58 | 14.14 | 475.7 | 4.42 | 944 | 2 | 2 | 2 | PASS |
| 19 | record_20250620_190928.mp4 | [video_19](./full_dataset_results/video_19/) | 106.29 | 107.65 | 14.13 | 464.4 | 4.31 | 935 | 1 | 1 | 1 | PASS |
| 20 | record_20250620_191029.mp4 | [video_20](./full_dataset_results/video_20/) | 108.61 | 110.17 | 13.83 | 475.2 | 4.31 | 932 | 1 | 1 | 1 | PASS |
| 21 | record_20250620_191129.mp4 | [video_21](./full_dataset_results/video_21/) | 104.88 | 106.94 | 14.32 | 466.8 | 4.36 | 935 | 2 | 2 | 2 | PASS |
| 22 | record_20250620_191230.mp4 | [video_22](./full_dataset_results/video_22/) | 97.88 | 99.64 | 15.35 | 447.7 | 4.49 | 929 | 2 | 2 | 2 | PASS |
| 23 | video_sample1.mp4 | [video_23](./full_dataset_results/video_23/) | 9.78 | 11.59 | 24.55 | 73.8 | 6.37 | 1861 | 6 | 6 | 6 | PASS |

`*` `video_06` and `video_10` completed all frames without a process or decode error, but `eval.py` marks empty `events.jsonl` as FAIL. Both produced zero visitors and zero events.

## Aggregate results

| Metric | Result |
|---|---:|
| Videos evaluated | 23 |
| Successful evaluations | 21 |
| Failed evaluations | 2 |
| Frames processed | 33,284 |
| Pipeline processing time | 2,261.16 s |
| Aggregate processing FPS | 14.72 FPS |
| Registered visitors across runs | 50 |
| Entry events | 50 |
| Exit events | 50 |
| Total events | 100 |
| Average peak RSS | 976.09 MB |
| Maximum peak RSS | 1,861 MB |
| ArcFace observations from logs | 1,298 |

Aggregate FPS is `33,284 processed frames / 2,261.16 pipeline seconds = 14.72 FPS`.

## Detection and recognition counters

The existing evaluator and runtime output do not persist raw detector counts, detector invocation counters, or post-filter detections.

- Scheduled primary detector calls are exactly 751 for each 1,502-frame recording and 120 for `video_sample1.mp4`, totaling 16,642.
- Actual detector calls may be higher when mirrored fallback runs after an empty primary detection.
- Raw detection totals, bounding boxes, confidence scores, landmarks, and detector ordering were not recoverable from saved outputs without rerunning the full dataset with instrumentation.
- Successful recognition/ArcFace observations were counted from existing `embedding track=` event-log records: 1,298 total.

No instrumentation was added to the production implementation.

## Storage and artifact validation

All successful runs had matching SQLite and JSONL event counts, balanced entry/exit events, complete event-log coverage, valid image files, and no reported image-writing errors. The completed process exit also confirms the bounded image writer was allowed to drain through [`Store.close()`](./vcount/store.py).

The two zero-event output directories were preserved with their scorecards and logs.

## Final summary

- Fastest by pipeline FPS: `video_sample1.mp4`, 24.55 FPS, [video_23](./full_dataset_results/video_23/).
- Slowest by pipeline FPS: `record_20250620_184049.mp4`, 11.92 FPS, [video_02](./full_dataset_results/video_02/).
- Longest pipeline time: `record_20250620_184049.mp4`, 126.02 seconds.
- Highest peak RSS: `video_sample1.mp4`, 1,861 MB.
- No input decode failures or runtime crashes occurred.
- 21 runs passed structural evaluation; 2 were zero-event evaluator failures requiring dataset-level review.

All per-video artifacts are preserved under [full_dataset_results](./full_dataset_results/).
