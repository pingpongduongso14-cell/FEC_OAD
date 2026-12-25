import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildRecordPrintModel,
  formatPrintDateTimeVi,
  formatPrintDateVi,
} from './recordPrintForm';
import { MonitoringLog } from './types';
import { UvPointEvaluation } from './monitoringSync';

const baseLog: MonitoringLog = {
  id: 'LOG-2026-001',
  ownerId: 'u1',
  labType: 'micro',
  category: 'temp_rh',
  formCode: 'BMCL 05/23',
  areaId: 'a1',
  areaName: 'Phòng Thử nghiệm Vi sinh chính',
  recordedAt: '2026-12-24T08:30',
  recordedBy: 'KTV. Nguyễn Minh Anh',
  status: 'pass',
  summaryText: '22.4 °C · 58.0 %RH',
  thresholdText: '18,0–27,0 °C; Độ ẩm ≤ 70,0 %RH',
  violationDetails: '',
  notes: 'HVAC ổn định',
  metrics: {
    shift: 'morning',
    equipmentCode: 'TH-LAB-01',
    temperatureC: 22.4,
    humidityPct: 58,
    approver: 'ThS. Lê Thu Hà',
    frequency: 'Hàng ngày (2 lần/ngày)',
  },
  capaId: '',
};

test('formatPrintDateTimeVi and formatPrintDateVi format ISO strings in Vietnamese style', () => {
  assert.equal(formatPrintDateTimeVi('2026-12-24T08:30'), '24/12/2026 08:30');
  assert.equal(formatPrintDateVi('2026-12-24T08:30'), '24/12/2026');
  assert.equal(formatPrintDateTimeVi(''), '—');
});

test('buildRecordPrintModel builds structured Temp/RH sheet metadata and detail rows', () => {
  const model = buildRecordPrintModel(baseLog, { printedAtIso: '2026-12-24T09:00:00Z' });
  assert.equal(model.formCode, 'BMCL 05/23');
  assert.equal(model.recordedAtDisplay, '24/12/2026 08:30');
  assert.equal(model.printedDateDisplay, '24/12/2026');
  assert.equal(model.approver, 'ThS. Lê Thu Hà');
  assert.equal(model.detailRows.length, 2);
  assert.equal(model.detailRows[0].value, '22.4');
  assert.equal(model.detailRows[1].value, '58.0');
  assert.ok(model.metaFields.some((f) => f.label === 'Ca kiểm soát' && f.value === 'Ca sáng'));
  assert.ok(model.metaFields.some((f) => f.label === 'Thiết bị đo' && f.value === 'TH-LAB-01'));
});

test('buildRecordPrintModel evaluates temperature and humidity rows independently when only RH fails', () => {
  const failRhLog: MonitoringLog = {
    ...baseLog,
    status: 'fail',
    summaryText: '24.6 °C · 63.5 %RH (Ca sáng)',
    thresholdText: '≤ 25,0 °C; Độ ẩm < 60,0 %RH',
    metrics: {
      shift: 'morning',
      equipmentCode: 'TH-KHO-01',
      temperatureC: 24.6,
      humidityPct: 63.5,
    },
  };
  const model = buildRecordPrintModel(failRhLog);
  assert.equal(model.detailRows[0].label, 'Nhiệt độ thực đo');
  assert.equal(model.detailRows[0].limitNote, '≤ 25,0 °C');
  assert.equal(model.detailRows[0].status, 'pass');
  assert.equal(model.detailRows[1].label, 'Độ ẩm thực đo');
  assert.equal(model.detailRows[1].limitNote, 'Độ ẩm < 60,0 %RH');
  assert.equal(model.detailRows[1].status, 'fail');
});

