export const ANAEROBIC_FORM_CODE = 'BMVS 021/18';
export const ANAEROBIC_REVISION = 'LBH: 00';
export const ANAEROBIC_FULL_REF = 'BMVS 021/18 - LBH: 00';
export const ANAEROBIC_TITLE = 'PHIẾU THEO DÕI ĐIỀU KIỆN Ủ KỴ KHÍ';
export const ANAEROBIC_STORAGE_KEY = 'fec_anaerobic_checks_v1';

export const DEFAULT_NEG_CONTROL_STRAIN = 'Pseudomonas aeruginosa ATCC 9027';
export const DEFAULT_POS_CONTROL_STRAIN = 'Clostridium sporogenes ATCC 19404';

export type AnaerobicStatus = 'pass' | 'fail';
export type ChemicalObs = 'yes' | 'no' | '';
export type BioGrowthObs = 'growth' | 'no_growth' | '';

export interface AnaerobicRowDraft {
  rowKey: string;
  testDateTime: string; // YYYY-MM-DD or YYYY-MM-DDTHH:mm
  chemicalObs: ChemicalObs;
  negControlObs: BioGrowthObs; // Pseudomonas aeruginosa ATCC 9027 (expected: no_growth)
  posControlObs: BioGrowthObs; // Clostridium sporogenes ATCC 19404 (expected: growth)
  analyst: string;
}

export interface AnaerobicRowRecord {
  testDateTime: string;
  chemicalObs: Exclude<ChemicalObs, ''>;
  chemicalStatus: AnaerobicStatus;
  negControlObs: BioGrowthObs;
  posControlObs: BioGrowthObs;
  biologicalStatus: AnaerobicStatus | null;
  conclusion: AnaerobicStatus;
  analyst: string;
}

export interface AnaerobicCheckRecord {
  id: string;
  labo: string;
  gasPackName: string;
  gasPackManufacturer: string;
  gasPackLot: string;
  gasPackExpiry: string;
  chemIndicatorName: string;
  chemIndicatorManufacturer: string;
  chemIndicatorLot: string;
  chemIndicatorExpiry: string;
  negStrainLot: string;
  posStrainLot: string;
  mediaName: string;
  mediaManufacturer: string;
  mediaLot: string;
  mediaPrepLot: string;
  useJar: boolean;
  jarCode: string;
  useIncubator: boolean;
  incubatorCode: string;
  rows: AnaerobicRowRecord[];
  overallStatus: AnaerobicStatus;
  createdAtIso: string;
}

let rowCounter = 0;

export function createEmptyAnaerobicRow(
  defaultDate: string = '',
  defaultAnalyst: string = ''
): AnaerobicRowDraft {
  rowCounter += 1;
  return {
    rowKey: `ana-row-${rowCounter}-${Date.now()}`,
    testDateTime: defaultDate,
    chemicalObs: '',
    negControlObs: '',
    posControlObs: '',
    analyst: defaultAnalyst,
  };
}

/**
 * Chemical indicator criterion (BMVS 021/18 - LBH: 00):
 *   Chuyển màu (từ xanh nhạt sang không màu): Có -> Đạt, Không -> Không đạt
 */
export function evaluateChemicalIndicator(obs: ChemicalObs): AnaerobicStatus | null {
  if (obs === 'yes') return 'pass';
  if (obs === 'no') return 'fail';
  return null;
}

/**
 * Biological indicator criterion (BMVS 021/18 - LBH: 00):
 *   Chứng âm (Pseudomonas aeruginosa ATCC 9027 / TSA): expected "Không phát triển"
 *   Chứng dương (Clostridium sporogenes ATCC 19404 / TSA): expected "Phát triển"
 */
export function evaluateBiologicalIndicator(
  negObs: BioGrowthObs,
  posObs: BioGrowthObs
): AnaerobicStatus | null {
  if (!negObs && !posObs) return null;
  if (negObs === 'growth' || posObs === 'no_growth') return 'fail';
  if (negObs === 'no_growth' && posObs === 'growth') return 'pass';
  return null;
}

