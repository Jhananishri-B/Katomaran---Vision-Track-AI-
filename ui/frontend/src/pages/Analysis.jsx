import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  FolderOpen,
  Gauge,
  HardDriveUpload,
  Play,
  RefreshCw,
  ShieldCheck,
  Square,
  Users,
  Video,
} from 'lucide-react'
import * as api from '../api'
import VideoOverlay from '../components/VideoOverlay'
import { ConfirmModal } from '../components/ConfirmModal'
import { useToast } from '../components/Toast'
import {
  Empty,
  ErrorBox,
  PageIntro,
  formatDate,
  formatSeconds,
  statusClass,
} from '../components/UI'

export default function Analysis({ jobs, jobsError, refreshJobs }) {
  const [searchParams] = useSearchParams()
  const { notify } = useToast()
  const fileInputRef = useRef(null)

  const [videos, setVideos] = useState([])
  const [sourceType, setSourceType] = useState('video')
  const [videoId, setVideoId] = useState('')
  const [rtsp, setRtsp] = useState('')
  const [configName, setConfigName] = useState('config_final_candidate.json')
  const [selectedJobId, setSelectedJobId] = useState('')
  const [logs, setLogs] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [stopConfirmOpen, setStopConfirmOpen] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [nowMs, setNowMs] = useState(Date.now())
  const [overlayJob, setOverlayJob] = useState(null)

  const loadVideos = () =>
    api
      .getVideos()
      .then((data) => {
        setVideos(data)
        return data
      })
      .catch((e) => { setError(api.errorMessage(e, 'Failed to load videos')); return [] })

  useEffect(() => {
    api
      .getVideos()
      .then((data) => {
        setVideos(data)
        const paramVideo = searchParams.get('video')
        if (paramVideo && data.some((v) => v.id === paramVideo)) {
          setSourceType('video')
          setVideoId(paramVideo)
        } else if (data[0]) {
          setVideoId((prev) => prev || data[0].id)
        }
      })
      .catch((e) => setError(api.errorMessage(e, 'Failed to load videos')))
  }, [searchParams])

  useEffect(() => {
    const paramRtsp = searchParams.get('rtsp')
    if (paramRtsp) {
      setSourceType('rtsp')
      setRtsp(paramRtsp)
    }
  }, [searchParams])

  // Auto-select active or most recent job if none selected yet.
  useEffect(() => {
    if (selectedJobId || !jobs.length) return
    const active = jobs.find((j) => j.status === 'Running' || j.status === 'Queued')
    setSelectedJobId((active || jobs[0]).id)
  }, [jobs, selectedJobId])

  const activeJob = jobs.find((j) => j.id === selectedJobId) || null
  const isActiveState = activeJob && ['Running', 'Queued'].includes(activeJob.status)
  const anyJobRunning = jobs.some((j) => ['Running', 'Queued'].includes(j.status))

  useEffect(() => {
    if (!selectedJobId) return
    let mounted = true
    const fetchLogs = () => {
      api
        .getJobLogs(selectedJobId, 500)
        .then((text) => mounted && setLogs(text))
        .catch(() => {})
    }
    fetchLogs()
    if (!isActiveState) return () => { mounted = false }
    const timer = setInterval(fetchLogs, 1200)
    return () => {
      mounted = false
      clearInterval(timer)
    }
  }, [selectedJobId, isActiveState])

  useEffect(() => {
    if (!isActiveState) return
    const timer = setInterval(() => setNowMs(Date.now()), 500)
    return () => clearInterval(timer)
  }, [isActiveState])

  const liveElapsed = (() => {
    if (!activeJob) return null
    if (activeJob.status === 'Running' && activeJob.started_at) {
      const startMs = Date.parse(activeJob.started_at)
      if (!Number.isNaN(startMs)) {
        return Math.max(0, (nowMs - startMs) / 1000)
      }
    }
    return activeJob.elapsed_seconds
  })()

  const handleStart = async () => {
    setError('')
    setSubmitting(true)
    try {
      const payload =
        sourceType === 'video'
          ? { source_type: 'video', video_id: videoId, config_name: configName }
          : { source_type: 'rtsp', rtsp_url: rtsp.trim(), config_name: configName }
      const job = await api.createJob(payload)
      setSelectedJobId(job.id)
      setLogs('Job queued — launching run.py subprocess…')
      notify(`Started job ${job.id} for ${job.source_name}`, { title: 'Analysis queued', tone: 'success' })
      refreshJobs?.()
    } catch (e) {
      const msg = api.errorMessage(e, 'Could not start analysis job')
      setError(msg)
      notify(msg, { title: 'Launch failed', tone: 'error' })
    } finally {
      setSubmitting(false)
    }
  }

  // Upload a file chosen from the OS file picker, then start analysis immediately
  const handleFilePicked = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    setUploading(true)
    setUploadProgress(0)
    try {
      notify(`Uploading ${file.name}…`, { title: 'Upload started', tone: 'info' })
      const uploaded = await api.uploadVideo(file, (evt) => {
        if (evt.total) setUploadProgress(Math.round((evt.loaded / evt.total) * 100))
      })
      // Refresh video list and select the newly uploaded video
      const freshVideos = await api.getVideos()
      setVideos(freshVideos)
      setVideoId(uploaded.id)
      setSourceType('video')
      notify(`${file.name} uploaded — starting analysis…`, { title: 'Upload complete', tone: 'success' })
      // Auto-start analysis
      setSubmitting(true)
      const job = await api.createJob({ source_type: 'video', video_id: uploaded.id, config_name: configName })
      setSelectedJobId(job.id)
      setLogs('Job queued — launching run.py subprocess…')
      notify(`Analysis started for ${file.name}`, { title: 'Analysis queued', tone: 'success' })
      refreshJobs?.()
    } catch (e) {
      const msg = api.errorMessage(e, 'Upload or launch failed')
      setError(msg)
      notify(msg, { title: 'Error', tone: 'error' })
    } finally {
      setUploading(false)
      setSubmitting(false)
      setUploadProgress(0)
      // Reset file input so the same file can be picked again
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleStopConfirm = async () => {
    if (!activeJob) return
    setStopping(true)
    try {
      await api.stopJob(activeJob.id)
      notify(`Stopped job ${activeJob.id}`, { title: 'Job terminated safely', tone: 'warning' })
      setStopConfirmOpen(false)
      refreshJobs?.()
      const updatedLogs = await api.getJobLogs(activeJob.id, 500).catch(() => '')
      setLogs(updatedLogs)
    } catch (e) {
      const msg = api.errorMessage(e, 'Failed to stop job')
      setError(msg)
      notify(msg, { title: 'Stop failed', tone: 'error' })
    } finally {
      setStopping(false)
    }
  }

  return (
    <>
      <PageIntro
        eyebrow="Run AI analysis"
        title="Execute CPU visitor-counting pipeline"
        description="Pick any video from your computer or choose from the library. The pipeline tracks each person with a unique ID and bounding box."
      />

      <ErrorBox error={error || jobsError} />

      {/* Hidden OS file picker — triggered by Browse button */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/avi,video/quicktime,video/x-matroska,video/x-m4v,video/webm,.mp4,.avi,.mov,.mkv,.m4v,.webm"
        className="hidden"
        onChange={handleFilePicked}
      />

      <div className="grid gap-6 xl:grid-cols-[.85fr_1.15fr]">
        <div className="panel p-6">

          {/* Browse from computer — primary CTA */}
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading || submitting || anyJobRunning}
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-cyan-400/40 bg-cyan-400/5 px-4 py-4 text-sm font-semibold text-cyan-300 transition hover:border-cyan-400/70 hover:bg-cyan-400/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <HardDriveUpload size={18} />
            {uploading
              ? `Uploading… ${uploadProgress}%`
              : 'Browse computer — pick a video file'}
          </button>
          {uploading && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-cyan-400 transition-all"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          )}

          <div className="mt-4 flex items-center gap-2">
            <div className="h-px flex-1 bg-slate-800" />
            <span className="text-xs text-slate-500">or choose from library</span>
            <div className="h-px flex-1 bg-slate-800" />
          </div>

          <div className="mt-3 flex gap-2 rounded-xl bg-slate-950/60 p-1">
            <button
              onClick={() => setSourceType('video')}
              className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition ${sourceType === 'video' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'}`}
            >
              Video library
            </button>
            <button
              onClick={() => setSourceType('rtsp')}
              className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition ${sourceType === 'rtsp' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'}`}
            >
              RTSP stream
            </button>
          </div>

          {sourceType === 'video' ? (
            <label className="mt-4 block text-sm font-medium text-slate-300">
              Select uploaded or dataset video
              <select
                value={videoId}
                onChange={(e) => setVideoId(e.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-sm text-slate-200 outline-none focus:border-cyan-400"
              >
                {videos.length === 0 && <option value="">No videos available</option>}
                {videos.some((v) => v.source_type === 'upload') && (
                  <optgroup label="Uploaded videos">
                    {videos
                      .filter((v) => v.source_type === 'upload')
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.filename}
                        </option>
                      ))}
                  </optgroup>
                )}
                {videos.some((v) => v.source_type === 'sample') && (
                  <optgroup label="Dataset samples (video_datasets/)">
                    {videos
                      .filter((v) => v.source_type === 'sample')
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.filename}
                        </option>
                      ))}
                  </optgroup>
                )}
              </select>
            </label>
          ) : (
            <label className="mt-4 block text-sm font-medium text-slate-300">
              RTSP stream URL
              <input
                value={rtsp}
                onChange={(e) => setRtsp(e.target.value)}
                placeholder="rtsp://user:password@camera-ip:554/stream"
                className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-sm text-slate-200 outline-none focus:border-cyan-400"
              />
            </label>
          )}

          <label className="mt-5 block text-sm font-medium text-slate-300">
            Pipeline configuration
            <select
              value={configName}
              onChange={(e) => setConfigName(e.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-sm text-slate-200 outline-none focus:border-cyan-400"
            >
              <option value="config_final_candidate.json">config_final_candidate.json (Validated Default)</option>
            </select>
          </label>

          <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/45 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <ShieldCheck size={16} />
              Validated read-only CPU parameters
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs text-slate-400">
              <span>Detector intra-op: <strong className="text-slate-200">4 threads</strong></span>
              <span>Recognizer: <strong className="text-slate-200">2 threads</strong></span>
              <span>Frame skip: <strong className="text-slate-200">2</strong></span>
              <span>Input size: <strong className="text-slate-200">640 × 640</strong></span>
            </div>
          </div>

          {anyJobRunning && (
            <div className="mt-4 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">
              Single-job concurrency lock active: wait for or stop the current job before launching another CPU run.
            </div>
          )}

          <button
            onClick={handleStart}
            disabled={
              submitting ||
              anyJobRunning ||
              (sourceType === 'video' && !videoId) ||
              (sourceType === 'rtsp' && !rtsp.trim())
            }
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/20 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play size={17} />
            {submitting ? 'Launching subprocess…' : 'Start analysis'}
          </button>
        </div>

        <div className="panel flex min-h-[480px] flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 p-5">
            <div>
              <div className="font-semibold text-white">Live job monitor</div>
              <div className="mt-1 text-xs text-slate-500">
                Subprocess stdout/stderr logs & indeterminate elapsed tracker
              </div>
            </div>
            <div className="flex items-center gap-2">
              {activeJob && (
                <button
                  onClick={() => api.getJobLogs(activeJob.id, 500).then(setLogs).catch(() => {})}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700"
                >
                  <RefreshCw size={13} /> Refresh logs
                </button>
              )}
              {isActiveState && (
                <button
                  onClick={() => setStopConfirmOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
                >
                  <Square size={13} /> Stop job
                </button>
              )}
            </div>
          </div>

          {activeJob ? (
            <div className="flex flex-1 flex-col p-5">
              <div className="flex flex-wrap items-center gap-3">
                <span className={`pill ${statusClass(activeJob.status)}`}>{activeJob.status}</span>
                <span className="text-sm font-semibold text-white">{activeJob.source_name}</span>
                <span className="font-mono text-xs text-slate-500">{activeJob.id}</span>
              </div>

              {isActiveState && (
                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs text-cyan-300">
                    <span>Pipeline running on CPU (indeterminate progress)</span>
                    <span className="font-mono">{formatSeconds(liveElapsed)} elapsed</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                    <div className="indeterminate-bar h-full w-1/3 rounded-full bg-cyan-400" />
                  </div>
                </div>
              )}

              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-slate-950/50 p-3">
                  <div className="text-xs text-slate-500">Start time</div>
                  <div className="mt-1 text-xs font-medium text-slate-200">
                    {formatDate(activeJob.started_at || activeJob.created_at)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950/50 p-3">
                  <div className="text-xs text-slate-500">Elapsed time</div>
                  <div className="mt-1 font-mono text-sm font-semibold text-slate-200">
                    {formatSeconds(liveElapsed)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950/50 p-3">
                  <div className="text-xs text-slate-500">Visitors</div>
                  <div className="mt-1 text-sm font-semibold text-cyan-300">
                    {activeJob.summary?.visitors ?? '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950/50 p-3">
                  <div className="text-xs text-slate-500">Events</div>
                  <div className="mt-1 text-sm font-semibold text-emerald-300">
                    {activeJob.summary?.events ?? '—'}
                  </div>
                </div>
              </div>

              {activeJob.output_location && (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/40 px-3.5 py-2.5 text-xs text-slate-400">
                  <FolderOpen size={14} className="shrink-0 text-cyan-400" />
                  <span className="shrink-0 text-slate-500">Final output location:</span>
                  <code className="truncate font-mono text-slate-200">{activeJob.output_location}</code>
                </div>
              )}

              {activeJob.warning && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                  <span>{activeJob.warning}</span>
                </div>
              )}

              {activeJob.status === 'Completed' && (
                <>
                  <button
                    onClick={() => setOverlayJob(activeJob.id)}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-purple-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-purple-400"
                  >
                    Show Bounding‑boxes
                  </button>
                  {overlayJob && (
                    <VideoOverlay
                      jobId={overlayJob}
                      videoId={activeJob.video_id}
                      videoUrl={activeJob.video_id ? api.videoStreamUrl(activeJob.video_id) : null}
                      onClose={() => setOverlayJob(null)}
                    />
                  )}
                </>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5 text-xs">
                <div className="flex items-center gap-2 text-emerald-200">
                  <CheckCircle2 size={16} className="text-emerald-400" />
                  <span>
                    Validated: {activeJob.summary?.visitors ?? 0} visitors ·{' '}
                    {activeJob.summary?.entry_events ?? 0} entries ·{' '}
                    {activeJob.summary?.exit_events ?? 0} exits ·{' '}
                    {activeJob.summary?.fps ?? '—'} FPS
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`/events?job=${encodeURIComponent(activeJob.id)}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 font-semibold text-cyan-300 hover:bg-slate-800"
                  >
                    <Activity size={13} /> Events
                  </Link>
                  <Link
                    to={`/visitors?job=${encodeURIComponent(activeJob.id)}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 font-semibold text-emerald-300 hover:bg-slate-800"
                  >
                    <Users size={13} /> Visitors
                  </Link>
                  <Link
                    to={`/performance?job=${encodeURIComponent(activeJob.id)}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 font-semibold text-amber-300 hover:bg-slate-800"
                  >
                    <Gauge size={13} /> Metrics
                  </Link>
                  <a
                    href={api.exportReportUrl(activeJob.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 font-semibold text-slate-200 hover:bg-slate-800"
                  >
                    <Download size={13} /> Report
                  </a>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <Activity className="mb-3 text-slate-600" size={28} />
              <div className="font-semibold text-slate-200">No job selected</div>
              <p className="mt-1.5 max-w-sm text-sm text-slate-500">
                Select a video or RTSP source on the left and click Start Analysis, or pick a past job below.
              </p>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={stopConfirmOpen}
        onClose={() => setStopConfirmOpen(false)}
        onConfirm={handleStopConfirm}
        title="Stop job?"
        description={
          "Stopping a running job may cause incomplete results. Are you sure you want to terminate it?"
        }
        confirmLabel="Yes, stop"
        cancelLabel="Cancel"
        loading={stopping}
      />
    </>
  )
}
