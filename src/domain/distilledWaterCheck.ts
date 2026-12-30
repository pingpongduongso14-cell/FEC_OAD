export const DISTILLED_WATER_FORM_CODE = 'BHVS 003/1';
export const DISTILLED_WATER_REVISION = 'LBH: 02';
export const DISTILLED_WATER_FULL_REF = 'BHVS 003/1 – LBH: 02';
export const DISTILLED_WATER_TITLE =
  'PHIẾU KIỂM TRA NƯỚC CẤT DÙNG CHO PHÂN TÍCH VI SINH';
export const DISTILLED_WATER_STORAGE_KEY = 'fec_distilled_water_checks_v1';
export const DISTILLED_WATER_ANALYST_PREFS_KEY = 'fec_distilled_water_analysts_v1';

export interface DistilledWaterAnalystPrefs {
  phAnalyst?: string;
  chlorineAnalyst?: string;
}

export function loadDistilledWaterAnalystPrefs(): DistilledWaterAnalystPrefs {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(DISTILLED_WATER_ANALYST_PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return {
      phAnalyst: typeof parsed.phAnalyst === 'string' ? parsed.phAnalyst : undefined,
      chlorineAnalyst:
        typeof parsed.chlorineAnalyst === 'string' ? parsed.chlorineAnalyst : undefined,
    };
  } catch {
    return {};
  }
}

export function saveDistilledWaterAnalystPrefs(prefs: DistilledWaterAnalystPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DISTILLED_WATER_ANALYST_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors silently
  }
}

export const DW_CRITERIA = {
  ph: {
    label: 'pH',
    min: 5.0,
    max: 7.5,
    acceptanceText: '5,0 – 7,5',
    frequencyText: '1 tuần/ 1 lần',
  },
  chlorine: {
    label: 'Chlorine (ppm)',
    maxExclusive: 0.1,
    acceptanceText: '< 0,1ppm',
    frequencyText: '1 tuần/ 1 lần',
  },
  tpc22: {
    label: 'TPC (22 ±2)°C /(68 ± 4)h (CFU/ml)',
    shortLabel: 'TPC 22°C / 68h',
    maxExclusive: 100,
    acceptanceText: '< 10² CFU/ml',
    frequencyText: '1 tháng/1 lần',
  },
  tpc36: {
    label: 'TPC (36±2)°C /(44 ± 4)h (CFU/ml)',
    shortLabel: 'TPC 36°C / 44h',
    maxExclusive: 100,
    acceptanceText: '< 10² CFU/ml',
    frequencyText: '1 tháng/1 lần',
  },
  conductivity: {
    label: 'Độ dẫn điện (µS/cm)',
    maxInclusive: 25,
    acceptanceText: '≤ 25 µS/cm ở 25°C',
    frequencyText: 'hàng ngày',
  },
} as const;

export type DistilledWaterStatus = 'pass' | 'fail';

export interface DistilledWaterPeriodicRecord {
  id: string;
  date: string; // YYYY-MM-DD
  phResult?: string;
  phStatus?: DistilledWaterStatus;
  phAnalyst?: string;
  chlorineResult?: string;
  chlorineStatus?: DistilledWaterStatus;
  chlorineAnalyst?: string;
  tpc22Result?: string;
  tpc22Status?: DistilledWaterStatus;
  tpc22ReadInfo?: string; // Ngày đọc / Người đọc
  tpc36Result?: string;
  tpc36Status?: DistilledWaterStatus;
  tpc36ReadInfo?: string; // Ngày đọc / Người đọc
  overallStatus: DistilledWaterStatus;
  notes: string;
  // Optional per-indicator notes for printed form footer row
  phNote?: string;
  chlorineNote?: string;
  tpc22Note?: string;
  tpc36Note?: string;
  createdAtIso: string;
}

export interface DistilledWaterConductivityRecord {
  id: string;
  date: string; // YYYY-MM-DD
  value: number;
  unit: 'µS/cm';
  status: DistilledWaterStatus;
  analyst: string;
  notes: string;
  createdAtIso: string;
}

export interface DistilledWaterStore {
  periodic: DistilledWaterPeriodicRecord[];
  conductivity: DistilledWaterConductivityRecord[];
}

export type ParsedLabValue =
  | { kind: 'empty' }
  | { kind: 'invalid' }
  | { kind: 'value'; operator: '=' | '<' | '<=' | '>' | '>='; num: number };

