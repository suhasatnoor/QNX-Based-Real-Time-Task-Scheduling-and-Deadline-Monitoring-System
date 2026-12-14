import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Database,
  Menu,
  Radio,
  ShieldCheck,
} from 'lucide-react';
import { SchedulerDataset } from '../../types/scheduler';

interface TopBarProps {
  dataset: SchedulerDataset;
  bridgeStatus: 'checking' | 'online' | 'offline';
  onOpenMobileNav: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  dataset,
  bridgeStatus,
  onOpenMobileNav,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const formattedDate = now.toLocaleDateString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
  const formattedTime = now.toLocaleTimeString('en-GB', {
    hour12: false,
  });

  const isSimulation = dataset.operatingMode === 'SIMULATION';
  const modeLabel = isSimulation
    ? `SIMULATION — ${dataset.scenario} MODE`
    : 'QNX LOG DATA';

  return (
    <header className="sticky top-0 z-20 border-b border-[#1f2d42] bg-[#0a101a]/95 backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileNav}
            className="rounded border border-[#1f2d42] bg-[#111a29] p-1.5 text-slate-300 hover:bg-[#172336] lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-sm font-bold tracking-tight text-slate-100 sm:text-base">
                QNX Real-Time Task Scheduler
              </h1>
              <span className="rounded border border-blue-500/40 bg-blue-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-blue-300">
                QNX Neutrino RTOS
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Task Scheduling &amp; Deadline Monitoring System — Visualization &amp; Analytics Frontend
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Bridge API status, distinct from a live QNX kernel connection */}
          <div
            title="Shows whether the local Windows CSV relay API is reachable. ONLINE means the dashboard can receive uploaded QNX run logs; it does not mean a live QNX kernel/debugger session is active."
            className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[11px] ${
              bridgeStatus === 'online'
                ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-300'
                : bridgeStatus === 'checking'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  : 'border-slate-600/60 bg-slate-900/90 text-slate-300'
            }`}
          >
            <Radio className={`h-3.5 w-3.5 ${
              bridgeStatus === 'online'
                ? 'text-emerald-400'
                : bridgeStatus === 'checking'
                  ? 'text-amber-300'
                  : 'text-slate-400'
            }`} />
            <span>
              BRIDGE API: {bridgeStatus.toUpperCase()}
            </span>
          </div>

          {/* Current operating mode */}
          <div
            className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[11px] font-semibold ${
              isSimulation
                ? dataset.scenario === 'OVERLOAD'
                  ? 'border-red-500/45 bg-red-500/10 text-red-300'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                : 'border-emerald-500/45 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            <span>MODE: {modeLabel}</span>
          </div>

          {/* Clock */}
          <div className="inline-flex items-center gap-1.5 rounded border border-[#1f2d42] bg-[#0d1420] px-2.5 py-1 font-mono text-[11px] text-slate-300 tabular-nums">
            <Clock className="h-3.5 w-3.5 text-cyan-400" />
            <span>
              {formattedDate} {formattedTime}
            </span>
          </div>
        </div>
      </div>

      {/* Prominent non-misleading data source strip */}
      {isSimulation ? (
        <div className="flex items-center justify-between gap-2 border-t border-amber-500/25 bg-amber-500/10 px-4 py-1.5 font-mono text-[11px] text-amber-200 lg:px-6">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span className="font-semibold tracking-wide">
              {dataset.disclaimerBanner}
            </span>
          </div>
          <span className="hidden text-amber-300/80 sm:inline">
            Frontend deterministic model only — import CSV/JSON logs under Execution Logs for QNX VM measurements
          </span>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 border-t border-emerald-500/25 bg-emerald-500/10 px-4 py-1.5 font-mono text-[11px] text-emerald-200 lg:px-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
            <span>
              ACTIVE QNX LOG DATA: <strong>{dataset.importedFileName}</strong> (
              {dataset.validation.acceptedRecords} validated job records)
            </span>
          </div>
          <span className="hidden text-emerald-300/80 sm:inline">
            Timestamps &amp; deadline verdicts computed strictly from imported log
          </span>
        </div>
      )}
    </header>
  );
};
