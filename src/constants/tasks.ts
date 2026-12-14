import type { ScenarioId, TaskDefinition, TaskId } from '../types/scheduler.ts';

export const TASK_ORDER: TaskId[] = ['SENSOR', 'CONTROLLER', 'LOGGER'];

export const TASK_DEFINITIONS: Record<TaskId, TaskDefinition> = {
  SENSOR: {
    id: 'SENSOR',
    codeLabel: 'TASK 1',
    displayName: 'TASK 1 — SENSOR ACQUISITION',
    shortName: 'Sensor',
    description: 'High-priority periodic telemetry sampling thread',
    period_ms: 100,
    relative_deadline_ms: 100,
    priority: 30,
    normal_workload_ms: 8,
    overload_workload_ms: 70,
    schedulingPolicy: 'SCHED_RR',
    color: '#22d3ee', // Cyan
    barClass: 'bg-cyan-400',
    badgeClass: 'text-cyan-300 border-cyan-500/40 bg-cyan-500/10',
  },
  CONTROLLER: {
    id: 'CONTROLLER',
    codeLabel: 'TASK 2',
    displayName: 'TASK 2 — CONTROL PROCESSING',
    shortName: 'Controller',
    description: 'Medium-priority closed-loop control computation thread',
    period_ms: 200,
    relative_deadline_ms: 200,
    priority: 20,
    normal_workload_ms: 20,
    overload_workload_ms: 110,
    schedulingPolicy: 'SCHED_RR',
    color: '#3b82f6', // Blue
    barClass: 'bg-blue-500',
    badgeClass: 'text-blue-300 border-blue-500/40 bg-blue-500/10',
  },
  LOGGER: {
    id: 'LOGGER',
    codeLabel: 'TASK 3',
    displayName: 'TASK 3 — DATA LOGGING',
    shortName: 'Logger',
    description: 'Low-priority execution trace and telemetry persistence thread',
    period_ms: 500,
    relative_deadline_ms: 500,
    priority: 10,
    normal_workload_ms: 35,
    overload_workload_ms: 260,
    schedulingPolicy: 'SCHED_RR',
    color: '#818cf8', // Indigo
    barClass: 'bg-indigo-400',
    badgeClass: 'text-indigo-300 border-indigo-500/40 bg-indigo-500/10',
  },
};

export interface ScenarioSpec {
  id: ScenarioId;
  label: string;
  badge: string;
  description: string;
  workloadsMs: Record<TaskId, number>;
  configuredUtilizationPct: number;
  promptReferenceNote?: string;
}

export const SCENARIO_SPECS: Record<ScenarioId, ScenarioSpec> = {
  NORMAL: {
    id: 'NORMAL',
    label: 'NORMAL MODE',
    badge: 'SCHEDULABLE (U <= 100%)',
    description:
      'Nominal configured workloads where all periodic tasks complete well within their relative deadlines.',
    workloadsMs: {
      SENSOR: 8,
      CONTROLLER: 20,
      LOGGER: 35,
    },
    // 8/100 + 20/200 + 35/500 = 0.08 + 0.10 + 0.07 = 0.25 (25.0%)
    configuredUtilizationPct: 25,
    promptReferenceNote:
      'Exact formula sum: 8/100 + 20/200 + 35/500 = 8% + 10% + 7% = 25.0% (spec prompt referenced ~24%).',
  },
  OVERLOAD: {
    id: 'OVERLOAD',
    label: 'OVERLOAD MODE',
    badge: 'OVERLOADED (U = 177%)',
    description:
      'Heavy synthetic CPU demand exceeding uniprocessor capacity (U > 100%), causing preemption delays and deadline violations on lower-priority tasks.',
    workloadsMs: {
      SENSOR: 70,
      CONTROLLER: 110,
      LOGGER: 260,
    },
    // 70/100 + 110/200 + 260/500 = 0.70 + 0.55 + 0.52 = 1.77 (177.0%)
    configuredUtilizationPct: 177,
  },
};

export const ILLUSTRATIVE_DISCLAIMER =
  'ILLUSTRATIVE SIMULATION DATA — NOT MEASURED ON QNX';

export const AUTHOR_METADATA = {
  projectTitle: 'QNX-Based Real-Time Task Scheduling and Deadline Monitoring System',
  description:
    'A software-based real-time scheduling experiment using QNX Neutrino RTOS, Embedded C and POSIX Threads.',
  technologies: [
    'QNX Neutrino RTOS',
    'Embedded C',
    'POSIX Pthreads',
    'SCHED_RR',
    'CLOCK_MONOTONIC',
    'VMware',
    'React',
    'TypeScript',
    'Recharts',
  ],
  limitations: [
    'Software-based simulation.',
    'No physical sensors or hardware.',
    'VMware timing is not equivalent to dedicated real-time hardware.',
    'Measured response times are environment-dependent.',
    'The application does not certify hard real-time behaviour.',
  ],
  author: {
    name: 'Suhas Atnoor',
    department: 'Electronics and Communication Engineering',
    institution: 'B.M.S. College of Engineering',
  },
};