const NON_DETECT_REGEX = /^(kph|nd|n\.d\.|không\s*phát\s*hiện|khong\s*phat\s*hien|âm\s*tính|am\s*tinh)$/i;

function parseNumericToken(token: string): number {
  const normalized = token
    .trim()
    .replace(/\s+/g, '')
    .replace(',', '.')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3');

  if (!normalized) return NaN;

  // Support simple power notation like 10^2 or 10^3
  const powMatch = normalized.match(/^(\d+(?:\.\d+)?)\^(\d+)$/);
  if (powMatch) {
    const base = Number(powMatch[1]);
    const exp = Number(powMatch[2]);
    if (Number.isFinite(base) && Number.isFinite(exp)) {
      return Math.pow(base, exp);
    }
  }

  const num = Number(normalized);
  return Number.isFinite(num) ? num : NaN;
}

/**
 * Parses Vietnamese decimal numbers, simple inequalities (< 0,1, <= 25, ≥ 5),
 * power notation (10^2 / 10²), and non-detect markers (KPH / ND).
 */
export function parseLabValueVi(raw: string): ParsedLabValue {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'empty' };
  if (NON_DETECT_REGEX.test(trimmed)) {
    return { kind: 'value', operator: '=', num: 0 };
  }

  const match = trimmed.match(/^(<=|>=|≤|≥|<|>)?\s*(.+)$/);
  if (!match) return { kind: 'invalid' };

  const opRaw = match[1] || '=';
  const numToken = match[2];
  const num = parseNumericToken(numToken);
  if (!Number.isFinite(num)) return { kind: 'invalid' };

  let operator: '=' | '<' | '<=' | '>' | '>=' = '=';
  if (opRaw === '<') operator = '<';
  else if (opRaw === '<=' || opRaw === '≤') operator = '<=';
  else if (opRaw === '>') operator = '>';
  else if (opRaw === '>=' || opRaw === '≥') operator = '>=';

  return { kind: 'value', operator, num };
}

export function evaluatePh(raw: string): DistilledWaterStatus | null {
  const parsed = parseLabValueVi(raw);
  if (parsed.kind !== 'value') return null;
  if (parsed.operator !== '=') return null;
  if (parsed.num < 0 || parsed.num > 14) return null;
  return parsed.num >= DW_CRITERIA.ph.min && parsed.num <= DW_CRITERIA.ph.max
    ? 'pass'
    : 'fail';
}

export function evaluateChlorine(raw: string): DistilledWaterStatus | null {
  const parsed = parseLabValueVi(raw);
  if (parsed.kind !== 'value' || parsed.num < 0) return null;
  const limit = DW_CRITERIA.chlorine.maxExclusive;
  if (parsed.operator === '<' || parsed.operator === '<=') {
    // "< 0,1" or "≤ 0,09" passes; "< 0,5" cannot guarantee < 0,1
    return parsed.operator === '<'
      ? parsed.num <= limit
        ? 'pass'
        : 'fail'
      : parsed.num < limit
        ? 'pass'
        : 'fail';
  }
  if (parsed.operator === '>' || parsed.operator === '>=') {
    return 'fail';
  }
  return parsed.num < limit ? 'pass' : 'fail';
}

export function evaluateTpc(raw: string): DistilledWaterStatus | null {
  const parsed = parseLabValueVi(raw);
  if (parsed.kind !== 'value' || parsed.num < 0) return null;
  const limit = DW_CRITERIA.tpc22.maxExclusive; // 100 CFU/ml (< 10^2)
  if (parsed.operator === '<' || parsed.operator === '<=') {
    return parsed.operator === '<'
      ? parsed.num <= limit
        ? 'pass'
        : 'fail'
      : parsed.num < limit
        ? 'pass'
        : 'fail';
  }
  if (parsed.operator === '>' || parsed.operator === '>=') {
    return 'fail';
  }
  return parsed.num < limit ? 'pass' : 'fail';
}

export function evaluateConductivity(
  raw: string | number
): { value: number | null; status: DistilledWaterStatus | null } {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) return { value: null, status: null };
    return {
      value: raw,
      status: raw <= DW_CRITERIA.conductivity.maxInclusive ? 'pass' : 'fail',
    };
  }
  const parsed = parseLabValueVi(raw);
  if (parsed.kind !== 'value' || parsed.operator !== '=' || parsed.num < 0) {
    return { value: null, status: null };
  }
  return {
    value: parsed.num,
    status: parsed.num <= DW_CRITERIA.conductivity.maxInclusive ? 'pass' : 'fail',
  };
}

