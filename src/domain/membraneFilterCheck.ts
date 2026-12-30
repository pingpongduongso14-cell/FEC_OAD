export const MEMBRANE_FILTER_FORM_CODE = 'BHVS 019/1';
export const MEMBRANE_FILTER_REVISION = 'LBH:02';
export const MEMBRANE_FILTER_FULL_REF = 'BHVS 019/1 - LBH:02';
export const MEMBRANE_FILTER_TITLE = 'PHIẾU KIỂM TRA HIỆU NĂNG MÀNG LỌC';
export const MEMBRANE_FILTER_STORAGE_KEY = 'fec_membrane_filter_checks_v1';
export const PR_MIN_EXCLUSIVE = 0.7;
export const PR_MAX_EXCLUSIVE = 1.4;
export const PR_CRITERIA_TEXT = '0.7 < Pᵣ < 1.4';

export type MembraneFilterStatus = 'pass' | 'fail';
export type SterilityOption = 'yes' | 'no';

export interface MembraneFilterRowDraft {
  rowKey: string;
  testDate: string; // YYYY-MM-DD
  readDate: string; // YYYY-MM-DD
  noInput: string;
  nsInput: string;
  selectivity: string;
  specificity: string;
  notes: string;
}

export interface MembraneFilterRowRecord {
  testDate: string;
  readDate: string;
  no: number | null;
  ns: number | null;
  pr: number | null;
  prStatus: MembraneFilterStatus | null;
  selectivity: string;
  selectivityStatus: MembraneFilterStatus | null;
  specificity: string;
  specificityStatus: MembraneFilterStatus | null;
  notes: string;
}

export interface MembraneFilterRecord {
  id: string;
  filterLot: string;
  manufacturer: string;
  sterile: SterilityOption;
  targetStrain: string;
  targetLot: string;
  selectivityStrain: string;
  selectivityLot: string;
  specificityStrain: string;
  specificityLot: string;
  criteriaText: string;
  mediumName: string;
  rows: MembraneFilterRowRecord[];
  overallStatus: MembraneFilterStatus; // Đạt (Đ) / Không đạt (K)
  mediaProductivity: string;
  mediaSelectivity: string;
  mediaSpecificity: string;
  mediaNotes: string;
  prepDateProductivity: string;
  prepDateSelectivity: string;
  prepDateSpecificity: string;
  prepDateNotes: string;
  analyst: string;
  approvedDate?: string;
  createdAtIso: string;
}

let draftRowCounter = 0;

export function createEmptyMembraneRow(defaultDate: string = ''): MembraneFilterRowDraft {
  draftRowCounter += 1;
  return {
    rowKey: `mf-row-${draftRowCounter}-${Date.now()}`,
    testDate: defaultDate,
    readDate: '',
    noInput: '',
    nsInput: '',
    selectivity: '',
    specificity: '',
    notes: '',
  };
}

export function parseNumberVi(raw: string): number {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!cleaned) return NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

/**
 * ISO 11133 productivity ratio:
 *   Pᵣ = Nₛ / No
 * Returns null if No <= 0 or inputs are invalid/negative.
 */
