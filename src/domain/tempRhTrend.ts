import { formatTempRhLimitsShort, getDefaultTempRhLimits } from './isoRules';
import { sortAreasByCodeAsc } from './catalogData';
import { CustomTempRhLimits, LabAreaConfig, MonitoringLog } from './types';

export type TrendLabFilter = 'all' | 'micro' | 'chem';
export type TrendTimeRange = '7d' | '30d' | '90d' | 'all';

export interface TempRhTrendPoint {
  id: string;
  recordedAt: string;
  timestampMs: number;
  dateLabel: string;
  timeLabel: string;
  areaId: string;
  areaName: string;
  labType: 'micro' | 'chem';
  temp: number | null;
  rh: number | null;
  status: 'pass' | 'fail';
  thresholdText: string;
}

export interface TrendAxisDomain {
  min: number;
  max: number;
  ticks: number[];
}

export interface TrendLimitsConfig {
  limits: CustomTempRhLimits;
  secondaryRhGuide: number | null;
  label: string;
  isSpecificArea: boolean;
}

export interface TempRhTrendStats {
  count: number;
  passCount: number;
  failCount: number;
  tempCount: number;
  tempMin: number | null;
  tempMax: number | null;
  tempAvg: number | null;
  tempDelta: number | null;
  rhCount: number;
  rhMin: number | null;
  rhMax: number | null;
  rhAvg: number | null;
  rhDelta: number | null;
}

export interface TrendAreaOption {
  id: string;
  code: string;
  name: string;
  labType: 'micro' | 'chem';
}

const DAY_MS = 24 * 60 * 60 * 1000;

function parseLogTimestampMs(isoLike: string): number {
  if (!isoLike) return NaN;
  const trimmed = isoLike.trim();
  const normalized = trimmed.includes('T') ? trimmed : `${trimmed}T00:00`;
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? ms : NaN;
}

function formatDateDdMm(isoLike: string): string {
  const m = isoLike.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return isoLike.slice(0, 5);
  return `${m[3]}/${m[2]}`;
}

function formatDateTimeDdMm(isoLike: string): string {
  const m = isoLike.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?/);
  if (!m) return isoLike;
  const base = `${m[3]}/${m[2]}/${m[1]}`;
  return m[4] && m[5] ? `${base} ${m[4]}:${m[5]}` : base;
}

export function isRoomTempRhLog(log: MonitoringLog): boolean {
  if (log.category !== 'temp_rh') return false;
  if (log.metrics?.mode === 'equipment_temp') return false;
  return (
    typeof log.metrics?.temperatureC === 'number' ||
    typeof log.metrics?.humidityPct === 'number'
  );
}

export function resolveTempRhAreaOptions(
  areas: LabAreaConfig[],
  logs: MonitoringLog[],
  labFilter: TrendLabFilter
): TrendAreaOption[] {
  const map = new Map<string, TrendAreaOption>();
  for (const area of areas) {
    if (!area.categories.includes('temp_rh')) continue;
    if (labFilter !== 'all' && area.labType !== labFilter) continue;
    map.set(area.id, {
      id: area.id,
      code: area.code,
      name: area.name,
      labType: area.labType,
    });
  }
  for (const log of logs) {
    if (!isRoomTempRhLog(log)) continue;
    if (labFilter !== 'all' && log.labType !== labFilter) continue;
    if (!map.has(log.areaId)) {
      map.set(log.areaId, {
        id: log.areaId,
        code: log.areaId,
        name: log.areaName,
        labType: log.labType,
      });
    }
  }
  const matchedAreas = sortAreasByCodeAsc(
    areas.filter((a) => map.has(a.id))
  );
  const ordered: TrendAreaOption[] = matchedAreas.map((a) => map.get(a.id)!);
  for (const [id, opt] of map.entries()) {
    if (!matchedAreas.some((a) => a.id === id)) {
      ordered.push(opt);
    }
  }
  return ordered;
}

