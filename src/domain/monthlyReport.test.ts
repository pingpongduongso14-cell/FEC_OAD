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
} from './monthlyReport';
import { SEED_CAPA_TICKETS, SEED_MONITORING_LOGS } from './seedData';
import { MonitoringLog } from './types';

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
