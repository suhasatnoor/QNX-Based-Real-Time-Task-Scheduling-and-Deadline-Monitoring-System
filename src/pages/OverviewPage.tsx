import React from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Gauge,
  Layers,
  Server,
  ShieldAlert,
} from 'lucide-react';
import { SCENARIO_SPECS, TASK_DEFINITIONS } from '../constants/tasks';
import {
  DeadlineStatistics,
  SchedulerDataset,
  TaskId,
  TaskStatistics,
} from '../types/scheduler';
import { formatMs, formatPct } from '../utils/formatters';
import { KpiCard } from '../components/common/KpiCard';
import { StatusBadge } from '../components/common/StatusBadge';

interface OverviewPageProps {
  dataset: SchedulerDataset;
  taskStats: TaskStatistics[];
  deadlineStats: DeadlineStatistics;
  onSelectTaskForMonitor: (taskId: TaskId) => void;
  onNavigate: (page: 'task-monitor' | 'logs' | 'scenarios' | 'timeline') => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  dataset,
  taskStats,
  deadlineStats,
  onSelectTaskForMonitor,
  onNavigate,
}) => {
  const isSimulation = dataset.operatingMode === 'SIMULATION';
  const scenarioSpec = SCENARIO_SPECS[dataset.scenario];

  return (
    <div className="space-y-4">
      {/* Top 6 KPI cards */}
      <section aria-label="Key performance indicators">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-widest text-slate-400">
            System Telemetry Summary
          </h2>
          <span className="font-mono text-[11px] text-slate-400">
            Policy: {dataset.schedulingPolicy} | Epoch Window: 2000 ms (2 Major Cycles)
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
          <KpiCard
            label="Total Tasks"
            value={String(dataset.configuredTaskCount)}
            sublabel="Periodic POSIX Threads"
            icon={Layers}
            tone="cyan"
          />
          <KpiCard
            label="Total Jobs Executed"
            value={String(deadlineStats.totalJobs)}
            sublabel={`${deadlineStats.successfulJobs} on-time completions`}
            icon={Activity}
            tone="default"
          />
          <KpiCard
            label="Total Deadline Misses"
            value={String(deadlineStats.missedDeadlines)}
            sublabel={
              deadlineStats.totalJobs > 0
                ? `${formatPct(deadlineStats.deadlineMissPercentage)} miss rate`
                : 'No records'
            }
            icon={AlertTriangle}
            tone={deadlineStats.missedDeadlines > 0 ? 'critical' : 'healthy'}
          />
          <KpiCard
            label="Average Response Time"
            value={formatMs(deadlineStats.avgResponseTimeMs)}
            sublabel="Across all recorded jobs"
            icon={Clock}
            tone="default"
          />
          <KpiCard
            label="Maximum Response Time"
            value={formatMs(deadlineStats.maxResponseTimeMs)}
            sublabel="Worst observed completion"
            icon={Gauge}
            tone={
              deadlineStats.missedDeadlines > 0 ? 'warning' : 'default'
            }
          />
          <KpiCard
            label="CPU Demand"
            value={formatPct(deadlineStats.configuredCpuDemandPct)}
            sublabel={
              isSimulation && scenarioSpec.promptReferenceNote
                ? 'Sum(Ci/Ti): 8%+10%+7%'
                : `Observed span: ${formatPct(deadlineStats.observedSpanUtilizationPct)}`
            }
            icon={Cpu}
            tone={
              deadlineStats.configuredCpuDemandPct > 100
                ? 'critical'
                : 'healthy'
            }
          />
        </div>
      </section>

      {/* Task Health Indicators & System Status Panel */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* Configured Periodic Task Health Matrix */}
        <section className="rounded-md border border-[#1f2d42] bg-[#0d1420] xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f2d42] px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Periodic Task Health Indicators
              </h3>
              <p className="text-[11px] text-slate-400">
                Click any task row to inspect detailed response metrics in Task Monitor
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('timeline')}
              className="rounded border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 font-mono text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/20"
            >
              Open Scheduling Timeline &rarr;
            </button>
          </div>

          <div className="divide-y divide-[#1f2d42]">
            {taskStats.map((stat) => {
              const def = TASK_DEFINITIONS[stat.task.id];
              const workloadLabel =
                stat.configuredWorkloadMs !== null
                  ? `${stat.configuredWorkloadMs} ms`
                  : stat.avgExecutionSpanMs !== null
                    ? `${stat.avgExecutionSpanMs.toFixed(2)} ms avg`
                    : 'N/A';

              return (
                <button
                  key={def.id}
                  type="button"
                  onClick={() => {
                    onSelectTaskForMonitor(def.id);
                    onNavigate('task-monitor');
                  }}
                  className="flex w-full flex-col gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#111a29] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className="mt-1 h-8 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: def.color }}
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-100">
                          {def.displayName}
                        </span>
                        <StatusBadge status={stat.health} />
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-slate-400">
                        <span>Priority: {def.priority}</span>
                        <span>Period: {def.period_ms} ms</span>
                        <span>Rel. Deadline: {def.relative_deadline_ms} ms</span>
                        <span>
                          {isSimulation ? 'Sim Workload' : 'Obs. Span'}:{' '}
                          {workloadLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4 border-t border-[#1f2d42] pt-2 font-mono text-right sm:border-t-0 sm:pt-0">
                    <div>
                      <div className="text-[10px] uppercase text-slate-500">
                        Jobs
                      </div>
                      <div className="text-xs font-semibold text-slate-200 tabular-nums">
                        {stat.completedJobs}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-slate-500">
                        Misses
                      </div>
                      <div
                        className={`text-xs font-semibold tabular-nums ${
                          stat.deadlineMisses > 0
                            ? 'text-red-400'
                            : 'text-emerald-400'
                        }`}
                      >
                        {stat.deadlineMisses}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-slate-500">
                        Max RT
                      </div>
                      <div className="text-xs font-semibold text-slate-200 tabular-nums">
                        {formatMs(stat.maxResponseTimeMs)}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* System Status Panel */}
        <section className="flex flex-col justify-between rounded-md border border-[#1f2d42] bg-[#0d1420] p-4">
          <div>
            <div className="flex items-center gap-2 border-b border-[#1f2d42] pb-2.5">
              <Server className="h-4 w-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-slate-100">
                System Status Panel
              </h3>
            </div>

            <dl className="mt-3 space-y-2.5 font-mono text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">Operating Mode</dt>
                <dd
                  className={`font-semibold ${
                    isSimulation ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                >
                  {isSimulation ? 'SIMULATION' : 'QNX LOG DATA'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">Data Source</dt>
                <dd className="max-w-[190px] truncate text-right text-slate-200">
                  {isSimulation
                    ? 'Illustrative dataset'
                    : `Imported (${dataset.dataSource === 'IMPORTED_CSV' ? 'CSV' : 'JSON'})`}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">Scheduling Policy</dt>
                <dd className="text-cyan-300">{dataset.schedulingPolicy}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">Configured Task Count</dt>
                <dd className="text-slate-200">{dataset.configuredTaskCount}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">Data Validation Status</dt>
                <dd className="flex items-center gap-1 text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{dataset.validation.statusLabel}</span>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">QNX Connection</dt>
                <dd className="text-slate-400">Offline (Not Connected)</dd>
              </div>
            </dl>

            {deadlineStats.isOverloaded && (
              <div className="mt-4 rounded border border-red-500/40 bg-red-500/10 p-2.5 text-[11px] text-red-200">
                <div className="flex items-center gap-1.5 font-mono font-semibold text-red-300">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>OVERLOAD / VIOLATION ALERT</span>
                </div>
                <p className="mt-1 leading-relaxed text-red-200/90">
                  Active dataset reflects CPU demand of{' '}
                  <strong className="font-mono">
                    {formatPct(deadlineStats.configuredCpuDemandPct)}
                  </strong>{' '}
                  with{' '}
                  <strong className="font-mono">
                    {deadlineStats.missedDeadlines}
                  </strong>{' '}
                  recorded deadline miss(es).
                </p>
              </div>
            )}

            {isSimulation && scenarioSpec.promptReferenceNote && (
              <div className="mt-3 rounded border border-slate-700/70 bg-[#090e17] p-2.5 text-[11px] text-slate-400">
                <span className="font-mono font-semibold text-cyan-300">
                  Utilization Math Check:{' '}
                </span>
                {scenarioSpec.promptReferenceNote}
              </div>
            )}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#1f2d42] pt-3">
            <button
              type="button"
              onClick={() => onNavigate('scenarios')}
              className="rounded border border-[#2c405e] bg-[#111a29] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#172336]"
            >
              Switch Scenario
            </button>
            <button
              type="button"
              onClick={() => onNavigate('logs')}
              className="rounded border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20"
            >
              Import QNX Log
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
