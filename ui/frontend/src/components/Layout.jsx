import { useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import {
  Activity,
  BarChart3,
  CircleDot,
  Gauge,
  LayoutDashboard,
  Library,
  Menu,
  Play,
  Settings2,
  Users,
} from 'lucide-react'

export const navItems = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/library', label: 'Video library', icon: Library },
  { to: '/analysis', label: 'Run analysis', icon: Play },
  { to: '/events', label: 'Visitor events', icon: Activity },
  { to: '/visitors', label: 'Visitor management', icon: Users },
  { to: '/performance', label: 'Performance', icon: Gauge },
  { to: '/evaluation', label: 'Evaluation results', icon: BarChart3 },
  { to: '/system', label: 'Config & health', icon: Settings2 },
]

export function Layout({ health, activeJob, children }) {
  const location = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)
  const current = navItems.find((item) => item.to === location.pathname) || navItems[0]
  const isHealthy = health?.can_launch_pipeline

  return (
    <div className="min-h-screen text-slate-100">
      <aside
        className={`${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } fixed inset-y-0 left-0 z-30 flex w-72 flex-col border-r border-slate-800 bg-[#091522] px-5 py-6 transition-transform lg:translate-x-0`}
      >
        <div className="flex items-center gap-3 px-2">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-400 text-slate-950 shadow-lg shadow-cyan-500/20">
            <CircleDot size={22} />
          </div>
          <div>
            <div className="font-bold tracking-tight text-white">VisionTrack</div>
            <div className="text-xs text-slate-500">CPU Visitor Analytics</div>
          </div>
        </div>

        <div className="mt-8 px-2 text-[10px] font-bold uppercase tracking-[.22em] text-slate-500">
          Navigation
        </div>
        <nav className="mt-3 flex-1 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-cyan-400/10 text-cyan-300'
                      : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'
                  }`
                }
              >
                <Icon size={18} />
                <span>{item.label}</span>
                {item.to === '/evaluation' && (
                  <span className="ml-auto rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                    2 FAIL
                  </span>
                )}
                {item.to === '/analysis' && activeJob && (
                  <span className="ml-auto flex items-center gap-1 rounded-full bg-cyan-400/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400" />
                    Active
                  </span>
                )}
              </NavLink>
            )
          })}
        </nav>

        <div className="mt-4 panel p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <span
              className={`h-2 w-2 rounded-full ${
                health === null
                  ? 'bg-slate-500'
                  : isHealthy
                  ? 'bg-emerald-400 shadow-[0_0_12px_#34d399]'
                  : 'bg-amber-400 shadow-[0_0_12px_#fbbf24]'
              }`}
            />
            {health === null
              ? 'Connecting to API…'
              : isHealthy
              ? 'CPU pipeline ready'
              : 'Pipeline degraded'}
          </div>
          <div className="mt-2 text-xs leading-5 text-slate-500">
            YOLOv8n-face + ArcFace · config_final_candidate.json
          </div>
        </div>
      </aside>

      {mobileOpen && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-20 bg-slate-950/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <main className="min-h-screen lg:pl-72">
        <header className="sticky top-0 z-10 flex h-20 items-center justify-between border-b border-slate-800/80 bg-[#07111f]/85 px-5 backdrop-blur-xl lg:px-10">
          <div className="flex items-center gap-3">
            <button
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>
            <div>
              <div className="text-xs text-slate-500">Katomaran Hackathon · Visitor Counter</div>
              <h1 className="text-lg font-semibold text-white">{current.label}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {activeJob && (
              <Link
                to="/analysis"
                className="hidden items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200 sm:flex"
              >
                <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-400" />
                Running: {activeJob.source_name}
              </Link>
            )}
            <div className="hidden items-center gap-2 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs text-slate-400 md:flex">
              <span className={`h-2 w-2 rounded-full ${isHealthy ? 'bg-emerald-400' : 'bg-amber-400'}`} />
              CPUExecutionProvider
            </div>
            <Link
              to="/system"
              title="System health & configuration"
              className="grid h-9 w-9 place-items-center rounded-full border border-slate-700 bg-slate-800 text-xs font-bold text-cyan-300 hover:border-cyan-400/50"
            >
              KT
            </Link>
          </div>
        </header>

        <div className="grid-bg min-h-[calc(100vh-5rem)] px-5 py-8 lg:px-10">{children}</div>
      </main>
    </div>
  )
}
