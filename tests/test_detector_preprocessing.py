import unittest
from types import SimpleNamespace

import cv2
import numpy as np

from vcount.detector import Detector


class CapturingSession:
    def __init__(self, outputs=None):
        self.blobs = []
        self.outputs = [] if outputs is None else outputs

    def get_inputs(self):
        return [SimpleNamespace(name="images")]

    def run(self, _, feed):
        self.blobs.append(feed["images"].copy())
        return self.outputs


class DetectorPreprocessingTests(unittest.TestCase):
    def test_reused_canvas_matches_reference_tensor_and_does_not_mutate_frame(self):
        session = CapturingSession()
        detector = Detector("unused.onnx", 32, 0.5, session=session)
        frame = np.arange(2 * 4 * 3, dtype=np.uint8).reshape(2, 4, 3)
        original = frame.copy()

        detector.detect(frame)
        first_canvas_id = id(detector._canvas)
        detector.detect(frame)

        resized = cv2.resize(frame, (32, 16), interpolation=cv2.INTER_AREA)
        reference_canvas = np.full((32, 32, 3), 114, np.uint8)
        reference_canvas[:16, :32] = resized
        reference_blob = cv2.dnn.blobFromImage(reference_canvas, 1 / 255.0, swapRB=True)

        self.assertEqual(session.blobs[0].shape, (1, 3, 32, 32))
        self.assertEqual(session.blobs[0].dtype, np.float32)
        np.testing.assert_array_equal(session.blobs[0], reference_blob)
        np.testing.assert_array_equal(session.blobs[1], reference_blob)
        self.assertEqual(id(detector._canvas), first_canvas_id)
        self.assertTrue(np.all(detector._canvas[16:] == 114))
        np.testing.assert_array_equal(frame, original)

    def test_coordinate_scaling_and_clipping_are_preserved(self):
        output = np.full((1, 80, 4, 4), -10, np.float32)
        output[0, 64, 1, 1] = 10
        for side in range(4):
            output[0, side * 16 + 1, 1, 1] = 10
        detector = Detector("unused.onnx", 32, 0.5, session=CapturingSession([output]))

        detections = detector.detect(np.zeros((16, 32, 3), np.uint8))

        self.assertEqual(len(detections), 1)
        np.testing.assert_allclose(detections[0].bbox, [4, 4, 20, 16], atol=1e-5)


if __name__ == "__main__":
    unittest.main()
