import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowDownUp,
  Clock,
  Download,
  Image as ImageIcon,
  List,
  Search,
} from 'lucide-react'
import * as api from '../api'
import {
  CropModal,
  Empty,
  ErrorBox,
  LoadingPanel,
  PageIntro,
  RunSelector,
} from '../components/UI'

export default function EventsPage({ jobs, referenceRuns, jobsError }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [selected, setSelected] = useState(() => searchParams.get('job') || '')
  const [eventType, setEventType] = useState('')
  const [search, setSearch] = useState('')
  const [minTime, setMinTime] = useState('')
  const [maxTime, setMaxTime] = useState('')
  const [sortOrder, setSortOrder] = useState('asc')
  const [page, setPage] = useState(0)
  const [pageSize] = useState(25)
  const [viewMode, setViewMode] = useState('table')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [modal, setModal] = useState(null)

  useEffect(() => {
    if (selected) return
    const firstCompleted = jobs.find((j) => j.status === 'Completed' || j.status === 'Stopped')
    if (firstCompleted) setSelected(firstCompleted.id)
    else if (referenceRuns.length) setSelected(referenceRuns[0].id)
  }, [jobs, referenceRuns, selected])

  useEffect(() => {
    setPage(0)
  }, [selected, eventType, search, minTime, maxTime, sortOrder])

  useEffect(() => {
    if (!selected) return
    let active = true
    setLoading(true)
    const params = {
      sort_order: sortOrder,
      offset: page * pageSize,
      limit: viewMode === 'timeline' ? 200 : pageSize,
    }
    if (eventType) params.event_type = eventType
    if (search.trim()) params.search = search.trim()
    if (minTime !== '') params.min_time = Number(minTime)
    if (maxTime !== '') params.max_time = Number(maxTime)

    api
      .getJobEvents(selected, params)
      .then((res) => {
        if (!active) return
        setData(res)
        setError('')
      })
      .catch((e) => {
        if (!active) return
        setError(api.errorMessage(e, 'Failed to load events'))
        setData(null)
      })
      .finally(() => active && setLoading(false))

    return () => {
      active = false
    }
  }, [selected, eventType, search, minTime, maxTime, sortOrder, page, pageSize, viewMode])

  const handleSelect = (id) => {
    setSelected(id)
    if (id) setSearchParams({ job: id })
    else setSearchParams({})
  }

  const total = data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <>
      <PageIntro
        eyebrow="Visitor events"
        title="Entry & exit event log"
        description="Reads events.jsonl directly for the selected job or read-only reference run. Face IDs are anonymous system identifiers."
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
          title="Select a processing job"
          text="Choose a UI job or validated reference run above to explore its events.jsonl records."
        />
      ) : (
        <>
          <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="panel p-4">
              <div className="text-xs text-slate-500">Matching events</div>
              <div className="mt-1.5 text-2xl font-bold text-white">{data?.total ?? 0}</div>
            </div>
            <div className="panel p-4">
              <div className="text-xs text-slate-500">Entry events</div>
              <div className="mt-1.5 text-2xl font-bold text-emerald-300">{data?.entries_count ?? 0}</div>
            </div>
            <div className="panel p-4">
              <div className="text-xs text-slate-500">Exit events</div>
              <div className="mt-1.5 text-2xl font-bold text-violet-300">{data?.exits_count ?? 0}</div>
            </div>
            <div className="panel p-4">
              <div className="text-xs text-slate-500">Unique Face IDs in filter</div>
              <div className="mt-1.5 text-2xl font-bold text-cyan-300">{data?.unique_faces ?? 0}</div>
            </div>
          </div>

          <div className="panel overflow-hidden">
            <div className="flex flex-col gap-4 border-b border-slate-800 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    ['', 'All events'],
                    ['entry', 'Entry only'],
                    ['exit', 'Exit only'],
                  ].map(([val, label]) => (
                    <button
                      key={label}
                      onClick={() => setEventType(val)}
                      className={`pill ${
                        eventType === val
                          ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                          : 'border-slate-700 text-slate-400 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex rounded-xl border border-slate-700 bg-slate-950 p-0.5 text-xs">
                    <button
                      onClick={() => setViewMode('table')}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 ${
                        viewMode === 'table' ? 'bg-slate-800 text-white' : 'text-slate-400'
                      }`}
                    >
                      <List size={13} /> Table
                    </button>
                    <button
                      onClick={() => setViewMode('timeline')}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 ${
                        viewMode === 'timeline' ? 'bg-slate-800 text-white' : 'text-slate-400'
                      }`}
                    >
                      <Clock size={13} /> Timeline
                    </button>
                  </div>

                  <a
                    href={api.exportEventsCsvUrl(selected)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    <Download size={13} /> CSV
                  </a>
                  <a
                    href={api.exportEventsJsonUrl(selected)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    <Download size={13} /> JSON
                  </a>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="relative">
                  <Search size={14} className="pointer-events-none absolute left-3 top-3 text-slate-500" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search Face ID (e.g. 1)"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-xs text-slate-200 outline-none focus:border-cyan-400"
                  />
                </div>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={minTime}
                  onChange={(e) => setMinTime(e.target.value)}
                  placeholder="Min timestamp (s)"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 outline-none focus:border-cyan-400"
                />
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={maxTime}
                  onChange={(e) => setMaxTime(e.target.value)}
                  placeholder="Max timestamp (s)"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 outline-none focus:border-cyan-400"
                />
                <button
                  onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-600"
                >
                  <ArrowDownUp size={14} className="text-cyan-400" />
                  Timestamp: {sortOrder === 'asc' ? 'Oldest first' : 'Newest first'}
                </button>
              </div>
            </div>

            {loading ? (
              <LoadingPanel label="Reading events.jsonl…" />
            ) : !data?.items?.length ? (
              <Empty
                title="No events match the current filter"
                text="This job may have produced zero events (for example video_06 or video_10), or your search/time range filters matched 0 records."
              />
            ) : viewMode === 'table' ? (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3.5">Event type</th>
                        <th className="px-3 py-3.5">Face ID</th>
                        <th className="px-3 py-3.5">Video time</th>
                        <th className="px-3 py-3.5">Bounding box</th>
                        <th className="px-3 py-3.5">Job</th>
                        <th className="px-5 py-3.5">Face crop</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {data.items.map((ev, idx) => (
                        <tr key={`${ev.face_id}-${ev.event}-${ev.video_time_s}-${idx}`} className="hover:bg-slate-800/30">
                          <td className="px-5 py-3.5">
                            <span
                              className={`pill ${
                                ev.event === 'entry'
                                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                  : 'border-violet-500/30 bg-violet-500/10 text-violet-300'
                              }`}
                            >
                              {ev.event}
                            </span>
                          </td>
                          <td className="px-3 py-3.5 font-mono font-semibold text-cyan-300">#{ev.face_id}</td>
                          <td className="px-3 py-3.5 font-mono text-slate-200">{Number(ev.video_time_s).toFixed(2)}s</td>
                          <td className="px-3 py-3.5 font-mono text-xs text-slate-400">[{ev.bbox?.join(', ')}]</td>
                          <td className="px-3 py-3.5 font-mono text-xs text-slate-400">{ev.job_id || selected}</td>
                          <td className="px-5 py-3.5">
                            {ev.crop_available ? (
                              <button
                                onClick={() =>
                                  setModal({
                                    job: selected,
                                    crop: ev.crop,
                                    face_id: ev.face_id,
                                    event: ev.event,
                                    video_time_s: ev.video_time_s,
                                  })
                                }
                                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 p-1 pr-2.5 text-xs text-cyan-300 hover:bg-slate-700"
                              >
                                <img
                                  src={api.cropUrl(selected, ev.crop)}
                                  alt={`Face ${ev.face_id}`}
                                  className="h-8 w-8 rounded object-cover"
                                />
                                Inspect
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs text-amber-300">
                                <ImageIcon size={13} /> Missing file
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 px-5 py-3.5 text-xs text-slate-400">
                  <span>
                    Showing {page * pageSize + 1}–{Math.min((page + 1) * pageSize, total)} of {total} events
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      disabled={page === 0}
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      className="rounded-lg border border-slate-700 px-3 py-1.5 text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <span className="font-mono">
                      Page {page + 1} / {totalPages}
                    </span>
                    <button
                      disabled={page + 1 >= totalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="rounded-lg border border-slate-700 px-3 py-1.5 text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-3 p-5">
                {data.items.map((ev, idx) => (
                  <div
                    key={`${ev.face_id}-${ev.event}-${ev.video_time_s}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/40 p-3.5"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-16 font-mono text-xs font-semibold text-cyan-300">
                        {Number(ev.video_time_s).toFixed(2)}s
                      </div>
                      <span
                        className={`pill ${
                          ev.event === 'entry'
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-violet-500/30 bg-violet-500/10 text-violet-300'
                        }`}
                      >
                        {ev.event}
                      </span>
                      <span className="font-mono text-sm text-white">Face #{ev.face_id}</span>
                      <span className="font-mono text-xs text-slate-500">bbox [{ev.bbox?.join(', ')}]</span>
                    </div>
                    {ev.crop_available ? (
                      <button
                        onClick={() =>
                          setModal({
                            job: selected,
                            crop: ev.crop,
                            face_id: ev.face_id,
                            event: ev.event,
                            video_time_s: ev.video_time_s,
                          })
                        }
                        className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-2.5 py-1 text-xs text-cyan-300 hover:bg-slate-700"
                      >
                        <img
                          src={api.cropUrl(selected, ev.crop)}
                          alt={`Face ${ev.face_id}`}
                          className="h-7 w-7 rounded object-cover"
                        />
                        View crop
                      </button>
                    ) : (
                      <span className="text-xs text-amber-300">Crop missing</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      <CropModal modal={modal} onClose={() => setModal(null)} />
    </>
  )
}
