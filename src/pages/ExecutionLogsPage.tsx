import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  Filter,
  Search,
  Upload,
} from 'lucide-react';
import {
  SAMPLE_QNX_CSV_LOG,
  SAMPLE_QNX_JSON_LOG,
} from '../data/sampleLogs';
import { ImportResult } from '../services/DataProvider';
import {
  SchedulerDataset,
  TaskId,
  ValidationReport,
} from '../types/scheduler';
import { nsToMs } from '../utils/formatters';

interface ExecutionLogsPageProps {
  dataset: SchedulerDataset;
  onImportCSV: (text: string, fileName: string) => ImportResult;
  onImportJSON: (text: string, fileName: string) => ImportResult;
  onExportCSV: () => void;
}

export const ExecutionLogsPage: React.FC<ExecutionLogsPageProps> = ({
  dataset,
  onImportCSV,
  onImportJSON,
  onExportCSV,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [taskFilter, setTaskFilter] = useState<'ALL' | TaskId>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ON_TIME' | 'MISSED'>(
    'ALL'
  );
  const [minTimeMs, setMinTimeMs] = useState('');
  const [maxTimeMs, setMaxTimeMs] = useState('');
  const [rawPasteText, setRawPasteText] = useState('');
  const [lastImportFeedback, setLastImportFeedback] = useState<{
    ok: boolean;
    message: string;
    report: ValidationReport;
  } | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const processImportedFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const lower = file.name.toLowerCase();
      const result = lower.endsWith('.json')
        ? onImportJSON(content, file.name)
        : onImportCSV(content, file.name);

      setLastImportFeedback({
        ok: result.ok,
        message: result.ok
          ? `Successfully loaded "${file.name}" (${result.validation.acceptedRecords} accepted record(s)).`
          : result.errorMessage ?? 'Import failed validation.',
        report: result.validation,
      });
    };
    reader.readAsText(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processImportedFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processImportedFile(file);
    }
  };

  const handlePasteImport = (format: 'CSV' | 'JSON') => {
    const result =
      format === 'JSON'
        ? onImportJSON(rawPasteText, 'pasted_qnx_log.json')
        : onImportCSV(rawPasteText, 'pasted_qnx_log.csv');

    setLastImportFeedback({
      ok: result.ok,
      message: result.ok
        ? `Imported pasted ${format} (${result.validation.acceptedRecords} accepted record(s)).`
        : result.errorMessage ?? `Pasted ${format} failed validation.`,
      report: result.validation,
    });
  };

  const downloadTemplate = (format: 'csv' | 'json') => {
    const content =
      format === 'json' ? SAMPLE_QNX_JSON_LOG : SAMPLE_QNX_CSV_LOG;
    const blob = new Blob([content], {
      type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `qnx_sample_execution_log.${format}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const filteredJobs = useMemo(() => {
    const minNs = minTimeMs.trim() !== '' ? Number(minTimeMs) * 1_000_000 : null;
    const maxNs = maxTimeMs.trim() !== '' ? Number(maxTimeMs) * 1_000_000 : null;
    const q = searchQuery.trim().toLowerCase();

    return dataset.jobs.filter((job) => {
      if (taskFilter !== 'ALL' && job.task_name !== taskFilter) return false;
      if (statusFilter === 'ON_TIME' && job.deadline_missed) return false;
      if (statusFilter === 'MISSED' && !job.deadline_missed) return false;
      if (minNs !== null && !Number.isNaN(minNs) && job.scheduled_release_ns < minNs) {
        return false;
      }
      if (maxNs !== null && !Number.isNaN(maxNs) && job.finish_ns > maxNs) {
        return false;
      }
      if (q) {
        const hay = `${job.task_name} ${job.job_id} ${
          job.deadline_missed ? 'missed' : 'on time'
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dataset.jobs, taskFilter, statusFilter, minTimeMs, maxTimeMs, searchQuery]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-100">
            Execution Logs — CSV / JSON Import &amp; Export
          </h2>
          <p className="text-xs text-slate-400">
            Import QNX execution logs with schema validation, inspect records, or export the active analytics dataset.
          </p>
        </div>

        <button
          type="button"
          onClick={onExportCSV}
          className="inline-flex items-center gap-2 rounded border border-cyan-500/45 bg-cyan-500/15 px-3 py-1.5 font-mono text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
        >
          <Download className="h-3.5 w-3.5" />
          Export Current Dataset CSV (
          {dataset.isAggregateOnly
            ? `${dataset.aggregateSummaries?.length ?? 0} summaries`
            : `${dataset.jobs.length} rows`}
          )
        </button>
      </div>

      {/* Import Zone + Schema Spec */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-md border border-[#1f2d42] bg-[#0d1420] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">
              Upload QNX Log File (.csv or .json)
            </h3>
            <div className="flex items-center gap-2 font-mono text-[11px]">
              <button
                type="button"
                onClick={() => downloadTemplate('csv')}
                className="inline-flex items-center gap-1 rounded border border-[#2c405e] bg-[#111a29] px-2 py-1 text-slate-200 hover:bg-[#172336]"
              >
                <FileSpreadsheet className="h-3 w-3 text-cyan-300" />
                Sample CSV
              </button>
              <button
                type="button"
                onClick={() => downloadTemplate('json')}
                className="inline-flex items-center gap-1 rounded border border-[#2c405e] bg-[#111a29] px-2 py-1 text-slate-200 hover:bg-[#172336]"
              >
                <FileJson className="h-3 w-3 text-blue-300" />
                Sample JSON
              </button>
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center rounded-md border-2 border-dashed p-5 text-center transition-colors ${
              dragActive
                ? 'border-cyan-400 bg-cyan-500/10'
                : 'border-[#2c405e] bg-[#080d15]'
            }`}
          >
            <Upload className="h-6 w-6 text-cyan-400" />
            <p className="mt-2 text-xs text-slate-200">
              Drag &amp; drop a QNX CSV or JSON execution log here
            </p>
            <label className="mt-2.5 cursor-pointer rounded border border-cyan-500/45 bg-cyan-500/15 px-3 py-1.5 font-mono text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25">
              Select Log File
              <input
                type="file"
                accept=".csv,.json,text/csv,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          {/* Quick Paste / One-Click Sample Test */}
          <div className="mt-3">
            <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-slate-400">
              <span>Or Paste CSV / JSON Payload</span>
              <button
                type="button"
                onClick={() => setRawPasteText(SAMPLE_QNX_JSON_LOG)}
                className="text-cyan-300 hover:underline"
              >
                Load Sample JSON into Editor
              </button>
            </div>
            <textarea
              rows={4}
              value={rawPasteText}
              onChange={(e) => setRawPasteText(e.target.value)}
              placeholder='Paste JSON array or CSV rows (e.g. task_name,job_id,scheduled_release_ns,actual_start_ns,finish_ns,deadline_ns,deadline_missed)'
              className="w-full rounded border border-[#1f2d42] bg-[#080d15] p-2 font-mono text-[11px] text-slate-200 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
            />
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => handlePasteImport('CSV')}
                className="rounded border border-[#2c405e] bg-[#111a29] px-3 py-1 font-mono text-xs text-slate-200 hover:bg-[#172336]"
              >
                Validate &amp; Import as CSV
              </button>
              <button
                type="button"
                onClick={() => handlePasteImport('JSON')}
                className="rounded border border-blue-500/45 bg-blue-500/15 px-3 py-1 font-mono text-xs font-semibold text-blue-200 hover:bg-blue-500/25"
              >
                Validate &amp; Import as JSON
              </button>
            </div>
          </div>
        </section>

        {/* Expected Schema & Validation Results */}
        <section className="rounded-md border border-[#1f2d42] bg-[#0d1420] p-4">
          <h3 className="text-sm font-semibold text-slate-100">
            Expected Per-Job Log Schema &amp; Validator
          </h3>
          <pre className="mt-2.5 overflow-x-auto rounded border border-[#1f2d42] bg-[#080d15] p-3 font-mono text-[11px] text-cyan-200">
{`{
  "task_name": "SENSOR",        // SENSOR | CONTROLLER | LOGGER
  "job_id": 1,                  // Unique per task
  "scheduled_release_ns": 100000000,
  "actual_start_ns": 101000000, // >= scheduled_release_ns
  "finish_ns": 109000000,       // >= actual_start_ns
  "deadline_ns": 200000000,     // > scheduled_release_ns
  "deadline_missed": false      // boolean
}`}
          </pre>

          <div className="mt-3 text-[11px] text-slate-400">
            Validation enforces: non-empty input, required fields, known task names (<code>SENSOR</code>, <code>CONTROLLER</code>, <code>LOGGER</code>), chronological nanosecond timestamps, and duplicate <code>job_id</code> prevention per task.
          </div>

          {lastImportFeedback && (
            <div
              className={`mt-3 rounded border p-3 font-mono text-xs ${
                lastImportFeedback.ok
                  ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-200'
                  : 'border-red-500/45 bg-red-500/10 text-red-200'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {lastImportFeedback.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                )}
                <span>{lastImportFeedback.message}</span>
              </div>
              <div className="mt-1 text-[11px] opacity-90">
                Status: {lastImportFeedback.report.statusLabel} | Accepted:{' '}
                {lastImportFeedback.report.acceptedRecords} | Rejected:{' '}
                {lastImportFeedback.report.rejectedRecords}
              </div>
              {lastImportFeedback.report.issues.length > 0 && (
                <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto border-t border-white/10 pt-2 text-[11px]">
                  {lastImportFeedback.report.issues.map((issue, idx) => (
                    <li
                      key={idx}
                      className={
                        issue.severity === 'warning'
                          ? 'text-amber-200'
                          : 'text-red-200'
                      }
                    >
                      [{issue.code}] {issue.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Filter & Search Toolbar + Records Table */}
      <section className="rounded-md border border-[#1f2d42] bg-[#0d1420]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f2d42] px-4 py-3">
          <div className="flex items-center gap-2 font-mono text-xs font-semibold text-slate-200">
            <Filter className="h-3.5 w-3.5 text-cyan-400" />
            <span>
              Execution Records ({filteredJobs.length} of {dataset.jobs.length})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search task / job ID..."
                className="rounded border border-[#1f2d42] bg-[#080d15] py-1.5 pr-3 pl-8 text-xs text-slate-200 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <select
              value={taskFilter}
              onChange={(e) => setTaskFilter(e.target.value as 'ALL' | TaskId)}
              aria-label="Filter by task"
              className="rounded border border-[#1f2d42] bg-[#080d15] px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
            >
              <option value="ALL">All Tasks</option>
              <option value="SENSOR">SENSOR</option>
              <option value="CONTROLLER">CONTROLLER</option>
              <option value="LOGGER">LOGGER</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | 'ON_TIME' | 'MISSED')
              }
              aria-label="Filter by deadline status"
              className="rounded border border-[#1f2d42] bg-[#080d15] px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="ON_TIME">On Time</option>
              <option value="MISSED">Deadline Missed</option>
            </select>

            <input
              type="number"
              min={0}
              value={minTimeMs}
              onChange={(e) => setMinTimeMs(e.target.value)}
              placeholder="From ms"
              aria-label="Minimum release time in ms"
              className="w-24 rounded border border-[#1f2d42] bg-[#080d15] px-2 py-1.5 text-xs text-slate-200 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
            />
            <input
              type="number"
              min={0}
              value={maxTimeMs}
              onChange={(e) => setMaxTimeMs(e.target.value)}
              placeholder="To ms"
              aria-label="Maximum finish time in ms"
              className="w-24 rounded border border-[#1f2d42] bg-[#080d15] px-2 py-1.5 text-xs text-slate-200 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </div>

        <div className="max-h-[420px] overflow-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead className="sticky top-0 border-b border-[#1f2d42] bg-[#090e17] text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Task</th>
                <th className="px-4 py-2.5">Job ID</th>
                <th className="px-4 py-2.5">Release (ns)</th>
                <th className="px-4 py-2.5">Actual Start (ns)</th>
                <th className="px-4 py-2.5">Finish (ns)</th>
                <th className="px-4 py-2.5">Deadline (ns)</th>
                <th className="px-4 py-2.5">Response (ms)</th>
                <th className="px-4 py-2.5">Verdict</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a2538] tabular-nums">
              {filteredJobs.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-6 text-center text-slate-400"
                  >
                    No job records match the active filters.
                  </td>
                </tr>
              ) : (
                filteredJobs.map((job) => {
                  const responseMs = nsToMs(
                    job.finish_ns - job.scheduled_release_ns
                  );
                  return (
                    <tr
                      key={`${job.task_name}-${job.job_id}`}
                      className={
                        job.deadline_missed
                          ? 'bg-red-500/5 hover:bg-red-500/10'
                          : 'hover:bg-[#111a29]'
                      }
                    >
                      <td className="px-4 py-2 font-semibold text-slate-100">
                        {job.task_name}
                      </td>
                      <td className="px-4 py-2 text-slate-300">#{job.job_id}</td>
                      <td className="px-4 py-2 text-slate-300">
                        {job.scheduled_release_ns.toLocaleString('en-US')}
                      </td>
                      <td className="px-4 py-2 text-slate-300">
                        {job.actual_start_ns.toLocaleString('en-US')}
                      </td>
                      <td className="px-4 py-2 text-slate-200">
                        {job.finish_ns.toLocaleString('en-US')}
                      </td>
                      <td className="px-4 py-2 text-slate-400">
                        {job.deadline_ns.toLocaleString('en-US')}
                      </td>
                      <td className="px-4 py-2 font-semibold text-cyan-300">
                        {responseMs.toFixed(2)} ms
                      </td>
                      <td className="px-4 py-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            job.deadline_missed
                              ? 'bg-red-500/20 text-red-300'
                              : 'bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {job.deadline_missed ? 'MISSED' : 'ON TIME'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