export function computePrRatio(noVal: number, nsVal: number): number | null {
  if (!Number.isFinite(noVal) || !Number.isFinite(nsVal)) return null;
  if (noVal <= 0 || nsVal < 0) return null;
  const rounded = Number((nsVal / noVal).toFixed(2));
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Strict acceptance criteria from BHVS 019/1 - LBH:02:
 *   0.7 < Pᵣ < 1.4
 */
export function evaluatePrRatio(pr: number | null): MembraneFilterStatus | null {
  if (pr === null || !Number.isFinite(pr)) return null;
  return pr > PR_MIN_EXCLUSIVE && pr < PR_MAX_EXCLUSIVE ? 'pass' : 'fail';
}

export function evaluateRowProductivity(
  noRaw: string,
  nsRaw: string
): {
  no: number | null;
  ns: number | null;
  pr: number | null;
  prStatus: MembraneFilterStatus | null;
  invalidInput: boolean;
} {
  const noTrim = noRaw.trim();
  const nsTrim = nsRaw.trim();
  if (!noTrim && !nsTrim) {
    return { no: null, ns: null, pr: null, prStatus: null, invalidInput: false };
  }
  const noNum = noTrim ? parseNumberVi(noTrim) : NaN;
  const nsNum = nsTrim ? parseNumberVi(nsTrim) : NaN;

  if (noTrim && (!Number.isFinite(noNum) || noNum <= 0)) {
    return { no: null, ns: Number.isFinite(nsNum) ? nsNum : null, pr: null, prStatus: null, invalidInput: true };
  }
  if (nsTrim && (!Number.isFinite(nsNum) || nsNum < 0)) {
    return { no: Number.isFinite(noNum) ? noNum : null, ns: null, pr: null, prStatus: null, invalidInput: true };
  }
  if (!noTrim || !nsTrim) {
    return {
      no: Number.isFinite(noNum) ? noNum : null,
      ns: Number.isFinite(nsNum) ? nsNum : null,
      pr: null,
      prStatus: null,
      invalidInput: false,
    };
  }

  const pr = computePrRatio(noNum, nsNum);
  return {
    no: noNum,
    ns: nsNum,
    pr,
    prStatus: evaluatePrRatio(pr),
    invalidInput: false,
  };
}

/**
 * Interprets quick lab evaluation shorthand in Độ chọn lọc / Độ đặc hiệu.
 * Matches: "K", "KĐ", "Không đạt", "fail" -> 'fail'; "Đ", "Đạt", "pass" -> 'pass'.
 */
export function evaluateTextCriterion(raw: string): MembraneFilterStatus | null {
  const t = raw.trim().toLowerCase();
  if (!t) return null;
  if (t === 'k' || t === 'kđ' || t === 'kd' || t.includes('không đạt') || t.includes('khong dat')) {
    return 'fail';
  }
  if (t === 'đ' || t === 'd' || t.includes('đạt') || t.includes('dat')) {
    return 'pass';
  }
  return null;
}

export function evaluateOverallMembraneStatus(
  sterile: SterilityOption,
  rows: Array<{
    prStatus: MembraneFilterStatus | null;
    selectivityStatus: MembraneFilterStatus | null;
    specificityStatus: MembraneFilterStatus | null;
  }>
): MembraneFilterStatus {
  if (sterile === 'no') return 'fail';
  for (const r of rows) {
    if (
      r.prStatus === 'fail' ||
      r.selectivityStatus === 'fail' ||
      r.specificityStatus === 'fail'
    ) {
      return 'fail';
    }
  }
  return 'pass';
}

export function formatPrVi(pr: number | null): string {
  if (pr === null || !Number.isFinite(pr)) return '—';
  return pr.toFixed(2).replace('.', ',');
}

export function formatDateShortVi(dateIso: string): string {
  const parts = dateIso.trim().split('-');
  if (parts.length !== 3) return dateIso;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

export function formatStatusLabelVi(status: MembraneFilterStatus): string {
  return status === 'pass' ? 'Đạt (Đ)' : 'Không đạt (K)';
}

export function formatStatusCodeVi(status: MembraneFilterStatus): string {
  return status === 'pass' ? 'Đ' : 'K';
}

export interface BuildMembraneFilterInput {
  filterLot: string;
  manufacturer: string;
  sterile: SterilityOption;
  targetStrain: string;
  targetLot: string;
  selectivityStrain: string;
  selectivityLot: string;
  specificityStrain: string;
  specificityLot: string;
  criteriaText: string;
  mediumName: string;
  rows: MembraneFilterRowDraft[];
  mediaProductivity: string;
  mediaSelectivity: string;
  mediaSpecificity: string;
  mediaNotes: string;
  prepDateProductivity: string;
  prepDateSelectivity: string;
  prepDateSpecificity: string;
  prepDateNotes: string;
  analyst: string;
  approvedDate?: string;
  nowIso?: string;
}

export function buildMembraneFilterRecord(
  input: BuildMembraneFilterInput
): { ok: true; record: MembraneFilterRecord } | { ok: false; error: string } {
  const filterLot = input.filterLot.trim();
  if (!filterLot) {
    return { ok: false, error: 'Vui lòng nhập Lô màng lọc.' };
  }

  const analyst = input.analyst.trim();
  if (!analyst) {
    return { ok: false, error: 'Vui lòng nhập tên Người thực hiện.' };
  }

  const filledRows: MembraneFilterRowRecord[] = [];
  for (let i = 0; i < input.rows.length; i++) {
    const r = input.rows[i];
    const hasData =
      r.noInput.trim() ||
      r.nsInput.trim() ||
      r.selectivity.trim() ||
      r.specificity.trim() ||
      r.readDate.trim() ||
      r.notes.trim();
    if (!hasData) continue;

    if (!r.testDate.trim()) {
      return { ok: false, error: `Vui lòng chọn Ngày kiểm tra cho dòng ${i + 1}.` };
    }

    const ev = evaluateRowProductivity(r.noInput, r.nsInput);
    if (ev.invalidInput) {
      return {
        ok: false,
        error: `Giá trị No / Nₛ không hợp lệ ở dòng ${i + 1} (No phải > 0 và Nₛ phải ≥ 0).`,
      };
    }

    filledRows.push({
      testDate: r.testDate.trim(),
      readDate: r.readDate.trim(),
      no: ev.no,
      ns: ev.ns,
      pr: ev.pr,
      prStatus: ev.prStatus,
      selectivity: r.selectivity.trim(),
      selectivityStatus: evaluateTextCriterion(r.selectivity),
      specificity: r.specificity.trim(),
      specificityStatus: evaluateTextCriterion(r.specificity),
      notes: r.notes.trim(),
    });
  }

  if (filledRows.length === 0) {
    return {
      ok: false,
      error: 'Vui lòng nhập ít nhất 1 dòng kết quả kiểm tra (No / Nₛ, Độ chọn lọc hoặc Độ đặc hiệu).',
    };
  }

  const overallStatus = evaluateOverallMembraneStatus(input.sterile, filledRows);
  const nowIso = input.nowIso || new Date().toISOString();
  const id = `mf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    ok: true,
    record: {
      id,
      filterLot,
      manufacturer: input.manufacturer.trim(),
      sterile: input.sterile,
      targetStrain: input.targetStrain.trim(),
      targetLot: input.targetLot.trim(),
      selectivityStrain: input.selectivityStrain.trim(),
      selectivityLot: input.selectivityLot.trim(),
      specificityStrain: input.specificityStrain.trim(),
      specificityLot: input.specificityLot.trim(),
      criteriaText: input.criteriaText.trim(),
      mediumName: input.mediumName.trim(),
      rows: filledRows,
      overallStatus,
      mediaProductivity: input.mediaProductivity.trim(),
      mediaSelectivity: input.mediaSelectivity.trim(),
      mediaSpecificity: input.mediaSpecificity.trim(),
      mediaNotes: input.mediaNotes.trim(),
      prepDateProductivity: input.prepDateProductivity.trim(),
      prepDateSelectivity: input.prepDateSelectivity.trim(),
      prepDateSpecificity: input.prepDateSpecificity.trim(),
      prepDateNotes: input.prepDateNotes.trim(),
      analyst,
      approvedDate: input.approvedDate?.trim() || undefined,
      createdAtIso: nowIso,
    },
  };
}

export interface MembraneFilterQuery {
  statusFilter: 'all' | MembraneFilterStatus;
  searchQuery: string;
}

export function filterMembraneFilterRecords(
  records: MembraneFilterRecord[],
  query: MembraneFilterQuery
): MembraneFilterRecord[] {
  const q = query.searchQuery.trim().toLowerCase();
  return records.filter((rec) => {
    if (query.statusFilter !== 'all' && rec.overallStatus !== query.statusFilter) return false;
    if (q) {
      const hay = [
        rec.filterLot,
        rec.manufacturer,
        rec.targetStrain,
        rec.mediumName,
        rec.analyst,
        ...rec.rows.map((r) => `${r.testDate} ${formatDateShortVi(r.testDate)} ${r.notes}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateMembraneFilterCsv(records: MembraneFilterRecord[]): string {
  const header = [
    'Lô màng lọc',
    'Hãng sản xuất',
    'Vô trùng',
    'Tên môi trường',
    'Ngày kiểm tra',
    'Ngày đọc KQ',
    'No',
    'Ns',
    'Pr (Ns/No)',
    'Đánh giá Pr (0.7 < Pr < 1.4)',
    'Độ chọn lọc',
    'Độ đặc hiệu',
    'Đánh giá chung',
    'Người thực hiện',
    'Ghi chú',
  ];
  const lines = [header.map(escapeCsvCell).join(',')];

  for (const rec of records) {
    for (const row of rec.rows) {
      lines.push(
        [
          rec.filterLot,
          rec.manufacturer,
          rec.sterile === 'yes' ? 'Có' : 'Không',
          rec.mediumName,
          formatDateShortVi(row.testDate),
          row.readDate ? formatDateShortVi(row.readDate) : '',
          row.no ?? '',
          row.ns ?? '',
          row.pr !== null ? formatPrVi(row.pr) : '',
          row.prStatus ? formatStatusLabelVi(row.prStatus) : '',
          row.selectivity,
          row.specificity,
          formatStatusLabelVi(rec.overallStatus),
          rec.analyst,
          row.notes,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }
  return '\uFEFF' + lines.join('\r\n');
}

export function loadMembraneFilterRecords(): MembraneFilterRecord[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(MEMBRANE_FILTER_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMembraneFilterRecords(records: MembraneFilterRecord[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(MEMBRANE_FILTER_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
