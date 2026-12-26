import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthlyCategoryStats,
  extractMonthKey,
  filterCapasForMonth,
  filterLogsForMonth,
  formatMonthLabelVi,
  getDefaultReportMonth,
  listAvailableReportMonths,
  resolveReportFormCodes,
} from './monthlyReport';
import { ISO_STANDARDS_CATALOG } from './catalogData';
import { LAB_AREAS } from './isoRules';
import { SEED_CAPA_TICKETS, SEED_MONITORING_LOGS } from './seedData';
import { CatalogStandardItem, MonitoringLog } from './types';

test('extractMonthKey parses valid YYYY-MM strings and rejects invalid input', () => {
  assert.equal(extractMonthKey('2026-12-10T08:15'), '2026-12');
  assert.equal(extractMonthKey('2026-01-01'), '2026-01');
  assert.equal(extractMonthKey('2026-13-01'), '');
  assert.equal(extractMonthKey('invalid'), '');
  assert.equal(extractMonthKey(''), '');
});

test('formatMonthLabelVi formats YYYY-MM and all cleanly', () => {
  assert.equal(formatMonthLabelVi('2026-12'), 'Tháng 12/2026');
  assert.equal(formatMonthLabelVi('2026-03'), 'Tháng 03/2026');
  assert.equal(formatMonthLabelVi('all'), 'Tất cả các tháng');
});

test('listAvailableReportMonths includes current month and log months sorted descending', () => {
  const extraLog: MonitoringLog = {
    ...SEED_MONITORING_LOGS[0],
    id: 'LOG-20261105-01',
    recordedAt: '2026-11-05T09:00',
  };
  const months = listAvailableReportMonths(
    [...SEED_MONITORING_LOGS, extraLog],
    new Date('2026-12-18T10:00:00Z')
  );
  assert.deepEqual(months, ['2026-12', '2026-11']);
});

test('getDefaultReportMonth selects current month if present or falls back to latest month with logs', () => {
  const decNow = new Date('2026-12-18T10:00:00Z');
  assert.equal(getDefaultReportMonth(SEED_MONITORING_LOGS, decNow), '2026-12');

  const janNow = new Date('2027-01-05T10:00:00Z');
  assert.equal(getDefaultReportMonth(SEED_MONITORING_LOGS, janNow), '2026-12');

  assert.equal(getDefaultReportMonth([], janNow), '2027-01');
});

test('filterLogsForMonth filters strictly by month and sorts chronologically ascending', () => {
  const novLog: MonitoringLog = {
    ...SEED_MONITORING_LOGS[0],
    id: 'LOG-20261115-01',
    recordedAt: '2026-11-15T08:00',
  };
  const combined = [...SEED_MONITORING_LOGS, novLog];

  const decLogs = filterLogsForMonth(combined, '2026-12', 'asc');
  assert.equal(decLogs.length, SEED_MONITORING_LOGS.length);
  assert.ok(decLogs[0].recordedAt <= decLogs[decLogs.length - 1].recordedAt);

  const novLogs = filterLogsForMonth(combined, '2026-11', 'asc');
  assert.equal(novLogs.length, 1);
  assert.equal(novLogs[0].id, 'LOG-20261115-01');

  const emptyLogs = filterLogsForMonth(combined, '2025-01', 'asc');
  assert.equal(emptyLogs.length, 0);
});

test('filterCapasForMonth matches CAPAs created in month or linked to logs in month', () => {
  const decLogs = filterLogsForMonth(SEED_MONITORING_LOGS, '2026-12');
  const decCapas = filterCapasForMonth(SEED_CAPA_TICKETS, decLogs, '2026-12');
  assert.equal(decCapas.length, 2);

  const janCapas = filterCapasForMonth(SEED_CAPA_TICKETS, [], '2027-01');
  assert.equal(janCapas.length, 0);
});

test('buildMonthlyCategoryStats computes pass/fail breakdown per active SOP category', () => {
  const stats = buildMonthlyCategoryStats(SEED_MONITORING_LOGS);
  const tempRh = stats.find((s) => s.category === 'temp_rh');
  const air = stats.find((s) => s.category === 'air_micro');
  assert.equal(tempRh?.total, 5);
  assert.equal(tempRh?.pass, 4);
  assert.equal(tempRh?.fail, 1);
  assert.equal(air?.total, 1);
  assert.equal(air?.fail, 1);
});

