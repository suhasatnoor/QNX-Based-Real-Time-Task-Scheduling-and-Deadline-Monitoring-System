import {
  SCENARIO_SPECS,
  TASK_DEFINITIONS,
  TASK_ORDER,
} from '../constants/tasks.ts';
import { createSimulationDataset } from '../data/simulationDatasets.ts';
import type {
  AggregateTaskSummary,
  DeadlineStatistics,
  JobRecord,
  ScenarioId,
  SchedulerDataset,
  TaskHealthStatus,
  TaskId,
  TaskStatistics,
  ValidationIssue,
  ValidationReport,
} from '../types/scheduler.ts';
import { escapeCsvCell, NS_PER_MS, nsToMs } from '../utils/formatters.ts';

export interface ImportResult {
  ok: boolean;
  dataset: SchedulerDataset;
  validation: ValidationReport;
  errorMessage?: string;
}

export interface SwitchScenarioResult {
  switched: boolean;
  requiresConfirmation: boolean;
  dataset: SchedulerDataset;
}

export interface IDataProvider {
  getActiveDataset(): SchedulerDataset;
  importCSV(csvText: string, fileName?: string): ImportResult;
  importJSON(jsonText: string, fileName?: string): ImportResult;
  switchSimulationScenario(
    scenario: ScenarioId,
    options?: { confirmOverwrite?: boolean }
  ): SwitchScenarioResult;
  getTaskStatistics(dataset?: SchedulerDataset): TaskStatistics[];
  getDeadlineStatistics(dataset?: SchedulerDataset): DeadlineStatistics;
  exportCSV(dataset?: SchedulerDataset): string;
}

const REQUIRED_FIELDS = [
  'task_name',
  'job_id',
  'scheduled_release_ns',
  'actual_start_ns',
  'finish_ns',
  'deadline_ns',
  'deadline_missed',
] as const;

const VALID_TASK_NAMES = new Set<string>(TASK_ORDER);

function parseBooleanStrict(raw: unknown): boolean | null {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'string') {
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0') return false;
  }
  if (typeof raw === 'number') {
    if (raw === 1) return true;
    if (raw === 0) return false;
  }
  return null;
}

