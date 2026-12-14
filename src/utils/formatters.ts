export const NS_PER_MS = 1_000_000;

export function nsToMs(ns: number): number {
  return ns / NS_PER_MS;
}

export function msToNs(ms: number): number {
  return Math.round(ms * NS_PER_MS);
}

export function formatMs(ms: number | null | undefined, decimals = 2): string {
  if (ms === null || ms === undefined || Number.isNaN(ms)) {
    return 'N/A';
  }
  return `${ms.toFixed(decimals)} ms`;
}

export function formatPct(pct: number | null | undefined, decimals = 1): string {
  if (pct === null || pct === undefined || Number.isNaN(pct)) {
    return 'N/A';
  }
  return `${pct.toFixed(decimals)}%`;
}

export function formatNsAsMs(ns: number, decimals = 2): string {
  return `${nsToMs(ns).toFixed(decimals)} ms`;
}

export function formatTimestampNs(ns: number): string {
  return `${ns.toLocaleString('en-US')} ns (${nsToMs(ns).toFixed(2)} ms)`;
}

export function escapeCsvCell(value: string | number | boolean | undefined): string {
  const str = value === undefined ? '' : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
