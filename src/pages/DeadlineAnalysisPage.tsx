import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Gauge,
  Layers,
  TrendingUp,
} from 'lucide-react';
import { KpiCard } from '../components/common/KpiCard';
import { StatusBadge } from '../components/common/StatusBadge';
import {
  DeadlineStatistics,
  SchedulerDataset,
  TaskStatistics,
} from '../types/scheduler';
import { formatMs, formatPct } from '../utils/formatters';

interface DeadlineAnalysisPageProps {
  dataset: SchedulerDataset;
  taskStats: TaskStatistics[];
  deadlineStats: DeadlineStatistics;
}

export const DeadlineAnalysisPage: React.FC<DeadlineAnalysisPageProps> = ({
  dataset,
  taskStats,
  deadlineStats,
}) => {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-bold text-slate-100">
          Deadline Analysis &amp; Violation Evaluation
        </h2>
        <p className="text-xs text-slate-400">
          Formal per-job evaluation using actual supplied/active completion timestamps.
        </p>
      </div>

      {/* Formal Definition Box */}
      <div className="rounded-md border border-[#1f2d42] bg-[#0d1420] p-3.5 font-mono text-xs">
        <span className="font-semibold text-cyan-300">
          DEADLINE MISS CRITERION:{' '}
        </span>
        <span className="text-slate-200">
          Completion Timestamp (finish_ns) &gt; Scheduled Release Timestamp
          (scheduled_release_ns) + Relative Deadline (Di)
        </span>
        <div className="mt-1 text-[11px] text-slate-400">
          Verdicts are evaluated strictly per job record — overload configuration alone does not mark every job as missed (e.g., high-priority Sensor jobs can still satisfy deadlines).
        </div>
      </div>

      {/* Overload Warning */}
      {deadlineStats.isOverloaded && (
        <div className="flex items-start gap-3 rounded-md border border-red-500/50 bg-red-500/10 p-3.5 text-xs text-red-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          <div>
            <div className="font-mono font-bold uppercase tracking-wider text-red-300">
              System Overload Condition Detected
            </div>
            <p className="mt-1 leading-relaxed">
              Estimated CPU demand is{' '}
              <strong className="font-mono">
                {formatPct(deadlineStats.configuredCpuDemandPct)}
              </strong>{' '}
              and{' '}
              <strong className="font-mono">
                {deadlineStats.missedDeadlines}
              </strong>{' '}
              of{' '}
              <strong className="font-mono">{deadlineStats.totalJobs}</strong>{' '}
              recorded jobs violated their relative deadline.
              {dataset.operatingMode === 'SIMULATION' &&
                ' (Illustrative frontend overload dataset — not measured on QNX.)'}
            </p>
          </div>
        </div>
      )}

      {/* Required Summary KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <KpiCard
          label="Total Jobs"
          value={String(deadlineStats.totalJobs)}
          icon={Layers}
        />
        <KpiCard
          label="Successful Jobs"
          value={String(deadlineStats.successfulJobs)}
          icon={CheckCircle2}
          tone="healthy"
        />
        <KpiCard
          label="Missed Deadlines"
          value={String(deadlineStats.missedDeadlines)}
          icon={AlertOctagon}
          tone={deadlineStats.missedDeadlines > 0 ? 'critical' : 'healthy'}
        />
        <KpiCard
          label="Miss Percentage"
          value={formatPct(deadlineStats.deadlineMissPercentage)}
          icon={TrendingUp}
          tone={
            deadlineStats.deadlineMissPercentage > 0 ? 'critical' : 'healthy'
          }
        />
        <KpiCard
          label="Most Missed Task"
          value={deadlineStats.taskWithMostMisses}
          sublabel={
            deadlineStats.taskWithMostMisses === 'NONE'
              ? '0 violations'
              : `${deadlineStats.taskWithMostMissesCount} misses`
          }
          icon={AlertTriangle}
          tone={
            deadlineStats.taskWithMostMisses === 'NONE' ? 'healthy' : 'warning'
          }
        />
        <KpiCard
          label="Avg Response Time"
          value={formatMs(deadlineStats.avgResponseTimeMs)}
          icon={Clock}
        />
        <KpiCard
          label="Max Response Time"
          value={formatMs(deadlineStats.maxResponseTimeMs)}
          icon={Gauge}
          tone={deadlineStats.missedDeadlines > 0 ? 'warning' : 'default'}
        />
      </div>

      {/* Task-by-Task Comparative Analysis Table */}
      <section className="rounded-md border border-[#1f2d42] bg-[#0d1420]">
        <div className="border-b border-[#1f2d42] px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-100">
            Task-by-Task Deadline Compliance Breakdown
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-[#1f2d42] bg-[#090e17] text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Task Name</th>
                <th className="px-4 py-2.5">Priority</th>
                <th className="px-4 py-2.5">Deadline (Di)</th>
                <th className="px-4 py-2.5">Total Jobs</th>
                <th className="px-4 py-2.5">On-Time</th>
                <th className="px-4 py-2.5">Missed</th>
                <th className="px-4 py-2.5">Miss %</th>
                <th className="px-4 py-2.5">Avg RT</th>
                <th className="px-4 py-2.5">Max RT</th>
                <th className="px-4 py-2.5">Min Slack</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a2538] tabular-nums">
              {taskStats.map((stat) => (
                <tr key={stat.task.id} className="hover:bg-[#111a29]">
                  <td className="px-4 py-3 font-semibold text-slate-100">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-sm"
                        style={{ backgroundColor: stat.task.color }}
                      />
                      {stat.task.id}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-cyan-300">
                    {stat.task.priority}
                  </td>
                  <td className="px-4 py-3 text-slate-300">
                    {stat.task.relative_deadline_ms} ms
                  </td>
                  <td className="px-4 py-3 text-slate-200">
                    {stat.completedJobs}
                  </td>
                  <td className="px-4 py-3 text-emerald-300">
                    {stat.successfulJobs}
                  </td>
                  <td
                    className={`px-4 py-3 font-bold ${
                      stat.deadlineMisses > 0
                        ? 'text-red-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {stat.deadlineMisses}
                  </td>
                  <td className="px-4 py-3 text-slate-200">
                    {formatPct(stat.missPercentage)}
                  </td>
                  <td className="px-4 py-3 text-slate-200">
                    {formatMs(stat.avgResponseTimeMs)}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-100">
                    {formatMs(stat.maxResponseTimeMs)}
                  </td>
                  <td
                    className={`px-4 py-3 font-semibold ${
                      stat.minSlackMs !== null && stat.minSlackMs < 0
                        ? 'text-red-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {stat.minSlackMs === null
                      ? 'N/A'
                      : stat.minSlackMs >= 0
                        ? `+${stat.minSlackMs.toFixed(2)} ms`
                        : `${stat.minSlackMs.toFixed(2)} ms`}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={stat.health} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