export function evaluateAnaerobicConclusion(
  chemicalStatus: AnaerobicStatus | null,
  biologicalStatus: AnaerobicStatus | null
): AnaerobicStatus | null {
  if (chemicalStatus === 'fail' || biologicalStatus === 'fail') return 'fail';
  if (chemicalStatus === 'pass' && biologicalStatus === 'pass') return 'pass';
  return null;
}

export function formatDateOrDateTimeVi(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.includes('T')) {
    const [dPart, tPart] = trimmed.split('T');
    const dp = dPart.split('-');
    if (dp.length === 3) {
      return `${dp[2]}/${dp[1]}/${dp[0]} ${tPart.slice(0, 5)}`;
    }
    return trimmed;
  }
  const dp = trimmed.split('-');
  if (dp.length === 3) return `${dp[2]}/${dp[1]}/${dp[0]}`;
  return trimmed;
}

export function formatBioObsShortVi(obs: BioGrowthObs): string {
  if (obs === 'growth') return 'Phát triển';
  if (obs === 'no_growth') return 'Không PT';
  return '—';
}

export function formatChemicalObsVi(obs: ChemicalObs): string {
  if (obs === 'yes') return 'Có';
  if (obs === 'no') return 'Không';
  return '—';
}

export function formatAnaerobicStatusVi(status: AnaerobicStatus): string {
  return status === 'pass' ? 'Đạt' : 'Không đạt';
}

export interface BuildAnaerobicInput {
  labo: string;
  gasPackName: string;
  gasPackManufacturer: string;
  gasPackLot: string;
  gasPackExpiry: string;
  chemIndicatorName: string;
  chemIndicatorManufacturer: string;
  chemIndicatorLot: string;
  chemIndicatorExpiry: string;
  negStrainLot: string;
  posStrainLot: string;
  mediaName: string;
  mediaManufacturer: string;
  mediaLot: string;
  mediaPrepLot: string;
  useJar: boolean;
  jarCode: string;
  useIncubator: boolean;
  incubatorCode: string;
  rows: AnaerobicRowDraft[];
  nowIso?: string;
}

