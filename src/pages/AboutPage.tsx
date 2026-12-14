import React from 'react';
import {
  AlertCircle,
  ArrowRight,
  Cpu,
  Database,
  FileCode2,
  GraduationCap,
  Layers,
} from 'lucide-react';
import {
  AUTHOR_METADATA,
  TASK_DEFINITIONS,
  TASK_ORDER,
} from '../constants/tasks';

export const AboutPage: React.FC = () => {
  return (
    <div className="space-y-5">
      {/* Header & Description */}
      <section className="rounded-md border border-[#1f2d42] bg-[#0d1420] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="rounded border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
              Academic &amp; Portfolio RTOS Project
            </span>
            <h2 className="mt-2 text-lg font-bold text-slate-100">
              {AUTHOR_METADATA.projectTitle}
            </h2>
            <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-slate-300">
              {AUTHOR_METADATA.description}
            </p>
          </div>
          <div className="rounded border border-[#1f2d42] bg-[#080d15] px-4 py-3 font-mono text-xs">
            <div className="flex items-center gap-2 text-cyan-300">
              <GraduationCap className="h-4 w-4" />
              <span className="font-semibold">Author Profile</span>
            </div>
            <div className="mt-2 font-bold text-slate-100">
              {AUTHOR_METADATA.author.name}
            </div>
            <div className="text-[11px] text-slate-300">
              {AUTHOR_METADATA.author.department}
            </div>
            <div className="text-[11px] text-slate-400">
              {AUTHOR_METADATA.author.institution}
            </div>
          </div>
        </div>

        {/* Technology Badges */}
        <div className="mt-4 border-t border-[#1f2d42] pt-3">
          <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Technologies &amp; Tooling
          </div>
          <div className="flex flex-wrap gap-2">
            {AUTHOR_METADATA.technologies.map((tech) => (
              <span
                key={tech}
                className="rounded border border-[#2c405e] bg-[#111a29] px-2.5 py-1 font-mono text-[11px] text-slate-200"
              >
                {tech}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Architecture Diagram */}
      <section className="rounded-md border border-[#1f2d42] bg-[#0d1420] p-5">
        <div className="mb-4 flex items-center gap-2">
          <Layers className="h-4 w-4 text-cyan-400" />
          <h3 className="text-sm font-semibold text-slate-100">
            System &amp; Data Pipeline Architecture
          </h3>
        </div>

        <div className="grid grid-cols-1 items-center gap-3 lg:grid-cols-7">
          <div className="rounded border border-cyan-500/40 bg-[#080d15] p-3 lg:col-span-2">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-cyan-300">
              <Cpu className="h-4 w-4" />
              <span>1. QNX Target (VMware)</span>
            </div>
            <ul className="mt-2 space-y-1 font-mono text-[11px] text-slate-300">
              <li>• Embedded C Scheduler</li>
              <li>• 3 POSIX Pthreads (SCHED_RR)</li>
              <li>• CLOCK_MONOTONIC timestamps</li>
              <li>• Separate C binary execution</li>
            </ul>
          </div>

          <div className="hidden justify-center lg:flex">
            <ArrowRight className="h-5 w-5 text-slate-500" />
          </div>

          <div className="rounded border border-blue-500/40 bg-[#080d15] p-3 lg:col-span-2">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-blue-300">
              <FileCode2 className="h-4 w-4" />
              <span>2. Structured Log / API Bridge</span>
            </div>
            <ul className="mt-2 space-y-1 font-mono text-[11px] text-slate-300">
              <li>• Per-job CSV / JSON log export</li>
              <li>• Optional future FastAPI service</li>
              <li>• Zero live fake connections</li>
              <li>• Schema &amp; timestamp validation</li>
            </ul>
          </div>

          <div className="hidden justify-center lg:flex">
            <ArrowRight className="h-5 w-5 text-slate-500" />
          </div>

          <div className="rounded border border-emerald-500/40 bg-[#080d15] p-3">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-emerald-300">
              <Database className="h-4 w-4" />
              <span>3. React Frontend</span>
            </div>
            <ul className="mt-2 space-y-1 font-mono text-[11px] text-slate-300">
              <li>• DataProvider layer</li>
              <li>• Timeline &amp; Recharts</li>
              <li>• Deadline analytics</li>
              <li>• CSV export</li>
            </ul>
          </div>
        </div>
      </section>

      {/* Task Configuration Table + Limitations */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="rounded-md border border-[#1f2d42] bg-[#0d1420] lg:col-span-2">
          <div className="border-b border-[#1f2d42] px-4 py-3">
            <h3 className="text-sm font-semibold text-slate-100">
              Periodic Task Configuration Reference
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-[#1f2d42] bg-[#090e17] text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Task</th>
                  <th className="px-4 py-2.5">Period (Ti)</th>
                  <th className="px-4 py-2.5">Deadline (Di)</th>
                  <th className="px-4 py-2.5">Priority</th>
                  <th className="px-4 py-2.5">Policy</th>
                  <th className="px-4 py-2.5">Normal Ci</th>
                  <th className="px-4 py-2.5">Overload Ci</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a2538] tabular-nums">
                {TASK_ORDER.map((id) => {
                  const t = TASK_DEFINITIONS[id];
                  return (
                    <tr key={id}>
                      <td className="px-4 py-2.5 font-semibold text-slate-100">
                        {t.displayName}
                      </td>
                      <td className="px-4 py-2.5 text-slate-300">
                        {t.period_ms} ms
                      </td>
                      <td className="px-4 py-2.5 text-slate-300">
                        {t.relative_deadline_ms} ms
                      </td>
                      <td className="px-4 py-2.5 text-cyan-300">{t.priority}</td>
                      <td className="px-4 py-2.5 text-slate-300">
                        {t.schedulingPolicy}
                      </td>
                      <td className="px-4 py-2.5 text-emerald-300">
                        {t.normal_workload_ms} ms
                      </td>
                      <td className="px-4 py-2.5 text-red-300">
                        {t.overload_workload_ms} ms
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-md border border-amber-500/35 bg-[#0d1420] p-4">
          <div className="flex items-center gap-2 border-b border-[#1f2d42] pb-2.5 text-amber-300">
            <AlertCircle className="h-4 w-4" />
            <h3 className="text-sm font-semibold">Project Limitations</h3>
          </div>
          <ul className="mt-3 space-y-2 text-xs text-slate-300">
            {AUTHOR_METADATA.limitations.map((limitation) => (
              <li key={limitation} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                <span>{limitation}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
};