export function formatDateShortVi(dateIso: string): string {
  const parts = dateIso.trim().split('-');
  if (parts.length !== 3) return dateIso;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

export function formatDayOnly(dateIso: string): string {
  const parts = dateIso.trim().split('-');
  if (parts.length !== 3) return dateIso;
  return String(Number(parts[2]));
}

export function extractMonthKey(dateIso: string): string {
  const trimmed = dateIso.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed.slice(0, 7);
  if (/^\d{4}-\d{2}$/.test(trimmed)) return trimmed;
  return '';
}

export function formatMonthLabelVi(monthKey: string): string {
  const parts = monthKey.split('-');
  if (parts.length !== 2) return monthKey;
  return `Tháng ${parts[1]}/${parts[0]}`;
}

export function formatNumberVi(value: number, maxDecimals: number = 2): string {
  if (!Number.isFinite(value)) return '—';
  const rounded = Number(value.toFixed(maxDecimals));
  return String(rounded).replace('.', ',');
}

export function listAvailableDistilledWaterMonths(
  store: DistilledWaterStore,
  fallbackDateIso?: string
): string[] {
  const set = new Set<string>();
  for (const r of store.periodic) {
    const mk = extractMonthKey(r.date);
    if (mk) set.add(mk);
  }
  for (const r of store.conductivity) {
    const mk = extractMonthKey(r.date);
    if (mk) set.add(mk);
  }
  if (fallbackDateIso) {
    const mk = extractMonthKey(fallbackDateIso);
    if (mk) set.add(mk);
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

export interface BuildPeriodicInput {
  date: string;
  phResult: string;
  phAnalyst: string;
  chlorineResult: string;
  chlorineAnalyst: string;
  tpc22Result: string;
  tpc22ReadInfo: string;
  tpc36Result: string;
  tpc36ReadInfo: string;
  notes: string;
  phNote?: string;
  chlorineNote?: string;
  tpc22Note?: string;
  tpc36Note?: string;
  nowIso?: string;
}

export function buildPeriodicRecord(
  input: BuildPeriodicInput
): { ok: true; record: DistilledWaterPeriodicRecord } | { ok: false; error: string } {
  const date = input.date.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { ok: false, error: 'Vui lòng chọn ngày kiểm tra hợp lệ.' };
  }

  const phRaw = input.phResult.trim();
  const clRaw = input.chlorineResult.trim();
  const tpc22Raw = input.tpc22Result.trim();
  const tpc36Raw = input.tpc36Result.trim();

  if (!phRaw && !clRaw && !tpc22Raw && !tpc36Raw) {
    return {
      ok: false,
      error: 'Vui lòng nhập kết quả cho ít nhất 1 chỉ tiêu (pH, Chlorine, TPC 22°C hoặc TPC 36°C).',
    };
  }

  const statuses: DistilledWaterStatus[] = [];

  let phStatus: DistilledWaterStatus | undefined;
  if (phRaw) {
    const ev = evaluatePh(phRaw);
    if (!ev) {
      return { ok: false, error: 'Giá trị pH không hợp lệ (nhập số trong khoảng 0 – 14, VD: 6,5).' };
    }
    phStatus = ev;
    statuses.push(ev);
  }

  let chlorineStatus: DistilledWaterStatus | undefined;
  if (clRaw) {
    const ev = evaluateChlorine(clRaw);
    if (!ev) {
      return {
        ok: false,
        error: 'Giá trị Chlorine không hợp lệ (VD: 0,05 hoặc < 0,1 hoặc KPH).',
      };
    }
    chlorineStatus = ev;
    statuses.push(ev);
  }

  let tpc22Status: DistilledWaterStatus | undefined;
  if (tpc22Raw) {
    const ev = evaluateTpc(tpc22Raw);
    if (!ev) {
      return {
        ok: false,
        error: 'Giá trị TPC 22°C không hợp lệ (VD: 12, < 1, < 10 hoặc KPH).',
      };
    }
    tpc22Status = ev;
    statuses.push(ev);
  }

  let tpc36Status: DistilledWaterStatus | undefined;
  if (tpc36Raw) {
    const ev = evaluateTpc(tpc36Raw);
    if (!ev) {
      return {
        ok: false,
        error: 'Giá trị TPC 36°C không hợp lệ (VD: 8, < 1, < 10 hoặc KPH).',
      };
    }
    tpc36Status = ev;
    statuses.push(ev);
  }

  const overallStatus: DistilledWaterStatus = statuses.includes('fail') ? 'fail' : 'pass';
  const nowIso = input.nowIso || new Date().toISOString();
  const id = `dw-p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    ok: true,
    record: {
      id,
      date,
      ...(phRaw
        ? { phResult: phRaw, phStatus, phAnalyst: input.phAnalyst.trim() || undefined }
        : {}),
      ...(clRaw
        ? {
            chlorineResult: clRaw,
            chlorineStatus,
            chlorineAnalyst: input.chlorineAnalyst.trim() || undefined,
          }
        : {}),
      ...(tpc22Raw
        ? {
            tpc22Result: tpc22Raw,
            tpc22Status,
            tpc22ReadInfo: input.tpc22ReadInfo.trim() || undefined,
          }
        : {}),
      ...(tpc36Raw
        ? {
            tpc36Result: tpc36Raw,
            tpc36Status,
            tpc36ReadInfo: input.tpc36ReadInfo.trim() || undefined,
          }
        : {}),
      overallStatus,
      notes: input.notes.trim(),
      phNote: input.phNote?.trim() || undefined,
      chlorineNote: input.chlorineNote?.trim() || undefined,
      tpc22Note: input.tpc22Note?.trim() || undefined,
      tpc36Note: input.tpc36Note?.trim() || undefined,
      createdAtIso: nowIso,
    },
  };
}

export interface BuildConductivityInput {
  date: string;
  valueRaw: string;
  analyst: string;
  notes: string;
  nowIso?: string;
}

export function buildConductivityRecord(
  input: BuildConductivityInput
): { ok: true; record: DistilledWaterConductivityRecord } | { ok: false; error: string } {
  const date = input.date.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { ok: false, error: 'Vui lòng chọn ngày đo độ dẫn điện hợp lệ.' };
  }

  const ev = evaluateConductivity(input.valueRaw);
  if (ev.value === null || ev.status === null) {
    return {
      ok: false,
      error: 'Giá trị độ dẫn điện không hợp lệ (nhập số ≥ 0, VD: 12,5).',
    };
  }

  const analyst = input.analyst.trim();
  if (!analyst) {
    return { ok: false, error: 'Vui lòng nhập tên người thực hiện.' };
  }

  const nowIso = input.nowIso || new Date().toISOString();
  const id = `dw-c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    ok: true,
    record: {
      id,
      date,
      value: ev.value,
      unit: 'µS/cm',
      status: ev.status,
      analyst,
      notes: input.notes.trim(),
      createdAtIso: nowIso,
    },
  };
}

export interface MonthlyConductivitySlot {
  day: number; // 1..31
  record: DistilledWaterConductivityRecord | null;
}

/**
 * Builds a 31-day horizontal matrix for the BHVS 003/1 – LBH: 02 bottom table.
 * If multiple measurements exist on the same day, the newest entry wins.
 */
export function buildMonthlyConductivitySlots(
  records: DistilledWaterConductivityRecord[],
  monthKey: string,
  totalSlots: number = 31
): MonthlyConductivitySlot[] {
  const byDay = new Map<number, DistilledWaterConductivityRecord>();
  const monthRecords = records
    .filter((r) => extractMonthKey(r.date) === monthKey)
    .sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso));

  for (const r of monthRecords) {
    const dayNum = Number(r.date.split('-')[2]);
    if (Number.isInteger(dayNum) && dayNum >= 1 && dayNum <= totalSlots) {
      byDay.set(dayNum, r);
    }
  }

  return Array.from({ length: totalSlots }, (_, idx) => {
    const day = idx + 1;
    return { day, record: byDay.get(day) || null };
  });
}