function parseFiniteNonNegativeInt(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? raw : null;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed === '') return null;
    const n = Number(trimmed);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }
  return null;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function validateJobRows(
  rawRows: Array<Record<string, unknown>>,
  rowOffset = 1
): { jobs: JobRecord[]; report: ValidationReport } {
  const issues: ValidationIssue[] = [];
  const validJobs: JobRecord[] = [];
  const seenKeys = new Set<string>();

  rawRows.forEach((row, index) => {
    const rowNumber = index + rowOffset;

    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      issues.push({
        row: rowNumber,
        severity: 'error',
        code: 'PARSE_ERROR',
        message: `Row ${rowNumber}: Expected a JSON object or CSV record.`,
      });
      return;
    }

    // Check missing fields
    const missing = REQUIRED_FIELDS.filter((field) => {
      const val = row[field];
      return val === undefined || val === null || String(val).trim() === '';
    });

    if (missing.length > 0) {
      issues.push({
        row: rowNumber,
        severity: 'error',
        code: 'MISSING_FIELD',
        message: `Row ${rowNumber}: Missing required field(s): ${missing.join(', ')}.`,
      });
      return;
    }

    // Task name validation
    const rawTask = String(row.task_name).trim().toUpperCase();
    if (!VALID_TASK_NAMES.has(rawTask)) {
      issues.push({
        row: rowNumber,
        severity: 'error',
        code: 'UNKNOWN_TASK',
        message: `Row ${rowNumber}: Unknown task_name "${String(
          row.task_name
        )}". Allowed: SENSOR, CONTROLLER, LOGGER.`,
      });
      return;
    }
    const taskName = rawTask as TaskId;

    // Job ID validation & duplicate detection
    const jobId = parseFiniteNonNegativeInt(row.job_id);
    if (jobId === null || !Number.isInteger(jobId) || jobId < 0) {
      issues.push({
        row: rowNumber,
        severity: 'error',
        code: 'MISSING_FIELD',
        message: `Row ${rowNumber}: Invalid job_id "${String(row.job_id)}". Must be a non-negative integer.`,
      });
      return;
    }

    const dupKey = `${taskName}:${jobId}`;
    if (seenKeys.has(dupKey)) {
      issues.push({
        row: rowNumber,
        severity: 'error',
        code: 'DUPLICATE_JOB_ID',
        message: `Row ${rowNumber}: Duplicate job_id ${jobId} detected for task ${taskName}.`,
      });
      return;
    }

    // Timestamp validation
    const scheduledRelease = parseFiniteNonNegativeInt(row.scheduled_release_ns);
    const actualStart = parseFiniteNonNegativeInt(row.actual_start_ns);
    const finishNs = parseFiniteNonNegativeInt(row.finish_ns);
    const deadlineNs = parseFiniteNonNegativeInt(row.deadline_ns);

    if (
      scheduledRelease === null ||
      actualStart === null ||
      finishNs === null ||
      deadlineNs === null
    ) {
      issues.push({
        row: rowNumber,
        severity: 'error',
        code: 'INVALID_TIMESTAMP',
        message: `Row ${rowNumber}: Non-numeric or negative nanosecond timestamp.`,
      });
      return;
    }

    if (
      actualStart < scheduledRelease ||
      finishNs < actualStart ||
      deadlineNs <= scheduledRelease
    ) {
      issues.push({
        row: rowNumber,
        severity: 'error',
        code: 'INVALID_TIMESTAMP',
        message: `Row ${rowNumber}: Chronology violation (expected scheduled_release_ns <= actual_start_ns <= finish_ns and deadline_ns > scheduled_release_ns).`,
      });
      return;
    }

    // Boolean validation
    const rawMissed = parseBooleanStrict(row.deadline_missed);
    if (rawMissed === null) {
      issues.push({
        row: rowNumber,
        severity: 'error',
        code: 'MISSING_FIELD',
        message: `Row ${rowNumber}: Invalid deadline_missed "${String(
          row.deadline_missed
        )}". Expected boolean true/false.`,
      });
      return;
    }

    // Optional thread_id
    let threadId: number | undefined;
    if (
      row.thread_id !== undefined &&
      row.thread_id !== null &&
      String(row.thread_id).trim() !== ''
    ) {
      const parsedTid = parseFiniteNonNegativeInt(row.thread_id);
      if (parsedTid === null || !Number.isInteger(parsedTid)) {
        issues.push({
          row: rowNumber,
          severity: 'warning',
          code: 'PARSE_ERROR',
          message: `Row ${rowNumber}: Ignored invalid optional thread_id "${String(
            row.thread_id
          )}".`,
        });
      } else {
        threadId = parsedTid;
      }
    }

    // Cross-check finish_ns against deadline_ns per formal miss rule
    const computedMissed = finishNs > deadlineNs;
    if (rawMissed !== computedMissed) {
      issues.push({
        row: rowNumber,
        severity: 'warning',
        code: 'DEADLINE_MISMATCH',
        message: `Row ${rowNumber}: Supplied deadline_missed (${rawMissed}) differs from timestamp comparison finish_ns > deadline_ns (${computedMissed}). Using timestamp rule.`,
      });
    }

    seenKeys.add(dupKey);
    validJobs.push({
      task_name: taskName,
      job_id: jobId,
      scheduled_release_ns: scheduledRelease,
      actual_start_ns: actualStart,
      finish_ns: finishNs,
      deadline_ns: deadlineNs,
      deadline_missed: computedMissed,
      ...(threadId !== undefined ? { thread_id: threadId } : {}),
    });
  });

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const valid = validJobs.length > 0 && errorCount === 0;

  let statusLabel = `VALIDATED (${validJobs.length} records)`;
  if (validJobs.length === 0) {
    statusLabel = `REJECTED (${errorCount} error${errorCount === 1 ? '' : 's'})`;
  } else if (errorCount > 0) {
    statusLabel = `PARTIAL (${validJobs.length} accepted, ${errorCount} rejected)`;
  } else if (warningCount > 0) {
    statusLabel = `VALID WITH ${warningCount} WARNING${warningCount === 1 ? '' : 'S'}`;
  }

  return {
    jobs: validJobs.sort((a, b) => {
      if (a.scheduled_release_ns !== b.scheduled_release_ns) {
        return a.scheduled_release_ns - b.scheduled_release_ns;
      }
      return TASK_ORDER.indexOf(a.task_name) - TASK_ORDER.indexOf(b.task_name);
    }),
    report: {
      valid,
      statusLabel,
      totalRowsRead: rawRows.length,
      acceptedRecords: validJobs.length,
      rejectedRecords: rawRows.length - validJobs.length,
      issues,
    },
  };
}

