import { AlertTriangle, Database, Loader2, X } from 'lucide-react'
import * as api from '../api'

export function formatNumber(value) {
  return value === null || value === undefined ? '—' : Number(value).toLocaleString()
}

export function formatSeconds(value) {
  return value === null || value === undefined ? '—' : `${Number(value).toFixed(2)}s`
}

export function formatBytes(bytes) {
  if (bytes === null || bytes === undefined) return '—'
  const mb = Number(bytes) / (1024 * 1024)
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`
  return `${mb.toFixed(1)} MB`
}

export function formatDate(value) {
  return value ? new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '—'
}

export function statusClass(status) {
  return {
    Completed: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
    PASS: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
    Running: 'border-cyan-500/25 bg-cyan-500/10 text-cyan-300',
    Queued: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
    Failed: 'border-rose-500/25 bg-rose-500/10 text-rose-300',
    FAIL: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
    Stopped: 'border-slate-500/25 bg-slate-500/10 text-slate-300',
  }[status] || 'border-slate-700 bg-slate-800 text-slate-300'
}

const TONE_MAP = {
  cyan: { glow: 'bg-cyan-400/10', icon: 'bg-cyan-400/10 text-cyan-300' },
  emerald: { glow: 'bg-emerald-400/10', icon: 'bg-emerald-400/10 text-emerald-300' },
  violet: { glow: 'bg-violet-400/10', icon: 'bg-violet-400/10 text-violet-300' },
  amber: { glow: 'bg-amber-400/10', icon: 'bg-amber-400/10 text-amber-300' },
  rose: { glow: 'bg-rose-400/10', icon: 'bg-rose-400/10 text-rose-300' },
}

export function PageIntro({ eyebrow, title, description, action }) {
  return (
    <div className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">{title}</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">{description}</p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

export function MetricCard({ label, value, detail, icon: Icon, tone = 'cyan', badge }) {
  const styles = TONE_MAP[tone] || TONE_MAP.cyan
  return (
    <div className="panel relative overflow-hidden p-5">
      <div className={`absolute -right-5 -top-5 h-24 w-24 rounded-full blur-2xl ${styles.glow}`} />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-400">{label}</span>
            {badge}
          </div>
          <div className="mt-2.5 text-2xl font-bold tracking-tight text-white">{value}</div>
          <div className="mt-2 text-xs text-slate-500">{detail}</div>
        </div>
        {Icon && (
          <div className={`shrink-0 rounded-xl p-3 ${styles.icon}`}>
            <Icon size={19} />
          </div>
        )}
      </div>
    </div>
  )
}

export function Empty({ title, text, action }) {
  return (
    <div className="panel flex min-h-48 flex-col items-center justify-center p-8 text-center">
      <Database className="mb-3 text-slate-600" size={28} />
      <div className="font-semibold text-slate-200">{title}</div>
      <p className="mt-2 max-w-md text-sm text-slate-500">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function LoadingPanel({ label = 'Loading data…' }) {
  return (
    <div className="panel flex min-h-44 items-center justify-center gap-3 p-8 text-sm text-slate-400">
      <Loader2 size={18} className="animate-spin text-cyan-400" />
      <span>{label}</span>
    </div>
  )
}

export function ErrorBox({ error }) {
  if (!error) return null
  return (
    <div className="mb-5 flex items-start gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200">
      <AlertTriangle size={18} className="mt-0.5 shrink-0 text-rose-400" />
      <span>{error}</span>
    </div>
  )
}

export function RunSelector({
  jobs = [],
  referenceRuns = [],
  selected,
  onChange,
  includeReference = true,
  includeAllJobStatuses = false,
  placeholder = 'Select a processing run',
}) {
  const selectableJobs = includeAllJobStatuses
    ? jobs
    : jobs.filter((j) => j.status === 'Completed' || j.status === 'Stopped')

  return (
    <select
      value={selected || ''}
      onChange={(e) => onChange(e.target.value)}
      className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-slate-200 outline-none transition focus:border-cyan-400"
    >
      <option value="">{placeholder}</option>
      {selectableJobs.length > 0 && (
        <optgroup label="UI Processing Jobs">
          {selectableJobs.map((job) => (
            <option key={job.id} value={job.id}>
              {job.source_name} · {job.id} ({job.status})
            </option>
          ))}
        </optgroup>
      )}
      {includeReference && referenceRuns.length > 0 && (
        <optgroup label="Validated Dataset & Benchmark Runs (Read-only)">
          {referenceRuns.map((ref) => (
            <option key={ref.id} value={ref.id}>
              {ref.label} · {ref.visitors ?? '—'} visitors ({ref.status})
            </option>
          ))}
        </optgroup>
      )}
    </select>
  )
}

export function CropModal({ modal, onClose }) {
  if (!modal) return null
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/85 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl rounded-2xl border border-slate-700 bg-[#0d1828] p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-4 border-b border-slate-800 pb-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white">
              Face ID #{modal.face_id ?? '—'} · {modal.event || 'crop'}
            </div>
            <div className="mt-0.5 truncate font-mono text-xs text-slate-400">
              {modal.job} {modal.video_time_s != null ? `· t=${Number(modal.video_time_s).toFixed(2)}s` : ''} · {modal.crop}
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close crop modal"
            className="rounded-lg bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>
        <div className="flex max-h-[75vh] items-center justify-center overflow-hidden rounded-xl bg-slate-950 p-3">
          <img
            src={api.cropUrl(modal.job, modal.crop)}
            alt={`Face ${modal.face_id} ${modal.event || ''}`}
            className="max-h-[70vh] rounded-lg object-contain"
          />
        </div>
      </div>
    </div>
  )
}
