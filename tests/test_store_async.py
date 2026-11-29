import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch

import cv2
import numpy as np

from vcount.store import Store
from vcount.visits import Event


def event(face_id=1):
    return Event(face_id, "entry", 1.25, np.array([1, 2, 20, 24]), np.full((8, 9, 3), 80, np.uint8))


class AsyncImageWriterTests(unittest.TestCase):
    def test_queue_saturation_writes_every_task_once(self):
        with tempfile.TemporaryDirectory() as directory:
            calls = []
            original = cv2.imwrite

            def slow_write(path, image, params):
                time.sleep(0.01)
                calls.append(Path(path).name)
                return original(path, image, params)

            with patch("vcount.store.cv2.imwrite", side_effect=slow_write):
                store = Store(directory, image_queue_size=2)
                for face_id in range(1, 8):
                    store.save_frame(np.zeros((12, 13, 3), np.uint8), event(face_id))
                store.close()

            self.assertEqual(len(calls), 7)
            self.assertFalse(store._image_worker.is_alive())

    def test_worker_error_is_propagated_and_worker_stops(self):
        with tempfile.TemporaryDirectory() as directory:
            with patch("vcount.store.cv2.imwrite", return_value=False):
                store = Store(directory)
                store.save_frame(np.zeros((4, 4, 3), np.uint8), event())
                with self.assertRaises(RuntimeError):
                    store.close()
            self.assertFalse(store._image_worker.is_alive())

    def test_close_waits_for_pending_tasks_and_images_are_valid(self):
        with tempfile.TemporaryDirectory() as directory:
            store = Store(directory, image_queue_size=1)
            store.add_event(event())
            store.save_frame(np.full((17, 19, 3), 120, np.uint8), event())
            store.close()

            crop = next(Path(directory).glob("logs/entries/*/*.jpg"))
            frame = next(Path(directory).glob("logs/frames/*/*.png"))
            crop_image = cv2.imread(str(crop))
            frame_image = cv2.imread(str(frame))
            self.assertIsNotNone(crop_image)
            self.assertIsNotNone(frame_image)
            self.assertEqual(tuple(crop_image.shape[:2]), (8, 9))
            self.assertEqual(tuple(frame_image.shape[:2]), (17, 19))
            self.assertFalse(store._image_worker.is_alive())


if __name__ == "__main__":
    unittest.main()
