import { parseSurfaceLocationEntry } from './catalogData';
import { CATEGORY_LABELS, LAB_TYPE_LABELS } from './isoRules';
import { UvPointEvaluation } from './monitoringSync';
import {
  CapaTicket,
  ComplianceStatus,
  LabAreaConfig,
  MonitoringCategory,
  MonitoringLog,
} from './types';

export interface RecordPrintMetaField {
  label: string;
  value: string;
  mono?: boolean;
}

export interface RecordPrintDetailRow {
  stt: number;
  label: string;
  value: string;
  unit?: string;
  limitNote?: string;
  status?: ComplianceStatus | 'info';
}

export interface RecordPrintUvRow {
  code: string;
  description: string;
  hours: string;
  a1: string;
  a2: string;
  meanA: string;
  b1: string;
  b2: string;
  meanB: string;
  reductionPct: string;
  status: 'empty' | 'pass' | 'fail';
  inoculumWarning: boolean;
  violations: string[];
}

export interface RecordPrintModel {
  recordId: string;
  isDraft: boolean;
  category: MonitoringCategory;
  categoryLabel: string;
  documentTitle: string;
  sopReference: string;
  formCode: string;
  formRevision: string;
  labTypeLabel: string;
  areaName: string;
  areaCode: string;
  recordedAtDisplay: string;
  recordedDateDisplay: string;
  printedDateDisplay: string;
  status: ComplianceStatus;
  summaryText: string;
  thresholdText: string;
  violationDetails: string;
  notes: string;
  recordedBy: string;
  approver: string;
  metaFields: RecordPrintMetaField[];
  detailRows: RecordPrintDetailRow[];
  uvControlRows: RecordPrintUvRow[];
  uvBscRows: RecordPrintUvRow[];
  uvLimitsText: string;
  capaSummary: {
    id: string;
    deviationSummary: string;
    action: string;
    retestResult: string;
    statusLabel: string;
  } | null;
}

const DOC_META_BY_CATEGORY: Record<
  MonitoringCategory,
  { title: string; sopRef: string; defaultForm: string; revision: string }
> = {
  temp_rh: {
    title: 'PHIẾU GHI NHẬN NHIỆT ĐỘ & ĐỘ ẨM PHÒNG THỬ NGHIỆM',
    sopRef: 'QTCL 05 · HDVS 001 - LBH: 08',
    defaultForm: 'BMCL 05/23',
    revision: 'LBH: 02',
  },
  surface_micro: {
    title: 'PHIẾU KIỂM SOÁT VI SINH BỀ MẶT',
    sopRef: 'HDVS 001 - LBH: 08 (Mục 4.2)',
    defaultForm: 'BHVS 001/1',
    revision: 'LBH: 08',
  },
  air_micro: {
    title: 'PHIẾU KIỂM SOÁT VI SINH KHÔNG KHÍ',
    sopRef: 'HDVS 001 - LBH: 08 (Mục 4.3)',
    defaultForm: 'BHVS 001/2',
    revision: 'LBH: 08',
  },
  uv_efficacy: {
    title: 'PHIẾU KIỂM TRA HIỆU NĂNG ĐÈN CỰC TÍM (UV)',
    sopRef: 'HDVS 001 - LBH: 08 (Mục 5)',
    defaultForm: 'BHVS 001/3',
    revision: 'LBH: 00',
  },
  chem_comfort: {
    title: 'PHIẾU KIỂM SOÁT ĐIỀU KIỆN TIỆN NGHI PHÒNG HÓA',
    sopRef: 'ISO/IEC 17025 · GLP',
    defaultForm: 'BM-HH-001/0',
    revision: 'LBH: 01',
  },
};

export function formatPrintDateTimeVi(raw?: string): string {
  if (!raw) return '—';
  const trimmed = raw.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?/);
  if (!match) return trimmed;
  const [, yyyy, mm, dd, hh, min] = match;
  if (hh && min) return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
  return `${dd}/${mm}/${yyyy}`;
}

