export type TaskId = 'SENSOR' | 'CONTROLLER' | 'LOGGER';

export type ScenarioId = 'NORMAL' | 'OVERLOAD';

export type OperatingMode = 'SIMULATION' | 'QNX_LOG_DATA';

export type DataSourceType =
  | 'ILLUSTRATIVE_DATASET'
  | 'IMPORTED_CSV'
  | 'IMPORTED_JSON';

export type TaskHealthStatus =
  | 'HEALTHY'
  | 'WARNING'
  | 'DEADLINE MISS'
  | 'NOT AVAILABLE';

export type NavPageId =
  | 'overview'
  | 'task-monitor'
  | 'timeline'
  | 'analytics'
  | 'deadline-analysis'
  | 'scenarios'
  | 'logs'
  | 'about';

export interface ExecutionSegment {
  start_ns: number;
  end_ns: number;
}

export interface JobRecord {
  task_name: TaskId;
  job_id: number;
  scheduled_release_ns: number;
  actual_start_ns: number;
  finish_ns: number;
  deadline_ns: number;
  deadline_missed: boolean;
  thread_id?: number;
  /**
   * Optional sub-intervals generated strictly by the deterministic
   * frontend simulation model to show preemption. Imported QNX CSV/JSON
   * records do NOT fabricate sub-slices and render [actual_start_ns, finish_ns].
   */
  execution_segments?: ExecutionSegment[];
}

export interface TaskDefinition {
  id: TaskId;
  codeLabel: string;
  displayName: string;
  shortName: string;
  description: string;
  period_ms: number;
  relative_deadline_ms: number;
  priority: number;
  normal_workload_ms: number;
  overload_workload_ms: number;
  schedulingPolicy: 'SCHED_RR';
  color: string;
  barClass: string;
  badgeClass: string;
}

export interface ValidationIssue {
  row?: number;
  severity: 'error' | 'warning';
  code:
    | 'EMPTY_FILE'
    | 'PARSE_ERROR'
    | 'MISSING_FIELD'
    | 'INVALID_TIMESTAMP'
    | 'UNKNOWN_TASK'
    | 'DUPLICATE_JOB_ID'
    | 'DEADLINE_MISMATCH';
  message: string;
}

export interface ValidationReport {
  valid: boolean;
  statusLabel: string;
  totalRowsRead: number;
  acceptedRecords: number;
  rejectedRecords: number;
  issues: ValidationIssue[];
}

export interface AggregateTaskSummary {
  task_name: TaskId;
  completed_jobs: number;
  deadline_misses: number;
  avg_response_ms: number;
  max_response_ms: number;
  thread_id?: number;
}

export interface SchedulerDataset {
  id: string;
  operatingMode: OperatingMode;
  dataSource: DataSourceType;
  dataSourceLabel: string;
  scenario: ScenarioId;
  schedulingPolicy: 'SCHED_RR';
  configuredTaskCount: number;
  disclaimerBanner: string | null;
  isIllustrative: boolean;
  isAggregateOnly: boolean;
  aggregateSummaries?: AggregateTaskSummary[];
  importedFileName?: string;
  importedAtIso?: string;
  validation: ValidationReport;
  jobs: JobRecord[];
}

export interface TaskStatistics {
  task: TaskDefinition;
  configuredWorkloadMs: number | null;
  threadId: number | null;
  completedJobs: number;
  successfulJobs: number;
  deadlineMisses: number;
  missPercentage: number;
  avgResponseTimeMs: number | null;
  maxResponseTimeMs: number | null;
  minResponseTimeMs: number | null;
  avgExecutionSpanMs: number | null;
  minSlackMs: number | null;
  avgSlackMs: number | null;
  configuredUtilizationPct: number;
  health: TaskHealthStatus;
}

export interface DeadlineStatistics {
  totalJobs: number;
  successfulJobs: number;
  missedDeadlines: number;
  deadlineMissPercentage: number;
  taskWithMostMisses: TaskId | 'NONE';
  taskWithMostMissesCount: number;
  avgResponseTimeMs: number | null;
  maxResponseTimeMs: number | null;
  configuredCpuDemandPct: number;
  observedSpanUtilizationPct: number;
  isOverloaded: boolean;
}