export class LocalDataProvider implements IDataProvider {
  private activeDataset: SchedulerDataset;

  constructor(initialScenario: ScenarioId = 'NORMAL') {
    this.activeDataset = createSimulationDataset(initialScenario);
  }

  getActiveDataset(): SchedulerDataset {
    return this.activeDataset;
  }

  switchSimulationScenario(
    scenario: ScenarioId,
    options: { confirmOverwrite?: boolean } = {}
  ): SwitchScenarioResult {
    const isImportedActive = this.activeDataset.operatingMode === 'QNX_LOG_DATA';
    if (isImportedActive && !options.confirmOverwrite) {
      return {
        switched: false,
        requiresConfirmation: true,
        dataset: this.activeDataset,
      };
    }

    this.activeDataset = createSimulationDataset(scenario);
    return {
      switched: true,
      requiresConfirmation: false,
      dataset: this.activeDataset,
    };
  }

  importCSV(csvText: string, fileName = 'imported_log.csv'): ImportResult {
    const cleaned = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (!cleaned) {
      const report: ValidationReport = {
        valid: false,
        statusLabel: 'REJECTED (Empty CSV file)',
        totalRowsRead: 0,
        acceptedRecords: 0,
        rejectedRecords: 0,
        issues: [
          {
            severity: 'error',
            code: 'EMPTY_FILE',
            message: 'The imported CSV file is empty.',
          },
        ],
      };
      return {
        ok: false,
        dataset: this.activeDataset,
        validation: report,
        errorMessage: 'Imported CSV file is empty.',
      };
    }

    const lines = cleaned.split('\n').filter((line) => line.trim() !== '');
    if (lines.length < 2) {
      const report: ValidationReport = {
        valid: false,
        statusLabel: 'REJECTED (No job rows)',
        totalRowsRead: 0,
        acceptedRecords: 0,
        rejectedRecords: 0,
        issues: [
          {
            severity: 'error',
            code: 'EMPTY_FILE',
            message:
              'CSV contains headers only or no data rows. Expected per-job rows.',
          },
        ],
      };
      return {
        ok: false,
        dataset: this.activeDataset,
        validation: report,
        errorMessage: 'CSV contains no data rows.',
      };
    }

    const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
    const missingColumns = REQUIRED_FIELDS.filter((col) => !headers.includes(col));
    if (missingColumns.length > 0) {
      const report: ValidationReport = {
        valid: false,
        statusLabel: 'REJECTED (Missing CSV headers)',
        totalRowsRead: lines.length - 1,
        acceptedRecords: 0,
        rejectedRecords: lines.length - 1,
        issues: [
          {
            row: 1,
            severity: 'error',
            code: 'MISSING_FIELD',
            message: `Header row missing required column(s): ${missingColumns.join(', ')}.`,
          },
        ],
      };
      return {
        ok: false,
        dataset: this.activeDataset,
        validation: report,
        errorMessage: `Missing CSV column(s): ${missingColumns.join(', ')}`,
      };
    }

    const rawRows: Array<Record<string, unknown>> = [];
    const columnMismatches: ValidationIssue[] = [];

    for (let i = 1; i < lines.length; i += 1) {
      const values = splitCsvLine(lines[i]);
      if (values.length !== headers.length) {
        columnMismatches.push({
          row: i + 1,
          severity: 'error',
          code: 'PARSE_ERROR',
          message: `Row ${i + 1}: Column count (${values.length}) does not match header count (${headers.length}).`,
        });
        rawRows.push({});
        continue;
      }

      const rowObj: Record<string, unknown> = {};
      headers.forEach((h, idx) => {
        rowObj[h] = values[idx];
      });
      rawRows.push(rowObj);
    }

    const { jobs, report } = validateJobRows(rawRows, 2);
    // Replace generic MISSING_FIELD messages on column-mismatch rows with exact PARSE_ERROR
    if (columnMismatches.length > 0) {
      const mismatchRows = new Set(columnMismatches.map((m) => m.row));
      report.issues = [
        ...columnMismatches,
        ...report.issues.filter((issue) => !mismatchRows.has(issue.row)),
      ];
    }

    if (jobs.length === 0) {
      return {
        ok: false,
        dataset: this.activeDataset,
        validation: report,
        errorMessage:
          report.issues[0]?.message ?? 'No valid execution job records found in CSV.',
      };
    }

    const newDataset: SchedulerDataset = {
      id: `csv-${Date.now()}`,
      operatingMode: 'QNX_LOG_DATA',
      dataSource: 'IMPORTED_CSV',
      dataSourceLabel: `Imported CSV log (${fileName})`,
      scenario: this.inferScenarioFromJobs(jobs),
      schedulingPolicy: 'SCHED_RR',
      configuredTaskCount: 3,
      disclaimerBanner: null,
      isIllustrative: false,
      isAggregateOnly: false,
      importedFileName: fileName,
      importedAtIso: new Date().toISOString(),
      validation: report,
      jobs,
    };

    this.activeDataset = newDataset;
    return {
      ok: true,
      dataset: newDataset,
      validation: report,
    };
  }

