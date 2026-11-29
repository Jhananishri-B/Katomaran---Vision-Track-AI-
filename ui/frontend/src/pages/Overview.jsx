import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Clock,
  Film,
  Gauge,
  Play,
  Users,
  Video,
  Zap,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import * as api from '../api'
import {
  Empty,
  ErrorBox,
  LoadingPanel,
  MetricCard,
  PageIntro,
  RunSelector,
  formatDate,
  formatNumber,
  formatSeconds,
  statusClass,
} from '../components/UI'

const TOOLTIP_STYLE = {
  background: '#0d1929',
  border: '1px solid #26364e',
  borderRadius: 12,
  fontSize: 12,
}

export default function Overview({ jobs, referenceRuns, jobsError }) {
  const [summary, setSummary] = useState(null)
  const [videos, setVideos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedRunId, setSelectedRunId] = useState('')
  const [selectedRunMetrics, setSelectedRunMetrics] = useState(null)
  const [selectedRunEvents, setSelectedRunEvents] = useState([])

  useEffect(() => {
    let active = true
    Promise.all([api.getEvaluationSummary(), api.getEvaluationVideos()])
      .then(([s, v]) => {
        if (!active) return
        setSummary(s)
        setVideos(v)
        setLoading(false)
      })
      .catch((e) => {
        if (!active) return
        setError(api.errorMessage(e, 'Failed to load evaluation overview'))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!selectedRunId) {
      setSelectedRunMetrics(null)
      setSelectedRunEvents([])
      return
    }
    let active = true
    Promise.all([
      api.getJobMetrics(selectedRunId).catch(() => null),
      api.getJobEvents(selectedRunId, { limit: 500, sort_order: 'asc' }).catch(() => ({ items: [] })),
    ]).then(([m, ev]) => {
      if (!active) return
      setSelectedRunMetrics(m)
      setSelectedRunEvents(ev?.items || [])
    })
    return () => {
      active = false
    }
  }, [selectedRunId])

  const selectedJob = useMemo(
    () => jobs.find((j) => j.id === selectedRunId) || referenceRuns.find((r) => r.id === selectedRunId) || null,
    [jobs, referenceRuns, selectedRunId]
  )

  const datasetChart = useMemo(
    () =>
      videos.map((v) => ({
        name: v.output.replace('video_', 'V'),
        fullName: v.input,
        visitors: v.visitors,
        entries: v.entries,
        exits: v.exits,
        fps: v.fps,
        pipeline_s: v.pipeline_seconds,
      })),
    [videos]
  )

  // Build chronological activity series: either binned over video_time_s for a selected run,
  // or cumulative/per-video across the 23-video evaluation sequence.
  const activityOverTime = useMemo(() => {
    if (selectedRunId && selectedRunEvents.length) {
      const bins = new Map()
      for (const ev of selectedRunEvents) {
        const bucket = Math.floor(Number(ev.video_time_s || 0) / 10) * 10
        const key = `${bucket}s-${bucket + 10}s`
        const row = bins.get(key) || { label: key, sortKey: bucket, entries: 0, exits: 0, total: 0 }
        if (ev.event === 'entry') row.entries += 1
        else if (ev.event === 'exit') row.exits += 1
        row.total += 1
        bins.set(key, row)
      }
      return Array.from(bins.values()).sort((a, b) => a.sortKey - b.sortKey)
    }
    let cumulative = 0
    return videos.map((v) => {
      cumulative += v.entries + v.exits
      return {
        label: v.output.replace('video_', 'V'),
        entries: v.entries,
        exits: v.exits,
        cumulativeEvents: cumulative,
      }
    })
  }, [selectedRunId, selectedRunEvents, videos])

  const selectedResolved = selectedRunMetrics?.resolved || {}
  const selectedVisitors = selectedJob?.is_reference
    ? selectedJob.visitors
    : selectedJob?.summary?.visitors
  const selectedEntries = selectedJob?.is_reference
    ? selectedJob.entries
    : selectedJob?.summary?.entry_events
  const selectedExits = selectedJob?.is_reference
    ? selectedJob.exits
    : selectedJob?.summary?.exit_events

  return (
    <>
      <PageIntro
        eyebrow="Command center"
        title="Visitor analytics overview"
        description="Verified 23-video aggregate figures are clearly separated from individual processing jobs so metrics from different videos are never mixed silently."
        action={
          <Link
            to="/analysis"
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/20 hover:bg-cyan-300"
          >
            <Play size={16} />
            Run AI analysis
          </Link>
        }
      />

      <ErrorBox error={error || jobsError} />

      <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5 text-sm text-slate-300">
          <span className={`h-2.5 w-2.5 rounded-full ${selectedJob ? 'bg-cyan-400' : 'bg-emerald-400'}`} />
          {selectedJob ? (
            <span>
              Viewing single-job metrics for <strong className="text-white">{selectedJob.source_name}</strong>{' '}
              <span className="font-mono text-xs text-slate-400">({selectedJob.id})</span>
            </span>
          ) : (
            <span>
              Showing <strong className="text-white">Aggregated 23-Video Dataset Benchmark</strong> (not a single video)
            </span>
          )}
        </div>
        <RunSelector
          jobs={jobs}
          referenceRuns={referenceRuns}
          selected={selectedRunId}
          onChange={setSelectedRunId}
          placeholder="All 23 evaluated videos (Aggregated)"
        />
      </div>

      {loading ? (
        <LoadingPanel label="Loading verified analytics summary…" />
      ) : selectedJob ? (
        <>
          {selectedVisitors === 0 && (
            <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
              <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-300" />
              <div>
                <strong>Zero-event notice:</strong> This run produced 0 registered visitors and 0 entry/exit events. Inspect job logs or Evaluation Results for details.
              </div>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <MetricCard
              label="Registered visitors (Single run)"
              value={formatNumber(selectedVisitors)}
              detail={selectedJob.source_name}
              icon={Users}
              tone="cyan"
            />
            <MetricCard
              label="Entry events (Single run)"
              value={formatNumber(selectedEntries)}
              detail="From events.jsonl / SQLite"
              icon={ArrowDownRight}
              tone="emerald"
            />
            <MetricCard
              label="Exit events (Single run)"
              value={formatNumber(selectedExits)}
              detail="From events.jsonl / SQLite"
              icon={ArrowUpRight}
              tone="violet"
            />
            <MetricCard
              label="Videos in selection"
              value="1"
              detail={selectedJob.is_reference ? 'Read-only dataset/benchmark run' : `Job status: ${selectedJob.status}`}
              icon={Film}
              tone="cyan"
            />
            <MetricCard
              label="Average FPS"
              value={selectedResolved.fps ?? '—'}
              detail="Measured pipeline throughput"
              icon={Zap}
              tone="amber"
            />
            <MetricCard
              label="Processing time"
              value={formatSeconds(selectedResolved.pipeline_wall_s ?? selectedJob.elapsed_seconds)}
              detail={selectedResolved.pipeline_wall_s != null ? 'Pipeline execution wall_s' : 'Job elapsed time'}
              icon={Clock}
              tone="emerald"
            />
          </div>
        </>
      ) : summary ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <MetricCard
            label="Total registered visitors"
            value={formatNumber(summary.visitors)}
            detail="Aggregated across 23 evaluated videos"
            icon={Users}
            tone="cyan"
          />
          <MetricCard
            label="Total entry events"
            value={formatNumber(summary.entries)}
            detail="Aggregated across 23 evaluated videos"
            icon={ArrowDownRight}
            tone="emerald"
          />
          <MetricCard
            label="Total exit events"
            value={formatNumber(summary.exits)}
            detail="Balanced with entry events"
            icon={ArrowUpRight}
            tone="violet"
          />
          <MetricCard
            label="Total videos processed"
            value={`${summary.videos} (+${jobs.filter((j) => j.status === 'Completed').length} UI jobs)`}
            detail={`${summary.passed} evaluator PASS · ${summary.failed} zero-event FAIL`}
            icon={Film}
            tone="cyan"
          />
          <MetricCard
            label="Aggregate FPS"
            value={summary.aggregate_fps}
            detail={`${formatNumber(summary.frames)} total frames / ${summary.pipeline_seconds}s`}
            icon={Zap}
            tone="amber"
          />
          <MetricCard
            label="Total processing time"
            value={`${formatNumber(summary.pipeline_seconds)}s`}
            detail="Aggregate CPU pipeline time (23 videos)"
            icon={Clock}
            tone="emerald"
          />
        </div>
      ) : null}

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <div className="panel p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-semibold text-white">Entries versus exits</div>
              <div className="mt-1 text-xs text-slate-500">
                {selectedJob ? `Single-run comparison for ${selectedJob.source_name}` : 'Per-video entry and exit counts (23 evaluated videos)'}
              </div>
            </div>
            <Activity className="text-emerald-300" size={19} />
          </div>
          <div className="mt-5 h-72">
            {selectedJob ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={[{ name: selectedJob.source_name, entries: selectedEntries ?? 0, exits: selectedExits ?? 0 }]}>
                  <CartesianGrid stroke="#1e3045" vertical={false} />
                  <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend />
                  <Bar dataKey="entries" name="Entries" fill="#34d399" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="exits" name="Exits" fill="#a78bfa" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : datasetChart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={datasetChart}>
                  <CartesianGrid stroke="#1e3045" vertical={false} />
                  <XAxis dataKey="name" stroke="#64748b" fontSize={10} />
                  <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend />
                  <Bar dataKey="entries" name="Entries" fill="#34d399" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="exits" name="Exits" fill="#a78bfa" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <Empty title="No chart data" text="Start the backend to load dataset metrics." />
            )}
          </div>
        </div>

        <div className="panel p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-semibold text-white">Visitor activity over time</div>
              <div className="mt-1 text-xs text-slate-500">
                {selectedJob
                  ? 'Events grouped in 10-second video timestamp windows'
                  : 'Cumulative entry/exit events across the 23 chronological dataset clips'}
              </div>
            </div>
            <Users className="text-cyan-300" size={19} />
          </div>
          <div className="mt-5 h-72">
            {activityOverTime.length ? (
              <ResponsiveContainer width="100%" height="100%">
                {selectedJob ? (
                  <AreaChart data={activityOverTime}>
                    <CartesianGrid stroke="#1e3045" vertical={false} />
                    <XAxis dataKey="label" stroke="#64748b" fontSize={10} />
                    <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend />
                    <Area type="monotone" dataKey="entries" name="Entries" stroke="#34d399" fill="#34d399" fillOpacity={0.2} />
                    <Area type="monotone" dataKey="exits" name="Exits" stroke="#a78bfa" fill="#a78bfa" fillOpacity={0.2} />
                  </AreaChart>
                ) : (
                  <LineChart data={activityOverTime}>
                    <CartesianGrid stroke="#1e3045" vertical={false} />
                    <XAxis dataKey="label" stroke="#64748b" fontSize={10} />
                    <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend />
                    <Line type="monotone" dataKey="cumulativeEvents" name="Cumulative events" stroke="#22d3ee" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                )}
              </ResponsiveContainer>
            ) : (
              <Empty title="No activity timeline" text="No recorded visitor events found for this selection." />
            )}
          </div>
        </div>

        <div className="panel p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-semibold text-white">Video-wise visitor comparison</div>
              <div className="mt-1 text-xs text-slate-500">Registered unique visitors per evaluated video</div>
            </div>
            <BarChart3 className="text-cyan-300" size={19} />
          </div>
          <div className="mt-5 h-72">
            {datasetChart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={datasetChart}>
                  <CartesianGrid stroke="#1e3045" vertical={false} />
                  <XAxis dataKey="name" stroke="#64748b" fontSize={10} />
                  <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="visitors" name="Visitors" fill="#22d3ee" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <Empty title="No evaluation data" text="Dataset results unavailable." />
            )}
          </div>
        </div>

        <div className="panel p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-semibold text-white">Processing performance</div>
              <div className="mt-1 text-xs text-slate-500">Measured FPS per evaluated video (config_final_candidate.json)</div>
            </div>
            <Gauge className="text-amber-300" size={19} />
          </div>
          <div className="mt-5 h-72">
            {datasetChart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={datasetChart}>
                  <defs>
                    <linearGradient id="fpsFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#fbbf24" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="#fbbf24" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#1e3045" vertical={false} />
                  <XAxis dataKey="name" stroke="#64748b" fontSize={10} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Area type="monotone" dataKey="fps" name="FPS" stroke="#fbbf24" fill="url(#fpsFill)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <Empty title="No FPS data" text="Dataset performance metrics unavailable." />
            )}
          </div>
        </div>
      </div>

      <div className="mt-6 panel p-5">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="font-semibold text-white">Recent UI processing jobs</div>
            <div className="mt-1 text-xs text-slate-500">
              Jobs launched through this dashboard. Click a job to inspect its metrics above.
            </div>
          </div>
          <Link to="/analysis" className="text-xs font-semibold text-cyan-300 hover:text-cyan-200">
            Open job runner →
          </Link>
        </div>

        {jobs.length ? (
          <div className="space-y-2.5">
            {jobs.slice(0, 6).map((job) => (
              <div
                key={job.id}
                onClick={() => setSelectedRunId(job.id)}
                className={`flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 transition ${
                  selectedRunId === job.id
                    ? 'border-cyan-400/50 bg-cyan-400/5'
                    : 'border-slate-800 bg-slate-950/35 hover:border-slate-700'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-800 text-cyan-300">
                    <Video size={17} />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-white">{job.source_name}</div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      <span className="font-mono">{job.id}</span> · {formatDate(job.created_at)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`pill ${statusClass(job.status)}`}>{job.status}</span>
                  <span className="text-xs text-slate-400">{job.summary?.visitors ?? '—'} visitors</span>
                  <span className="text-xs text-slate-500">{formatSeconds(job.elapsed_seconds)}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Empty
            title="No UI processing jobs yet"
            text="Upload a video or pick a dataset sample in the Video Library, then launch an AI analysis job."
            action={
              <Link
                to="/library"
                className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-cyan-300 hover:bg-slate-700"
              >
                Go to video library
              </Link>
            }
          />
        )}
      </div>
    </>
  )
}
