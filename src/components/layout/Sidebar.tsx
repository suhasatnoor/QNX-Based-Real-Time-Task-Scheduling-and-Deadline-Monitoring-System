import React from 'react';
import {
  Activity,
  AlertOctagon,
  BarChart3,
  Cpu,
  FileSpreadsheet,
  GanttChartSquare,
  Info,
  LayoutDashboard,
  Sliders,
  X,
} from 'lucide-react';
import { NavPageId } from '../../types/scheduler';

interface SidebarProps {
  activePage: NavPageId;
  onSelectPage: (page: NavPageId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  missedDeadlines: number;
  operatingMode: 'SIMULATION' | 'QNX_LOG_DATA';
}

const NAV_ITEMS: Array<{
  id: NavPageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  tag?: string;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'task-monitor', label: 'Task Monitor', icon: Activity },
  { id: 'timeline', label: 'Scheduling Timeline', icon: GanttChartSquare },
  { id: 'analytics', label: 'Performance Analytics', icon: BarChart3 },
  { id: 'deadline-analysis', label: 'Deadline Analysis', icon: AlertOctagon },
  { id: 'scenarios', label: 'Test Scenarios', icon: Sliders },
  { id: 'logs', label: 'Execution Logs', icon: FileSpreadsheet },
  { id: 'about', label: 'About Project', icon: Info },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onSelectPage,
  mobileOpen,
  onCloseMobile,
  missedDeadlines,
  operatingMode,
}) => {
  const navContent = (
    <div className="flex h-full flex-col border-r border-[#1f2d42] bg-[#0a101a]">
      <div className="flex items-center justify-between border-b border-[#1f2d42] px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded border border-cyan-500/40 bg-cyan-500/10 text-cyan-300">
            <Cpu className="h-4 w-4" />
          </div>
          <div>
            <div className="font-mono text-xs font-bold tracking-wider text-slate-100">
              QNX-RTOS MON
            </div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              Deadline Telemetry
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-3">
        <div className="mb-2 px-2 font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-500">
          Monitoring Views
        </div>
        <nav className="space-y-1" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectPage(item.id);
                  onCloseMobile();
                }}
                className={`flex w-full items-center justify-between rounded px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                  isActive
                    ? 'border border-cyan-500/40 bg-cyan-500/10 text-cyan-200'
                    : 'border border-transparent text-slate-300 hover:bg-[#111a29] hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 ${
                      isActive ? 'text-cyan-300' : 'text-slate-400'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {item.id === 'deadline-analysis' && missedDeadlines > 0 && (
                  <span className="rounded bg-red-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-red-300 tabular-nums">
                    {missedDeadlines}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[#1f2d42] bg-[#080d15] p-3">
        <div className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
          Runtime Architecture
        </div>
        <div className="mt-1.5 space-y-1 font-mono text-[11px] text-slate-300">
          <div className="flex justify-between">
            <span className="text-slate-500">Target OS:</span>
            <span>QNX Neutrino</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Policy:</span>
            <span className="text-cyan-300">SCHED_RR</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Source:</span>
            <span
              className={
                operatingMode === 'QNX_LOG_DATA'
                  ? 'text-emerald-300'
                  : 'text-amber-300'
              }
            >
              {operatingMode === 'QNX_LOG_DATA' ? 'QNX LOG' : 'SIMULATION'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop rail */}
      <aside className="hidden w-60 shrink-0 lg:block">{navContent}</aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 max-w-[80vw]">{navContent}</aside>
        </div>
      )}
    </>
  );
};
