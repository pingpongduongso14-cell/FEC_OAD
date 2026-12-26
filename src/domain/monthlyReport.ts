import { resolveAreaLaboCode } from './catalogData';
import {
  ACTIVE_MONITORING_CATEGORIES,
  CATEGORY_LABELS,
} from './isoRules';
import {
  CapaTicket,
  CatalogStandardItem,
  LabAreaConfig,
  LabType,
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

export interface ResolveReportFormCodesInput {
  standards?: CatalogStandardItem[];
  areas?: LabAreaConfig[];
  logs: MonitoringLog[];
  categoryFilter: 'all' | MonitoringCategory;
  scopeMode: 'all' | 'labo' | 'area';
  laboCodeFilter: string;
  areaKeyFilter: string;
  initialLabScope?: 'all' | LabType;
}

export interface ResolvedReportForms {
  codes: string[];
  displayText: string;
  entries: Array<{ code: string; names: string[] }>;
  tooltipText: string;
}

function inferLabTypeFromLaboCode(laboCode: string): LabType {
  return laboCode === 'HCCĐ' || laboCode === 'PTTP' ? 'chem' : 'micro';
}

function standardCoversCategory(
  std: CatalogStandardItem,
  category: MonitoringCategory
): boolean {
  if (Array.isArray(std.categories) && std.categories.length > 0) {
    return std.categories.includes(category);
  }
  return std.category === category;
}

function standardMatchesLabo(
  std: CatalogStandardItem,
  laboCode: string,
  areaById: Map<string, LabAreaConfig>
): boolean {
  if (Array.isArray(std.areaIds) && std.areaIds.length > 0) {
    const anyAreaMatches = std.areaIds.some((id) => {
      const a = areaById.get(id);
      return a ? resolveAreaLaboCode(a) === laboCode : false;
    });
    if (anyAreaMatches) return true;
    return std.laboCode === laboCode;
  }
  if (std.laboCode) {
    return std.laboCode === laboCode;
  }
  return std.labType === inferLabTypeFromLaboCode(laboCode);
}

export function resolveReportFormCodes(
  input: ResolveReportFormCodesInput
): ResolvedReportForms {
  const {
    standards = [],
    areas = [],
    logs,
    categoryFilter,
    scopeMode,
    laboCodeFilter,
    areaKeyFilter,
    initialLabScope = 'all',
  } = input;

  const areaById = new Map<string, LabAreaConfig>();
  for (const area of areas) {
    areaById.set(area.id, area);
  }

  const orderedEntries = new Map<string, string[]>();
  const addEntry = (rawCode: string | undefined, rawName?: string) => {
    const code = (rawCode || '').trim();
    if (!code) return;
    const name = (rawName || '').trim();
    const existing = orderedEntries.get(code);
    if (!existing) {
      orderedEntries.set(code, name ? [name] : []);
    } else if (name && !existing.includes(name)) {
      existing.push(name);
    }
  };

  const addStandards = (list: CatalogStandardItem[]) => {
    for (const std of list) {
      addEntry(std.formCode, std.parameterName);
    }
  };

  const validStandards = standards.filter((s) => (s.formCode || '').trim().length > 0);

  const pickForAreaAndCategory = (
    targetArea: LabAreaConfig | undefined,
    fallbackAreaKey: string | undefined,
    fallbackLabType: LabType | undefined,
    cat: MonitoringCategory
  ): CatalogStandardItem[] => {
    const targetId = targetArea?.id || fallbackAreaKey;
    const explicit = targetId
      ? validStandards.filter(
          (s) =>
            standardCoversCategory(s, cat) &&
            Array.isArray(s.areaIds) &&
            s.areaIds.includes(targetId)
        )
      : [];
    if (explicit.length > 0) return explicit;

    const targetLabo = targetArea ? resolveAreaLaboCode(targetArea) : undefined;
    const targetLabType = targetArea?.labType || fallbackLabType;

    const generic = validStandards.filter((s) => {
      if (!standardCoversCategory(s, cat)) return false;
      if (Array.isArray(s.areaIds) && s.areaIds.length > 0) return false;
      if (s.laboCode && targetLabo) return s.laboCode === targetLabo;
      if (targetLabType) return s.labType === targetLabType;
      return true;
    });
    if (generic.length > 0) return generic;

    return validStandards.filter(
      (s) => standardCoversCategory(s, cat) && (!targetLabType || s.labType === targetLabType)
    );
  };

  if (validStandards.length > 0) {
    if (scopeMode === 'area' && areaKeyFilter !== 'all') {
      const targetArea =
        areaById.get(areaKeyFilter) ||
        areas.find((a) => a.name === areaKeyFilter);

      if (categoryFilter !== 'all') {
        addStandards(pickForAreaAndCategory(targetArea, areaKeyFilter, undefined, categoryFilter));
      } else if (logs.length > 0) {
        const seenCats = new Set<MonitoringCategory>();
        for (const log of logs) {
          if (seenCats.has(log.category)) continue;
          seenCats.add(log.category);
          const matched = pickForAreaAndCategory(
            targetArea || areaById.get(log.areaId),
            log.areaId,
            log.labType,
            log.category
          );
          if (matched.length > 0) {
            addStandards(matched);
          } else {
            addEntry(log.formCode);
          }
        }
      } else if (targetArea && targetArea.categories.length > 0) {
        for (const cat of targetArea.categories) {
          addStandards(pickForAreaAndCategory(targetArea, targetArea.id, targetArea.labType, cat));
        }
      } else if (targetArea) {
        addStandards(
          validStandards.filter((s) => {
            if (Array.isArray(s.areaIds) && s.areaIds.length > 0) {
              return s.areaIds.includes(targetArea.id);
            }
            return s.laboCode
              ? s.laboCode === resolveAreaLaboCode(targetArea)
              : s.labType === targetArea.labType;
          })
        );
      }
    } else if (scopeMode === 'labo' && laboCodeFilter !== 'all') {
      if (categoryFilter !== 'all') {
        const scoped = validStandards.filter(
          (s) =>
            standardCoversCategory(s, categoryFilter) &&
            standardMatchesLabo(s, laboCodeFilter, areaById)
        );
        addStandards(scoped);
      } else if (logs.length > 0) {
        for (const log of logs) {
          const matched = pickForAreaAndCategory(
            areaById.get(log.areaId),
            log.areaId,
            log.labType,
            log.category
          );
          if (matched.length > 0) {
            addStandards(matched);
          } else {
            addEntry(log.formCode);
          }
        }
      } else {
        addStandards(
          validStandards.filter((s) =>
            standardMatchesLabo(s, laboCodeFilter, areaById)
          )
        );
      }
    } else if (scopeMode === 'labo' && initialLabScope !== 'all') {
      if (categoryFilter !== 'all') {
        addStandards(
          validStandards.filter(
            (s) =>
              s.labType === initialLabScope &&
              standardCoversCategory(s, categoryFilter)
          )
        );
      } else if (logs.length > 0) {
        for (const log of logs) {
          const matched = pickForAreaAndCategory(
            areaById.get(log.areaId),
            log.areaId,
            log.labType,
            log.category
          );
          if (matched.length > 0) {
            addStandards(matched);
          } else {
            addEntry(log.formCode);
          }
        }
      } else {
        addStandards(validStandards.filter((s) => s.labType === initialLabScope));
      }
    } else if (categoryFilter !== 'all') {
      if (logs.length > 0) {
        for (const log of logs) {
          const matched = pickForAreaAndCategory(
            areaById.get(log.areaId),
            log.areaId,
            log.labType,
            categoryFilter
          );
          if (matched.length > 0) {
            addStandards(matched);
          } else {
            addEntry(log.formCode);
          }
        }
      }
      if (orderedEntries.size === 0) {
        addStandards(
          validStandards.filter((s) => standardCoversCategory(s, categoryFilter))
        );
      }
    } else if (logs.length > 0) {
      for (const log of logs) {
        const matched = pickForAreaAndCategory(
          areaById.get(log.areaId),
          log.areaId,
          log.labType,
          log.category
        );
        if (matched.length > 0) {
          addStandards(matched);
        } else {
          addEntry(log.formCode);
        }
      }
    } else {
      addStandards(validStandards);
    }
  }

  if (orderedEntries.size === 0) {
    for (const log of logs) {
      addEntry(log.formCode);
    }
  }

  const entries = Array.from(orderedEntries.entries()).map(([code, names]) => ({
    code,
    names,
  }));
  const codes = entries.map((e) => e.code);
  const displayText = codes.length > 0 ? codes.join(' · ') : 'Chưa cấu hình';
  const tooltipText = entries
    .filter((e) => e.names.length > 0)
    .map((e) => `${e.code}: ${e.names.join('; ')}`)
    .join('\n');

  return {
    codes,
    displayText,
    entries,
    tooltipText,
  };
}