export function buildAnaerobicCheckRecord(
  input: BuildAnaerobicInput
): { ok: true; record: AnaerobicCheckRecord } | { ok: false; error: string } {
  const filledRows: AnaerobicRowRecord[] = [];

  for (let i = 0; i < input.rows.length; i++) {
    const r = input.rows[i];
    const hasAny =
      Boolean(r.chemicalObs) || Boolean(r.negControlObs) || Boolean(r.posControlObs);
    if (!hasAny) continue;

    if (!r.testDateTime.trim()) {
      return { ok: false, error: `Vui lòng chọn Thời gian thử nghiệm cho dòng ${i + 1}.` };
    }
    if (!r.chemicalObs) {
      return { ok: false, error: `Vui lòng chọn quan sát Chỉ thị hóa học (Có / Không) cho dòng ${i + 1}.` };
    }
    if (!r.negControlObs || !r.posControlObs) {
      return {
        ok: false,
        error: `Vui lòng chọn đầy đủ quan sát Chứng âm và Chứng dương ở dòng ${i + 1}.`,
      };
    }
    const analyst = r.analyst.trim();
    if (!analyst) {
      return { ok: false, error: `Vui lòng nhập Người thực hiện cho dòng ${i + 1}.` };
    }

    const chemicalStatus = evaluateChemicalIndicator(r.chemicalObs)!;
    const biologicalStatus = evaluateBiologicalIndicator(r.negControlObs, r.posControlObs)!;
    const conclusion = evaluateAnaerobicConclusion(chemicalStatus, biologicalStatus)!;

    filledRows.push({
      testDateTime: r.testDateTime.trim(),
      chemicalObs: r.chemicalObs,
      chemicalStatus,
      negControlObs: r.negControlObs,
      posControlObs: r.posControlObs,
      biologicalStatus,
      conclusion,
      analyst,
    });
  }

  if (filledRows.length === 0) {
    return {
      ok: false,
      error: 'Vui lòng nhập đầy đủ ít nhất 1 dòng theo dõi (chỉ thị hóa học, chứng âm, chứng dương và người thực hiện).',
    };
  }

  const overallStatus: AnaerobicStatus = filledRows.some((r) => r.conclusion === 'fail')
    ? 'fail'
    : 'pass';

  const nowIso = input.nowIso || new Date().toISOString();
  const id = `ana-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    ok: true,
    record: {
      id,
      labo: input.labo.trim(),
      gasPackName: input.gasPackName.trim(),
      gasPackManufacturer: input.gasPackManufacturer.trim(),
      gasPackLot: input.gasPackLot.trim(),
      gasPackExpiry: input.gasPackExpiry.trim(),
      chemIndicatorName: input.chemIndicatorName.trim(),
      chemIndicatorManufacturer: input.chemIndicatorManufacturer.trim(),
      chemIndicatorLot: input.chemIndicatorLot.trim(),
      chemIndicatorExpiry: input.chemIndicatorExpiry.trim(),
      negStrainLot: input.negStrainLot.trim(),
      posStrainLot: input.posStrainLot.trim(),
      mediaName: input.mediaName.trim(),
      mediaManufacturer: input.mediaManufacturer.trim(),
      mediaLot: input.mediaLot.trim(),
      mediaPrepLot: input.mediaPrepLot.trim(),
      useJar: input.useJar,
      jarCode: input.jarCode.trim(),
      useIncubator: input.useIncubator,
      incubatorCode: input.incubatorCode.trim(),
      rows: filledRows,
      overallStatus,
      createdAtIso: nowIso,
    },
  };
}

export interface AnaerobicFilterOptions {
  statusFilter: 'all' | AnaerobicStatus;
  searchQuery: string;
}

export function filterAnaerobicRecords(
  records: AnaerobicCheckRecord[],
  opts: AnaerobicFilterOptions
): AnaerobicCheckRecord[] {
  const q = opts.searchQuery.trim().toLowerCase();
  return records.filter((rec) => {
    if (opts.statusFilter !== 'all' && rec.overallStatus !== opts.statusFilter) return false;
    if (q) {
      const hay = [
        rec.labo,
        rec.gasPackName,
        rec.gasPackLot,
        rec.chemIndicatorLot,
        rec.jarCode,
        rec.incubatorCode,
        rec.mediaName,
        ...rec.rows.map((r) => `${r.analyst} ${formatDateOrDateTimeVi(r.testDateTime)}`),
      ]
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

export function generateAnaerobicCsv(records: AnaerobicCheckRecord[]): string {
  const header = [
    'Labo',
    'Túi tạo kỵ khí',
    'Lot túi kỵ khí',
    'Chỉ thị hóa học',
    'Lot chỉ thị HH',
    'Thiết bị (Bình/Tủ ủ)',
    'Thời gian thử nghiệm',
    'CTHH - Chuyển màu',
    'CTHH - Đánh giá',
    'CTSH - Chứng âm (P. aeruginosa ATCC 9027)',
    'CTSH - Chứng dương (C. sporogenes ATCC 19404)',
    'CTSH - Đánh giá',
    'Kết luận',
    'Người thực hiện',
  ];
  const lines = [header.map(escapeCsvCell).join(',')];

  for (const rec of records) {
    const equip = [
      rec.useJar ? `Bình ủ: ${rec.jarCode || '—'}` : '',
      rec.useIncubator ? `Tủ ủ: ${rec.incubatorCode || '—'}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    for (const row of rec.rows) {
      lines.push(
        [
          rec.labo,
          rec.gasPackName,
          rec.gasPackLot,
          rec.chemIndicatorName,
          rec.chemIndicatorLot,
          equip,
          formatDateOrDateTimeVi(row.testDateTime),
          formatChemicalObsVi(row.chemicalObs),
          formatAnaerobicStatusVi(row.chemicalStatus),
          formatBioObsShortVi(row.negControlObs),
          formatBioObsShortVi(row.posControlObs),
          row.biologicalStatus ? formatAnaerobicStatusVi(row.biologicalStatus) : '',
          formatAnaerobicStatusVi(row.conclusion),
          row.analyst,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }

  return '\uFEFF' + lines.join('\r\n');
}

export function loadAnaerobicRecords(): AnaerobicCheckRecord[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(ANAEROBIC_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAnaerobicRecords(records: AnaerobicCheckRecord[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(ANAEROBIC_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
