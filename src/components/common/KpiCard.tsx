import React from 'react';
import { LucideIcon } from 'lucide-react';

interface KpiCardProps {
  label: string;
  value: string;
  sublabel?: string;
  icon: LucideIcon;
  tone?: 'default' | 'cyan' | 'healthy' | 'warning' | 'critical';
}

const TONE_BORDER: Record<NonNullable<KpiCardProps['tone']>, string> = {
  default: 'border-[#1f2d42]',
  cyan: 'border-cyan-500/35',
  healthy: 'border-emerald-500/35',
  warning: 'border-amber-500/40',
  critical: 'border-red-500/45',
};

const TONE_TEXT: Record<NonNullable<KpiCardProps['tone']>, string> = {
  default: 'text-slate-100',
  cyan: 'text-cyan-300',
  healthy: 'text-emerald-300',
  warning: 'text-amber-300',
  critical: 'text-red-300',
};

const TONE_ICON_BG: Record<NonNullable<KpiCardProps['tone']>, string> = {
  default: 'bg-slate-800/80 text-slate-300',
  cyan: 'bg-cyan-500/10 text-cyan-300',
  healthy: 'bg-emerald-500/10 text-emerald-300',
  warning: 'bg-amber-500/10 text-amber-300',
  critical: 'bg-red-500/10 text-red-300',
};

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = 'default',
}) => {
  return (
    <div
      className={`rounded-md border bg-[#0d1420] px-3.5 py-3 transition-colors hover:bg-[#111a29] ${TONE_BORDER[tone]}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {label}
        </span>
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded ${TONE_ICON_BG[tone]}`}
        >
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
      <div
        className={`mt-1.5 font-mono text-xl font-bold tracking-tight tabular-nums ${TONE_TEXT[tone]}`}
      >
        {value}
      </div>
      {sublabel && (
        <div className="mt-1 truncate font-mono text-[11px] text-slate-400">
          {sublabel}
        </div>
      )}
    </div>
  );
};
