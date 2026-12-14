import React from 'react';
import { TaskHealthStatus } from '../../types/scheduler';

interface StatusBadgeProps {
  status: TaskHealthStatus;
  size?: 'sm' | 'md';
}

const STATUS_STYLES: Record<TaskHealthStatus, string> = {
  HEALTHY:
    'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  WARNING:
    'border-amber-500/40 bg-amber-500/10 text-amber-300',
  'DEADLINE MISS':
    'border-red-500/50 bg-red-500/15 text-red-300',
  'NOT AVAILABLE':
    'border-slate-600/60 bg-slate-800/70 text-slate-400',
};

const DOT_STYLES: Record<TaskHealthStatus, string> = {
  HEALTHY: 'bg-emerald-400',
  WARNING: 'bg-amber-400',
  'DEADLINE MISS': 'bg-red-400',
  'NOT AVAILABLE': 'bg-slate-500',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  size = 'sm',
}) => {
  const padding =
    size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border font-mono font-semibold uppercase tracking-wider ${padding} ${STATUS_STYLES[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOT_STYLES[status]}`} />
      {status}
    </span>
  );
};