  importJSON(jsonText: string, fileName = 'imported_log.json'): ImportResult {
    const cleaned = jsonText.trim();
    if (!cleaned) {
      const report: ValidationReport = {
        valid: false,
        statusLabel: 'REJECTED (Empty JSON file)',
        totalRowsRead: 0,
        acceptedRecords: 0,
        rejectedRecords: 0,
        issues: [
          {
            severity: 'error',
            code: 'EMPTY_FILE',
            message: 'The imported JSON file is empty.',
          },
        ],
      };
      return {
        ok: false,
        dataset: this.activeDataset,
        validation: report,
        errorMessage: 'Imported JSON file is empty.',
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid JSON syntax';
      const report: ValidationReport = {
        valid: false,
        statusLabel: 'REJECTED (Malformed JSON)',
        totalRowsRead: 0,
        acceptedRecords: 0,
        rejectedRecords: 0,
        issues: [
          {
            severity: 'error',
            code: 'PARSE_ERROR',
            message: `JSON parse failed: ${msg}`,
          },
        ],
      };
      return {
        ok: false,
        dataset: this.activeDataset,
        validation: report,
        errorMessage: `Malformed JSON: ${msg}`,
      };
    }

    const isAggregateInput =
      typeof parsed === 'object' &&
      parsed !== null &&
      Array.isArray(
        (parsed as { aggregate_summary?: unknown }).aggregate_summary
      );

    if (isAggregateInput) {
      return this.importAggregateJSON(
        (parsed as { aggregate_summary: unknown[] }).aggregate_summary,
        fileName
      );
    }

    const rowsArray = Array.isArray(parsed)
      ? parsed
      : typeof parsed === 'object' &&
          parsed !== null &&
          Array.isArray((parsed as { jobs?: unknown }).jobs)
        ? (parsed as { jobs: unknown[] }).jobs
        : null;

    if (!rowsArray) {
      const report: ValidationReport = {
        valid: false,
        statusLabel: 'REJECTED (Invalid JSON structure)',
        totalRowsRead: 0,
        acceptedRecords: 0,
        rejectedRecords: 0,
        issues: [
          {
            severity: 'error',
            code: 'PARSE_ERROR',
            message:
              'Expected a JSON array of job records or an object containing a "jobs" array.',
          },
        ],
      };
      return {
        ok: false,
        dataset: this.activeDataset,
        validation: report,
        errorMessage: 'Expected a JSON array of job execution records.',
      };
    }

    if (rowsArray.length === 0) {
      const report: ValidationReport = {
        valid: false,
        statusLabel: 'REJECTED (0 records in JSON)',
        totalRowsRead: 0,
        acceptedRecords: 0,
        rejectedRecords: 0,
        issues: [
          {
            severity: 'error',
            code: 'EMPTY_FILE',
            message: 'JSON job array contains 0 records.',
          },
        ],
      };
      return {
        ok: false,
        dataset: this.activeDataset,
        validation: report,
        errorMessage: 'JSON contains 0 job records.',
      };
    }

    const { jobs, report } = validateJobRows(
      rowsArray as Array<Record<string, unknown>>,
      1
    );

    if (jobs.length === 0) {
      return {
        ok: false,
        dataset: this.activeDataset,
        validation: report,
        errorMessage:
          report.issues[0]?.message ?? 'No valid execution job records found in JSON.',
      };
    }

    const newDataset: SchedulerDataset = {
      id: `json-${Date.now()}`,
      operatingMode: 'QNX_LOG_DATA',
      dataSource: 'IMPORTED_JSON',
      dataSourceLabel: `Imported JSON log (${fileName})`,
      scenario: this.inferScenarioFromJobs(jobs),
      schedulingPolicy: 'SCHED_RR',
      configuredTaskCount: 3,
      disclaimerBanner: null,
      isIllustrative: false,
      isAggregateOnly: false,
      importedFileName: fileName,
      importedAtIso: new Date().toISOString(),
      validation: report,
      jobs,
    };

    this.activeDataset = newDataset;
    return {
      ok: true,
      dataset: newDataset,
      validation: report,
    };
  }

  private importAggregateJSON(
    rows: unknown[],
    fileName: string
  ): ImportResult {
    if (rows.length === 0) {
      const report: ValidationReport = {
        valid: false,
        statusLabel: 'REJECTED (Empty aggregate summary)',
        totalRowsRead: 0,
        acceptedRecords: 0,
        rejectedRecords: 0,
        issues: [
          {
            severity: 'error',
            code: 'EMPTY_FILE',
            message: 'aggregate_summary array contains 0 entries.',
          },
        ],
      };
      return {
        ok: false,
        dataset: this.activeDataset,
        validation: report,
        errorMessage: 'Aggregate summary contains 0 entries.',
      };
    }

    const issues: ValidationIssue[] = [];
    const summaries: AggregateTaskSummary[] = [];
    const seenTasks = new Set<TaskId>();

    rows.forEach((raw, idx) => {
      const rowNum = idx + 1;
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        issues.push({
          row: rowNum,
          severity: 'error',
          code: 'PARSE_ERROR',
          message: `Summary ${rowNum}: Expected an object.`,
        });
        return;
      }
      const rec = raw as Record<string, unknown>;
      const rawTask = String(rec.task_name ?? '').trim().toUpperCase();
      if (!VALID_TASK_NAMES.has(rawTask)) {
        issues.push({
          row: rowNum,
          severity: 'error',
          code: 'UNKNOWN_TASK',
          message: `Summary ${rowNum}: Unknown task_name "${String(rec.task_name)}".`,
        });
        return;
      }
      const taskName = rawTask as TaskId;
      if (seenTasks.has(taskName)) {
        issues.push({
          row: rowNum,
          severity: 'error',
          code: 'DUPLICATE_JOB_ID',
          message: `Summary ${rowNum}: Duplicate aggregate entry for ${taskName}.`,
        });
        return;
      }

      const completed = parseFiniteNonNegativeInt(rec.completed_jobs);
      const missed = parseFiniteNonNegativeInt(rec.deadline_misses);
      const avgMs = parseFiniteNonNegativeInt(rec.avg_response_ms);
      const maxMs = parseFiniteNonNegativeInt(rec.max_response_ms);

      if (
        completed === null ||
        missed === null ||
        avgMs === null ||
        maxMs === null ||
        missed > completed ||
        maxMs < avgMs
      ) {
        issues.push({
          row: rowNum,
          severity: 'error',
          code: 'MISSING_FIELD',
          message: `Summary ${rowNum}: Invalid or inconsistent aggregate metrics for ${taskName}.`,
        });
        return;
      }

      const tid = parseFiniteNonNegativeInt(rec.thread_id);
      seenTasks.add(taskName);
      summaries.push({
        task_name: taskName,
        completed_jobs: completed,
        deadline_misses: missed,
        avg_response_ms: avgMs,
        max_response_ms: maxMs,
        ...(tid !== null && Number.isInteger(tid) ? { thread_id: tid } : {}),
      });
    });

    const report: ValidationReport = {
      valid: summaries.length > 0 && issues.length === 0,
      statusLabel:
        summaries.length > 0
          ? `VALIDATED AGGREGATE (${summaries.length} task summaries)`
          : 'REJECTED (Invalid aggregate summary)',
      totalRowsRead: rows.length,
      acceptedRecords: summaries.length,
      rejectedRecords: rows.length - summaries.length,
      issues,
    };

    if (summaries.length === 0) {
      return {
        ok: false,
        dataset: this.activeDataset,
        validation: report,
        errorMessage:
          issues[0]?.message ?? 'No valid aggregate task summaries found.',
      };
    }

    const missedAny = summaries.some((s) => s.deadline_misses > 0);
    const newDataset: SchedulerDataset = {
      id: `json-agg-${Date.now()}`,
      operatingMode: 'QNX_LOG_DATA',
      dataSource: 'IMPORTED_JSON',
      dataSourceLabel: `Imported Aggregate JSON (${fileName})`,
      scenario: missedAny ? 'OVERLOAD' : 'NORMAL',
      schedulingPolicy: 'SCHED_RR',
      configuredTaskCount: 3,
      disclaimerBanner: null,
      isIllustrative: false,
      isAggregateOnly: true,
      aggregateSummaries: summaries,
      importedFileName: fileName,
      importedAtIso: new Date().toISOString(),
      validation: report,
      jobs: [],
    };

    this.activeDataset = newDataset;
    return {
      ok: true,
      dataset: newDataset,
      validation: report,
    };
  }

