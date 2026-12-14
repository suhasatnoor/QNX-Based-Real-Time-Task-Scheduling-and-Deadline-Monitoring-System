import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Info,
  Sliders,
  Zap,
} from 'lucide-react';
import { SCENARIO_SPECS, TASK_DEFINITIONS, TASK_ORDER } from '../constants/tasks';
import { createSimulationDataset } from '../data/simulationDatasets';
import { dataProvider } from '../services/DataProvider';
import { ScenarioId, SchedulerDataset } from '../types/scheduler';
import { formatMs, formatPct } from '../utils/formatters';

interface TestScenariosPageProps {
  dataset: SchedulerDataset;
  onSelectScenario: (scenario: ScenarioId) => void;
}

export const TestScenariosPage: React.FC<TestScenariosPageProps> = ({
  dataset,
  onSelectScenario,
}) => {
  // Deterministic preview metrics for side-by-side comparison
  const normalPreview = React.useMemo(() => {
    const ds = createSimulationDataset('NORMAL');
    return {
      dataset: ds,
      stats: dataProvider.getDeadlineStatistics(ds),
    };
  }, []);

  const overloadPreview = React.useMemo(() => {
    const ds = createSimulationDataset('OVERLOAD');
    return {
      dataset: ds,
      stats: dataProvider.getDeadlineStatistics(ds),
    };
  }, []);

  const isSim = dataset.operatingMode === 'SIMULATION';

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-bold text-slate-100">
          Test Scenarios — Illustrative Frontend Datasets
        </h2>
        <p className="text-xs text-slate-400">
          Switch between deterministic Normal Mode and Overload Mode demonstration datasets.
        </p>
      </div>

      {/* Explicit non-execution disclaimer */}
      <div className="flex items-start gap-3 rounded-md border border-cyan-500/35 bg-cyan-500/10 p-3.5 text-xs text-cyan-100">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />
        <div>
          <div className="font-mono font-semibold uppercase tracking-wider text-cyan-300">
            Frontend Dataset Control Only
          </div>
          <p className="mt-1 leading-relaxed text-slate-200">
            Scenario selection switches the <strong>illustrative frontend simulation dataset only</strong>.
            It does <strong>not</strong> execute Embedded C code inside VMware or modify live QNX Neutrino thread scheduling.
            {!isSim && (
              <span className="mt-1 block text-amber-200">
                Note: An imported QNX log ({dataset.importedFileName}) is currently active. Switching scenarios will ask for confirmation before replacing it.
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Interactive Scenario Selector Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {(['NORMAL', 'OVERLOAD'] as ScenarioId[]).map((scenarioId) => {
          const spec = SCENARIO_SPECS[scenarioId];
          const isCurrent = isSim && dataset.scenario === scenarioId;
          const isOverload = scenarioId === 'OVERLOAD';
          const preview = isOverload ? overloadPreview : normalPreview;

          return (
            <div
              key={scenarioId}
              className={`flex flex-col justify-between rounded-md border p-4 transition-colors ${
                isCurrent
                  ? isOverload
                    ? 'border-red-500/60 bg-[#18121a]'
                    : 'border-emerald-500/60 bg-[#0d191a]'
                  : 'border-[#1f2d42] bg-[#0d1420]'
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f2d42] pb-3">
                  <div className="flex items-center gap-2">
                    {isOverload ? (
                      <AlertTriangle className="h-4 w-4 text-red-400" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    )}
                    <h3 className="font-mono text-sm font-bold text-slate-100">
                      {spec.label}
                    </h3>
                  </div>
                  <span
                    className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                      isOverload
                        ? 'border-red-500/45 bg-red-500/15 text-red-300'
                        : 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {spec.badge}
                  </span>
                </div>

                <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                  {spec.description}
                </p>

                <div className="mt-3 rounded border border-[#1f2d42] bg-[#080d15] p-3 font-mono text-xs">
                  <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Configured Task Workloads (Ci) &amp; Periods (Ti)
                  </div>
                  <div className="space-y-1.5">
                    {TASK_ORDER.map((tId) => {
                      const def = TASK_DEFINITIONS[tId];
                      const c = spec.workloadsMs[tId];
                      const u = ((c / def.period_ms) * 100).toFixed(1);
                      return (
                        <div
                          key={tId}
                          className="flex items-center justify-between text-slate-300"
                        >
                          <span>
                            {def.shortName} (Prio {def.priority})
                          </span>
                          <span>
                            {c} ms / {def.period_ms} ms ={' '}
                            <strong className="text-cyan-300">{u}%</strong>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-2.5 flex items-center justify-between border-t border-[#1f2d42] pt-2 font-bold">
                    <span className="text-slate-300">Total Utilization U = &Sigma;(Ci/Ti)</span>
                    <span
                      className={
                        isOverload ? 'text-red-400' : 'text-emerald-400'
                      }
                    >
                      {formatPct(spec.configuredUtilizationPct)}
                    </span>
                  </div>
                  {spec.promptReferenceNote && (
                    <div className="mt-1.5 text-[10px] text-slate-400">
                      {spec.promptReferenceNote}
                    </div>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-[11px]">
                  <div className="rounded border border-[#1f2d42] bg-[#090f18] p-2">
                    <div className="text-[10px] text-slate-500">Illustrative Jobs</div>
                    <div className="font-semibold text-slate-200">
                      {preview.stats.totalJobs}
                    </div>
                  </div>
                  <div className="rounded border border-[#1f2d42] bg-[#090f18] p-2">
                    <div className="text-[10px] text-slate-500">Deadline Misses</div>
                    <div
                      className={`font-semibold ${
                        preview.stats.missedDeadlines > 0
                          ? 'text-red-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {preview.stats.missedDeadlines} (
                      {formatPct(preview.stats.deadlineMissPercentage)})
                    </div>
                  </div>
                  <div className="rounded border border-[#1f2d42] bg-[#090f18] p-2">
                    <div className="text-[10px] text-slate-500">Max Response</div>
                    <div className="font-semibold text-slate-200">
                      {formatMs(preview.stats.maxResponseTimeMs)}
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectScenario(scenarioId)}
                disabled={isCurrent}
                className={`mt-4 flex w-full items-center justify-center gap-2 rounded border px-3 py-2 font-mono text-xs font-semibold transition-colors ${
                  isCurrent
                    ? 'cursor-default border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                    : isOverload
                      ? 'border-red-500/50 bg-red-500/15 text-red-200 hover:bg-red-500/25'
                      : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                }`}
              >
                {isOverload ? (
                  <Zap className="h-3.5 w-3.5" />
                ) : (
                  <Sliders className="h-3.5 w-3.5" />
                )}
                <span>
                  {isCurrent
                    ? `ACTIVE DATASET (${spec.label})`
                    : `Activate ${spec.label} Dataset`}
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Side-by-Side Scenario Comparison Matrix */}
      <section className="rounded-md border border-[#1f2d42] bg-[#0d1420]">
        <div className="flex items-center gap-2 border-b border-[#1f2d42] px-4 py-3">
          <Cpu className="h-4 w-4 text-cyan-400" />
          <h3 className="text-sm font-semibold text-slate-100">
            Normal Mode vs Overload Mode — Side-by-Side Comparison
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-[#1f2d42] bg-[#090e17] text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Parameter / Metric</th>
                <th className="px-4 py-2.5 text-emerald-300">Normal Mode (Illustrative)</th>
                <th className="px-4 py-2.5 text-red-300">Overload Mode (Illustrative)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a2538] tabular-nums">
              <tr>
                <td className="px-4 py-2.5 text-slate-300">Sensor Workload (100 ms)</td>
                <td className="px-4 py-2.5 text-slate-100">8 ms (8.0%)</td>
                <td className="px-4 py-2.5 text-slate-100">70 ms (70.0%)</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 text-slate-300">Controller Workload (200 ms)</td>
                <td className="px-4 py-2.5 text-slate-100">20 ms (10.0%)</td>
                <td className="px-4 py-2.5 text-slate-100">110 ms (55.0%)</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 text-slate-300">Logger Workload (500 ms)</td>
                <td className="px-4 py-2.5 text-slate-100">35 ms (7.0%)</td>
                <td className="px-4 py-2.5 text-slate-100">260 ms (52.0%)</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 text-slate-300">Configured CPU Utilization U</td>
                <td className="px-4 py-2.5 font-semibold text-emerald-300">
                  25.0% (Prompt ref: ~24%)
                </td>
                <td className="px-4 py-2.5 font-semibold text-red-300">177.0%</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 text-slate-300">Illustrative Jobs / Misses</td>
                <td className="px-4 py-2.5 text-emerald-300">
                  {normalPreview.stats.totalJobs} jobs /{' '}
                  {normalPreview.stats.missedDeadlines} misses (0.0%)
                </td>
                <td className="px-4 py-2.5 text-red-300">
                  {overloadPreview.stats.totalJobs} jobs /{' '}
                  {overloadPreview.stats.missedDeadlines} misses (
                  {formatPct(overloadPreview.stats.deadlineMissPercentage)})
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 text-slate-300">Average Response Time</td>
                <td className="px-4 py-2.5 text-slate-100">
                  {formatMs(normalPreview.stats.avgResponseTimeMs)}
                </td>
                <td className="px-4 py-2.5 text-slate-100">
                  {formatMs(overloadPreview.stats.avgResponseTimeMs)}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 text-slate-300">Maximum Response Time</td>
                <td className="px-4 py-2.5 text-slate-100">
                  {formatMs(normalPreview.stats.maxResponseTimeMs)}
                </td>
                <td className="px-4 py-2.5 text-red-300">
                  {formatMs(overloadPreview.stats.maxResponseTimeMs)}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 text-slate-300">Priority Starvation Behavior</td>
                <td className="px-4 py-2.5 text-slate-300">
                  All priorities meet deadlines comfortably
                </td>
                <td className="px-4 py-2.5 text-slate-300">
                  Sensor (Prio 30) meets deadlines; Controller (20) &amp; Logger (10) miss
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
