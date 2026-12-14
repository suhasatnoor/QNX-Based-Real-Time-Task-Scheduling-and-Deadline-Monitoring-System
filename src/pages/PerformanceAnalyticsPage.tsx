import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Info } from 'lucide-react';
import { SCENARIO_SPECS, TASK_DEFINITIONS } from '../constants/tasks';
import {
  DeadlineStatistics,
  SchedulerDataset,
  TaskId,
  TaskStatistics,
} from '../types/scheduler';
import { formatPct, nsToMs } from '../utils/formatters';

interface PerformanceAnalyticsPageProps {
  dataset: SchedulerDataset;
  taskStats: TaskStatistics[];
  deadlineStats: DeadlineStatistics;
}

const TOOLTIP_STYLE = {
  backgroundColor: '#090e17',
  border: '1px solid #2c405e',
  borderRadius: '4px',
  fontSize: '11px',
  fontFamily: 'JetBrains Mono, Consolas, monospace',
  color: '#e2e8f0',
};

export const PerformanceAnalyticsPage: React.FC<PerformanceAnalyticsPageProps> = ({
  dataset,
  taskStats,
  deadlineStats,
}) => {
  const [rtTaskFilter, setRtTaskFilter] = useState<'ALL' | TaskId>('ALL');

  // Chart A: Response Time vs Deadline across release time (ms)
  const responseSeries = useMemo(() => {
    const filtered =
      rtTaskFilter === 'ALL'
        ? dataset.jobs
        : dataset.jobs.filter((j) => j.task_name === rtTaskFilter);

    // Group by release timestamp or job index so points plot cleanly
    const byTime = new Map<
      number,
      {
        releaseMs: number;
        SENSOR?: number;
        CONTROLLER?: number;
        LOGGER?: number;
      }
    >();

    for (const job of filtered) {
      const relMs = Number(nsToMs(job.scheduled_release_ns).toFixed(2));
      const rtMs = Number(
        nsToMs(job.finish_ns - job.scheduled_release_ns).toFixed(2)
      );
      const existing = byTime.get(relMs) ?? { releaseMs: relMs };
      existing[job.task_name] = rtMs;
      byTime.set(relMs, existing);
    }

    return Array.from(byTime.values()).sort((a, b) => a.releaseMs - b.releaseMs);
  }, [dataset.jobs, rtTaskFilter]);

  // Charts B & C: Avg & Max Response Time comparisons
  const comparisonData = useMemo(() => {
    return taskStats.map((s) => ({
      name: s.task.shortName,
      taskId: s.task.id,
      avgResponseMs:
        s.avgResponseTimeMs !== null
          ? Number(s.avgResponseTimeMs.toFixed(2))
          : 0,
      maxResponseMs:
        s.maxResponseTimeMs !== null
          ? Number(s.maxResponseTimeMs.toFixed(2))
          : 0,
      relativeDeadlineMs: s.task.relative_deadline_ms,
      color: s.task.color,
    }));
  }, [taskStats]);

  // Chart D: Deadline Miss Analysis
  const deadlineBarData = useMemo(() => {
    return taskStats.map((s) => ({
      name: s.task.shortName,
      onTime: s.successfulJobs,
      missed: s.deadlineMisses,
    }));
  }, [taskStats]);

  // Chart E: CPU Demand Analysis U = sum(Ci / Ti)
  const cpuDemandData = useMemo(() => {
    const spec = SCENARIO_SPECS[dataset.scenario];
    const items = taskStats.map((s) => {
      const configuredCi =
        dataset.operatingMode === 'SIMULATION'
          ? spec.workloadsMs[s.task.id]
          : s.avgExecutionSpanMs ?? 0;
      const utilPct = Number(((configuredCi / s.task.period_ms) * 100).toFixed(2));
      return {
        name: s.task.shortName,
        utilizationPct: utilPct,
        formula: `${configuredCi.toFixed(dataset.operatingMode === 'SIMULATION' ? 0 : 2)} / ${s.task.period_ms} ms`,
        color: s.task.color,
      };
    });
    return items;
  }, [dataset.operatingMode, dataset.scenario, taskStats]);

  // Chart F: Task Execution Distribution
  const distributionData = useMemo(() => {
    const spec = SCENARIO_SPECS[dataset.scenario];
    return taskStats.map((s) => {
      const totalSpanMs =
        dataset.operatingMode === 'QNX_LOG_DATA' && !dataset.isAggregateOnly
          ? dataset.jobs
              .filter((j) => j.task_name === s.task.id)
              .reduce(
                (acc, j) => acc + nsToMs(j.finish_ns - j.actual_start_ns),
                0
              )
          : s.completedJobs * spec.workloadsMs[s.task.id];

      return {
        name: s.task.shortName,
        valueMs: Number(totalSpanMs.toFixed(2)),
        jobs: s.completedJobs,
        color: s.task.color,
      };
    });
  }, [dataset.isAggregateOnly, dataset.jobs, dataset.operatingMode, dataset.scenario, taskStats]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-100">
            Performance Analytics &amp; Utilization Modeling
          </h2>
          <p className="text-xs text-slate-400">
            Interactive charts comparing task response times, deadline bounds, CPU demand U = &Sigma;(Ci/Ti), and workload share.
          </p>
        </div>
        <span className="rounded border border-[#1f2d42] bg-[#0d1420] px-2.5 py-1 font-mono text-[11px] text-slate-300">
          Dataset: {dataset.dataSourceLabel}
        </span>
      </div>

      {/* Chart A: Response Time vs Deadline */}
      <section className="rounded-md border border-[#1f2d42] bg-[#0d1420] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              A. Response Time vs Deadline
            </h3>
            <p className="text-[11px] text-slate-400">
              Individual job response time (finish_ns &minus; scheduled_release_ns) plotted against relative deadlines (100 / 200 / 500 ms).
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
            {(['ALL', 'SENSOR', 'CONTROLLER', 'LOGGER'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setRtTaskFilter(t)}
                className={`rounded border px-2 py-1 ${
                  rtTaskFilter === t
                    ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                    : 'border-[#1f2d42] bg-[#080d15] text-slate-300 hover:bg-[#111a29]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {dataset.isAggregateOnly || responseSeries.length === 0 ? (
          <div className="flex h-64 items-center justify-center rounded border border-[#1f2d42] bg-[#080d15] p-4 font-mono text-xs text-slate-400">
            Per-job timestamp records are required to plot the Response Time vs Deadline time-series.
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={responseSeries}
                margin={{ top: 10, right: 20, left: 6, bottom: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1b283d" />
                <XAxis
                  dataKey="releaseMs"
                  stroke="#94a3b8"
                  tick={{ fontSize: 11 }}
                  unit=" ms"
                  label={{
                    value: 'Scheduled Release Time (ms)',
                    position: 'insideBottom',
                    offset: -4,
                    fill: '#94a3b8',
                    fontSize: 11,
                  }}
                />
                <YAxis
                  stroke="#94a3b8"
                  tick={{ fontSize: 11 }}
                  unit=" ms"
                  label={{
                    value: 'Response Time (ms)',
                    angle: -90,
                    position: 'insideLeft',
                    fill: '#94a3b8',
                    fontSize: 11,
                  }}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                {(rtTaskFilter === 'ALL' || rtTaskFilter === 'SENSOR') && (
                  <>
                    <ReferenceLine
                      y={100}
                      stroke="#22d3ee"
                      strokeDasharray="4 4"
                      label={{
                        value: 'Sensor D=100ms',
                        fill: '#22d3ee',
                        fontSize: 10,
                        position: 'insideTopRight',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="SENSOR"
                      name="Sensor Response (ms)"
                      stroke={TASK_DEFINITIONS.SENSOR.color}
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      connectNulls
                    />
                  </>
                )}
                {(rtTaskFilter === 'ALL' || rtTaskFilter === 'CONTROLLER') && (
                  <>
                    <ReferenceLine
                      y={200}
                      stroke="#3b82f6"
                      strokeDasharray="4 4"
                      label={{
                        value: 'Controller D=200ms',
                        fill: '#3b82f6',
                        fontSize: 10,
                        position: 'insideTopRight',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="CONTROLLER"
                      name="Controller Response (ms)"
                      stroke={TASK_DEFINITIONS.CONTROLLER.color}
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      connectNulls
                    />
                  </>
                )}
                {(rtTaskFilter === 'ALL' || rtTaskFilter === 'LOGGER') && (
                  <>
                    <ReferenceLine
                      y={500}
                      stroke="#818cf8"
                      strokeDasharray="4 4"
                      label={{
                        value: 'Logger D=500ms',
                        fill: '#818cf8',
                        fontSize: 10,
                        position: 'insideTopRight',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="LOGGER"
                      name="Logger Response (ms)"
                      stroke={TASK_DEFINITIONS.LOGGER.color}
                      strokeWidth={2}
                      dot={{ r: 4 }}
                      connectNulls
                    />
                  </>
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Charts B & C */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-md border border-[#1f2d42] bg-[#0d1420] p-4">
          <h3 className="text-sm font-semibold text-slate-100">
            B. Average Response Time Comparison
          </h3>
          <p className="mb-3 text-[11px] text-slate-400">
            Mean completion latency across Sensor, Controller, and Logger (ms).
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={comparisonData}
                margin={{ top: 10, right: 16, left: 6, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1b283d" />
                <XAxis dataKey="name" stroke="#94a3b8" tick={{ fontSize: 11 }} />
                <YAxis stroke="#94a3b8" tick={{ fontSize: 11 }} unit=" ms" />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar
                  dataKey="avgResponseMs"
                  name="Avg Response Time (ms)"
                  radius={[3, 3, 0, 0]}
                >
                  {comparisonData.map((entry) => (
                    <Cell key={entry.taskId} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-md border border-[#1f2d42] bg-[#0d1420] p-4">
          <h3 className="text-sm font-semibold text-slate-100">
            C. Maximum Response Time vs Relative Deadline
          </h3>
          <p className="mb-3 text-[11px] text-slate-400">
            Worst observed response time compared against configured deadline bound (ms).
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={comparisonData}
                margin={{ top: 10, right: 16, left: 6, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1b283d" />
                <XAxis dataKey="name" stroke="#94a3b8" tick={{ fontSize: 11 }} />
                <YAxis stroke="#94a3b8" tick={{ fontSize: 11 }} unit=" ms" />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar
                  dataKey="maxResponseMs"
                  name="Max Observed RT (ms)"
                  fill="#f59e0b"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="relativeDeadlineMs"
                  name="Relative Deadline (ms)"
                  fill="#334155"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Charts D & E */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-md border border-[#1f2d42] bg-[#0d1420] p-4">
          <h3 className="text-sm font-semibold text-slate-100">
            D. Deadline Miss Analysis
          </h3>
          <p className="mb-3 text-[11px] text-slate-400">
            Completed on-time jobs vs deadline misses per periodic thread.
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={deadlineBarData}
                margin={{ top: 10, right: 16, left: 6, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1b283d" />
                <XAxis dataKey="name" stroke="#94a3b8" tick={{ fontSize: 11 }} />
                <YAxis
                  stroke="#94a3b8"
                  tick={{ fontSize: 11 }}
                  allowDecimals={false}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar
                  dataKey="onTime"
                  name="Completed On Time (jobs)"
                  stackId="a"
                  fill="#10b981"
                />
                <Bar
                  dataKey="missed"
                  name="Missed Deadlines (jobs)"
                  stackId="a"
                  fill="#ef4444"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-md border border-[#1f2d42] bg-[#0d1420] p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                E. CPU Demand Analysis — U = &Sigma;(Ci / Ti)
              </h3>
              <p className="text-[11px] text-slate-400">
                Configured workload utilization estimate vs actual observed span occupancy.
              </p>
            </div>
            <div className="rounded border border-[#1f2d42] bg-[#080d15] px-2 py-1 font-mono text-[11px]">
              Total Est:{' '}
              <strong
                className={
                  deadlineStats.configuredCpuDemandPct > 100
                    ? 'text-red-400'
                    : 'text-emerald-400'
                }
              >
                {formatPct(deadlineStats.configuredCpuDemandPct)}
              </strong>{' '}
              | Obs Span:{' '}
              <strong className="text-cyan-300">
                {formatPct(deadlineStats.observedSpanUtilizationPct)}
              </strong>
            </div>
          </div>

          <div className="mt-2 h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={cpuDemandData}
                margin={{ top: 10, right: 16, left: 6, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1b283d" />
                <XAxis dataKey="name" stroke="#94a3b8" tick={{ fontSize: 11 }} />
                <YAxis stroke="#94a3b8" tick={{ fontSize: 11 }} unit="%" />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <ReferenceLine
                  y={100}
                  stroke="#ef4444"
                  strokeDasharray="4 4"
                  label={{
                    value: '100% Core Capacity',
                    fill: '#ef4444',
                    fontSize: 10,
                    position: 'insideTopRight',
                  }}
                />
                <Bar
                  dataKey="utilizationPct"
                  name="Task Demand Ci/Ti (%)"
                  radius={[3, 3, 0, 0]}
                >
                  {cpuDemandData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-2 flex items-start gap-2 rounded border border-[#1f2d42] bg-[#080d15] p-2 font-mono text-[10px] text-slate-400">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
            <span>
              <strong>Configured Estimate vs Observed CPU:</strong> Theoretical demand &Sigma;(Ci/Ti) uses task parameters (Normal: 8/100 + 20/200 + 35/500 = 25.0%, ref ~24%; Overload: 70/100 + 110/200 + 260/500 = 177.0%), whereas Observed Span Utilization measures active execution over the recorded timeline horizon.
            </span>
          </div>
        </section>
      </div>

      {/* Chart F: Task Execution Distribution */}
      <section className="rounded-md border border-[#1f2d42] bg-[#0d1420] p-4">
        <h3 className="text-sm font-semibold text-slate-100">
          F. Task Execution Workload Distribution
        </h3>
        <p className="mb-3 text-[11px] text-slate-400">
          Share of total cumulative execution time (ms) contributed by Sensor, Controller, and Logger.
        </p>
        <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-2">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={distributionData}
                  dataKey="valueMs"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={88}
                  paddingAngle={3}
                >
                  {distributionData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-2.5 font-mono text-xs">
            {distributionData.map((item) => {
              const totalMs = distributionData.reduce(
                (acc, x) => acc + x.valueMs,
                0
              );
              const pct = totalMs > 0 ? (item.valueMs / totalMs) * 100 : 0;
              return (
                <div
                  key={item.name}
                  className="rounded border border-[#1f2d42] bg-[#080d15] p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-semibold text-slate-100">
                      <span
                        className="h-2.5 w-2.5 rounded-sm"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.name}
                    </span>
                    <span className="text-cyan-300 tabular-nums">
                      {item.valueMs.toFixed(1)} ms ({pct.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded bg-slate-800">
                    <div
                      className="h-full"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
