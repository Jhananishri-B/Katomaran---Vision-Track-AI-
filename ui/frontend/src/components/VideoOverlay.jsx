import { useEffect, useState, useRef, useCallback } from 'react';
import * as api from '../api';
import { X, Users, AlertTriangle, Play, Pause } from 'lucide-react';

/**
 * VideoOverlay renders a video element (with automatic OpenCV frame-player fallback
 * for browser-unsupported codecs like HEVC/H.265) and draws bounding-box + unique
 * visitor ID overlays synchronized with playback and seeking.
 */
export default function VideoOverlay({ jobId, videoId, videoUrl, onClose }) {
  const videoRef = useRef(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [videoDims, setVideoDims] = useState({ width: 0, height: 0 });
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [boxes, setBoxes] = useState([]);

  // Fallback OpenCV frame-player state (used automatically for HEVC / unsupported codecs)
  const [fallbackMode, setFallbackMode] = useState(false);
  const [fallbackPlaying, setFallbackPlaying] = useState(false);
  const [frameSrc, setFrameSrc] = useState('');
  const fallbackTimerRef = useRef(null);

  // Load all events for the job (backend max limit per page is 500).
  useEffect(() => {
    let active = true;
    async function loadAllEvents() {
      setLoading(true);
      setError('');
      try {
        const all = [];
        let offset = 0;
        const limit = 500;
        while (true) {
          const res = await api.getJobEvents(jobId, { offset, limit, sort_order: 'asc' });
          const items = res.items ?? [];
          all.push(...items);
          if (all.length >= (res.total ?? 0) || items.length < limit) break;
          offset += limit;
        }
        if (active) setEvents(all);
      } catch (e) {
        if (active) setError(api.errorMessage(e, 'Failed to load bounding-box events'));
      } finally {
        if (active) setLoading(false);
      }
    }
    loadAllEvents();
    return () => {
      active = false;
    };
  }, [jobId]);

  // Load video metadata (native resolution & duration) for fallback mode / SVG scaling
  useEffect(() => {
    if (!videoId) return;
    let active = true;
    api
      .getVideo(videoId)
      .then((info) => {
        if (!active) return;
        if (info.duration_s) setDuration((d) => d || info.duration_s);
        if (info.resolution && info.resolution.includes('x')) {
          const [w, h] = info.resolution.split('x').map(Number);
          if (w > 0 && h > 0) {
            setVideoDims((prev) => (prev.width > 0 ? prev : { width: w, height: h }));
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [videoId]);

  const updateBoxes = useCallback(
    (timeSec) => {
      setCurrentTime(timeSec);
      const WINDOW = 0.6;
      const visible = events.filter(
        (e) => Array.isArray(e.bbox) && e.bbox.length === 4 && Math.abs(e.video_time_s - timeSec) <= WINDOW
      );
      setBoxes(visible);
    },
    [events]
  );

  // Update frameSrc whenever currentTime changes in fallbackMode
  useEffect(() => {
    if (!fallbackMode || !videoId) return;
    setFrameSrc(api.videoFrameUrl(videoId, currentTime));
  }, [fallbackMode, videoId, currentTime]);

  // Smooth playback loop for fallback mode
  const handleFallbackImgLoad = () => {
    if (!fallbackMode || !fallbackPlaying) return;
    fallbackTimerRef.current = setTimeout(() => {
      setCurrentTime((prev) => {
        const next = prev + 0.25;
        if (duration > 0 && next >= duration) {
          setFallbackPlaying(false);
          return duration;
        }
        updateBoxes(next);
        return next;
      });
    }, 120);
  };

  useEffect(() => {
    if (!fallbackPlaying && fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
    }
    return () => {
      if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current);
    };
  }, [fallbackPlaying]);

  // Smooth updates while native <video> is playing
  useEffect(() => {
    if (fallbackMode) return;
    let rafId = null;
    const tick = () => {
      if (videoRef.current && !videoRef.current.paused && !videoRef.current.ended) {
        updateBoxes(videoRef.current.currentTime);
        rafId = requestAnimationFrame(tick);
      }
    };
    const video = videoRef.current;
    if (!video) return;
    const onPlay = () => {
      rafId = requestAnimationFrame(tick);
    };
    const onPause = () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('ended', onPause);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('ended', onPause);
    };
  }, [updateBoxes, fallbackMode]);

  const handleLoadedMetadata = () => {
    if (!videoRef.current) return;
    const vw = videoRef.current.videoWidth || 0;
    const vh = videoRef.current.videoHeight || 0;
    if (videoRef.current.duration && Number.isFinite(videoRef.current.duration)) {
      setDuration(videoRef.current.duration);
    }
    // Chrome/Edge report videoWidth === 0 for HEVC/H.265 streams they cannot decode
    if (vw === 0 || vh === 0) {
      setFallbackMode(true);
      return;
    }
    setVideoDims({ width: vw, height: vh });
    updateBoxes(videoRef.current.currentTime || 0);
  };

  const handleVideoError = () => {
    if (videoId) setFallbackMode(true);
  };

  const handleTimeUpdate = () => {
    if (!videoRef.current || fallbackMode) return;
    updateBoxes(videoRef.current.currentTime);
  };

  const seekToTime = (t) => {
    const clamped = Math.max(0, duration > 0 ? Math.min(t, duration) : t);
    updateBoxes(clamped);
    if (!fallbackMode && videoRef.current) {
      videoRef.current.currentTime = clamped;
    }
  };

  const uniqueCount = new Set(events.map((e) => e.face_id)).size;
  const canDraw = videoDims.width > 0 && videoDims.height > 0;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/90 p-4 backdrop-blur-sm">
      <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col rounded-2xl border border-slate-800 bg-[#0d1828] p-5 shadow-2xl">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg bg-slate-800 p-2 text-slate-300 hover:bg-slate-700"
          aria-label="Close overlay"
        >
          <X size={16} />
        </button>

        <div className="mb-3 flex flex-wrap items-center gap-3 pr-10 text-sm text-cyan-300">
          <Users size={16} className="text-cyan-300" />
          <span className="font-semibold">
            Bounding-box overlay — {loading ? 'Loading…' : `${uniqueCount} unique visitor${uniqueCount !== 1 ? 's' : ''}`}
          </span>
          <span className="font-mono text-xs text-slate-400">
            t={currentTime.toFixed(2)}s · {boxes.length} active box{boxes.length !== 1 ? 'es' : ''}
            {fallbackMode ? ' · OpenCV frame decoder' : ''}
          </span>
        </div>

        {error && (
          <div className="mb-3 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            <AlertTriangle size={14} />
            {error}
          </div>
        )}

        {!videoUrl && !videoId ? (
          <div className="grid h-64 place-items-center rounded-xl bg-black/60 text-sm text-slate-400">
            Video stream unavailable (RTSP live streams do not have a stored video file).
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="relative flex justify-center overflow-hidden rounded-xl bg-black">
              {!fallbackMode ? (
                <video
                  ref={videoRef}
                  src={videoUrl}
                  controls
                  preload="metadata"
                  onLoadedMetadata={handleLoadedMetadata}
                  onError={handleVideoError}
                  onTimeUpdate={handleTimeUpdate}
                  onSeeked={handleTimeUpdate}
                  className="max-h-[58vh] w-full object-contain"
                />
              ) : (
                <img
                  src={frameSrc || api.videoFrameUrl(videoId, currentTime)}
                  alt="Decoded video frame"
                  onLoad={handleFallbackImgLoad}
                  className="max-h-[58vh] w-full object-contain select-none"
                />
              )}

              {canDraw && (
                <svg
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  viewBox={`0 0 ${videoDims.width} ${videoDims.height}`}
                  preserveAspectRatio="xMidYMid meet"
                >
                  {boxes.map((e, i) => {
                    const [x1, y1, x2, y2] = e.bbox;
                    const w = Math.max(1, x2 - x1);
                    const h = Math.max(1, y2 - y1);
                    const color = e.event === 'entry' ? '#22d3ee' : '#f59e0b';
                    const strokeW = Math.max(2, videoDims.width / 450);
                    const fontSize = Math.max(16, Math.round(videoDims.width / 55));
                    return (
                      <g key={`${e.face_id}-${e.event}-${e.video_time_s}-${i}`}>
                        <rect
                          x={x1}
                          y={y1}
                          width={w}
                          height={h}
                          fill="none"
                          stroke={color}
                          strokeWidth={strokeW}
                        />
                        <rect
                          x={x1}
                          y={Math.max(0, y1 - fontSize - 6)}
                          width={Math.max(w, fontSize * 5)}
                          height={fontSize + 6}
                          fill={color}
                          rx="3"
                        />
                        <text
                          x={x1 + 5}
                          y={Math.max(fontSize, y1 - 5)}
                          fill="#020617"
                          fontSize={fontSize}
                          fontWeight="bold"
                          fontFamily="monospace"
                        >
                          ID #{e.face_id} ({e.event})
                        </text>
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>

            {fallbackMode && (
              <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2">
                <button
                  onClick={() => setFallbackPlaying((p) => !p)}
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-cyan-400 text-slate-950 hover:bg-cyan-300"
                  aria-label={fallbackPlaying ? 'Pause' : 'Play'}
                >
                  {fallbackPlaying ? <Pause size={15} /> : <Play size={15} />}
                </button>
                <span className="font-mono text-xs text-slate-300">{currentTime.toFixed(1)}s</span>
                <input
                  type="range"
                  min={0}
                  max={duration || 60}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => {
                    setFallbackPlaying(false);
                    seekToTime(Number(e.target.value));
                  }}
                  className="h-1.5 flex-1 cursor-pointer accent-cyan-400"
                />
                <span className="font-mono text-xs text-slate-500">{(duration || 0).toFixed(1)}s</span>
              </div>
            )}
          </div>
        )}

        {events.length > 0 && (
          <div className="mt-3">
            <div className="mb-1.5 text-xs font-medium text-slate-400">
              Click any detected person event to jump to their bounding box:
            </div>
            <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto pr-1">
              {events.map((ev, idx) => {
                const isActive = Math.abs(ev.video_time_s - currentTime) <= 0.6;
                return (
                  <button
                    key={`${ev.face_id}-${ev.event}-${ev.video_time_s}-${idx}`}
                    onClick={() => {
                      setFallbackPlaying(false);
                      seekToTime(ev.video_time_s);
                    }}
                    className={`rounded-lg border px-2.5 py-1 font-mono text-xs transition ${
                      isActive
                        ? 'border-cyan-400 bg-cyan-400/20 text-cyan-200'
                        : 'border-slate-700 bg-slate-900/80 text-slate-300 hover:border-slate-500 hover:text-white'
                    }`}
                  >
                    #{ev.face_id} · {ev.event} · {ev.video_time_s.toFixed(2)}s
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
