import {
  ACTIVE_MONITORING_CATEGORIES,
  CATEGORY_LABELS,
} from './isoRules';
import {
  CapaTicket,
  MonitoringCategory,
  MonitoringLog,
} from './types';

const MONTH_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function getCurrentMonthKey(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function extractMonthKey(isoLike: string | undefined | null): string {
  if (!isoLike || typeof isoLike !== 'string') return '';
  const candidate = isoLike.trim().slice(0, 7);
  return MONTH_KEY_RE.test(candidate) ? candidate : '';
}

export function formatMonthLabelVi(monthKey: string): string {
  if (monthKey === 'all') return 'Tất cả các tháng';
  if (!MONTH_KEY_RE.test(monthKey)) return monthKey;
  const [year, month] = monthKey.split('-');
  return `Tháng ${month}/${year}`;
}

export function listAvailableReportMonths(
  logs: MonitoringLog[],
  now = new Date()
): string[] {
  const months = new Set<string>();
  const current = getCurrentMonthKey(now);
  months.add(current);
  for (const log of logs) {
    const m = extractMonthKey(log.recordedAt);
    if (m) months.add(m);
  }
  return Array.from(months).sort((a, b) => b.localeCompare(a));
}

export function getDefaultReportMonth(
  logs: MonitoringLog[],
  now = new Date()
): string {
  const current = getCurrentMonthKey(now);
  if (logs.some((l) => extractMonthKey(l.recordedAt) === current)) {
    return current;
  }
  const available = listAvailableReportMonths(logs, now).filter((m) =>
    logs.some((l) => extractMonthKey(l.recordedAt) === m)
  );
  return available[0] || current;
}

export function filterLogsForMonth(
  logs: MonitoringLog[],
  monthKey: string,
  sortOrder: 'asc' | 'desc' = 'asc'
): MonitoringLog[] {
  const filtered =
    monthKey === 'all'
      ? [...logs]
      : logs.filter((l) => extractMonthKey(l.recordedAt) === monthKey);
  filtered.sort((a, b) =>
    sortOrder === 'asc'
      ? a.recordedAt.localeCompare(b.recordedAt)
      : b.recordedAt.localeCompare(a.recordedAt)
  );
  return filtered;
}

export function filterCapasForMonth(
  capas: CapaTicket[],
  logsInMonth: MonitoringLog[],
  monthKey: string
): CapaTicket[] {
  if (monthKey === 'all') return [...capas];
  const logIds = new Set(logsInMonth.map((l) => l.id));
  return capas.filter(
    (c) =>
      extractMonthKey(c.createdAtIso) === monthKey ||
      (c.logId && logIds.has(c.logId))
  );
}

export interface MonthlyCategoryStat {
  category: MonitoringCategory;
  label: string;
  total: number;
  pass: number;
  fail: number;
  complianceRate: number;
}

export function buildMonthlyCategoryStats(
  logs: MonitoringLog[]
): MonthlyCategoryStat[] {
  return ACTIVE_MONITORING_CATEGORIES.map((category) => {
    const matching = logs.filter((l) => l.category === category);
    const pass = matching.filter((l) => l.status === 'pass').length;
    const fail = matching.length - pass;
    const complianceRate =
      matching.length === 0
        ? 100
        : Number(((pass / matching.length) * 100).toFixed(1));
    return {
      category,
      label: CATEGORY_LABELS[category],
      total: matching.length,
      pass,
      fail,
      complianceRate,
    };
  });
}
