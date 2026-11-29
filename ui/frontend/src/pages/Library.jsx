import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Eye,
  Film,
  HardDrive,
  Play,
  Radio,
  Trash2,
  UploadCloud,
  Video,
  X,
} from 'lucide-react'
import * as api from '../api'
import { ConfirmModal } from '../components/ConfirmModal'
import { useToast } from '../components/Toast'
import {
  Empty,
  ErrorBox,
  LoadingPanel,
  PageIntro,
  formatBytes,
  formatDate,
} from '../components/UI'

const ALLOWED_EXTS = ['.mp4', '.avi', '.mov', '.mkv', '.m4v', '.webm']
const MAX_MB = 500

export default function LibraryPage() {
  const navigate = useNavigate()
  const { notify } = useToast()
  const [videos, setVideos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState(null)
  const [drag, setDrag] = useState(false)
  const [previewVideo, setPreviewVideo] = useState(null)
  const [previewError, setPreviewError] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [rtspUrl, setRtspUrl] = useState('')
  const [rtspValidating, setRtspValidating] = useState(false)

  const load = () => {
    setLoading(true)
    api
      .getVideos()
      .then((data) => {
        setVideos(data)
        setError('')
      })
      .catch((e) => setError(api.errorMessage(e, 'Failed to load video library')))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  const handleUpload = (file) => {
    if (!file) return
    const name = file.name || ''
    const ext = name.includes('.') ? `.${name.split('.').pop().toLowerCase()}` : ''
    if (!ALLOWED_EXTS.includes(ext)) {
      const msg = `Unsupported file format (${ext || 'none'}). Supported: ${ALLOWED_EXTS.join(', ')}`
      setError(msg)
      notify(msg, { title: 'Invalid file type', tone: 'error' })
      return
    }
    if (file.size <= 0) {
      const msg = 'The selected video file is empty (0 bytes).'
      setError(msg)
      notify(msg, { title: 'Empty file', tone: 'error' })
      return
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      const msg = `File size (${formatBytes(file.size)}) exceeds the ${MAX_MB} MB upload limit.`
      setError(msg)
      notify(msg, { title: 'File too large', tone: 'error' })
      return
    }

    setError('')
    setProgress(0)
    api
      .uploadVideo(file, (e) => setProgress(Math.round((e.loaded * 100) / (e.total || file.size || 1))))
      .then((uploaded) => {
        setProgress(null)
        notify(`Uploaded ${uploaded.filename} (${formatBytes(uploaded.size_bytes)})`, {
          title: 'Upload complete',
          tone: 'success',
        })
        load()
      })
      .catch((e) => {
        setProgress(null)
        const msg = api.errorMessage(e, 'Upload failed')
        setError(msg)
        notify(msg, { title: 'Upload failed', tone: 'error' })
      })
  }

  const confirmDelete = () => {
    if (!deleteTarget) return
    setDeleting(true)
    api
      .deleteVideo(deleteTarget.id)
      .then(() => {
        notify(`Deleted ${deleteTarget.filename}`, { title: 'Video removed', tone: 'info' })
        setDeleteTarget(null)
        load()
      })
      .catch((e) => {
        const msg = api.errorMessage(e, 'Failed to delete video')
        setError(msg)
        notify(msg, { title: 'Delete blocked', tone: 'error' })
      })
      .finally(() => setDeleting(false))
  }

  const handleRtspContinue = async () => {
    if (!rtspUrl.trim()) return
    setRtspValidating(true)
    try {
      const res = await api.validateRtsp(rtspUrl.trim())
      if (!res.valid) {
        notify(res.detail, { title: 'Invalid RTSP URL', tone: 'error' })
        return
      }
      navigate(`/analysis?rtsp=${encodeURIComponent(res.normalized_url)}`)
    } catch (e) {
      notify(api.errorMessage(e, 'Could not validate RTSP URL'), { title: 'Validation error', tone: 'error' })
    } finally {
      setRtspValidating(false)
    }
  }

  const uploadedVideos = videos.filter((v) => v.source_type === 'upload')
  const sampleVideos = videos.filter((v) => v.source_type === 'sample')

  return (
    <>
      <PageIntro
        eyebrow="Video upload & library"
        title="Manage footage & live stream sources"
        description="Uploaded videos are validated with OpenCV and stored in ui/backend/storage/uploads/. Existing video_datasets/ samples can be analyzed directly without re-uploading."
      />

      <ErrorBox error={error} />

      <div className="grid gap-6 xl:grid-cols-[1.35fr_.65fr]">
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDrag(true)
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDrag(false)
            handleUpload(e.dataTransfer.files[0])
          }}
          className={`panel flex flex-col items-center justify-center border-2 border-dashed p-8 text-center transition ${
            drag ? 'border-cyan-400 bg-cyan-400/5' : 'border-slate-700'
          }`}
        >
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-cyan-400/10 text-cyan-300">
            <UploadCloud size={28} />
          </div>
          <div className="mt-4 text-base font-semibold text-white">Drag & drop a video file here</div>
          <p className="mt-2 max-w-md text-xs leading-5 text-slate-400">
            Accepted formats supported by OpenCV decoder: MP4, AVI, MOV, MKV, M4V, WebM · Max {MAX_MB} MB
          </p>
          <label className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/20 hover:bg-cyan-300">
            Browse local video
            <input
              type="file"
              accept={ALLOWED_EXTS.join(',')}
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) handleUpload(e.target.files[0])
                e.target.value = ''
              }}
            />
          </label>
          {progress !== null && (
            <div className="mt-6 w-full max-w-sm">
              <div className="mb-1.5 flex justify-between text-xs text-slate-300">
                <span>Uploading & validating with OpenCV…</span>
                <span className="font-mono">{progress}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full bg-cyan-400 transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}
        </div>

        <div className="panel flex flex-col justify-between p-6">
          <div>
            <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
              <Radio size={18} className="text-emerald-400" />
              RTSP live stream source
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-400">
              RTSP streams are passed directly to <code className="text-slate-300">run.py --source</code> and are never uploaded as files.
            </p>
            <label className="mt-4 block text-xs font-medium text-slate-300">
              RTSP / RTSPS URL
              <input
                value={rtspUrl}
                onChange={(e) => setRtspUrl(e.target.value)}
                placeholder="rtsp://user:pass@192.168.1.50:554/stream1"
                className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-200 outline-none focus:border-cyan-400"
              />
            </label>
          </div>
          <button
            onClick={handleRtspContinue}
            disabled={!rtspUrl.trim() || rtspValidating}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-4 py-2.5 text-sm font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play size={15} />
            {rtspValidating ? 'Validating…' : 'Use RTSP stream in analysis'}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="mt-8">
          <LoadingPanel label="Scanning managed uploads & sample dataset…" />
        </div>
      ) : (
        <>
          <section className="mt-8">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-white">Uploaded videos ({uploadedVideos.length})</h3>
                <div className="mt-0.5 text-xs text-slate-500">Stored in managed UI storage · safe delete with confirmation</div>
              </div>
              <div className="pill border-slate-700 bg-slate-900 text-slate-400">
                <HardDrive size={13} className="mr-1.5" />
                ui/backend/storage/uploads
              </div>
            </div>

            {uploadedVideos.length ? (
              <div className="grid gap-3 lg:grid-cols-2">
                {uploadedVideos.map((v) => (
                  <VideoCard
                    key={v.id}
                    video={v}
                    onPreview={() => {
                      setPreviewError(false)
                      setPreviewVideo(v)
                    }}
                    onAnalyze={() => navigate(`/analysis?video=${encodeURIComponent(v.id)}`)}
                    onDelete={() => setDeleteTarget(v)}
                  />
                ))}
              </div>
            ) : (
              <Empty
                title="No uploaded videos yet"
                text="Drop an MP4 or other supported video above, or select a sample dataset video below."
              />
            )}
          </section>

          <section className="mt-10">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-white">Hackathon dataset samples ({sampleVideos.length})</h3>
                <div className="mt-0.5 text-xs text-slate-500">
                  Read-only files from <code className="text-slate-400">video_datasets/</code> — select any sample to run analysis
                </div>
              </div>
              <div className="pill border-slate-700 bg-slate-900 text-slate-400">
                <Film size={13} className="mr-1.5" />
                Read-only dataset
              </div>
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              {sampleVideos.map((v) => (
                <VideoCard
                  key={v.id}
                  video={v}
                  onPreview={() => {
                    setPreviewError(false)
                    setPreviewVideo(v)
                  }}
                  onAnalyze={() => navigate(`/analysis?video=${encodeURIComponent(v.id)}`)}
                />
              ))}
            </div>
          </section>
        </>
      )}

      {previewVideo && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-slate-950/85 p-4 backdrop-blur-sm"
          onClick={() => setPreviewVideo(null)}
        >
          <div
            className="w-full max-w-4xl rounded-2xl border border-slate-700 bg-[#0d1828] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-4 border-b border-slate-800 pb-3">
              <div className="min-w-0">
                <div className="truncate font-semibold text-white">{previewVideo.filename}</div>
                <div className="mt-0.5 text-xs text-slate-400">
                  {formatBytes(previewVideo.size_bytes)} · Uploaded {formatDate(previewVideo.created_at)}
                  {previewVideo.resolution ? ` · ${previewVideo.resolution}` : ''}
                </div>
              </div>
              <button
                onClick={() => setPreviewVideo(null)}
                aria-label="Close video preview"
                className="rounded-lg bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            {previewVideo.browser_playable && !previewError ? (
              <video
                key={previewVideo.id}
                src={api.videoStreamUrl(previewVideo.id)}
                controls
                preload="metadata"
                onError={() => setPreviewError(true)}
                className="max-h-[65vh] w-full rounded-xl bg-black"
              />
            ) : (
              <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-950 p-6 text-center">
                <Film className="mb-3 text-slate-500" size={28} />
                <div className="text-sm font-semibold text-slate-200">Browser preview unavailable for this codec/container</div>
                <p className="mt-1.5 max-w-md text-xs text-slate-500">
                  OpenCV on the backend can still decode this file during AI analysis. Click “Analyze” to run the visitor counter.
                </p>
              </div>
            )}

            <div className="mt-4 flex justify-end gap-3">
              <button
                onClick={() => {
                  const id = previewVideo.id
                  setPreviewVideo(null)
                  navigate(`/analysis?video=${encodeURIComponent(id)}`)
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-cyan-300"
              >
                <Play size={15} />
                Select for AI analysis
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete uploaded video?"
        description={
          deleteTarget
            ? `Permanently remove "${deleteTarget.filename}" from managed upload storage? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete video"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  )
}

function VideoCard({ video, onPreview, onAnalyze, onDelete }) {
  const isSample = video.source_type === 'sample'
  const isProcessing = video.status === 'processing'
  return (
    <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${isSample ? 'bg-slate-800 text-slate-300' : 'bg-cyan-400/10 text-cyan-300'}`}>
          <Video size={18} />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold text-white">{video.filename}</span>
            <span
              className={`pill ${
                isProcessing
                  ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300'
                  : 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300'
              }`}
            >
              {isProcessing ? 'Processing' : 'Available'}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-2 text-xs text-slate-500">
            <span>{formatBytes(video.size_bytes)}</span>
            <span>·</span>
            <span>{formatDate(video.created_at)}</span>
            {video.resolution && (
              <>
                <span>·</span>
                <span>{video.resolution}</span>
              </>
            )}
            {video.duration_s != null && (
              <>
                <span>·</span>
                <span>{video.duration_s}s</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={onPreview}
          title="Preview video"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
        >
          <Eye size={14} />
          Preview
        </button>
        <button
          onClick={onAnalyze}
          title="Select for AI analysis"
          className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400/15 px-2.5 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-400/25"
        >
          <Play size={14} />
          Analyze
        </button>
        {!isSample && (
          <button
            disabled={isProcessing}
            onClick={onDelete}
            title={isProcessing ? 'Cannot delete while processing' : 'Delete uploaded video'}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-30"
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>
    </div>
  )
}