export function extractTempRhTrendPoints(
  logs: MonitoringLog[],
  options: {
    labFilter: TrendLabFilter;
    areaId: string;
    timeRange: TrendTimeRange;
  }
): TempRhTrendPoint[] {
  const { labFilter, areaId, timeRange } = options;

  const scoped = logs
    .filter((l) => {
      if (!isRoomTempRhLog(l)) return false;
      if (labFilter !== 'all' && l.labType !== labFilter) return false;
      if (areaId !== 'all' && l.areaId !== areaId) return false;
      return true;
    })
    .map((l) => {
      const timestampMs = parseLogTimestampMs(l.recordedAt);
      const temp =
        typeof l.metrics?.temperatureC === 'number' && Number.isFinite(l.metrics.temperatureC)
          ? l.metrics.temperatureC
          : null;
      const rh =
        typeof l.metrics?.humidityPct === 'number' && Number.isFinite(l.metrics.humidityPct)
          ? l.metrics.humidityPct
          : null;
      return {
        id: l.id,
        recordedAt: l.recordedAt,
        timestampMs,
        dateLabel: formatDateDdMm(l.recordedAt),
        timeLabel: formatDateTimeDdMm(l.recordedAt),
        areaId: l.areaId,
        areaName: l.areaName,
        labType: l.labType,
        temp,
        rh,
        status: l.status,
        thresholdText: l.thresholdText,
      } satisfies TempRhTrendPoint;
    })
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));

  if (timeRange === 'all' || scoped.length === 0) {
    return scoped;
  }

  const validTimes = scoped
    .map((p) => p.timestampMs)
    .filter((t) => Number.isFinite(t));
  if (validTimes.length === 0) {
    return scoped;
  }

  const latestMs = Math.max(...validTimes);
  const days = timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : 90;
  const cutoffMs = latestMs - (days - 1) * DAY_MS;

  return scoped.filter((p) => {
    if (!Number.isFinite(p.timestampMs)) return true;
    return p.timestampMs >= cutoffMs;
  });
}

export function resolveTrendLimits(
  areas: LabAreaConfig[],
  labFilter: TrendLabFilter,
  areaId: string
): TrendLimitsConfig {
  if (areaId !== 'all') {
    const area = areas.find((a) => a.id === areaId);
    if (area) {
      const limits =
        area.customTempRh || getDefaultTempRhLimits(area.tempRhZone || 'micro_testing');
      return {
        limits,
        secondaryRhGuide: null,
        label: `${area.code}: ${formatTempRhLimitsShort(limits)}`,
        isSpecificArea: true,
      };
    }
  }

  if (labFilter === 'chem') {
    const limits: CustomTempRhLimits = {
      minTempC: 18,
      maxTempC: 27,
      minRhPct: null,
      maxRhPct: 70,
    };
    return {
      limits,
      secondaryRhGuide: 60,
      label: 'Phòng Hóa: 18–27 °C · ≤ 70% RH (Cân/Kho CRM: < 60% RH)',
      isSpecificArea: false,
    };
  }

  if (labFilter === 'micro') {
    const limits: CustomTempRhLimits = {
      minTempC: 18,
      maxTempC: 27,
      minRhPct: null,
      maxRhPct: 70,
    };
    return {
      limits,
      secondaryRhGuide: 60,
      label: 'Lab Sinh: 18–27 °C · ≤ 70% RH (Kho MT: < 60% RH)',
      isSpecificArea: false,
    };
  }

  const limits: CustomTempRhLimits = {
    minTempC: 18,
    maxTempC: 27,
    minRhPct: null,
    maxRhPct: 70,
  };
  return {
    limits,
    secondaryRhGuide: 60,
    label: 'Tham chiếu: 18–27 °C · ≤ 70% RH (Kho: < 60% RH)',
    isSpecificArea: false,
  };
}

function buildNiceTicks(minVal: number, maxVal: number, step: number): TrendAxisDomain {
  const min = Math.floor(minVal / step) * step;
  const max = Math.ceil(maxVal / step) * step;
  const safeMax = max <= min ? min + step * 2 : max;
  const ticks: number[] = [];
  for (let v = min; v <= safeMax + 0.0001; v += step) {
    ticks.push(Number(v.toFixed(1)));
  }
  return { min, max: safeMax, ticks };
}

