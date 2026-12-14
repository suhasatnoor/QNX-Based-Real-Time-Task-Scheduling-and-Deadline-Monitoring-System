import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Info,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { TASK_DEFINITIONS, TASK_ORDER } from '../constants/tasks';
import { createSimulationDataset } from '../data/simulationDatasets';
import { JobRecord, SchedulerDataset, TaskId } from '../types/scheduler';
import { nsToMs } from '../utils/formatters';

interface SchedulingTimelinePageProps {
  dataset: SchedulerDataset;
}

const PRESET_WINDOWS: Array<{ label: string; startMs: number; endMs: number }> = [
  { label: '0 – 500 ms', startMs: 0, endMs: 500 },
  { label: '0 – 1000 ms (1 Cycle)', startMs: 0, endMs: 1000 },
  { label: '0 – 2000 ms (2 Cycles)', startMs: 0, endMs: 2000 },
];

export const SchedulingTimelinePage: React.FC<SchedulingTimelinePageProps> = ({
  dataset,
}) => {
  // When aggregate-only log is loaded, display an illustrative reference timeline clearly labeled
  const timelineJobs = useMemo<JobRecord[]>(() => {
    if (dataset.isAggregateOnly) {
      return createSimulationDataset(dataset.scenario).jobs;
    }
    return dataset.jobs;
  }, [dataset]);

  const dataExtentMs = useMemo(() => {
    if (timelineJobs.length === 0) return 2000;
    const minRelease = Math.min(
      ...timelineJobs.map((j) => nsToMs(j.scheduled_release_ns))
    );
    const maxEnd = Math.max(
      ...timelineJobs.map((j) => Math.max(nsToMs(j.finish_ns), nsToMs(j.deadline_ns)))
    );
    return {
      minMs: Math.max(0, Math.floor(minRelease)),
      maxMs: Math.max(500, Math.ceil(maxEnd / 100) * 100),
    };
  }, [timelineJobs]);

  const extentMin =
    typeof dataExtentMs === 'number' ? 0 : dataExtentMs.minMs;
  const extentMax =
    typeof dataExtentMs === 'number' ? dataExtentMs : dataExtentMs.maxMs;

  const [windowStartMs, setWindowStartMs] = useState<number>(0);
  const [windowEndMs, setWindowEndMs] = useState<number>(
    Math.min(2000, extentMax)
  );
  const [hoveredJob, setHoveredJob] = useState<JobRecord | null>(null);
  const [hoveredSeg, setHoveredSeg] = useState<{
    startMs: number;
    endMs: number;
  } | null>(null);

  // Sync window cleanly if dataset bounds change significantly
  React.useEffect(() => {
    setWindowStartMs(extentMin);
    setWindowEndMs(Math.max(extentMin + 500, Math.min(extentMax, 2000)));
    setHoveredJob(null);
    setHoveredSeg(null);
  }, [dataset.id, extentMin, extentMax]);

  const spanMs = Math.max(50, windowEndMs - windowStartMs);

  const handleZoomIn = () => {
    if (spanMs <= 100) return;
    const center = windowStartMs + spanMs / 2;
    const nextSpan = Math.max(100, Math.round(spanMs * 0.6));
    const nextStart = Math.max(extentMin, Math.round(center - nextSpan / 2));
    setWindowStartMs(nextStart);
    setWindowEndMs(Math.min(extentMax, nextStart + nextSpan));
  };

  const handleZoomOut = () => {
    const center = windowStartMs + spanMs / 2;
    const nextSpan = Math.min(
      extentMax - extentMin,
      Math.round(spanMs * 1.5)
    );
    const nextStart = Math.max(extentMin, Math.round(center - nextSpan / 2));
    const nextEnd = Math.min(extentMax, nextStart + nextSpan);
    setWindowStartMs(Math.max(extentMin, nextEnd - nextSpan));
    setWindowEndMs(nextEnd);
  };

  const handleReset = () => {
    setWindowStartMs(extentMin);
    setWindowEndMs(extentMax);
  };

  // Axis grid ticks (8–10 crisp subdivisions)
  const ticks = useMemo(() => {
    const count = 8;
    const step = spanMs / count;
    return Array.from({ length: count + 1 }, (_, i) =>
      Math.round(windowStartMs + i * step)
    );
  }, [windowStartMs, spanMs]);

  const toPct = (ms: number): number => ((ms - windowStartMs) / spanMs) * 100;

  const isExactImportedTimeline =
    dataset.operatingMode === 'QNX_LOG_DATA' && !dataset.isAggregateOnly;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-100">
            Scheduling Timeline (Gantt Execution View)
          </h2>
          <p className="text-xs text-slate-400">
            Visualizes scheduled task releases, active execution spans, deadlines, and deadline violations over time.
          </p>
        </div>

        {/* Zoom and Preset Controls */}
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
          {PRESET_WINDOWS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setWindowStartMs(preset.startMs);
                setWindowEndMs(Math.max(preset.startMs + 100, preset.endMs));
              }}
              className={`rounded border px-2 py-1 transition-colors ${
                windowStartMs === preset.startMs && windowEndMs === preset.endMs
                  ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                  : 'border-[#1f2d42] bg-[#0d1420] text-slate-300 hover:bg-[#111a29]'
              }`}
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setWindowStartMs(extentMin);
              setWindowEndMs(extentMax);
            }}
            className={`rounded border px-2 py-1 transition-colors ${
              windowStartMs === extentMin && windowEndMs === extentMax
                ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                : 'border-[#1f2d42] bg-[#0d1420] text-slate-300 hover:bg-[#111a29]'
            }`}
          >
            Full Extent ({extentMax} ms)
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            className="inline-flex items-center gap-1 rounded border border-[#1f2d42] bg-[#0d1420] px-2 py-1 text-slate-200 hover:bg-[#172336]"
            title="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
            In
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            className="inline-flex items-center gap-1 rounded border border-[#1f2d42] bg-[#0d1420] px-2 py-1 text-slate-200 hover:bg-[#172336]"
            title="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
            Out
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded border border-[#1f2d42] bg-[#0d1420] px-2 py-1 text-slate-200 hover:bg-[#172336]"
            title="Reset timeline range"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Explicit Timeline Provenance Banner */}
      {isExactImportedTimeline ? (
        <div className="flex items-start gap-2.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 p-3 font-mono text-xs text-emerald-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
          <div>
            <strong>IMPORTED QNX LOG INTERVALS:</strong> Plotted directly from supplied{' '}
            <code>scheduled_release_ns</code>, <code>actual_start_ns</code>,{' '}
            <code>finish_ns</code>, and <code>deadline_ns</code> timestamps. Unrecorded intermediate kernel preemption slices are never fabricated.
          </div>
        </div>
      ) : dataset.isAggregateOnly ? (
        <div className="flex items-start gap-2.5 rounded-md border border-amber-500/45 bg-amber-500/10 p-3 font-mono text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <div>
            <strong>ILLUSTRATIVE TIMELINE ONLY:</strong> Only aggregate summary statistics were supplied in{' '}
            <strong>{dataset.importedFileName}</strong>. Exact per-job timestamps cannot be derived from aggregates, so the Gantt diagram below shows a deterministic reference sequence for conceptual context only.
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-2.5 rounded-md border border-amber-500/35 bg-amber-500/10 p-3 font-mono text-xs text-amber-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <div>
            <strong>ILLUSTRATIVE SCHEDULING SEQUENCE ({dataset.scenario} MODE):</strong> Deterministic synthetic preemption trace showing task releases, priority preemption slices, and deadline checks (not measured on QNX).
          </div>
        </div>
      )}

      {/* Time Window Range Slider Controls */}
      <div className="grid grid-cols-1 gap-3 rounded-md border border-[#1f2d42] bg-[#0d1420] p-3 sm:grid-cols-2">
        <label className="flex items-center justify-between gap-3 font-mono text-xs text-slate-300">
          <span className="shrink-0">Window Start: {windowStartMs} ms</span>
          <input
            type="range"
            min={extentMin}
            max={Math.max(extentMin, windowEndMs - 100)}
            step={25}
            value={windowStartMs}
            onChange={(e) => setWindowStartMs(Number(e.target.value))}
            className="w-full accent-cyan-400"
          />
        </label>
        <label className="flex items-center justify-between gap-3 font-mono text-xs text-slate-300">
          <span className="shrink-0">Window End: {windowEndMs} ms</span>
          <input
            type="range"
            min={Math.min(extentMax, windowStartMs + 100)}
            max={extentMax}
            step={25}
            value={windowEndMs}
            onChange={(e) => setWindowEndMs(Number(e.target.value))}
            className="w-full accent-cyan-400"
          />
        </label>
      </div>

      {/* Main Gantt Chart Panel */}
      <section className="rounded-md border border-[#1f2d42] bg-[#0d1420] p-4">
        {/* Legend */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#1f2d42] pb-3 font-mono text-[11px]">
          <div className="flex flex-wrap items-center gap-4">
            {TASK_ORDER.map((id: TaskId) => (
              <span key={id} className="inline-flex items-center gap-1.5 text-slate-200">
                <span
                  className="h-3 w-3 rounded-sm"
                  style={{ backgroundColor: TASK_DEFINITIONS[id].color }}
                />
                {TASK_DEFINITIONS[id].shortName} (Prio {TASK_DEFINITIONS[id].priority})
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5 text-red-300">
              <span className="h-3 w-3 rounded-sm border-2 border-red-500 bg-red-500/30" />
              Deadline Violation
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-slate-400">
            <span>| Green Line = Release</span>
            <span>| Amber Dashed = Rel. Deadline</span>
          </div>
        </div>

        {/* Time Axis Header */}
        <div className="mb-1 flex items-center">
          <div className="w-40 shrink-0 font-mono text-[10px] uppercase tracking-wider text-slate-500">
            Task Track
          </div>
          <div className="relative h-6 flex-1 border-b border-[#26364f]">
            {ticks.map((tickMs) => {
              const leftPct = toPct(tickMs);
              return (
                <div
                  key={tickMs}
                  style={{ left: `${leftPct}%` }}
                  className="absolute bottom-1 -translate-x-1/2 font-mono text-[10px] text-slate-400 tabular-nums"
                >
                  {tickMs} ms
                </div>
              );
            })}
          </div>
        </div>

        {/* Task Swimlanes */}
        <div className="space-y-3 pt-2">
          {TASK_ORDER.map((taskId) => {
            const def = TASK_DEFINITIONS[taskId];
            const jobsForTask = timelineJobs.filter((j) => {
              if (j.task_name !== taskId) return false;
              const relMs = nsToMs(j.scheduled_release_ns);
              const endBoundMs = Math.max(
                nsToMs(j.finish_ns),
                nsToMs(j.deadline_ns)
              );
              return endBoundMs >= windowStartMs && relMs <= windowEndMs;
            });

            return (
              <div key={taskId} className="flex items-center">
                {/* Swimlane Label */}
                <div className="w-40 shrink-0 pr-3">
                  <div className="font-mono text-xs font-bold text-slate-100">
                    {def.shortName.toUpperCase()}
                  </div>
                  <div className="font-mono text-[10px] text-slate-400">
                    T={def.period_ms}ms | D={def.relative_deadline_ms}ms
                  </div>
                </div>

                {/* Swimlane Track */}
                <div className="relative h-14 flex-1 overflow-hidden rounded border border-[#1f2d42] bg-[#080d15]">
                  {/* Vertical Grid Lines */}
                  {ticks.map((tickMs) => (
                    <div
                      key={tickMs}
                      style={{ left: `${toPct(tickMs)}%` }}
                      className="pointer-events-none absolute inset-y-0 border-l border-[#162032]"
                    />
                  ))}

                  {jobsForTask.map((job) => {
                    const relMs = nsToMs(job.scheduled_release_ns);
                    const startMs = nsToMs(job.actual_start_ns);
                    const finishMs = nsToMs(job.finish_ns);
                    const deadlineMs = nsToMs(job.deadline_ns);

                    const relPct = toPct(relMs);
                    const deadlinePct = toPct(deadlineMs);

                    const segments =
                      job.execution_segments && job.execution_segments.length > 0
                        ? job.execution_segments.map((s) => ({
                            startMs: nsToMs(s.start_ns),
                            endMs: nsToMs(s.end_ns),
                          }))
                        : [{ startMs, endMs: finishMs }];

                    return (
                      <React.Fragment key={`${job.task_name}-${job.job_id}`}>
                        {/* Release Tick */}
                        {relPct >= 0 && relPct <= 100 && (
                          <div
                            style={{ left: `${relPct}%` }}
                            className="pointer-events-none absolute top-0 bottom-0 z-10 border-l border-emerald-400/50"
                            title={`${def.shortName} #${job.job_id} release @ ${relMs.toFixed(2)} ms`}
                          />
                        )}

                        {/* Relative Deadline Marker */}
                        {deadlinePct >= 0 && deadlinePct <= 100 && (
                          <div
                            style={{ left: `${deadlinePct}%` }}
                            className={`pointer-events-none absolute top-0 bottom-0 z-10 border-l border-dashed ${
                              job.deadline_missed
                                ? 'border-red-400/90'
                                : 'border-amber-400/55'
                            }`}
                          />
                        )}

                        {/* Execution Interval Bars */}
                        {segments.map((seg, segIdx) => {
                          const clampedStart = Math.max(
                            windowStartMs,
                            seg.startMs
                          );
                          const clampedEnd = Math.min(windowEndMs, seg.endMs);
                          if (clampedEnd <= clampedStart) return null;

                          const leftPct = toPct(clampedStart);
                          const widthPct = Math.max(
                            0.35,
                            toPct(clampedEnd) - leftPct
                          );

                          return (
                            <button
                              key={segIdx}
                              type="button"
                              onMouseEnter={() => {
                                setHoveredJob(job);
                                setHoveredSeg(seg);
                              }}
                              onFocus={() => {
                                setHoveredJob(job);
                                setHoveredSeg(seg);
                              }}
                              onClick={() => {
                                setHoveredJob(job);
                                setHoveredSeg(seg);
                              }}
                              style={{
                                left: `${leftPct}%`,
                                width: `${widthPct}%`,
                                backgroundColor: job.deadline_missed
                                  ? '#ef4444'
                                  : def.color,
                              }}
                              className={`absolute top-3 z-20 h-8 rounded-[2px] border text-[9px] font-mono font-bold text-slate-950 transition-opacity hover:opacity-90 ${
                                job.deadline_missed
                                  ? 'border-red-200 ring-1 ring-red-400/70'
                                  : 'border-slate-900/60'
                              }`}
                              aria-label={`${job.task_name} job ${job.job_id}`}
                            >
                              {widthPct > 3 ? `#${job.job_id}` : ''}
                            </button>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Live Telemetry Hover / Selection Inspector */}
        <div className="mt-4 rounded border border-[#1f2d42] bg-[#080d15] p-3 font-mono text-xs">
          {hoveredJob ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-bold text-cyan-300">
                  {hoveredJob.task_name} — Job #{hoveredJob.job_id}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    hoveredJob.deadline_missed
                      ? 'bg-red-500/20 text-red-300'
                      : 'bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  {hoveredJob.deadline_missed ? 'DEADLINE VIOLATION' : 'ON TIME'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-300 tabular-nums">
                <span>
                  Release: {nsToMs(hoveredJob.scheduled_release_ns).toFixed(2)} ms
                </span>
                <span>
                  Start: {nsToMs(hoveredJob.actual_start_ns).toFixed(2)} ms
                </span>
                {hoveredSeg && (
                  <span className="text-cyan-300">
                    Slice: [{hoveredSeg.startMs.toFixed(2)} &rarr;{' '}
                    {hoveredSeg.endMs.toFixed(2)} ms]
                  </span>
                )}
                <span>
                  Finish: {nsToMs(hoveredJob.finish_ns).toFixed(2)} ms
                </span>
                <span>
                  Deadline: {nsToMs(hoveredJob.deadline_ns).toFixed(2)} ms
                </span>
                <span>
                  Response:{' '}
                  {(
                    nsToMs(hoveredJob.finish_ns) -
                    nsToMs(hoveredJob.scheduled_release_ns)
                  ).toFixed(2)}{' '}
                  ms
                </span>
              </div>
            </div>
          ) : (
            <div className="text-slate-400">
              Hover or click any execution interval bar in the Gantt track to inspect exact scheduled release, actual start, slice interval, completion, and deadline timestamps.
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