  private inferScenarioFromJobs(jobs: JobRecord[]): ScenarioId {
    const missedAny = jobs.some((j) => j.deadline_missed);
    return missedAny ? 'OVERLOAD' : 'NORMAL';
  }

  getTaskStatistics(dataset: SchedulerDataset = this.activeDataset): TaskStatistics[] {
    const specWorkloads = SCENARIO_SPECS[dataset.scenario].workloadsMs;

    if (dataset.isAggregateOnly && dataset.aggregateSummaries) {
      return TASK_ORDER.map((taskId) => {
        const taskDef = TASK_DEFINITIONS[taskId];
        const summary = dataset.aggregateSummaries?.find(
          (s) => s.task_name === taskId
        );
        const configuredUtilPct =
          (taskDef.normal_workload_ms / taskDef.period_ms) * 100;

        if (!summary || summary.completed_jobs === 0) {
          return {
            task: taskDef,
            configuredWorkloadMs: null,
            threadId: summary?.thread_id ?? null,
            completedJobs: 0,
            successfulJobs: 0,
            deadlineMisses: 0,
            missPercentage: 0,
            avgResponseTimeMs: null,
            maxResponseTimeMs: null,
            minResponseTimeMs: null,
            avgExecutionSpanMs: null,
            minSlackMs: null,
            avgSlackMs: null,
            configuredUtilizationPct: configuredUtilPct,
            health: 'NOT AVAILABLE',
          };
        }

        let health: TaskHealthStatus = 'HEALTHY';
        if (summary.deadline_misses > 0) {
          health = 'DEADLINE MISS';
        } else if (summary.max_response_ms >= taskDef.relative_deadline_ms * 0.7) {
          health = 'WARNING';
        }

        return {
          task: taskDef,
          configuredWorkloadMs: null,
          threadId: summary.thread_id ?? null,
          completedJobs: summary.completed_jobs,
          successfulJobs: summary.completed_jobs - summary.deadline_misses,
          deadlineMisses: summary.deadline_misses,
          missPercentage:
            (summary.deadline_misses / summary.completed_jobs) * 100,
          avgResponseTimeMs: summary.avg_response_ms,
          maxResponseTimeMs: summary.max_response_ms,
          minResponseTimeMs: null,
          avgExecutionSpanMs: null,
          minSlackMs: taskDef.relative_deadline_ms - summary.max_response_ms,
          avgSlackMs: taskDef.relative_deadline_ms - summary.avg_response_ms,
          configuredUtilizationPct: configuredUtilPct,
          health,
        };
      });
    }

    return TASK_ORDER.map((taskId) => {
      const taskDef = TASK_DEFINITIONS[taskId];
      const taskJobs = dataset.jobs.filter((j) => j.task_name === taskId);
      const completedJobs = taskJobs.length;

      const configuredWorkloadMs =
        dataset.operatingMode === 'SIMULATION' ? specWorkloads[taskId] : null;
      const configuredUtilPct =
        ((configuredWorkloadMs ?? taskDef.normal_workload_ms) / taskDef.period_ms) *
        100;

      if (completedJobs === 0) {
        return {
          task: taskDef,
          configuredWorkloadMs,
          threadId: null,
          completedJobs: 0,
          successfulJobs: 0,
          deadlineMisses: 0,
          missPercentage: 0,
          avgResponseTimeMs: null,
          maxResponseTimeMs: null,
          minResponseTimeMs: null,
          avgExecutionSpanMs: null,
          minSlackMs: null,
          avgSlackMs: null,
          configuredUtilizationPct: configuredUtilPct,
          health: 'NOT AVAILABLE',
        };
      }

      let totalRtMs = 0;
      let maxRtMs = -Infinity;
      let minRtMs = Infinity;
      let totalSpanMs = 0;
      let totalSlackMs = 0;
      let minSlackMs = Infinity;
      let misses = 0;
      let foundTid: number | null = null;

      for (const job of taskJobs) {
        if (job.thread_id !== undefined && foundTid === null) {
          foundTid = job.thread_id;
        }
        const rtMs = nsToMs(job.finish_ns - job.scheduled_release_ns);
        const spanNs =
          job.execution_segments && job.execution_segments.length > 0
            ? job.execution_segments.reduce(
                (acc, seg) => acc + Math.max(0, seg.end_ns - seg.start_ns),
                0
              )
            : job.finish_ns - job.actual_start_ns;
        const spanMs = nsToMs(spanNs);
        const slackMs = nsToMs(job.deadline_ns - job.finish_ns);

        totalRtMs += rtMs;
        totalSpanMs += spanMs;
        totalSlackMs += slackMs;
        if (rtMs > maxRtMs) maxRtMs = rtMs;
        if (rtMs < minRtMs) minRtMs = rtMs;
        if (slackMs < minSlackMs) minSlackMs = slackMs;
        if (job.deadline_missed) misses += 1;
      }

      const avgRtMs = totalRtMs / completedJobs;
      const missPct = (misses / completedJobs) * 100;

      let health: TaskHealthStatus = 'HEALTHY';
      if (misses > 0) {
        health = 'DEADLINE MISS';
      } else if (maxRtMs >= taskDef.relative_deadline_ms * 0.7) {
        // Warning when worst-case response consumes >= 70% of relative deadline budget
        health = 'WARNING';
      }

      return {
        task: taskDef,
        configuredWorkloadMs,
        threadId: foundTid,
        completedJobs,
        successfulJobs: completedJobs - misses,
        deadlineMisses: misses,
        missPercentage: missPct,
        avgResponseTimeMs: avgRtMs,
        maxResponseTimeMs: maxRtMs,
        minResponseTimeMs: minRtMs,
        avgExecutionSpanMs: totalSpanMs / completedJobs,
        minSlackMs,
        avgSlackMs: totalSlackMs / completedJobs,
        configuredUtilizationPct: configuredUtilPct,
        health,
      };
    });
  }