export function formatPrintDateVi(raw?: string): string {
  if (!raw) return '—';
  const trimmed = raw.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return trimmed;
  const [, yyyy, mm, dd] = match;
  return `${dd}/${mm}/${yyyy}`;
}

function asStr(val: unknown): string {
  if (val === undefined || val === null) return '';
  return String(val).trim();
}

function asNumStr(val: unknown, decimals?: number): string {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return decimals !== undefined ? val.toFixed(decimals) : String(val);
  }
  const s = asStr(val);
  if (!s) return '';
  const n = Number(s);
  if (Number.isFinite(n) && decimals !== undefined) {
    return n.toFixed(decimals);
  }
  return s;
}

function toPrintUvRow(item: UvPointEvaluation, idx: number): RecordPrintUvRow {
  const parsed =
    item.kind === 'bsc'
      ? { code: item.shortLabel || item.label, note: '' }
      : parseSurfaceLocationEntry(item.label, idx);
  return {
    code: parsed.code,
    description: parsed.note,
    hours: item.status === 'empty' && !item.hours ? '—' : String(item.hours),
    a1: item.status === 'empty' && !item.a1 ? '—' : String(item.a1),
    a2: item.status === 'empty' && !item.a2 ? '—' : String(item.a2),
    meanA: item.status === 'empty' ? '—' : item.meanA.toFixed(1),
    b1: item.status === 'empty' && !item.b1 ? '—' : String(item.b1),
    b2: item.status === 'empty' && !item.b2 ? '—' : String(item.b2),
    meanB: item.status === 'empty' ? '—' : item.meanB.toFixed(1),
    reductionPct: item.status === 'empty' ? '—' : `${item.reductionPct.toFixed(1)}%`,
    status: item.status,
    inoculumWarning: item.inoculumWarning,
    violations: item.violations,
  };
}

function parseTempRhThresholdParts(
  thresholdText: string,
  area?: LabAreaConfig | null
): {
  tempLimitText: string;
  rhLimitText: string;
  evalTemp: (val: number) => ComplianceStatus | 'info';
  evalRh: (val: number) => ComplianceStatus | 'info';
} {
  const custom = area?.customTempRh;
  if (custom) {
    const tMin = custom.minTempC ?? null;
    const tMax = custom.maxTempC;
    const rMin = custom.minRhPct ?? null;
    const rMax = custom.maxRhPct;
    const rStrict = Boolean(custom.maxRhStrict);
    return {
      tempLimitText:
        tMin !== null
          ? `${tMin.toFixed(1).replace('.', ',')}–${tMax.toFixed(1).replace('.', ',')} °C`
          : `≤ ${tMax.toFixed(1).replace('.', ',')} °C`,
      rhLimitText:
        rMin !== null
          ? `${rMin.toFixed(1).replace('.', ',')}–${rMax.toFixed(1).replace('.', ',')} %RH`
          : `${rStrict ? '<' : '≤'} ${rMax.toFixed(1).replace('.', ',')} %RH`,
      evalTemp: (val) => ((tMin !== null && val < tMin) || val > tMax ? 'fail' : 'pass'),
      evalRh: (val) =>
        (rMin !== null && val < rMin) || (rStrict ? val >= rMax : val > rMax) ? 'fail' : 'pass',
    };
  }

  const parts = thresholdText.split(';').map((s) => s.trim());
  const tempPart = parts.find((p) => /°C/i.test(p)) || thresholdText;
  const rhPart = parts.find((p) => /%RH/i.test(p)) || thresholdText;

  const parseNum = (s: string) => Number(s.replace(',', '.'));
  const evalRange = (text: string, val: number): ComplianceStatus | 'info' => {
    const rangeMatch = text.match(/(-?\d+(?:[.,]\d+)?)\s*[–-]\s*(-?\d+(?:[.,]\d+)?)/);
    if (rangeMatch) {
      const lo = parseNum(rangeMatch[1]);
      const hi = parseNum(rangeMatch[2]);
      if (Number.isFinite(lo) && Number.isFinite(hi)) {
        return val < lo || val > hi ? 'fail' : 'pass';
      }
    }
    const ltMatch = text.match(/(<|≤|<=)\s*(-?\d+(?:[.,]\d+)?)/);
    if (ltMatch) {
      const hi = parseNum(ltMatch[2]);
      if (Number.isFinite(hi)) {
        return ltMatch[1] === '<' ? (val >= hi ? 'fail' : 'pass') : val > hi ? 'fail' : 'pass';
      }
    }
    return 'info';
  };

  return {
    tempLimitText: tempPart,
    rhLimitText: rhPart,
    evalTemp: (val) => evalRange(tempPart, val),
    evalRh: (val) => evalRange(rhPart, val),
  };
}