export interface DistilledWaterFilterOptions {
  statusFilter: 'all' | DistilledWaterStatus;
  searchQuery: string;
}

export function filterPeriodicRecords(
  records: DistilledWaterPeriodicRecord[],
  opts: DistilledWaterFilterOptions
): DistilledWaterPeriodicRecord[] {
  const q = opts.searchQuery.trim().toLowerCase();
  return records.filter((r) => {
    if (opts.statusFilter !== 'all' && r.overallStatus !== opts.statusFilter) return false;
    if (q) {
      const hay = [
        r.date,
        formatDateShortVi(r.date),
        r.phAnalyst || '',
        r.chlorineAnalyst || '',
        r.tpc22ReadInfo || '',
        r.tpc36ReadInfo || '',
        r.notes || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function filterConductivityRecords(
  records: DistilledWaterConductivityRecord[],
  opts: DistilledWaterFilterOptions
): DistilledWaterConductivityRecord[] {
  const q = opts.searchQuery.trim().toLowerCase();
  return records.filter((r) => {
    if (opts.statusFilter !== 'all' && r.status !== opts.statusFilter) return false;
    if (q) {
      const hay = [r.date, formatDateShortVi(r.date), r.analyst, r.notes]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateDistilledWaterCsv(store: DistilledWaterStore): string {
  const lines: string[] = [];
  lines.push(escapeCsvCell(`${DISTILLED_WATER_TITLE} (${DISTILLED_WATER_FULL_REF})`));
  lines.push('');

  lines.push('--- BẢNG 1: CHỈ TIÊU ĐỊNH KỲ (pH, Chlorine, TPC) ---');
  lines.push(
    [
      'Ngày',
      'pH (5,0 - 7,5)',
      'Đánh giá pH',
      'Người thực hiện pH',
      'Chlorine (< 0,1 ppm)',
      'Đánh giá Chlorine',
      'Người thực hiện Chlorine',
      'TPC 22°C/68h (< 10² CFU/ml)',
      'Đánh giá TPC 22°C',
      'Ngày đọc / Người đọc TPC 22°C',
      'TPC 36°C/44h (< 10² CFU/ml)',
      'Đánh giá TPC 36°C',
      'Ngày đọc / Người đọc TPC 36°C',
      'Kết luận chung',
      'Ghi chú',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  for (const r of store.periodic) {
    lines.push(
      [
        formatDateShortVi(r.date),
        r.phResult || '',
        r.phStatus ? (r.phStatus === 'pass' ? 'Đạt' : 'Không đạt') : '',
        r.phAnalyst || '',
        r.chlorineResult || '',
        r.chlorineStatus ? (r.chlorineStatus === 'pass' ? 'Đạt' : 'Không đạt') : '',
        r.chlorineAnalyst || '',
        r.tpc22Result || '',
        r.tpc22Status ? (r.tpc22Status === 'pass' ? 'Đạt' : 'Không đạt') : '',
        r.tpc22ReadInfo || '',
        r.tpc36Result || '',
        r.tpc36Status ? (r.tpc36Status === 'pass' ? 'Đạt' : 'Không đạt') : '',
        r.tpc36ReadInfo || '',
        r.overallStatus === 'pass' ? 'Đạt' : 'Không đạt',
        r.notes || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  lines.push('');
  lines.push('--- BẢNG 2: ĐỘ DẪN ĐIỆN HÀNG NGÀY (≤ 25 µS/cm ở 25°C) ---');
  lines.push(
    ['Ngày', 'Độ dẫn điện (µS/cm)', 'Đánh giá', 'Người thực hiện', 'Ghi chú']
      .map(escapeCsvCell)
      .join(',')
  );

  for (const r of store.conductivity) {
    lines.push(
      [
        formatDateShortVi(r.date),
        formatNumberVi(r.value, 2),
        r.status === 'pass' ? 'Đạt' : 'Không đạt',
        r.analyst,
        r.notes,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return '\uFEFF' + lines.join('\r\n');
}

export function loadDistilledWaterStore(): DistilledWaterStore {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { periodic: [], conductivity: [] };
  }
  try {
    const raw = window.localStorage.getItem(DISTILLED_WATER_STORAGE_KEY);
    if (!raw) return { periodic: [], conductivity: [] };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { periodic: [], conductivity: [] };
    }
    return {
      periodic: Array.isArray(parsed.periodic) ? parsed.periodic : [],
      conductivity: Array.isArray(parsed.conductivity) ? parsed.conductivity : [],
    };
  } catch {
    return { periodic: [], conductivity: [] };
  }
}

export function saveDistilledWaterStore(store: DistilledWaterStore): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(DISTILLED_WATER_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
