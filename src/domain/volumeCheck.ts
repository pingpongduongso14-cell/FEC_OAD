export const VOLUME_CHECK_FORM_CODE = 'BHVS 012/1';
export const VOLUME_CHECK_REVISION = 'LBH: 00';
export const VOLUME_CHECK_FULL_REF = 'BHVS 012/1 – LBH: 00';
export const VOLUME_CHECK_TOLERANCE_PCT = 2;
export const VOLUME_CHECK_TITLE =
  'PHIẾU KIỂM TRA THỂ TÍCH TRƯỚC VÀ SAU KHI HẤP VÔ TRÙNG ĐỐI VỚI DUNG DỊCH PHA LOÃNG ĐỊNH LƯỢNG';
export const VOLUME_CHECK_STORAGE_KEY = 'fec_volume_checks_v1';
export const VOLUME_CHECK_LAB_OPTIONS = ['VSCĐ', 'SHPT'] as const;
export type VolumeCheckLab = (typeof VOLUME_CHECK_LAB_OPTIONS)[number];

export const COMMON_DILUENT_SUGGESTIONS: string[] = [
  'Nước muối sinh lý 0,85% (NaCl)',
  'Peptone Water 0,1% (BPW)',
  'Dung dịch đệm Phosphate (PBS)',
  'Maximum Recovery Diluent (MRD)',
  'Dung dịch Ringer ¼ nồng độ',
  'Nước cất vô trùng',
];

export type VolumeCheckStatus = 'pass' | 'fail';
export type VolumeCheckUnit = 'g' | 'ml';

export interface VolumeCheckRecord {
  id: string;
  lab?: string;
  mediumName: string;
  date: string; // YYYY-MM-DD
  totalTubes: number;
  testedCount: number;
  tubeIndex: string;
  unit: VolumeCheckUnit;
  beforeValue: number;
  afterValue: number;
  deviationPct: number;
  status: VolumeCheckStatus;
  inspector: string;
  notes: string;
  createdAtIso: string;
}

export interface VolumeCheckDraftRow {
  rowKey: string;
  tubeIndex: string;
  beforeInput: string;
  afterInput: string;
  notes: string;
}

export function parseDecimalVi(raw: string): number {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!cleaned) return NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

/**
 * Exact formula from BHVS 012/1 – LBH: 00:
 *   Độ sai lệch (%) = 100% - (Lượng cân sau khi hấp / Lượng cân ban đầu) × 100%
 *
 * Sign convention:
 * - Positive (+): evaporated / lost weight after autoclaving
 * - Negative (-): gained weight / condensation after autoclaving
 */
