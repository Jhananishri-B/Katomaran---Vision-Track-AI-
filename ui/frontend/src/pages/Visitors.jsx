import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Image as ImageIcon, ShieldAlert, Users } from 'lucide-react'
import * as api from '../api'
import {
  CropModal,
  Empty,
  ErrorBox,
  LoadingPanel,
  PageIntro,
  RunSelector,
  formatDate,
} from '../components/UI'

export default function VisitorsPage({ jobs, referenceRuns, jobsError }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [selected, setSelected] = useState(() => searchParams.get('job') || '')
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
    if (!selected) return
    let active = true
    setLoading(true)
    api
      .getJobVisitors(selected)
      .then((res) => {
        if (!active) return
        setData(res)
        setError('')
      })
      .catch((e) => {
        if (!active) return
        setError(api.errorMessage(e, 'Failed to read visitors from SQLite database'))
        setData(null)
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [selected])

  const handleSelect = (id) => {
    setSelected(id)
    if (id) setSearchParams({ job: id })
    else setSearchParams({})
  }

  return (
    <>
      <PageIntro
        eyebrow="Visitor management"
        title="Registered anonymous visitors"
        description="Read directly from the job's visitors.db SQLite database. Raw 512-float ArcFace embedding BLOBs are strictly excluded from all API responses."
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

      <div className="mb-6 flex items-start gap-3 rounded-xl border border-cyan-500/20 bg-cyan-500/[0.06] p-4 text-xs leading-5 text-cyan-100">
        <ShieldAlert size={18} className="mt-0.5 shrink-0 text-cyan-300" />
        <div>
          <strong>Anonymous identifier notice:</strong> Each <code className="text-cyan-200">face_id</code> is an
          anonymous, system-generated cluster identifier scoped to a single run&apos;s SQLite gallery. It does not
          represent a verified real-world person&apos;s identity.
        </div>
      </div>

      {!selected ? (
        <Empty
          title="Select a processing job"
          text="Choose a UI job or validated reference run above to inspect registered visitors from visitors.db."
        />
      ) : loading ? (
        <LoadingPanel label="Querying visitors.db…" />
      ) : !data?.items?.length ? (
        <Empty
          title="No registered visitors"
          text="The faces table in visitors.db contains 0 rows for this run (for example, a zero-event video where no track cleared the quality gate)."
        />
      ) : (
        <div className="panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-800 p-5">
            <div className="flex items-center gap-2 font-semibold text-white">
              <Users size={18} className="text-cyan-300" />
              {data.total} registered visitors
            </div>
            <span className="font-mono text-xs text-slate-400">Source: {selected}/visitors.db</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Face ID</th>
                  <th className="px-3 py-3.5">Registration timestamp</th>
                  <th className="px-3 py-3.5">First observed</th>
                  <th className="px-3 py-3.5">Last observed</th>
                  <th className="px-3 py-3.5">Entries</th>
                  <th className="px-3 py-3.5">Exits</th>
                  <th className="px-5 py-3.5">Associated face crops</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.items.map((v) => {
                  const crops = v.crop_details || []
                  return (
                    <tr key={v.face_id} className="hover:bg-slate-800/30">
                      <td className="px-5 py-4 font-mono font-semibold text-cyan-300">#{v.face_id}</td>
                      <td className="px-3 py-4 text-xs text-slate-300">
                        <div>{formatDate(v.registration_timestamp)}</div>
                        {v.registration_video_time != null && (
                          <div className="mt-0.5 font-mono text-slate-500">
                            at video {Number(v.registration_video_time).toFixed(2)}s
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-4 font-mono text-slate-200">
                        {v.first_observed_time == null ? '—' : `${Number(v.first_observed_time).toFixed(2)}s`}
                      </td>
                      <td className="px-3 py-4 font-mono text-slate-200">
                        {v.last_observed_time == null ? '—' : `${Number(v.last_observed_time).toFixed(2)}s`}
                      </td>
                      <td className="px-3 py-4 font-semibold text-emerald-300">{v.entries}</td>
                      <td className="px-3 py-4 font-semibold text-violet-300">{v.exits}</td>
                      <td className="px-5 py-4">
                        {crops.length ? (
                          <div className="flex flex-wrap gap-2">
                            {crops.map((c, idx) =>
                              c.available ? (
                                <button
                                  key={`${c.crop}-${idx}`}
                                  onClick={() =>
                                    setModal({
                                      job: selected,
                                      crop: c.crop,
                                      face_id: v.face_id,
                                      event: c.event,
                                      video_time_s: c.video_time_s,
                                    })
                                  }
                                  title={`${c.event} at ${Number(c.video_time_s).toFixed(2)}s`}
                                  className="group relative overflow-hidden rounded-lg border border-slate-700 bg-slate-900 p-0.5 hover:border-cyan-400"
                                >
                                  <img
                                    src={api.cropUrl(selected, c.crop)}
                                    alt={`Visitor ${v.face_id} ${c.event}`}
                                    className="h-10 w-10 rounded object-cover"
                                  />
                                  <span
                                    className={`block text-[9px] font-semibold uppercase ${
                                      c.event === 'entry' ? 'text-emerald-300' : 'text-violet-300'
                                    }`}
                                  >
                                    {c.event}
                                  </span>
                                </button>
                              ) : (
                                <span
                                  key={`${c.crop}-${idx}`}
                                  className="inline-flex items-center gap-1 rounded-lg border border-amber-500/20 bg-amber-500/10 px-2 py-1 text-xs text-amber-300"
                                >
                                  <ImageIcon size={12} /> Missing
                                </span>
                              )
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">No crops recorded</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <CropModal modal={modal} onClose={() => setModal(null)} />
    </>
  )
}
