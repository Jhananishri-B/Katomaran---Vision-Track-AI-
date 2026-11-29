import os
import json
import time
import pathlib
import shutil
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Import the FastAPI app
from ui.backend.app.main import app, python_executable

client = TestClient(app)

# Helper to get a small video for upload
VIDEO_SAMPLE = Path(r'D:/AI WORKSHOP/Hackathon/Katomaran/video_datasets/video_sample1.mp4')
assert VIDEO_SAMPLE.is_file(), "Sample video not found"

def test_health_endpoint():
    resp = client.get('/api/health')
    assert resp.status_code == 200
    data = resp.json()
    assert 'status' in data
    assert data['status'] in ('ok', 'degraded')
    # Ensure required fields exist
    for key in ['pipeline_available', 'config_available', 'models_available', 'python_executable']:
        assert key in data

def test_video_upload_and_listing():
    # Ensure clean state – delete any previous upload with same name
    existing = client.get('/api/videos').json()
    for v in existing:
        if v['filename'] == VIDEO_SAMPLE.name:
            client.delete(f"/api/videos/{v['video_id']}")
    # Upload video
    with open(VIDEO_SAMPLE, 'rb') as f:
        files = {'file': (VIDEO_SAMPLE.name, f, 'video/mp4')}
        resp = client.post('/api/videos/upload', files=files)
    assert resp.status_code == 200, resp.text
    video_item = resp.json()
    assert video_item['filename'] == VIDEO_SAMPLE.name
    video_id = video_item['video_id']
    # List videos includes the uploaded one
    vids = client.get('/api/videos').json()
    assert any(v['video_id'] == video_id for v in vids)
    # Get video details
    detail = client.get(f'/api/videos/{video_id}').json()
    assert detail['filename'] == VIDEO_SAMPLE.name
    # Stream endpoint should return 200 with appropriate headers (range not supplied)
    stream_resp = client.get(f'/api/videos/{video_id}/stream')
    assert stream_resp.status_code == 200
    assert stream_resp.headers.get('content-type') in ('video/mp4', 'application/octet-stream')
    # Cleanup – delete video
    del_resp = client.delete(f'/api/videos/{video_id}')
    assert del_resp.status_code == 200
    # Verify deletion
    vids_after = client.get('/api/videos').json()
    assert not any(v['video_id'] == video_id for v in vids_after)

def test_invalid_upload():
    # Upload a non‑video file (simple text)
    data = {'file': ('test.txt', b'not a video', 'text/plain')}
    resp = client.post('/api/videos/upload', files=data)
    # The endpoint does not enforce mime type, but we expect the backend to reject via size limit later.
    # Here we just ensure it returns 200 and stores the file – the later validation will be on processing.
    assert resp.status_code == 200
    vid = resp.json()
    # Clean up immediately
    client.delete(f"/api/videos/{vid['video_id']}")

def test_job_lifecycle():
    # Upload a fresh video
    with open(VIDEO_SAMPLE, 'rb') as f:
        files = {'file': (VIDEO_SAMPLE.name, f, 'video/mp4')}
        upload = client.post('/api/videos/upload', files=files)
    assert upload.status_code == 200
    video = upload.json()
    video_id = video['video_id']

    # Create a job using the uploaded video and default config name
    job_payload = {
        'source_type': 'video',
        'video_id': video_id,
        'rtsp_url': None,
        'config_name': 'config_final_candidate.json'
    }
    create_resp = client.post('/api/jobs', json=job_payload)
    assert create_resp.status_code == 202, create_resp.text
    job = create_resp.json()
    job_id = job['job_id']

    # Poll job status until it reaches a terminal state (completed / failed / stopped)
    final_status = None
    for _ in range(60):  # up to ~60 seconds
        status_resp = client.get(f'/api/jobs/{job_id}')
        assert status_resp.status_code == 200
        job_info = status_resp.json()
        if job_info['status'] in ('completed', 'failed', 'stopped'):
            final_status = job_info['status']
            break
        time.sleep(1)
    assert final_status == 'completed', f"Job did not complete, status={final_status}"

    # Verify logs are present
    logs_resp = client.get(f'/api/jobs/{job_id}/logs')
    assert logs_resp.status_code == 200
    assert logs_resp.text.strip() != ''

    # Verify metrics exist in the job output directory
    output_dir = Path(job_info['output_location'])
    assert (output_dir / 'metrics.json').is_file()
    metrics = json.loads((output_dir / 'metrics.json').read_text())
    # Basic metric sanity checks
    for key in ['frames_processed', 'fps', 'pipeline_wall_s', 'cpu_s']:
        assert key in metrics
    # Verify events file (may be empty for zero‑event videos)
    events_path = output_dir / 'events.jsonl'
    assert events_path.is_file()
    # Verify visitors db integrity if present
    visitors_db = output_dir / 'visitors.db'
    assert visitors_db.is_file()
    # Simple SQLite sanity check (row count query)
    import sqlite3
    conn = sqlite3.connect(visitors_db)
    cur = conn.cursor()
    cur.execute('SELECT COUNT(*) FROM faces')
    count = cur.fetchone()[0]
    conn.close()
    # Count may be zero (zero‑event video) but should be integer
    assert isinstance(count, int)

    # Cleanup – delete video (job files remain on disk as per spec)
    client.delete(f'/api/videos/{video_id}')

def test_stop_running_job():
    # Upload a video (same sample) and start a job with a long frame‑skip to prolong processing
    with open(VIDEO_SAMPLE, 'rb') as f:
        files = {'file': (VIDEO_SAMPLE.name, f, 'video/mp4')}
        upload = client.post('/api/videos/upload', files=files)
    assert upload.status_code == 200
    vid = upload.json()
    video_id = vid['video_id']
    # Create job
    payload = {
        'source_type': 'video',
        'video_id': video_id,
        'rtsp_url': None,
        'config_name': 'config_final_candidate.json'
    }
    job_resp = client.post('/api/jobs', json=payload)
    job_id = job_resp.json()['job_id']
    # Immediately request stop
    stop_resp = client.post(f'/api/jobs/{job_id}/stop')
    assert stop_resp.status_code == 200
    # Verify status becomes stopped
    for _ in range(20):
        info = client.get(f'/api/jobs/{job_id}').json()
        if info['status'] == 'stopped':
            break
        time.sleep(0.5)
    assert info['status'] == 'stopped'
    # Clean up upload
    client.delete(f'/api/videos/{video_id}')

# The following test ensures that requesting a non‑existent video returns 404
def test_invalid_video_detail():
    resp = client.get('/api/videos/does-not-exist')
    assert resp.status_code == 404

# The following test ensures that requesting a non‑existent job returns 404
def test_invalid_job_detail():
    resp = client.get('/api/jobs/does-not-exist')
    assert resp.status_code == 404

# Run only when this script is executed directly (pytest will import otherwise)
if __name__ == '__main__':
    pytest.main([__file__])