export interface BuildRecordPrintOptions {
  capa?: CapaTicket | null;
  area?: LabAreaConfig | null;
  isDraft?: boolean;
  printedAtIso?: string;
  uvEvaluatedItems?: UvPointEvaluation[];
  uvLimitsText?: string;
}

export function buildRecordPrintModel(
  log: MonitoringLog,
  options: BuildRecordPrintOptions = {}
): RecordPrintModel {
  const meta = DOC_META_BY_CATEGORY[log.category] || DOC_META_BY_CATEGORY.temp_rh;
  const m = log.metrics || {};
  const shiftRaw = asStr(m.shift);
  const shiftLabel =
    shiftRaw === 'morning' ? 'Ca sáng' : shiftRaw === 'afternoon' ? 'Ca chiều' : shiftRaw;

  const metaFields: RecordPrintMetaField[] = [];
  const pushMeta = (label: string, value: string, mono = false) => {
    if (value) metaFields.push({ label, value, mono });
  };

  pushMeta('Lĩnh vực PTN', LAB_TYPE_LABELS[log.labType] || log.labType);
  pushMeta('Mã khu vực', options.area?.code || '', true);
  pushMeta('Khu vực / Thiết bị', log.areaName);
  pushMeta('Thời điểm đo', formatPrintDateTimeVi(log.recordedAt), true);
  if (shiftLabel) pushMeta('Ca kiểm soát', shiftLabel);
  pushMeta('Thiết bị đo', asStr(m.equipmentCode), true);
  pushMeta('Tần suất thực hiện', asStr(m.frequency));
  pushMeta('Kỹ thuật lấy mẫu', asStr(m.methodLabel || m.samplingMethod));
  pushMeta('Vị trí / Đối tượng', asStr(m.locations));
  pushMeta('Chủng chuẩn — Mã ATCC', asStr(m.strainAtccCode || m.strainLot), true);
  pushMeta('Chủng chuẩn — Mã PTN', asStr(m.strainLabCode), true);
  pushMeta('Môi trường PCA — Số lô', asStr(m.pcaLotNumber), true);
  pushMeta('Số lô môi trường', asStr(m.mediaLots), true);
  pushMeta('Ngày đọc kết quả', asStr(m.readingTimes), true);

  const detailRows: RecordPrintDetailRow[] = [];
  const pushRow = (
    label: string,
    value: string,
    unit?: string,
    limitNote?: string,
    status: ComplianceStatus | 'info' = 'info'
  ) => {
    if (value !== '') {
      detailRows.push({ stt: detailRows.length + 1, label, value, unit, limitNote, status });
    }
  };

  if (log.category === 'temp_rh') {
    const temp = asNumStr(m.temperatureC, 1);
    const rh = asNumStr(m.humidityPct, 1);
    const trEval = parseTempRhThresholdParts(log.thresholdText, options.area);
    if (temp) {
      const tVal = Number(temp);
      const tStatus =
        log.status === 'pass'
          ? 'pass'
          : Number.isFinite(tVal)
          ? trEval.evalTemp(tVal)
          : 'info';
      pushRow('Nhiệt độ thực đo', temp, '°C', trEval.tempLimitText, tStatus);
    }
    if (rh) {
      const rVal = Number(rh);
      const rStatus =
        log.status === 'pass'
          ? 'pass'
          : Number.isFinite(rVal)
          ? trEval.evalRh(rVal)
          : 'info';
      pushRow('Độ ẩm thực đo', rh, '%RH', trEval.rhLimitText, rStatus);
    }
  } else if (log.category === 'surface_micro') {
    const pts = asNumStr(m.samplePoints);
    if (pts) pushRow('Số điểm lấy mẫu', pts, 'điểm');
    const blank = asNumStr(m.blankCfu);
    if (blank !== '') {
      pushRow(
        'Mẫu trắng đối chứng',
        blank,
        'CFU',
        '0 CFU',
        Number(blank) === 0 ? 'pass' : 'fail'
      );
    }
    const tpc = asNumStr(m.tpcCfuPerCm2);
    if (tpc !== '') {
      pushRow('Tổng số vi sinh vật hiếu khí (TPC)', tpc, 'CFU/cm²', log.thresholdText);
    }
    const mold = asNumStr(m.yeastMoldCfuPerCm2);
    if (mold !== '') {
      pushRow('Tổng số nấm men – nấm mốc', mold, 'CFU/cm²', log.thresholdText);
    }
    if (typeof m.pathogenOrDnaDetected === 'boolean') {
      pushRow(
        'VSV gây bệnh / DNA ngoại sinh',
        m.pathogenOrDnaDetected ? 'Phát hiện (Dương tính)' : 'Không phát hiện (Âm tính)',
        '',
        'Âm tính / Không có',
        m.pathogenOrDnaDetected ? 'fail' : 'pass'
      );
    }
    const evalNotes = asStr(m.indicatorEvaluations);
    if (evalNotes) {
      pushRow('Đánh giá chi tiết từng chỉ tiêu', evalNotes, '', '');
    }
  } else if (log.category === 'air_micro') {
    const exp = asNumStr(m.exposureMinutes);
    if (exp) pushRow('Thời gian phơi / lấy mẫu', exp, 'phút');
    const blank = asNumStr(m.blankCfu);
    if (blank !== '') {
      pushRow(
        'Mẫu trắng đối chứng',
        blank,
        'CFU',
        '0 CFU',
        Number(blank) === 0 ? 'pass' : 'fail'
      );
    }
    const tpc = asNumStr(m.tpcCount);
    if (tpc !== '') {
      pushRow('Tổng số vi sinh vật hiếu khí (TPC)', tpc, 'CFU', log.thresholdText);
    }
    const mold = asNumStr(m.yeastMoldCount);
    if (mold !== '') {
      pushRow('Tổng số nấm men – nấm mốc', mold, 'CFU', log.thresholdText);
    }
    if (typeof m.pathogenOrDnaDetected === 'boolean') {
      pushRow(
        'VSV gây bệnh / DNA ngoại sinh',
        m.pathogenOrDnaDetected ? 'Phát hiện (Dương tính)' : 'Không phát hiện (Âm tính)',
        '',
        'Âm tính / Không có',
        m.pathogenOrDnaDetected ? 'fail' : 'pass'
      );
    }
    const evalNotes = asStr(m.indicatorEvaluations);
    if (evalNotes) {
      pushRow('Đánh giá chi tiết từng chỉ tiêu', evalNotes, '', '');
    }
  } else if (log.category === 'uv_efficacy') {
    const lampCode = asStr(m.lampCode);
    if (lampCode) pushRow('Mã bóng đèn UV / Thiết bị tiêu biểu', lampCode);
    const hrs = asNumStr(m.lampHoursUsed);
    if (hrs !== '') pushRow('Số giờ đã sử dụng bóng', hrs, 'giờ', log.thresholdText);
    const a1 = asNumStr(m.controlPlate1);
    const a2 = asNumStr(m.controlPlate2);
    if (a1 !== '' || a2 !== '') {
      pushRow('Đĩa đối chứng (A1 / A2)', `${a1 || '—'} / ${a2 || '—'}`, 'CFU');
    }
    const meanA = asNumStr(m.meanControlA, 1);
    if (meanA !== '') pushRow('Trung bình đối chứng — TB (A)', meanA, 'CFU', 'Khuyến cáo 200–250');
    const b1 = asNumStr(m.uvPlate1);
    const b2 = asNumStr(m.uvPlate2);
    if (b1 !== '' || b2 !== '') {
      pushRow('Đĩa chiếu UV (B1 / B2)', `${b1 || '—'} / ${b2 || '—'}`, 'CFU');
    }
    const meanB = asNumStr(m.meanUvB, 1);
    if (meanB !== '') pushRow('Trung bình chiếu UV — TB (B)', meanB, 'CFU');
    const pct = asNumStr(m.reductionPct, 1);
    if (pct !== '') {
      pushRow('Hiệu suất diệt khuẩn [(A - B) / A × 100%]', `${pct}%`, '', log.thresholdText, log.status);
    }
  } else if (log.category === 'chem_comfort') {
    const vel = asNumStr(m.fumeHoodVelocityMs, 2);
    if (vel) pushRow('Vận tốc gió tủ hút', vel, 'm/s', log.thresholdText);
    const dp = asNumStr(m.differentialPressurePa, 1);
    if (dp) pushRow('Chênh áp phòng', dp, 'Pa', log.thresholdText);
    const lux = asNumStr(m.illuminanceLux);
    if (lux) pushRow('Độ rọi ánh sáng', lux, 'Lux', log.thresholdText);
    const cond = asNumStr(m.waterConductivityUsCm, 3);
    if (cond) pushRow('Độ dẫn điện nước siêu sạch', cond, 'µS/cm', log.thresholdText);
    const sash = asNumStr(m.sashHeightCm);
    if (sash) pushRow('Chiều cao mở kính tủ hút', sash, 'cm');
  }

  if (detailRows.length === 0) {
    pushRow('Kết quả thực đo tổng hợp', log.summaryText, '', log.thresholdText, log.status);
  }

  const uvItems = options.uvEvaluatedItems || [];
  const uvControlRows = uvItems
    .filter((item) => item.kind !== 'bsc')
    .map((item, idx) => toPrintUvRow(item, idx));
  const uvBscRows = uvItems
    .filter((item) => item.kind === 'bsc')
    .map((item, idx) => toPrintUvRow(item, idx));

  const capa = options.capa || null;
  const capaSummary = capa
    ? {
        id: capa.id,
        deviationSummary: capa.deviationSummary,
        action: capa.selectedAction || capa.recommendedAction,
        retestResult: capa.retestResult || 'Đang theo dõi tái kiểm',
        statusLabel: capa.status === 'closed' ? 'Đã đóng (Đạt)' : 'Đang xử lý',
      }
    : null;

  return {
    recordId: log.id,
    isDraft: Boolean(options.isDraft),
    category: log.category,
    categoryLabel: CATEGORY_LABELS[log.category] || log.category,
    documentTitle: meta.title,
    sopReference: meta.sopRef,
    formCode: log.formCode || meta.defaultForm,
    formRevision: meta.revision,
    labTypeLabel: LAB_TYPE_LABELS[log.labType] || log.labType,
    areaName: log.areaName,
    areaCode: options.area?.code || '',
    recordedAtDisplay: formatPrintDateTimeVi(log.recordedAt),
    recordedDateDisplay: formatPrintDateVi(log.recordedAt),
    printedDateDisplay: formatPrintDateVi(options.printedAtIso || new Date().toISOString()),
    status: log.status,
    summaryText: log.summaryText,
    thresholdText: log.thresholdText,
    violationDetails: log.violationDetails || '',
    notes: log.notes || '',
    recordedBy: log.recordedBy || '',
    approver: asStr(m.approver),
    metaFields,
    detailRows,
    uvControlRows,
    uvBscRows,
    uvLimitsText: options.uvLimitsText || log.thresholdText,
    capaSummary,
  };
}
