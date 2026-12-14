import {
  ILLUSTRATIVE_DISCLAIMER,
  SCENARIO_SPECS,
  TASK_DEFINITIONS,
  TASK_ORDER,
} from '../constants/tasks.ts';
import type {
  ExecutionSegment,
  JobRecord,
  ScenarioId,
  SchedulerDataset,
  TaskId,
} from '../types/scheduler.ts';
import { msToNs } from '../utils/formatters.ts';

interface SimJobState {
  task_name: TaskId;
  job_id: number;
  priority: number;
  scheduled_release_ns: number;
  deadline_ns: number;
  remaining_ns: number;
  actual_start_ns: number | null;
  finish_ns: number | null;
  segments: ExecutionSegment[];
}

const RELEASE_HORIZON_MS = 2000; // Two 1000ms major cycles (LCM of 100, 200, 500)

/**
 * Deterministic discrete-event priority-preemptive simulator matching the three
 * configured periodic tasks (Priorities: SENSOR 30 > CONTROLLER 20 > LOGGER 10).
 * Uses zero randomness so dashboard reloads produce identical data.
 */
export function buildDeterministicSimulationJobs(scenario: ScenarioId): JobRecord[] {
  const workloads = SCENARIO_SPECS[scenario].workloadsMs;
  const jobs: SimJobState[] = [];

  for (const taskId of TASK_ORDER) {
    const def = TASK_DEFINITIONS[taskId];
    const workloadNs = msToNs(workloads[taskId]);
    const periodNs = msToNs(def.period_ms);
    const deadlineSpanNs = msToNs(def.relative_deadline_ms);
    const horizonNs = msToNs(RELEASE_HORIZON_MS);

    let jobIndex = 1;
    for (let rel = 0; rel < horizonNs; rel += periodNs) {
      // Deterministic tiny dispatch offset (0.15ms, 0.20ms, 0.25ms) simulating tick/dispatch overhead
      const dispatchJitterNs = (150 + ((jobIndex % 3) * 50)) * 1_000;
      jobs.push({
        task_name: taskId,
        job_id: jobIndex,
        priority: def.priority,
        scheduled_release_ns: rel,
        deadline_ns: rel + deadlineSpanNs,
        remaining_ns: workloadNs,
        actual_start_ns: null,
        finish_ns: null,
        segments: [],
        // attach small per-release offset via initial release delay below
        ...(dispatchJitterNs > 0 ? {} : {}),
      });
      jobIndex += 1;
    }
  }

  // Track exact deterministic dispatch times (release + tiny microkernel dispatch delay)
  const effectiveReadyNs = new Map<SimJobState, number>();
  for (const j of jobs) {
    const dispatchDelayNs = (120 + ((j.job_id % 4) * 35)) * 1_000; // 0.12ms..0.225ms
    effectiveReadyNs.set(j, j.scheduled_release_ns + dispatchDelayNs);
  }

  // Event-driven deterministic priority simulation loop
  let now = 0;
  const incomplete = new Set<SimJobState>(jobs);

  while (incomplete.size > 0) {
    // Pick highest-priority ready job (ties broken deterministically by TASK_ORDER then job_id)
    const ready = Array.from(incomplete)
      .filter((j) => (effectiveReadyNs.get(j) ?? 0) <= now)
      .sort((a, b) => {
        if (b.priority !== a.priority) return b.priority - a.priority;
        if (a.scheduled_release_ns !== b.scheduled_release_ns) {
          return a.scheduled_release_ns - b.scheduled_release_ns;
        }
        return a.job_id - b.job_id;
      });

    if (ready.length === 0) {
      // Jump to next ready event
      let nextTime = Infinity;
      for (const j of incomplete) {
        const r = effectiveReadyNs.get(j) ?? 0;
        if (r < nextTime) nextTime = r;
      }
      now = nextTime;
      continue;
    }

    const current = ready[0];
    if (current.actual_start_ns === null) {
      current.actual_start_ns = now;
    }

    // Determine next preemption point from any higher-priority future job
    let nextHigherReady = Infinity;
    for (const j of incomplete) {
      const r = effectiveReadyNs.get(j) ?? 0;
      if (r > now && j.priority > current.priority && r < nextHigherReady) {
        nextHigherReady = r;
      }
    }

    const timeUntilFinish = now + current.remaining_ns;
    const stepEnd = Math.min(timeUntilFinish, nextHigherReady);
    const executed = stepEnd - now;

    // Merge contiguous segments if resuming right away, else push new segment
    const lastSeg = current.segments[current.segments.length - 1];
    if (lastSeg && lastSeg.end_ns === now) {
      lastSeg.end_ns = stepEnd;
    } else {
      current.segments.push({ start_ns: now, end_ns: stepEnd });
    }

    current.remaining_ns -= executed;
    now = stepEnd;

    if (current.remaining_ns <= 0) {
      current.finish_ns = now;
      incomplete.delete(current);
    }
  }

  return jobs
    .map((j): JobRecord => {
      const finishNs = j.finish_ns ?? j.scheduled_release_ns;
      const startNs = j.actual_start_ns ?? j.scheduled_release_ns;
      return {
        task_name: j.task_name,
        job_id: j.job_id,
        scheduled_release_ns: j.scheduled_release_ns,
        actual_start_ns: startNs,
        finish_ns: finishNs,
        deadline_ns: j.deadline_ns,
        deadline_missed: finishNs > j.deadline_ns,
        execution_segments: j.segments,
      };
    })
    .sort((a, b) => {
      if (a.scheduled_release_ns !== b.scheduled_release_ns) {
        return a.scheduled_release_ns - b.scheduled_release_ns;
      }
      return TASK_ORDER.indexOf(a.task_name) - TASK_ORDER.indexOf(b.task_name);
    });
}

export function createSimulationDataset(scenario: ScenarioId): SchedulerDataset {
  const jobs = buildDeterministicSimulationJobs(scenario);
  const spec = SCENARIO_SPECS[scenario];

  return {
    id: `sim-${scenario.toLowerCase()}`,
    operatingMode: 'SIMULATION',
    dataSource: 'ILLUSTRATIVE_DATASET',
    dataSourceLabel: `Illustrative dataset (${spec.label})`,
    scenario,
    schedulingPolicy: 'SCHED_RR',
    configuredTaskCount: 3,
    disclaimerBanner: ILLUSTRATIVE_DISCLAIMER,
    isIllustrative: true,
    isAggregateOnly: false,
    validation: {
      valid: true,
      statusLabel: `VALID (Deterministic Seed — ${jobs.length} jobs)`,
      totalRowsRead: jobs.length,
      acceptedRecords: jobs.length,
      rejectedRecords: 0,
      issues: [],
    },
    jobs,
  };
}
