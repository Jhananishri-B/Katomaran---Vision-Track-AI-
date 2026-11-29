import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, HardDrive, Lock, Settings2, ShieldCheck } from 'lucide-react'
import * as api from '../api'
import { ErrorBox, LoadingPanel, PageIntro } from '../components/UI'

export default function SystemPage() {
  const [config, setConfig] = useState(null)
  const [health, setHealth] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([api.getConfig(), api.getHealth()])
      .then(([c, h]) => {
        if (!active) return
        setConfig(c)
        setHealth(h)
        setLoading(false)
      })
      .catch((e) => {
        if (!active) return
        setError(api.errorMessage(e, 'Failed to read system health & configuration'))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const healthRows = health
    ? [
        ['API status', health.status === 'ok' ? 'Healthy' : 'Degraded', health.status === 'ok'],
        ['Pipeline launch ready', health.can_launch_pipeline ? 'Ready' : 'Blocked', health.can_launch_pipeline],
        ['Pipeline entrypoint (run.py)', health.pipeline_available ? 'Present' : 'Missing', health.pipeline_available],
        ['Default config (config_final_candidate.json)', health.config_available ? 'Present' : 'Missing', health.config_available],
        ['Detector weights (yolov8n-face.onnx)', health.detector_model_available ? 'Present' : 'Missing', health.detector_model_available],
        ['Recognizer weights (w600k_mbf.onnx)', health.recognizer_model_available ? 'Present' : 'Missing', health.recognizer_model_available],
        ['OpenCV (cv2)', health.opencv_available ? 'Installed' : 'Missing', health.opencv_available],
        ['ONNX Runtime', health.onnxruntime_available ? 'Installed' : 'Missing', health.onnxruntime_available],
      ]
    : []

  const configRows = config
    ? [
        [
          'Active detector model',
          `${config.models?.detector} (${config.model_files?.detector ? `${config.model_sizes_mb?.detector} MB` : 'Missing'})`,
        ],
        [
          'Active recognizer model',
          `${config.models?.recognizer} (${config.model_files?.recognizer ? `${config.model_sizes_mb?.recognizer} MB` : 'Missing'})`,
        ],
        ['Execution provider', config.execution_provider],
        ['Detector input size', `${config.det_input_size} × ${config.det_input_size}`],
        ['Detection frame skip', config.detection_frame_skip],
        ['Detector intra-op threads', config.detector_intra_op_threads],
        ['Recognizer threads', config.num_threads],
        ['Detection confidence', config.det_conf],
        ['Minimum face size', `${config.min_face_px} px`],
        ['Registration quality threshold', config.registration_min_quality],
        ['Match threshold (cosine)', config.match_threshold],
        ['Track max age', `${config.track_max_age_s}s`],
        ['Exit grace period', `${config.exit_grace_s}s`],
        ['Image writer queue capacity', config.image_queue_capacity],
      ]
    : []

  return (
    <>
      <PageIntro
        eyebrow="Configuration & system health"
        title="Validated pipeline settings & readiness"
        description="Configuration values are read-only from config_final_candidate.json so the validated benchmark parameters cannot be silently altered from the UI."
      />

      <ErrorBox error={error} />

      {loading ? (
        <LoadingPanel label="Checking model weights, runtime dependencies, and config…" />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
          <div className="space-y-6">
            <div className="panel p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-white">Backend & pipeline readiness</h3>
                  <p className="mt-1 text-xs text-slate-500">Live checks on run.py, weights, and Python environment</p>
                </div>
                <ShieldCheck className={health?.can_launch_pipeline ? 'text-emerald-400' : 'text-amber-400'} size={20} />
              </div>

              <div className="mt-5 space-y-2.5">
                {healthRows.map(([label, value, ok]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/35 px-4 py-3"
                  >
                    <span className="text-sm text-slate-300">{label}</span>
                    <span className={`flex items-center gap-2 text-xs font-semibold ${ok ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {ok ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                      {value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {health && (
              <div className="panel p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-white">Runtime & managed storage</h3>
                    <p className="mt-1 text-xs text-slate-500">Isolated UI storage under ui/backend/storage</p>
                  </div>
                  <HardDrive className="text-cyan-300" size={19} />
                </div>
                <div className="mt-4 space-y-3 text-xs">
                  <div className="flex flex-col gap-1 rounded-xl border border-slate-800 bg-slate-950/35 p-3.5">
                    <span className="text-slate-500">Python executable for subprocesses</span>
                    <code className="break-all font-mono text-slate-200">{health.python_executable}</code>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-slate-800 bg-slate-950/35 p-3.5">
                      <span className="text-slate-500">Managed storage used</span>
                      <div className="mt-1 font-mono text-sm font-semibold text-white">
                        {health.storage?.used_mb ?? 0} MB
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950/35 p-3.5">
                      <span className="text-slate-500">Disk free space</span>
                      <div className="mt-1 font-mono text-sm font-semibold text-emerald-300">
                        {health.storage?.free_gb ?? '—'} GB
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="panel p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-white">Active model configuration</h3>
                <p className="mt-1 text-xs text-slate-500">Read-only · {config?.config_name || 'config_final_candidate.json'}</p>
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800 px-3 py-1 text-xs text-slate-300">
                <Lock size={12} className="text-cyan-300" />
                Read-only
              </div>
            </div>

            <div className="mt-5 space-y-3">
              {configRows.map(([label, value]) => (
                <div
                  key={label}
                  className="flex items-center justify-between gap-4 border-b border-slate-800/70 pb-3 text-sm last:border-b-0 last:pb-0"
                >
                  <span className="text-slate-400">{label}</span>
                  <span className="text-right font-mono text-xs text-slate-100">{String(value)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