export function computeVolumeDeviationPct(
  beforeValue: number,
  afterValue: number
): number | null {
  if (!Number.isFinite(beforeValue) || !Number.isFinite(afterValue)) return null;
  if (beforeValue <= 0 || afterValue < 0) return null;
  const raw = 100 - (afterValue / beforeValue) * 100;
  const rounded = Number(raw.toFixed(2));
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function evaluateVolumeDeviation(
  beforeRaw: number | string,
  afterRaw: number | string,
  tolerancePct: number = VOLUME_CHECK_TOLERANCE_PCT
): { deviationPct: number | null; status: VolumeCheckStatus | null } {
  const before = typeof beforeRaw === 'number' ? beforeRaw : parseDecimalVi(beforeRaw);
  const after = typeof afterRaw === 'number' ? afterRaw : parseDecimalVi(afterRaw);
  const deviationPct = computeVolumeDeviationPct(before, after);
  if (deviationPct === null) {
    return { deviationPct: null, status: null };
  }
  // Tolerance check: ± 2% inclusive
  const status: VolumeCheckStatus =
    Math.abs(deviationPct) <= tolerancePct + 1e-9 ? 'pass' : 'fail';
  return { deviationPct, status };
}

export function formatDeviationPctVi(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const absFormatted = Math.abs(value).toFixed(2).replace('.', ',');
  if (value > 0) return `+${absFormatted}%`;
  if (value < 0) return `-${absFormatted}%`;
  return '0,00%';
}

export function formatMeasurementVi(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return Number.isInteger(value)
    ? String(value)
    : value.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
}

export function createEmptyDraftRow(tubeNumber: number): VolumeCheckDraftRow {
  return {
    rowKey: `row-${Date.now()}-${tubeNumber}-${Math.random().toString(36).slice(2, 6)}`,
    tubeIndex: String(tubeNumber),
    beforeInput: '',
    afterInput: '',
    notes: '',
  };
}

export function buildVolumeCheckRecordsFromBatch(input: {
  lab?: string;
  mediumName: string;
  date: string;
  totalTubesRaw: string;
  testedCountRaw: string;
  unit: VolumeCheckUnit;
  inspector: string;
  rows: VolumeCheckDraftRow[];
  nowIso?: string;
}): { ok: true; records: VolumeCheckRecord[] } | { ok: false; error: string } {
  const lab = input.lab?.trim() || '';
  const mediumName = input.mediumName.trim();
  if (!mediumName) {
    return { ok: false, error: 'Vui lòng nhập Tên môi trường/dung dịch pha loãng.' };
  }
  const date = input.date.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { ok: false, error: 'Vui lòng chọn ngày kiểm tra hợp lệ.' };
  }
  const totalTubes = Number(input.totalTubesRaw.trim());
  if (!Number.isInteger(totalTubes) || totalTubes <= 0) {
    return {
      ok: false,
      error: 'Tổng số ống nghiệm của đợt hấp phải là số nguyên dương.',
    };
  }
  const testedCount = Number(input.testedCountRaw.trim());
  if (!Number.isInteger(testedCount) || testedCount <= 0) {
    return {
      ok: false,
      error: 'Số lượng ống nghiệm kiểm tra phải là số nguyên dương.',
    };
  }
  if (testedCount > totalTubes) {
    return {
      ok: false,
      error: 'Số lượng ống nghiệm kiểm tra không được lớn hơn tổng số ống của đợt hấp.',
    };
  }
  const inspector = input.inspector.trim();
  if (!inspector) {
    return { ok: false, error: 'Vui lòng nhập tên Người kiểm tra.' };
  }

  const filledRows = input.rows.filter(
    (r) => r.beforeInput.trim() !== '' || r.afterInput.trim() !== '' || r.notes.trim() !== ''
  );
  if (filledRows.length === 0) {
    return {
      ok: false,
      error: 'Vui lòng nhập khối lượng/thể tích trước và sau khi hấp cho ít nhất 1 ống kiểm tra.',
    };
  }

  const nowIso = input.nowIso || new Date().toISOString();
  const dateCompact = date.replace(/-/g, '');
  const records: VolumeCheckRecord[] = [];

  for (let i = 0; i < filledRows.length; i++) {
    const row = filledRows[i];
    const tubeLabel = row.tubeIndex.trim() || String(i + 1);
    const beforeValue = parseDecimalVi(row.beforeInput);
    const afterValue = parseDecimalVi(row.afterInput);
    if (!Number.isFinite(beforeValue) || beforeValue <= 0) {
      return {
        ok: false,
        error: `Ống STT ${tubeLabel}: khối lượng/thể tích trước khi hấp phải lớn hơn 0.`,
      };
    }
    if (!Number.isFinite(afterValue) || afterValue < 0) {
      return {
        ok: false,
        error: `Ống STT ${tubeLabel}: khối lượng/thể tích sau khi hấp không hợp lệ.`,
      };
    }
    const { deviationPct, status } = evaluateVolumeDeviation(beforeValue, afterValue);
    if (deviationPct === null || status === null) {
      return {
        ok: false,
        error: `Ống STT ${tubeLabel}: không thể tính độ sai lệch (%).`,
      };
    }
    records.push({
      id: `VC-${dateCompact}-${Date.now().toString(36)}-${i + 1}`,
      ...(lab ? { lab } : {}),
      mediumName,
      date,
      totalTubes,
      testedCount,
      tubeIndex: tubeLabel,
      unit: input.unit,
      beforeValue,
      afterValue,
      deviationPct,
      status,
      inspector,
      notes: row.notes.trim(),
      createdAtIso: nowIso,
    });
  }

  return { ok: true, records };
}

