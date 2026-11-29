# Stage 5.1 — Zero-Event Video Investigation

## Scope and method

This is a read-only diagnosis of the preserved full-dataset outputs for `video_06` and `video_10`. No source code, configuration, model weight, evaluator, or prior result directory was modified. The sampled images used for visual inspection are in [`zero_event_samples/`](./zero_event_samples/).

The affected dataset files are:

| Result ID | Source video | Geometry | Frames | FPS | Duration |
|---|---|---:|---:|---:|---:|
| video_06 | [`record_20250620_184605.mp4`](./video_datasets/record_20250620_184605.mp4) | 2688×1520 | 1502 | 25.033 | 60.0 s |
| video_10 | [`record_20250620_185008.mp4`](./video_datasets/record_20250620_185008.mp4) | 2688×1520 | 1502 | 25.033 | 60.0 s |

For comparison, `video_07` and `video_11` have the same geometry, frame count, frame rate, and duration, and both produced one visitor with an entry and exit.

## Findings at a glance

| Stage | video_06 | video_10 | Evidence |
|---|---:|---:|---|
| Frames read / processed | 1502 / 1502 | 1502 / 1502 | [`metrics.json`](./full_dataset_results/video_06/metrics.json), [`metrics.json`](./full_dataset_results/video_10/metrics.json) |
| Detector invocations scheduled | 751 | 751 | `detection_frame_skip=2`; primary calls are not persisted in output |
| Confirmed detector/track activity | Yes | Yes | `tracking start` lines in [`events.log`](./full_dataset_results/video_06/events.log) and [`events.log`](./full_dataset_results/video_10/events.log) |
| Track starts | 10 | 22 | counted from the preserved event logs |
| Tracks lost with `face_id=None` | 10 | 22 | counted from the preserved event logs |
| Embedding / recognition log entries | 0 | 0 | no `embedding track=` lines |
| Registered identities | 0 | 0 | `faces` table and scorecards |
| Entry events | 0 | 0 | `events.jsonl`, database, scorecards |
| Exit events | 0 | 0 | `events.jsonl`, database, scorecards |
| Valid event crops | 0 | 0 | no events means no event crops are requested |

The confirmed stopping point is between tracking and embedding extraction. Detection and tracking are active; no track is assigned a `face_id`, so the visit state machine is never called.

## 1. Video inspection

### video_06

The beginning, middle, and end samples show a mostly empty mall corridor. A small group is seated at the far-right edge of the image. The people are distant, side-on or partially occluded, and do not visibly traverse the main corridor or present a sustained frontal face to the camera.

The detector did nevertheless produce small face-like boxes, mainly around 33–36 pixels wide and approximately 38–47 pixels high. These boxes are only slightly above the configured `min_face_px` filter of 32 pixels. The event log shows repeated short tracks in this far-right region, but all are lost without an identity.

Sample evidence: [`video_06_begin.jpg`](./zero_event_samples/video_06_begin.jpg), [`video_06_middle.jpg`](./zero_event_samples/video_06_middle.jpg), and [`video_06_end.jpg`](./zero_event_samples/video_06_end.jpg).

### video_10

The beginning and middle samples again show the mostly empty corridor and seated people at the right edge. The end sample includes a person walking away from the camera near the upper/central corridor, plus distant people at the edge. The visible subjects are predominantly back-facing, side-facing, distant, or partially visible rather than clear frontal faces.

The event log includes larger detections, for example approximately 81×132, 92×118, 67×93, and 61×91 pixels, as well as small 32–42 pixel edge detections. Thus, the zero result is not explained by a complete absence of detector boxes. The larger tracks are consistent with people viewed from behind or with insufficiently usable landmarks; the smaller edge tracks are also low-information face crops.

Sample evidence: [`video_10_begin.jpg`](./zero_event_samples/video_10_begin.jpg), [`video_10_middle.jpg`](./zero_event_samples/video_10_middle.jpg), and [`video_10_end.jpg`](./zero_event_samples/video_10_end.jpg).

## 2. Preserved output inspection

