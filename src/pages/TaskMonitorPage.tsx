import React from 'react';
import { Activity, Clock, Cpu, Hash, Layers } from 'lucide-react';
import { StatusBadge } from '../components/common/StatusBadge';
import {
  JobRecord,
  SchedulerDataset,
  TaskId,
  TaskStatistics,
} from '../types/scheduler';
import { formatMs, nsToMs } from '../utils/formatters';

interface TaskMonitorPageProps {
  dataset: SchedulerDataset;
  taskStats: TaskStatistics[];
  selectedTaskId: TaskId;
  onSelectTask: (taskId: TaskId) => void;
}

export const TaskMonitorPage: React.FC<TaskMonitorPageProps> = ({
  dataset,
  taskStats,
  selectedTaskId,
  onSelectTask,
}) => {
  const selectedStat =
    taskStats.find((t) => t.task.id === selectedTaskId) ?? taskStats[0];

  const selectedJobs: JobRecord[] = dataset.jobs.filter(
    (j) => j.task_name === selectedStat.task.id
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-100">
            Task Monitor — Periodic POSIX Threads
          </h2>
          <p className="text-xs text-slate-400">
            Select any task panel below to inspect per-job execution timing, dispatch latency, and deadline slack.
          </p>
        </div>
        <span className="rounded border border-[#1f2d42] bg-[#0d1420] px-2.5 py-1 font-mono text-[11px] text-slate-300">
          Policy: {dataset.schedulingPolicy} | Monotonic Clock: CLOCK_MONOTONIC
        </span>
      </div>

      {/* Three Individual Technical Panels */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {taskStats.map((stat) => {
          const isSelected = stat.task.id === selectedStat.task.id;
          return (
            <button
              key={stat.task.id}
              type="button"
              onClick={() => onSelectTask(stat.task.id)}
              className={`rounded-md border p-4 text-left transition-all ${
                isSelected
                  ? 'border-cyan-400/70 bg-[#111c2d] ring-1 ring-cyan-400/30'
                  : 'border-[#1f2d42] bg-[#0d1420] hover:border-[#2c405e] hover:bg-[#111a29]'
              }`}
            >
              <div className="flex items-start justify-between gap-2 border-b border-[#1f2d42] pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-sm"
                      style={{ backgroundColor: stat.task.color }}
                    />
                    <span className="font-mono text-xs font-bold tracking-wider text-slate-100">
                      {stat.task.displayName}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {stat.task.description}
                  </p>
                </div>
                <StatusBadge status={stat.health} />
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 font-mono text-xs">
                <div>
                  <dt className="text-[10px] uppercase text-slate-500">
                    Thread ID
                  </dt>
                  <dd className="text-slate-200 tabular-nums">
                    {stat.threadId !== null
                      ? `TID #${stat.threadId}`
                      : 'N/A (Not supplied)'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase text-slate-500">
                    Priority
                  </dt>
                  <dd className="font-semibold text-cyan-300 tabular-nums">
                    {stat.task.priority} ({stat.task.schedulingPolicy})
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase text-slate-500">
                    Period (Ti)
                  </dt>
                  <dd className="text-slate-200 tabular-nums">
                    {stat.task.period_ms} ms
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase text-slate-500">
                    Rel. Deadline (Di)
                  </dt>
                  <dd className="text-slate-200 tabular-nums">
                    {stat.task.relative_deadline_ms} ms
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase text-slate-500">
                    {dataset.operatingMode === 'SIMULATION'
                      ? 'Configured Workload'
                      : 'Obs. Avg Exec Span'}
                  </dt>
                  <dd className="text-slate-200 tabular-nums">
                    {stat.configuredWorkloadMs !== null
                      ? `${stat.configuredWorkloadMs} ms`
                      : formatMs(stat.avgExecutionSpanMs)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase text-slate-500">
                    Completed Jobs
                  </dt>
                  <dd className="font-semibold text-slate-100 tabular-nums">
                    {stat.completedJobs}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase text-slate-500">
                    Deadline Misses
                  </dt>
                  <dd
                    className={`font-semibold tabular-nums ${
                      stat.deadlineMisses > 0
                        ? 'text-red-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {stat.deadlineMisses}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase text-slate-500">
                    Avg / Max Response
                  </dt>
                  <dd className="text-slate-100 tabular-nums">
                    {formatMs(stat.avgResponseTimeMs)} /{' '}
                    {formatMs(stat.maxResponseTimeMs)}
                  </dd>
                </div>
              </dl>

              <div className="mt-3 flex items-center justify-between border-t border-[#1f2d42] pt-2.5 font-mono text-[10px] text-slate-400">
                <span>
                  {isSelected ? 'ACTIVE INSPECTION TARGET' : 'Click to inspect jobs'}
                </span>
                <span className="text-cyan-300">
                  Min Slack: {formatMs(stat.minSlackMs)}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Task Deep Inspector */}
      <section className="rounded-md border border-[#1f2d42] bg-[#0d1420]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f2d42] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Activity
              className="h-4 w-4"
              style={{ color: selectedStat.task.color }}
            />
            <h3 className="text-sm font-semibold text-slate-100">
              Inspector: {selectedStat.task.displayName}
            </h3>
            <StatusBadge status={selectedStat.health} />
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono text-xs text-slate-300">
            <span className="inline-flex items-center gap-1">
              <Hash className="h-3.5 w-3.5 text-slate-400" />
              Jobs: {selectedStat.completedJobs}
            </span>
            <span className="inline-flex items-center gap-1">
              <Cpu className="h-3.5 w-3.5 text-slate-400" />
              Demand Share: {selectedStat.configuredUtilizationPct.toFixed(1)}%
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              Min / Avg / Max RT: {formatMs(selectedStat.minResponseTimeMs)} /{' '}
              {formatMs(selectedStat.avgResponseTimeMs)} /{' '}
              {formatMs(selectedStat.maxResponseTimeMs)}
            </span>
          </div>
        </div>

        {dataset.isAggregateOnly ? (
          <div className="p-6 text-center font-mono text-xs text-slate-400">
            Aggregate-only JSON summary imported — per-job dispatch timestamps are not included in aggregate records.
          </div>
        ) : selectedJobs.length === 0 ? (
          <div className="p-6 text-center font-mono text-xs text-slate-400">
            <Layers className="mx-auto mb-2 h-5 w-5 text-slate-500" />
            No job records available for {selectedStat.task.id} in the active dataset.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-[#1f2d42] bg-[#090e17] text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Job ID</th>
                  <th className="px-4 py-2.5">Release (ms)</th>
                  <th className="px-4 py-2.5">Actual Start (ms)</th>
                  <th className="px-4 py-2.5">Finish (ms)</th>
                  <th className="px-4 py-2.5">Deadline (ms)</th>
                  <th className="px-4 py-2.5">Dispatch Delay</th>
                  <th className="px-4 py-2.5">Response Time</th>
                  <th className="px-4 py-2.5">Slack</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a2538] tabular-nums">
                {selectedJobs.map((job) => {
                  const releaseMs = nsToMs(job.scheduled_release_ns);
                  const startMs = nsToMs(job.actual_start_ns);
                  const finishMs = nsToMs(job.finish_ns);
                  const deadlineMs = nsToMs(job.deadline_ns);
                  const dispatchMs = startMs - releaseMs;
                  const responseMs = finishMs - releaseMs;
                  const slackMs = deadlineMs - finishMs;

                  return (
                    <tr
                      key={`${job.task_name}-${job.job_id}`}
                      className={
                        job.deadline_missed
                          ? 'bg-red-500/5 hover:bg-red-500/10'
                          : 'hover:bg-[#111a29]'
                      }
                    >
                      <td className="px-4 py-2 font-semibold text-slate-200">
                        #{job.job_id}
                      </td>
                      <td className="px-4 py-2 text-slate-300">
                        {releaseMs.toFixed(2)}
                      </td>
                      <td className="px-4 py-2 text-slate-300">
                        {startMs.toFixed(2)}
                      </td>
                      <td className="px-4 py-2 text-slate-200">
                        {finishMs.toFixed(2)}
                      </td>
                      <td className="px-4 py-2 text-slate-400">
                        {deadlineMs.toFixed(2)}
                      </td>
                      <td className="px-4 py-2 text-slate-300">
                        {dispatchMs.toFixed(3)} ms
                      </td>
                      <td className="px-4 py-2 font-semibold text-cyan-300">
                        {responseMs.toFixed(2)} ms
                      </td>
                      <td
                        className={`px-4 py-2 font-semibold ${
                          slackMs < 0 ? 'text-red-400' : 'text-emerald-400'
                        }`}
                      >
                        {slackMs >= 0 ? `+${slackMs.toFixed(2)}` : slackMs.toFixed(2)}{' '}
                        ms
                      </td>
                      <td className="px-4 py-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            job.deadline_missed
                              ? 'bg-red-500/20 text-red-300'
                              : 'bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {job.deadline_missed ? 'DEADLINE MISS' : 'ON TIME'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