  getDeadlineStatistics(
    dataset: SchedulerDataset = this.activeDataset
  ): DeadlineStatistics {
    if (dataset.isAggregateOnly && dataset.aggregateSummaries) {
      const summaries = dataset.aggregateSummaries;
      const totalJobs = summaries.reduce((s, a) => s + a.completed_jobs, 0);
      const missed = summaries.reduce((s, a) => s + a.deadline_misses, 0);
      const weightedAvgSum = summaries.reduce(
        (s, a) => s + a.avg_response_ms * a.completed_jobs,
        0
      );
      const maxRt =
        summaries.length > 0
          ? Math.max(...summaries.map((a) => a.max_response_ms))
          : null;

      let worstTask: TaskId | 'NONE' = 'NONE';
      let worstCount = 0;
      for (const s of summaries) {
        if (s.deadline_misses > worstCount) {
          worstCount = s.deadline_misses;
          worstTask = s.task_name;
        }
      }

      const estPct = SCENARIO_SPECS[dataset.scenario].configuredUtilizationPct;
      return {
        totalJobs,
        successfulJobs: totalJobs - missed,
        missedDeadlines: missed,
        deadlineMissPercentage: totalJobs > 0 ? (missed / totalJobs) * 100 : 0,
        taskWithMostMisses: worstTask,
        taskWithMostMissesCount: worstCount,
        avgResponseTimeMs: totalJobs > 0 ? weightedAvgSum / totalJobs : null,
        maxResponseTimeMs: maxRt,
        configuredCpuDemandPct: estPct,
        observedSpanUtilizationPct: 0,
        isOverloaded: missed > 0 || estPct > 100,
      };
    }

    const jobs = dataset.jobs;
    const totalJobs = jobs.length;

    if (totalJobs === 0) {
      return {
        totalJobs: 0,
        successfulJobs: 0,
        missedDeadlines: 0,
        deadlineMissPercentage: 0,
        taskWithMostMisses: 'NONE',
        taskWithMostMissesCount: 0,
        avgResponseTimeMs: null,
        maxResponseTimeMs: null,
        configuredCpuDemandPct:
          SCENARIO_SPECS[dataset.scenario].configuredUtilizationPct,
        observedSpanUtilizationPct: 0,
        isOverloaded: false,
      };
    }

    let missed = 0;
    let totalRtMs = 0;
    let maxRtMs = -Infinity;
    const missesByTask: Record<TaskId, number> = {
      SENSOR: 0,
      CONTROLLER: 0,
      LOGGER: 0,
    };

    let minWindowNs = Infinity;
    let maxWindowNs = -Infinity;
    let activeCpuNs = 0;

    for (const job of jobs) {
      const rtMs = nsToMs(job.finish_ns - job.scheduled_release_ns);
      totalRtMs += rtMs;
      if (rtMs > maxRtMs) maxRtMs = rtMs;

      if (job.deadline_missed) {
        missed += 1;
        missesByTask[job.task_name] += 1;
      }

      if (job.scheduled_release_ns < minWindowNs) {
        minWindowNs = job.scheduled_release_ns;
      }
      if (job.finish_ns > maxWindowNs) {
        maxWindowNs = job.finish_ns;
      }

      if (job.execution_segments && job.execution_segments.length > 0) {
        for (const seg of job.execution_segments) {
          activeCpuNs += Math.max(0, seg.end_ns - seg.start_ns);
        }
      } else {
        activeCpuNs += Math.max(0, job.finish_ns - job.actual_start_ns);
      }
    }

    let worstTask: TaskId | 'NONE' = 'NONE';
    let worstCount = 0;
    for (const t of TASK_ORDER) {
      if (missesByTask[t] > worstCount) {
        worstCount = missesByTask[t];
        worstTask = t;
      }
    }

    const windowDurationNs = Math.max(NS_PER_MS, maxWindowNs - minWindowNs);
    const observedSpanUtilPct = (activeCpuNs / windowDurationNs) * 100;

    // For imported logs, compute estimated demand from avg execution span per configured period
    let configuredCpuDemandPct =
      SCENARIO_SPECS[dataset.scenario].configuredUtilizationPct;
    if (dataset.operatingMode === 'QNX_LOG_DATA') {
      const taskStats = this.getTaskStatistics(dataset);
      configuredCpuDemandPct = taskStats.reduce((sum, stat) => {
        if (stat.avgExecutionSpanMs === null) return sum;
        return sum + (stat.avgExecutionSpanMs / stat.task.period_ms) * 100;
      }, 0);
    }

    return {
      totalJobs,
      successfulJobs: totalJobs - missed,
      missedDeadlines: missed,
      deadlineMissPercentage: (missed / totalJobs) * 100,
      taskWithMostMisses: worstTask,
      taskWithMostMissesCount: worstCount,
      avgResponseTimeMs: totalRtMs / totalJobs,
      maxResponseTimeMs: maxRtMs,
      configuredCpuDemandPct,
      observedSpanUtilizationPct: observedSpanUtilPct,
      isOverloaded: configuredCpuDemandPct > 100 || missed > 0,
    };
  }