export function computeAxisDomains(
  points: TempRhTrendPoint[],
  limitsConfig: TrendLimitsConfig
): { tempDomain: TrendAxisDomain; rhDomain: TrendAxisDomain } {
  const { limits, secondaryRhGuide } = limitsConfig;

  const tempVals: number[] = [limits.maxTempC];
  if (typeof limits.minTempC === 'number') tempVals.push(limits.minTempC);
  for (const p of points) {
    if (p.temp !== null) tempVals.push(p.temp);
  }
  const rawTempMin = Math.min(...tempVals);
  const rawTempMax = Math.max(...tempVals);
  const tempPad = Math.max(2, (rawTempMax - rawTempMin) * 0.15);
  const tempSpan = rawTempMax - rawTempMin + tempPad * 2;
  const tempStep = tempSpan > 28 ? 10 : tempSpan > 14 ? 5 : 2;
  const tempDomain = buildNiceTicks(rawTempMin - tempPad, rawTempMax + tempPad, tempStep);

  const rhVals: number[] = [limits.maxRhPct];
  if (typeof limits.minRhPct === 'number') rhVals.push(limits.minRhPct);
  if (secondaryRhGuide !== null) rhVals.push(secondaryRhGuide);
  for (const p of points) {
    if (p.rh !== null) rhVals.push(p.rh);
  }
  const rawRhMin = Math.min(...rhVals);
  const rawRhMax = Math.max(...rhVals);
  const rhPad = Math.max(5, (rawRhMax - rawRhMin) * 0.15);
  const rhMinClamped = Math.max(0, rawRhMin - rhPad);
  const rhMaxClamped = Math.min(100, rawRhMax + rhPad);
  const rhSpan = rhMaxClamped - rhMinClamped;
  const rhStep = rhSpan > 45 ? 15 : 10;
  const rhDomain = buildNiceTicks(rhMinClamped, rhMaxClamped, rhStep);
  if (rhDomain.max > 100) {
    rhDomain.max = 100;
    rhDomain.ticks = rhDomain.ticks.filter((t) => t <= 100);
    if (rhDomain.ticks[rhDomain.ticks.length - 1] !== 100) {
      rhDomain.ticks.push(100);
    }
  }

  return { tempDomain, rhDomain };
}

export function computeTrendStats(points: TempRhTrendPoint[]): TempRhTrendStats {
  const temps = points.map((p) => p.temp).filter((v): v is number => v !== null);
  const rhs = points.map((p) => p.rh).filter((v): v is number => v !== null);
  const passCount = points.filter((p) => p.status === 'pass').length;
  const failCount = points.length - passCount;

  const avg = (arr: number[]): number | null =>
    arr.length === 0
      ? null
      : Number((arr.reduce((sum, n) => sum + n, 0) / arr.length).toFixed(1));

  const delta = (arr: number[]): number | null =>
    arr.length < 2
      ? null
      : Number((arr[arr.length - 1] - arr[0]).toFixed(1));

  return {
    count: points.length,
    passCount,
    failCount,
    tempCount: temps.length,
    tempMin: temps.length > 0 ? Math.min(...temps) : null,
    tempMax: temps.length > 0 ? Math.max(...temps) : null,
    tempAvg: avg(temps),
    tempDelta: delta(temps),
    rhCount: rhs.length,
    rhMin: rhs.length > 0 ? Math.min(...rhs) : null,
    rhMax: rhs.length > 0 ? Math.max(...rhs) : null,
    rhAvg: avg(rhs),
    rhDelta: delta(rhs),
  };
}

export function buildSmartXTickIndices(count: number, maxTicks = 7): number[] {
  if (count <= 0) return [];
  if (count <= maxTicks) {
    return Array.from({ length: count }, (_, i) => i);
  }
  const indices = new Set<number>([0, count - 1]);
  const step = (count - 1) / (maxTicks - 1);
  for (let i = 1; i < maxTicks - 1; i++) {
    indices.add(Math.round(i * step));
  }
  return Array.from(indices).sort((a, b) => a - b);
}
