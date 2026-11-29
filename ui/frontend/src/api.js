import axios from 'axios'

export const API_BASE = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'
const api = axios.create({ baseURL: API_BASE, timeout: 20000 })

export function errorMessage(err, fallback = 'Request failed') {
  return err?.response?.data?.detail || err?.message || fallback
}

export async function getHealth() { return (await api.get('/api/health')).data }
export async function getConfig() { return (await api.get('/api/config')).data }
export async function getVideos() { return (await api.get('/api/videos')).data }
export async function getVideo(id) { return (await api.get(`/api/videos/${encodeURIComponent(id)}`)).data }
export async function getJobs() { return (await api.get('/api/jobs')).data }
export async function getJob(id) { return (await api.get(`/api/jobs/${encodeURIComponent(id)}`)).data }
export async function getReferenceRuns() { return (await api.get('/api/reference-runs')).data }
export async function getEvaluationSummary() { return (await api.get('/api/evaluation/summary')).data }
export async function getEvaluationVideos() { return (await api.get('/api/evaluation/videos')).data }
export async function getJobMetrics(id) { return (await api.get(`/api/jobs/${encodeURIComponent(id)}/metrics`)).data }
export async function getJobEvents(id, params = {}) { return (await api.get(`/api/jobs/${encodeURIComponent(id)}/events`, { params })).data }
export async function getJobVisitors(id) { return (await api.get(`/api/jobs/${encodeURIComponent(id)}/visitors`)).data }
export async function getJobLogs(id, tail = 500) { return (await api.get(`/api/jobs/${encodeURIComponent(id)}/logs`, { params: { tail } })).data }
export async function getJobSummary(id) { return (await api.get(`/api/jobs/${encodeURIComponent(id)}/summary`)).data }
export async function createJob(body) { return (await api.post('/api/jobs', body)).data }
export async function stopJob(id) { return (await api.post(`/api/jobs/${encodeURIComponent(id)}/stop`)).data }
export async function deleteVideo(id) { return (await api.delete(`/api/videos/${encodeURIComponent(id)}`)).data }
export async function validateRtsp(rtsp_url) { return (await api.post('/api/rtsp/validate', { rtsp_url })).data }

export async function uploadVideo(file, onUploadProgress) {
  const form = new FormData()
  form.append('file', file)
  return (await api.post('/api/videos/upload', form, {
    onUploadProgress,
    timeout: 0,
  })).data
}

export function videoStreamUrl(videoId) {
  return `${API_BASE}/api/videos/${encodeURIComponent(videoId)}/stream`
}

export function videoFrameUrl(videoId, t = 0, maxWidth = 1280) {
  return `${API_BASE}/api/videos/${encodeURIComponent(videoId)}/frame?t=${encodeURIComponent(Number(t).toFixed(2))}&max_width=${maxWidth}`
}

export function cropUrl(jobId, crop) {
  const safePath = String(crop).split('/').map(encodeURIComponent).join('/')
  return `${API_BASE}/api/jobs/${encodeURIComponent(jobId)}/crops/${safePath}`
}

export function exportEventsCsvUrl(jobId) {
  return `${API_BASE}/api/jobs/${encodeURIComponent(jobId)}/events.csv`
}

export function exportEventsJsonUrl(jobId) {
  return `${API_BASE}/api/jobs/${encodeURIComponent(jobId)}/events.json`
}

export function exportReportUrl(jobId) {
  return `${API_BASE}/api/jobs/${encodeURIComponent(jobId)}/report`
}

export default api