  exportCSV(dataset: SchedulerDataset = this.activeDataset): string {
    if (dataset.isAggregateOnly && dataset.aggregateSummaries) {
      const header = [
        'task_name',
        'completed_jobs',
        'deadline_misses',
        'avg_response_ms',
        'max_response_ms',
        'thread_id',
      ].join(',');
      const rows = dataset.aggregateSummaries.map((s) =>
        [
          escapeCsvCell(s.task_name),
          escapeCsvCell(s.completed_jobs),
          escapeCsvCell(s.deadline_misses),
          escapeCsvCell(s.avg_response_ms),
          escapeCsvCell(s.max_response_ms),
          escapeCsvCell(s.thread_id),
        ].join(',')
      );
      return [header, ...rows].join('\n');
    }

    const header = [
      'task_name',
      'job_id',
      'scheduled_release_ns',
      'actual_start_ns',
      'finish_ns',
      'deadline_ns',
      'deadline_missed',
      'response_time_ms',
      'execution_span_ms',
      'thread_id',
    ].join(',');

    const rows = dataset.jobs.map((job) => {
      const responseMs = nsToMs(job.finish_ns - job.scheduled_release_ns).toFixed(3);
      const spanMs = nsToMs(job.finish_ns - job.actual_start_ns).toFixed(3);
      return [
        escapeCsvCell(job.task_name),
        escapeCsvCell(job.job_id),
        escapeCsvCell(job.scheduled_release_ns),
        escapeCsvCell(job.actual_start_ns),
        escapeCsvCell(job.finish_ns),
        escapeCsvCell(job.deadline_ns),
        escapeCsvCell(job.deadline_missed),
        escapeCsvCell(responseMs),
        escapeCsvCell(spanMs),
        escapeCsvCell(job.thread_id),
      ].join(',');
    });

    return [header, ...rows].join('\n');
  }
}

export const dataProvider = new LocalDataProvider('NORMAL');