test('buildRecordPrintModel splits UV control area and BSC tables with multi-line descriptions', () => {
  const uvLog: MonitoringLog = {
    ...baseLog,
    id: 'DRAFT-UV-1',
    category: 'uv_efficacy',
    formCode: 'BHVS 001/3',
    status: 'fail',
    summaryText: 'Diệt khuẩn (1/2 đạt) · VT 1: 94.8% (1200h) · BSC-II-01: 97.3% (2600h)',
    thresholdText: 'Tỷ lệ giảm ≥ 80,0% · Bóng ≤ 2500 giờ',
    violationDetails: 'BSC-II-01: Giờ đèn 2600h > 2500h',
    metrics: {
      strainAtccCode: 'K. aerogenes ATCC 13048',
      strainLabCode: 'PTN-VSCĐ-01',
      pcaLotNumber: 'LOT-PCA-2601',
      lampHoursUsed: 2600,
      controlPlate1: 210,
      controlPlate2: 230,
      meanControlA: 220,
      uvPlate1: 5,
      uvPlate2: 7,
      meanUvB: 6,
      reductionPct: 97.3,
    },
  };

  const uvItems: UvPointEvaluation[] = [
    {
      label: 'VT 1 (Phòng cấy vô trùng\nĐèn UV trần 30W)',
      shortLabel: 'VT 1',
      kind: 'other',
      status: 'pass',
      hours: 1200,
      a1: 220,
      a2: 240,
      b1: 10,
      b2: 14,
      meanA: 230,
      meanB: 12,
      reductionPct: 94.8,
      inoculumWarning: false,
      violations: [],
    },
    {
      label: 'BSC-II-01',
      shortLabel: 'BSC-II-01',
      kind: 'bsc',
      status: 'fail',
      hours: 2600,
      a1: 210,
      a2: 230,
      b1: 5,
      b2: 7,
      meanA: 220,
      meanB: 6,
      reductionPct: 97.3,
      inoculumWarning: false,
      violations: ['Giờ đèn 2600h > 2500h'],
    },
  ];

  const model = buildRecordPrintModel(uvLog, {
    isDraft: true,
    uvEvaluatedItems: uvItems,
    printedAtIso: '2026-12-24T09:00:00Z',
  });

  assert.equal(model.isDraft, true);
  assert.equal(model.uvControlRows.length, 1);
  assert.equal(model.uvControlRows[0].code, 'VT 1');
  assert.equal(model.uvControlRows[0].description, 'Phòng cấy vô trùng\nĐèn UV trần 30W');
  assert.equal(model.uvControlRows[0].status, 'pass');
  assert.equal(model.uvBscRows.length, 1);
  assert.equal(model.uvBscRows[0].code, 'BSC-II-01');
  assert.equal(model.uvBscRows[0].status, 'fail');
  assert.equal(model.uvBscRows[0].hours, '2600');
});

test('buildRecordPrintModel handles surface_micro and air_micro records with linked CAPA', () => {
  const airLog: MonitoringLog = {
    ...baseLog,
    id: 'LOG-AIR-9',
    category: 'air_micro',
    formCode: 'BHVS 001/2',
    status: 'fail',
    summaryText: 'TPC: 8 · Nấm: 3 CFU/15p · Trắng: 0',
    metrics: {
      exposureMinutes: 15,
      blankCfu: 0,
      tpcCount: 8,
      yeastMoldCount: 3,
      pathogenOrDnaDetected: false,
    },
    capaId: 'CAPA-09',
  };

  const model = buildRecordPrintModel(airLog, {
    capa: {
      id: 'CAPA-09',
      ownerId: 'u1',
      logId: 'LOG-AIR-9',
      labType: 'micro',
      category: 'air_micro',
      formCode: 'BHVS 001/2',
      areaName: 'Phòng Thử nghiệm Vi sinh chính',
      severity: 'high',
      status: 'open',
      deviationSummary: 'TPC vượt ngưỡng 5 CFU/15p',
      recommendedAction: 'Khử khuẩn phòng và tái kiểm',
      selectedAction: '',
      rootCause: '',
      retestResult: '',
      assignee: '',
      verifiedBy: '',
      dueDate: '2026-12-26',
      closedAt: '',
      createdAtIso: '2026-12-24T09:00:00Z',
    },
  });

  assert.equal(model.capaSummary?.id, 'CAPA-09');
  assert.equal(model.capaSummary?.statusLabel, 'Đang xử lý');
  assert.ok(model.detailRows.some((r) => r.label.includes('TPC') && r.value === '8'));
  assert.ok(model.detailRows.some((r) => r.label.includes('nấm') && r.value === '3'));
});