### video_06 output

[`full_dataset_results/video_06/scorecard.json`](./full_dataset_results/video_06/scorecard.json) reports 0 events, 0 visitors, and 0 rows in the `faces` table. Its only output-check problem is `no events in events.jsonl`. [`events.jsonl`](./full_dataset_results/video_06/events.jsonl) is empty, and [`visitors.db`](./full_dataset_results/video_06/visitors.db) contains no face or event rows. The log contains track-start and track-lost records, but no embedding, registration, entry, or exit records.

### video_10 output

[`full_dataset_results/video_10/scorecard.json`](./full_dataset_results/video_10/scorecard.json) has the same structural result: 0 events, 0 visitors, and 0 face rows, with only `no events in events.jsonl` reported. [`events.jsonl`](./full_dataset_results/video_10/events.jsonl) is empty, [`visitors.db`](./full_dataset_results/video_10/visitors.db) has no face or event rows, and [`events.log`](./full_dataset_results/video_10/events.log) contains tracking only.

There are no diagnostic full-frame images or event crops in either result directory. This is expected: image writes occur only after an entry or exit event is generated, not for every detector observation.

## 3. Exact pipeline stop point

The relevant implementation is in [`vcount/pipeline.py`](./vcount/pipeline.py):

1. [`Pipeline.process`](./vcount/pipeline.py#L52) runs only on every configured detection interval, calls the detector, applies the minimum face-size filter, and updates the tracker.
2. New tracks are logged at [`pipeline.py:64`](./vcount/pipeline.py#L64); removed tracks are logged at [`pipeline.py:67`](./vcount/pipeline.py#L67). This explains the track evidence in both failed runs.
3. Each matched or new track enters [`Pipeline._recognise`](./vcount/pipeline.py#L85).
4. [`align_face`](./vcount/align.py#L30) creates the 112×112 aligned crop, then [`face_quality`](./vcount/align.py#L55) combines detector score, face size, sharpness, and frontalness using the minimum of those values.
5. At [`pipeline.py:88`](./vcount/pipeline.py#L88), quality below `registration_min_quality` returns immediately. The selected configuration sets this threshold to `0.5` in [`config_final_candidate.json`](./config_final_candidate.json).
6. ArcFace embedding is called only after that gate at [`pipeline.py:90`](./vcount/pipeline.py#L90). The preserved logs contain zero `embedding track=` lines for both videos, so no track passed far enough to log an embedding.
7. Registration occurs only at [`pipeline.py:94`](./vcount/pipeline.py#L94)–[`pipeline.py:101`](./vcount/pipeline.py#L101). Since no track has a `face_id`, the visit call at [`pipeline.py:74`](./vcount/pipeline.py#L74) is never reached for an identified face.
8. Entry/exit persistence at [`pipeline.py:77`](./vcount/pipeline.py#L77)–[`pipeline.py:82`](./vcount/pipeline.py#L82) therefore never runs.

The exact quality values are not persisted. Consequently, “all tracks failed the quality gate” is the strongest code-supported explanation, but the individual contributions of size, sharpness, frontalness, and detector score cannot be recovered from the preserved outputs.

## 4. Comparison with successful videos

`video_07` and `video_11` are useful controls because they have the same 2688×1520, 1502-frame, 60-second format.

| Result | Track / recognition behavior | Result |
|---|---|---|
| video_07 | One track eventually logs `embedding` with quality 0.51, then registration, entry, continued embeddings, and exit | 1 visitor, 2 events |
| video_11 | One track logs embeddings from quality 0.50 upward, then registration, entry, continued embeddings, and exit | 1 visitor, 2 events |
| video_06 | 10 tracks; no embedding or registration lines; all tracks lost with `face_id=None` | 0 visitors, 0 events |
| video_10 | 22 tracks; no embedding or registration lines; all tracks lost with `face_id=None` | 0 visitors, 0 events |

The successful logs demonstrate that a quality value at or above 0.5 is sufficient to enter ArcFace processing. For example, [`video_07/events.log`](./full_dataset_results/video_07/events.log) records quality 0.51 and registration, while [`video_11/events.log`](./full_dataset_results/video_11/events.log) records quality 0.50 and registration. Their sampled frames also show that a person must provide a usable detector landmark configuration, even when the apparent face is small.

The failed videos differ in subject presentation: video_06 is dominated by distant seated/edge subjects, while video_10 includes several back-facing or transient subjects. This explains why detections can exist without a quality-valid aligned face.

## 5. Evaluator behavior

The evaluator is [`eval.py`](./eval.py):

- [`check_output`](./eval.py#L213) reads `events.jsonl`.
- At [`eval.py:231`](./eval.py#L231), an empty event list unconditionally adds `no events in events.jsonl`.
- The scorecard marks the output check passed only when there are no problems at [`eval.py:348`](./eval.py#L348).
- The process exits with failure when the output check is not passed at [`eval.py:396`](./eval.py#L396).

Therefore, the evaluator does **not** distinguish a legitimate zero-visitor video from a broken pipeline. Under the current evaluator, every empty `events.jsonl` is classified as FAIL. The failure is structural/evaluator-defined, not evidence by itself of a runtime or storage failure.

## 6. Classification for each affected video

### video_06

1. People/faces present: **Yes**, but mostly distant, edge-positioned, seated, side-on or partially visible.
2. Raw detector count: **Not persisted**. Detector activity is confirmed by 10 track starts and small face boxes.
3. Recognition observations: **0** persisted embedding observations.
4. Registered visitors: **0**.
5. Entry/exit events: **0 / 0**.
6. Stop point: recognition quality gate before ArcFace embedding.
7. Likely cause: detected faces are too small and/or insufficiently frontal/sharp for the configured 0.5 quality floor.
8. Legitimacy: **Likely legitimate under the current face-quality policy**, not a decode, crash, tracking, or storage failure.
9. Corrective action: no implementation change is justified from this evidence alone. If the product requirement is to count these distant/seated people, that is a separate accuracy-policy decision requiring labeled validation; changing quality or detector thresholds would affect other videos.

### video_10

1. People/faces present: **Yes**, including a person walking away and other distant/partial subjects.
2. Raw detector count: **Not persisted**. Detector activity is confirmed by 22 track starts, including several larger boxes.
3. Recognition observations: **0** persisted embedding observations.
4. Registered visitors: **0**.
5. Entry/exit events: **0 / 0**.
6. Stop point: recognition quality gate before ArcFace embedding.
7. Likely cause: visible subjects are predominantly back-facing, side-facing, transient, or otherwise produce poor frontalness/landmark quality; small edge detections also remain marginal in size.
8. Legitimacy: **Likely legitimate under the current face-quality policy**, though the video contains people. It is not evidence of a pipeline crash or persistence failure.
9. Corrective action: if back-facing or partial bodies are intended to count, the recognition/quality policy would need a separately designed and validated change. No fix should be applied without labeled event expectations.

## Conclusion

Both zero-event runs decoded all frames and exercised detection and tracking. The preserved evidence shows a clean pipeline termination with no recognized identity: all tracks ended with `face_id=None`, no ArcFace embedding was logged, and consequently no visit or storage operation was invoked. The most likely cause is the configured face-quality gate rejecting every detected crop because of small size, poor frontalness, blur, or unreliable landmarks. Exact per-detection quality values are unavailable because the implementation returns before logging them.

The evaluator’s FAIL result is expected for empty events because [`eval.py`](./eval.py#L231) treats all empty event files as invalid; it does not establish that these two videos should contain visitor events. Based on the visual samples and the successful same-format controls, the zero-event results are more consistent with legitimate no-usable-face inputs than with an implementation failure.

### Evidence limitations

- Raw detection totals, quality-rejection totals, landmark values, and per-track quality components are not stored in the existing output artifacts.
- The report therefore distinguishes confirmed track/log/database facts from the quality-gate cause, which is a code-supported inference.
- No rerun or instrumentation was performed, so prior result directories remain unchanged.
