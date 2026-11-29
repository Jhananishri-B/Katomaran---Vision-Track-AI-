import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Gauge,
  HardDrive,
  Users,
  Video,
  Zap,
} from 'lucide-react'
import * as api from '../api'
import {
  ErrorBox,
  LoadingPanel,
  MetricCard,
  PageIntro,
  formatNumber,
} from '../components/UI'

export default function EvaluationPage() {
  const [summary, setSummary] = useState(null)
  const [videos, setVideos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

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
        setError(api.errorMessage(e, 'Failed to load evaluation reports'))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const bench = summary?.representative_benchmark
  const zeroDetails = summary?.zero_event_details || []

  return (
    <>
      <PageIntro
        eyebrow="Evaluation results"
        title="Verified 23-video benchmark & caveats"
        description="Loaded from FULL_DATASET_RESULTS.md, ZERO_EVENT_INVESTIGATION.md, and preserved full_dataset_results/ scorecards. Zero-event evaluator failures remain visibly flagged."
      />

      <ErrorBox error={error} />

      {loading ? (
        <LoadingPanel label="Parsing evaluation reports and scorecards…" />
      ) : summary ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Evaluated videos"
              value={summary.videos}
              detail={`${summary.passed} evaluator PASS · ${summary.failed} zero-event FAIL`}
              icon={Video}
              tone="cyan"
            />
            <MetricCard
              label="Aggregate FPS"
              value={summary.aggregate_fps}
              detail={`${formatNumber(summary.frames)} frames · ${summary.pipeline_seconds}s pipeline`}
              icon={Gauge}
              tone="amber"
            />
            <MetricCard
              label="Visitors / Entry / Exit"
              value={`${summary.visitors} / ${summary.entries} / ${summary.exits}`}
              detail="Balanced entry and exit events"
              icon={Users}
              tone="emerald"
            />
            <MetricCard
              label="Max peak RSS"
              value={`${formatNumber(summary.max_peak_mb)} MB`}
              detail={`Avg peak ${summary.average_peak_mb ?? '—'} MB`}
              icon={HardDrive}
              tone="violet"
            />
          </div>

          <div className="mt-6 panel border-amber-500/30 bg-amber-500/[0.04] p-6">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 shrink-0 text-amber-300" size={22} />
              <div className="flex-1">
                <h3 className="text-base font-semibold text-amber-100">
                  Zero-event evaluator failures: video_06 and video_10
                </h3>
                <p className="mt-1.5 text-sm leading-6 text-amber-100/80">
                  Both videos decoded all 1,502 frames cleanly without crashes or storage errors, but produced empty{' '}
                  <code className="text-amber-200">events.jsonl</code> files and were marked{' '}
                  <strong className="text-amber-200">FAIL</strong> by <code className="text-amber-200">eval.py</code>.
                  The investigation in <code className="text-amber-200">ZERO_EVENT_INVESTIGATION.md</code> indicates
                  that tracks were created and lost with <code className="text-amber-200">face_id=None</code> because
                  distant, seated, side-facing, or back-facing detections likely failed the 0.5 face-quality gate
                  before ArcFace embedding. Ground-truth visitor counts have not been independently verified.
                </p>

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {zeroDetails.map((item) => (
                    <div
                      key={item.result_id}
                      className="rounded-xl border border-amber-500/25 bg-slate-950/60 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-sm font-bold text-white">{item.result_id}</span>
                          <span className="ml-2 text-xs text-slate-400">{item.source_video}</span>
                        </div>
                        <span className="pill border-amber-500/35 bg-amber-500/15 text-amber-300">
                          {item.evaluator_status} (Zero-event)
                        </span>
                      </div>
                      <p className="mt-2.5 text-xs leading-5 text-slate-300">{item.diagnosis}</p>
                      <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-slate-900/80 p-2.5 text-center text-xs">
                        <div>
                          <div className="text-slate-500">Track starts</div>
                          <div className="font-mono font-semibold text-slate-200">{item.track_starts}</div>
                        </div>
                        <div>
                          <div className="text-slate-500">Embeddings</div>
                          <div className="font-mono font-semibold text-amber-300">{item.embedding_entries}</div>
                        </div>
                        <div>
                          <div className="text-slate-500">Events</div>
                          <div className="font-mono font-semibold text-amber-300">{item.events}</div>
                        </div>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <Link
                          to={`/performance?job=${encodeURIComponent(item.reference_run_id)}`}
                          className="text-xs font-semibold text-cyan-300 hover:text-cyan-200"
                        >
                          Inspect metrics →
                        </Link>
                        <Link
                          to={`/events?job=${encodeURIComponent(item.reference_run_id)}`}
                          className="text-xs font-semibold text-slate-400 hover:text-slate-200"
                        >
                          View empty events →
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {bench && (
            <div className="mt-6 panel p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-white">
                    Representative-video benchmark (Original vs Optimized)
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Single representative clip (<code className="text-slate-300">{bench.video}</code>) — clearly distinct from the 14.72 FPS 23-video aggregate
                  </p>
                </div>
                <span className="pill border-cyan-500/25 bg-cyan-500/10 text-cyan-300">
                  Representative-video benchmark
                </span>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                  <div className="text-xs text-slate-500">Original baseline</div>
                  <div className="mt-1.5 text-2xl font-bold text-white">
                    {bench.original_fps.toFixed(2)}{' '}
                    <span className="text-sm font-normal text-slate-400">FPS</span>
                  </div>
                  <div className="mt-2 text-xs text-slate-500">
                    {bench.original_pipeline_s}s pipeline · {bench.original_cpu_s}s CPU · {bench.visitors} visitors
                  </div>
                </div>
                <div className="rounded-xl border border-cyan-500/25 bg-cyan-400/10 p-4">
                  <div className="text-xs text-cyan-300">Optimized (Final candidate)</div>
                  <div className="mt-1.5 text-2xl font-bold text-cyan-200">
                    {bench.optimized_fps.toFixed(2)}{' '}
                    <span className="text-sm font-normal text-cyan-300/70">FPS</span>
                  </div>
                  <div className="mt-2 text-xs text-cyan-200/70">
                    {bench.optimized_pipeline_s}s pipeline · {bench.optimized_cpu_s}s CPU · {bench.visitors} visitors
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-400/10 p-4">
                  <div className="text-xs text-emerald-300">Measured FPS improvement</div>
                  <div className="mt-1.5 flex items-center gap-2 text-2xl font-bold text-emerald-200">
                    <Zap size={22} className="text-emerald-300" />
                    {bench.improvement_x}x
                  </div>
                  <div className="mt-2 text-xs text-emerald-200/70">
                    Exact event equality ({bench.entries} entries / {bench.exits} exits)
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="mt-6 panel overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 p-5">
              <div>
                <h3 className="font-semibold text-white">All 23 evaluated dataset videos</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Click Inspect on any row to view its real SQLite visitors, JSONL events, face crops, and scorecard metrics
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <CheckCircle2 size={14} /> {summary.passed} PASS
                </span>
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <AlertTriangle size={14} /> {summary.failed} FAIL
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3.5">#</th>
                    <th className="px-3 py-3.5">Output</th>
                    <th className="px-3 py-3.5">Input video</th>
                    <th className="px-3 py-3.5">FPS</th>
                    <th className="px-3 py-3.5">Pipeline</th>
                    <th className="px-3 py-3.5">Peak RSS</th>
                    <th className="px-3 py-3.5">Visitors</th>
                    <th className="px-3 py-3.5">In / Out</th>
                    <th className="px-3 py-3.5">Evaluator</th>
                    <th className="px-4 py-3.5">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {videos.map((v) => {
                    const isFail = v.result !== 'PASS'
                    return (
                      <tr key={v.index} className={isFail ? 'bg-amber-500/[0.04]' : 'hover:bg-slate-800/30'}>
                        <td className="px-4 py-3 font-mono text-xs text-slate-500">{v.index}</td>
                        <td className="px-3 py-3 font-mono text-xs text-slate-300">{v.output}</td>
                        <td className="px-3 py-3 text-slate-200">{v.input}</td>
                        <td className="px-3 py-3 font-mono text-cyan-300">{v.fps}</td>
                        <td className="px-3 py-3 font-mono text-xs text-slate-300">{v.pipeline_seconds}s</td>
                        <td className="px-3 py-3 font-mono text-xs text-slate-400">{v.peak_mb} MB</td>
                        <td className="px-3 py-3 font-semibold text-white">{v.visitors}</td>
                        <td className="px-3 py-3 font-mono text-xs text-slate-300">
                          {v.entries} / {v.exits}
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`pill ${
                              isFail
                                ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                                : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                            }`}
                          >
                            {isFail ? 'FAIL (0 events)' : 'PASS'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-2 text-xs">
                            <Link
                              to={`/events?job=${encodeURIComponent(v.reference_run_id)}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-cyan-300 hover:bg-slate-700"
                            >
                              <Activity size={12} /> Events
                            </Link>
                            <Link
                              to={`/visitors?job=${encodeURIComponent(v.reference_run_id)}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-emerald-300 hover:bg-slate-700"
                            >
                              <Users size={12} /> Visitors
                            </Link>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </>
  )
}