export function filterVolumeCheckRecords(
  records: VolumeCheckRecord[],
  filters: {
    labFilter?: string;
    mediumFilter: string;
    statusFilter: 'all' | VolumeCheckStatus;
    searchQuery: string;
  }
): VolumeCheckRecord[] {
  const q = filters.searchQuery.trim().toLowerCase();
  return records
    .filter((rec) => {
      if (filters.labFilter && filters.labFilter !== 'all' && (rec.lab || '') !== filters.labFilter) {
        return false;
      }
      if (filters.mediumFilter !== 'all' && rec.mediumName !== filters.mediumFilter) {
        return false;
      }
      if (filters.statusFilter !== 'all' && rec.status !== filters.statusFilter) {
        return false;
      }
      if (
        q &&
        !(rec.lab || '').toLowerCase().includes(q) &&
        !rec.mediumName.toLowerCase().includes(q) &&
        !rec.inspector.toLowerCase().includes(q) &&
        !rec.notes.toLowerCase().includes(q) &&
        !rec.date.includes(q) &&
        !rec.tubeIndex.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAtIso.localeCompare(a.createdAtIso);
    });
}

function isValidRecordShape(item: unknown): item is VolumeCheckRecord {
  if (!item || typeof item !== 'object') return false;
  const r = item as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    (r.lab === undefined || typeof r.lab === 'string') &&
    typeof r.mediumName === 'string' &&
    typeof r.date === 'string' &&
    typeof r.totalTubes === 'number' &&
    typeof r.testedCount === 'number' &&
    typeof r.tubeIndex === 'string' &&
    (r.unit === 'g' || r.unit === 'ml') &&
    typeof r.beforeValue === 'number' &&
    typeof r.afterValue === 'number' &&
    typeof r.deviationPct === 'number' &&
    (r.status === 'pass' || r.status === 'fail') &&
    typeof r.inspector === 'string' &&
    typeof r.notes === 'string' &&
    typeof r.createdAtIso === 'string'
  );
}

export function loadVolumeCheckRecords(): VolumeCheckRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(VOLUME_CHECK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidRecordShape);
  } catch {
    return [];
  }
}

export function saveVolumeCheckRecords(records: VolumeCheckRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOLUME_CHECK_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function formatDateShortVi(dateIso: string): string {
  const m = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return dateIso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function escapeCsvCell(val: string | number): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateVolumeChecksCsv(records: VolumeCheckRecord[]): string {
  const header = [
    'Biểu mẫu',
    'Labo',
    'Tên môi trường/dung dịch pha loãng',
    'Ngày',
    'Tổng số ống nghiệm của đợt hấp',
    'Số lượng ống nghiệm kiểm tra',
    'STT ống kiểm tra',
    'Đơn vị',
    'Khối lượng (g)/thể tích (ml) trước khi hấp',
    'Khối lượng (g)/thể tích (ml) sau khi hấp',
    'Độ sai lệch (%)',
    'Đánh giá Đạt',
    'Đánh giá Không đạt',
    'Người kiểm tra',
    'Ghi chú',
  ];
  const rows = records.map((r) => [
    VOLUME_CHECK_FULL_REF,
    r.lab || '',
    r.mediumName,
    formatDateShortVi(r.date),
    r.totalTubes,
    r.testedCount,
    r.tubeIndex,
    r.unit,
    formatMeasurementVi(r.beforeValue),
    formatMeasurementVi(r.afterValue),
    formatDeviationPctVi(r.deviationPct),
    r.status === 'pass' ? 'X' : '',
    r.status === 'fail' ? 'X' : '',
    r.inspector,
    r.notes,
  ]);
  return (
    '\uFEFF' +
    [header, ...rows]
      .map((line) => line.map(escapeCsvCell).join(','))
      .join('\r\n')
  );
}
