import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Clock, Cpu, Gauge, GitCompare, HardDrive, Zap } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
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
  formatNumber,
  formatSeconds,
} from '../components/UI'

const TOOLTIP_STYLE = {
  background: '#0d1929',
  border: '1px solid #26364e',
  borderRadius: 12,
  fontSize: 12,
}

function SourceBadge({ source }) {
  if (!source) {
    return (
      <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[10px] font-medium text-slate-400">
        Unavailable
      </span>
    )
  }
  return (
    <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
      Measured · {source}
    </span>
  )
}

export default function PerformancePage({ jobs, referenceRuns, jobsError }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [selected, setSelected] = useState(() => searchParams.get('job') || '')
  const [compareId, setCompareId] = useState('')
  const [metricsData, setMetricsData] = useState(null)
  const [compareMetrics, setCompareMetrics] = useState(null)
  const [compareSummary, setCompareSummary] = useState(null)
  const [primarySummary, setPrimarySummary] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (selected) return
    const firstCompleted = jobs.find((j) => j.status === 'Completed')
    if (firstCompleted) setSelected(firstCompleted.id)
    else if (referenceRuns.length) setSelected(referenceRuns[0].id)
  }, [jobs, referenceRuns, selected])

  useEffect(() => {
    if (!selected) return
    let active = true
    setLoading(true)
    Promise.all([api.getJobMetrics(selected), api.getJobSummary(selected).catch(() => null)])
      .then(([m, s]) => {
        if (!active) return
        setMetricsData(m)
        setPrimarySummary(s?.summary || null)
        setError('')
      })
      .catch((e) => {
        if (!active) return
        setError(api.errorMessage(e, 'Failed to load job performance metrics'))
        setMetricsData(null)
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [selected])

  useEffect(() => {
    if (!compareId) {
      setCompareMetrics(null)
      setCompareSummary(null)
      return
    }
    let active = true
    Promise.all([api.getJobMetrics(compareId), api.getJobSummary(compareId).catch(() => null)])
      .then(([m, s]) => {
        if (!active) return
        setCompareMetrics(m)
        setCompareSummary(s?.summary || null)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [compareId])

  const handleSelect = (id) => {
    setSelected(id)
    if (id) setSearchParams({ job: id })
    else setSearchParams({})
  }

  const r = metricsData?.resolved || {}
  const tenthsSeries = (r.fps_by_tenth || []).map((fps, idx) => ({
    tenth: `T${idx + 1}`,
    fps,
  }))
  const latencyChart = [
    { name: 'p50', ms: r.latency_ms_p50 },
    { name: 'p95', ms: r.latency_ms_p95 },
    { name: 'Max', ms: r.latency_ms_max },
  ].filter((d) => d.ms !== null && d.ms !== undefined)

  return (
    <>
      <PageIntro
        eyebrow="Performance analytics"
        title="Per-run CPU, latency & throughput"
        description="Reads metrics.json and scorecard.json (plus subprocess runtime telemetry when available). Measured metrics are explicitly badged; missing values remain Unavailable without synthetic averaging."
        action={
          <RunSelector
            jobs={jobs}
            referenceRuns={referenceRuns}
            selected={selected}
            onChange={handleSelect}
          />
        }
      />

      <ErrorBox error={error || jobsError} />

      {!selected ? (
        <Empty
          title="Select a processing run"
          text="Performance figures are strictly scoped to one job at a time."
        />
      ) : loading ? (
        <LoadingPanel label="Loading metrics.json & scorecard.json…" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Average FPS"
              value={r.fps ?? 'Unavailable'}
              detail={r.frames_processed != null ? `${formatNumber(r.frames_processed)} frames processed` : 'Frames unavailable'}
              icon={Zap}
              tone="cyan"
              badge={<SourceBadge source={r.fps != null ? (r.has_metrics_json ? 'metrics.json' : 'scorecard.json') : null} />}
            />
            <MetricCard
              label="Pipeline execution time"
              value={r.pipeline_wall_s != null ? formatSeconds(r.pipeline_wall_s) : 'Unavailable'}
              detail="Internal frame-loop wall time"
              icon={Gauge}
              tone="emerald"
              badge={<SourceBadge source={r.pipeline_wall_s != null ? 'metrics.json' : null} />}
            />
            <MetricCard
              label="External wall time"
              value={r.external_wall_s != null ? formatSeconds(r.external_wall_s) : 'Unavailable'}
              detail="Process start to exit"
              icon={Clock}
              tone="amber"
              badge={<SourceBadge source={r.external_wall_source} />}
            />
            <MetricCard
              label="CPU time"
              value={r.cpu_s != null ? formatSeconds(r.cpu_s) : 'Unavailable'}
              detail={r.avg_cores != null ? `${r.avg_cores} avg cores busy` : 'Evaluator / sampler'}
              icon={Cpu}
              tone="violet"
              badge={<SourceBadge source={r.cpu_source} />}
            />
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Peak memory (RSS)"
              value={r.peak_memory_mb != null ? `${formatNumber(r.peak_memory_mb)} MB` : 'Unavailable'}
              detail="Resident set size"
              icon={HardDrive}
              tone="amber"
              badge={<SourceBadge source={r.peak_memory_source} />}
            />
            <MetricCard
              label="p50 latency"
              value={r.latency_ms_p50 != null ? `${r.latency_ms_p50} ms` : 'Unavailable'}
              detail="Median frame read-to-done"
              icon={Gauge}
              tone="cyan"
              badge={<SourceBadge source={r.latency_ms_p50 != null ? (r.has_scorecard_json ? 'scorecard.json' : 'metrics.json') : null} />}
            />
            <MetricCard
              label="p95 latency"
              value={r.latency_ms_p95 != null ? `${r.latency_ms_p95} ms` : 'Unavailable'}
              detail="95th percentile frame latency"
              icon={Gauge}
              tone="violet"
              badge={<SourceBadge source={r.latency_ms_p95 != null ? (r.has_scorecard_json ? 'scorecard.json' : 'metrics.json') : null} />}
            />
            <MetricCard
              label="Maximum latency"
              value={r.latency_ms_max != null ? `${r.latency_ms_max} ms` : 'Unavailable'}
              detail="Worst-case single frame"
              icon={Gauge}
              tone="rose"
              badge={<SourceBadge source={r.latency_ms_max != null ? (r.has_scorecard_json ? 'scorecard.json' : 'metrics.json') : null} />}
            />
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-[1.2fr_.8fr]">
            <div className="panel p-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold text-white">FPS by tenth of video</div>
                  <div className="mt-1 text-xs text-slate-500">
                    Throughput across 10 equal frame slices from metrics.json
                  </div>
                </div>
                <SourceBadge source={tenthsSeries.length ? 'metrics.json' : null} />
              </div>
              <div className="mt-5 h-72">
                {tenthsSeries.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={tenthsSeries}>
                      <CartesianGrid stroke="#1e3045" vertical={false} />
                      <XAxis dataKey="tenth" stroke="#64748b" fontSize={11} />
                      <YAxis stroke="#64748b" fontSize={11} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Line type="monotone" dataKey="fps" name="FPS" stroke="#22d3ee" strokeWidth={2.5} dot={{ fill: '#22d3ee', r: 3.5 }} />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <Empty
                    title="FPS by tenth unavailable"
                    text="fps_by_tenth requires at least 20 processed frames in metrics.json."
                  />
                )}
              </div>
            </div>

            <div className="panel p-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold text-white">Per-frame latency profile (ms)</div>
                  <div className="mt-1 text-xs text-slate-500">p50, p95, and maximum latency</div>
                </div>
                <SourceBadge source={latencyChart.length ? (r.has_scorecard_json ? 'scorecard.json' : 'metrics.json') : null} />
              </div>
              <div className="mt-5 h-72">
                {latencyChart.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={latencyChart}>
                      <CartesianGrid stroke="#1e3045" vertical={false} />
                      <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
                      <YAxis stroke="#64748b" fontSize={11} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Bar dataKey="ms" name="Latency (ms)" fill="#a78bfa" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <Empty title="Latency data unavailable" text="No latency metrics were recorded for this run." />
                )}
              </div>
            </div>
          </div>

          <div className="mt-6 panel p-5">
            <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2.5">
                <GitCompare size={18} className="text-cyan-300" />
                <div>
                  <div className="font-semibold text-white">Side-by-side job comparison</div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    Compare two independent runs without combining or averaging their metrics
                  </div>
                </div>
              </div>
              <RunSelector
                jobs={jobs}
                referenceRuns={referenceRuns}
                selected={compareId}
                onChange={setCompareId}
                placeholder="Select second run to compare…"
              />
            </div>

            {compareId && compareMetrics ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="py-3 pr-4">Metric</th>
                      <th className="px-4 py-3 text-cyan-300">{selected}</th>
                      <th className="px-4 py-3 text-emerald-300">{compareId}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono text-xs">
                    {[
                      ['Registered visitors', primarySummary?.visitors ?? '—', compareSummary?.visitors ?? '—'],
                      ['Average FPS', r.fps ?? 'Unavailable', compareMetrics.resolved?.fps ?? 'Unavailable'],
                      ['Pipeline wall time (s)', r.pipeline_wall_s ?? 'Unavailable', compareMetrics.resolved?.pipeline_wall_s ?? 'Unavailable'],
                      ['External wall time (s)', r.external_wall_s ?? 'Unavailable', compareMetrics.resolved?.external_wall_s ?? 'Unavailable'],
                      ['CPU time (s)', r.cpu_s ?? 'Unavailable', compareMetrics.resolved?.cpu_s ?? 'Unavailable'],
                      ['Peak memory (MB)', r.peak_memory_mb ?? 'Unavailable', compareMetrics.resolved?.peak_memory_mb ?? 'Unavailable'],
                      ['p50 latency (ms)', r.latency_ms_p50 ?? 'Unavailable', compareMetrics.resolved?.latency_ms_p50 ?? 'Unavailable'],
                      ['p95 latency (ms)', r.latency_ms_p95 ?? 'Unavailable', compareMetrics.resolved?.latency_ms_p95 ?? 'Unavailable'],
                    ].map(([label, a, b]) => (
                      <tr key={label}>
                        <td className="py-3 pr-4 font-sans text-slate-300">{label}</td>
                        <td className="px-4 py-3 text-slate-100">{String(a)}</td>
                        <td className="px-4 py-3 text-slate-100">{String(b)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Choose a second UI job or reference run above to display a direct side-by-side comparison.
              </p>
            )}
          </div>
        </>
      )}
    </>
  )
}
