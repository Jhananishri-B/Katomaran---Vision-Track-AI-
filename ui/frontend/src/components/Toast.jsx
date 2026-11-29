import { createContext, useCallback, useContext, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'

const ToastContext = createContext(null)

const toneStyles = {
  success: {
    wrap: 'border-emerald-500/30 bg-[#0b1f1c]/95 text-emerald-100',
    icon: CheckCircle2,
    iconColor: 'text-emerald-400',
  },
  error: {
    wrap: 'border-rose-500/30 bg-[#231018]/95 text-rose-100',
    icon: AlertTriangle,
    iconColor: 'text-rose-400',
  },
  warning: {
    wrap: 'border-amber-500/30 bg-[#231b0e]/95 text-amber-100',
    icon: AlertTriangle,
    iconColor: 'text-amber-400',
  },
  info: {
    wrap: 'border-cyan-500/30 bg-[#0b1b2b]/95 text-cyan-100',
    icon: Info,
    iconColor: 'text-cyan-400',
  },
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const notify = useCallback((message, { title, tone = 'info', duration = 4500 } = {}) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    setToasts((prev) => [...prev.slice(-4), { id, message, title, tone }])
    if (duration > 0) {
      setTimeout(() => dismiss(id), duration)
    }
    return id
  }, [dismiss])

  return (
    <ToastContext.Provider value={{ notify, dismiss }}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0">
        {toasts.map((t) => {
          const style = toneStyles[t.tone] || toneStyles.info
          const Icon = style.icon
          return (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-4 shadow-2xl backdrop-blur-xl transition-all ${style.wrap}`}
            >
              <Icon size={18} className={`mt-0.5 shrink-0 ${style.iconColor}`} />
              <div className="min-w-0 flex-1">
                {t.title && <div className="text-xs font-semibold uppercase tracking-wider opacity-90">{t.title}</div>}
                <div className="mt-0.5 text-sm leading-5">{t.message}</div>
              </div>
              <button
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X size={14} />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