test('resolveReportFormCodes reads all deduplicated configured form codes when unfiltered and no logs exist', () => {
  const result = resolveReportFormCodes({
    standards: ISO_STANDARDS_CATALOG,
    areas: LAB_AREAS,
    logs: [],
    categoryFilter: 'all',
    scopeMode: 'all',
    laboCodeFilter: 'all',
    areaKeyFilter: 'all',
  });
  assert.deepEqual(result.codes, [
    'BM-VS-001/0',
    'BHVS 001/1',
    'BHVS 001/2',
    'BHVS 001/3',
    'BM-HH-001/0',
  ]);
  assert.equal(
    result.displayText,
    'BM-VS-001/0 · BHVS 001/1 · BHVS 001/2 · BHVS 001/3 · BM-HH-001/0'
  );
  assert.ok(result.tooltipText.includes('BM-VS-001/0:'));
});

test('resolveReportFormCodes filters by category, labo, and area-specific linked standards', () => {
  const surface = resolveReportFormCodes({
    standards: ISO_STANDARDS_CATALOG,
    areas: LAB_AREAS,
    logs: [],
    categoryFilter: 'surface_micro',
    scopeMode: 'all',
    laboCodeFilter: 'all',
    areaKeyFilter: 'all',
  });
  assert.deepEqual(surface.codes, ['BHVS 001/1']);

  const chemLabo = resolveReportFormCodes({
    standards: ISO_STANDARDS_CATALOG,
    areas: LAB_AREAS,
    logs: [],
    categoryFilter: 'all',
    scopeMode: 'labo',
    laboCodeFilter: 'HCCĐ',
    areaKeyFilter: 'all',
  });
  assert.deepEqual(chemLabo.codes, ['BM-HH-001/0']);

  const customStandards: CatalogStandardItem[] = [
    ...ISO_STANDARDS_CATALOG,
    {
      id: 'std-custom-testing-1',
      labType: 'micro',
      category: 'temp_rh',
      formCode: 'BM-TUYCHINH-01',
      sopRef: 'HDVS 009',
      parameterName: 'Nhiệt ẩm riêng cho Phòng VS 01',
      zoneScope: 'PTN-VS-01',
      areaIds: ['vs-testing-1'],
      acceptanceCriteria: '20-25 °C',
      frequency: 'Hàng ngày',
      exceedanceAction: 'Báo QA',
    },
  ];

  const areaResult = resolveReportFormCodes({
    standards: customStandards,
    areas: LAB_AREAS,
    logs: [],
    categoryFilter: 'temp_rh',
    scopeMode: 'area',
    laboCodeFilter: 'all',
    areaKeyFilter: 'vs-testing-1',
  });
  assert.deepEqual(areaResult.codes, ['BM-TUYCHINH-01']);

  const logOverridden = resolveReportFormCodes({
    standards: customStandards,
    areas: LAB_AREAS,
    logs: [
      {
        ...SEED_MONITORING_LOGS[0],
        areaId: 'vs-testing-1',
        category: 'temp_rh',
        formCode: 'OLD-HARDCODED',
      },
    ],
    categoryFilter: 'all',
    scopeMode: 'all',
    laboCodeFilter: 'all',
    areaKeyFilter: 'all',
  });
  assert.deepEqual(logOverridden.codes, ['BM-TUYCHINH-01']);
});

test('resolveReportFormCodes falls back to log formCodes and empty label when standards are missing', () => {
  const fromLogs = resolveReportFormCodes({
    standards: [],
    areas: LAB_AREAS,
    logs: [SEED_MONITORING_LOGS[0]],
    categoryFilter: 'all',
    scopeMode: 'all',
    laboCodeFilter: 'all',
    areaKeyFilter: 'all',
  });
  assert.deepEqual(fromLogs.codes, [SEED_MONITORING_LOGS[0].formCode]);

  const empty = resolveReportFormCodes({
    standards: [],
    areas: LAB_AREAS,
    logs: [],
    categoryFilter: 'all',
    scopeMode: 'all',
    laboCodeFilter: 'all',
    areaKeyFilter: 'all',
  });
  assert.equal(empty.displayText, 'Chưa cấu hình');
});
