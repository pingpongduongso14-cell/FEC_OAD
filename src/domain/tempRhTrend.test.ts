import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSmartXTickIndices,
  computeAxisDomains,
  computeTrendStats,
  extractTempRhTrendPoints,
  resolveTempRhAreaOptions,
  resolveTrendLimits,
} from './tempRhTrend';
import { LAB_AREAS } from './isoRules';
import { LabAreaConfig, MonitoringLog } from './types';

function makeTempLog(overrides: Partial<MonitoringLog> & { id: string; recordedAt: string }): MonitoringLog {
  return {
    ownerId: 'u1',
    labType: 'micro',
    category: 'temp_rh',
    formCode: 'BM-VS-001/0',
    areaId: 'vs-testing-1',
    areaName: 'Phòng Thử nghiệm Vi sinh chính',
    recordedBy: 'KTV',
    status: 'pass',
    summaryText: '23.0 °C · 58.0 %RH',
    thresholdText: '18–27 °C · ≤ 70% RH',
    violationDetails: '',
    notes: '',
    metrics: { temperatureC: 23.0, humidityPct: 58.0 },
    capaId: '',
    ...overrides,
  };
}

test('extractTempRhTrendPoints sorts chronologically, excludes equipment temp, and filters by time/area/lab', () => {
  const logs: MonitoringLog[] = [
    makeTempLog({ id: 'l-new', recordedAt: '2026-12-20T08:00', metrics: { temperatureC: 24.5, humidityPct: 62 } }),
    makeTempLog({ id: 'l-old', recordedAt: '2026-11-01T08:00', metrics: { temperatureC: 21.0, humidityPct: 54 } }),
    makeTempLog({ id: 'l-mid', recordedAt: '2026-12-16T14:00', metrics: { temperatureC: 23.0, humidityPct: 59 } }),
    makeTempLog({ id: 'l-eq', recordedAt: '2026-12-19T08:00', metrics: { mode: 'equipment_temp', temperatureC: 5.0 } }),
    makeTempLog({
      id: 'l-chem',
      labType: 'chem',
      areaId: 'hh-balance',
      areaName: 'Phòng Cân',
      recordedAt: '2026-12-19T09:00',
      metrics: { temperatureC: 22.0, humidityPct: 48 },
    }),
  ];

  const all = extractTempRhTrendPoints(logs, { labFilter: 'all', areaId: 'all', timeRange: 'all' });
  assert.deepEqual(all.map((p) => p.id), ['l-old', 'l-mid', 'l-chem', 'l-new']);

  const week = extractTempRhTrendPoints(logs, { labFilter: 'all', areaId: 'all', timeRange: '7d' });
  assert.deepEqual(week.map((p) => p.id), ['l-mid', 'l-chem', 'l-new']);

  const microOnly = extractTempRhTrendPoints(logs, { labFilter: 'micro', areaId: 'vs-testing-1', timeRange: 'all' });
  assert.deepEqual(microOnly.map((p) => p.id), ['l-old', 'l-mid', 'l-new']);
});

test('resolveTrendLimits returns area custom limits and dynamic axis domains never clip exceedances', () => {
  const customAreas: LabAreaConfig[] = [
    ...LAB_AREAS,
    {
      id: 'custom-room',
      code: 'PTN-C1',
      name: 'Phòng tùy chỉnh',
      labType: 'chem',
      categories: ['temp_rh'],
      customTempRh: { minTempC: 19, maxTempC: 24, minRhPct: 40, maxRhPct: 55 },
    },
  ];

  const resolved = resolveTrendLimits(customAreas, 'all', 'custom-room');
  assert.equal(resolved.isSpecificArea, true);
  assert.equal(resolved.limits.maxTempC, 24);
  assert.equal(resolved.limits.minRhPct, 40);
  assert.match(resolved.label, /PTN-C1/);

  const spikePoint = extractTempRhTrendPoints(
    [makeTempLog({ id: 'spike', recordedAt: '2026-12-20T10:00', metrics: { temperatureC: 33.4, humidityPct: 86 } })],
    { labFilter: 'all', areaId: 'all', timeRange: 'all' }
  );
  const { tempDomain, rhDomain } = computeAxisDomains(spikePoint, resolved);
  assert.ok(tempDomain.max >= 33.4);
  assert.ok(tempDomain.min <= 19);
  assert.ok(rhDomain.max >= 86);
  assert.ok(rhDomain.min <= 40);
});

test('computeTrendStats computes min/avg/max/delta and pass/fail counts accurately', () => {
  const pts = extractTempRhTrendPoints(
    [
      makeTempLog({ id: 'p1', recordedAt: '2026-12-10T08:00', status: 'pass', metrics: { temperatureC: 20, humidityPct: 50 } }),
      makeTempLog({ id: 'p2', recordedAt: '2026-12-11T08:00', status: 'fail', metrics: { temperatureC: 29, humidityPct: 76 } }),
      makeTempLog({ id: 'p3', recordedAt: '2026-12-12T08:00', status: 'pass', metrics: { temperatureC: 23, humidityPct: 60 } }),
    ],
    { labFilter: 'all', areaId: 'all', timeRange: 'all' }
  );

  const stats = computeTrendStats(pts);
  assert.equal(stats.count, 3);
  assert.equal(stats.passCount, 2);
  assert.equal(stats.failCount, 1);
  assert.equal(stats.tempMin, 20);
  assert.equal(stats.tempMax, 29);
  assert.equal(stats.tempAvg, 24);
  assert.equal(stats.tempDelta, 3);
  assert.equal(stats.rhMin, 50);
  assert.equal(stats.rhMax, 76);
  assert.equal(stats.rhAvg, 62);
  assert.equal(stats.rhDelta, 10);
});

test('buildSmartXTickIndices keeps first/last labels and prevents overlap', () => {
  assert.deepEqual(buildSmartXTickIndices(0), []);
  assert.deepEqual(buildSmartXTickIndices(4), [0, 1, 2, 3]);
  const thinned = buildSmartXTickIndices(30, 7);
  assert.equal(thinned[0], 0);
  assert.equal(thinned[thinned.length - 1], 29);
  assert.equal(thinned.length, 7);
});

test('resolveTempRhAreaOptions filters configured temp_rh rooms by labFilter', () => {
  const microOpts = resolveTempRhAreaOptions(LAB_AREAS, [], 'micro');
  assert.ok(microOpts.length > 0);
  assert.ok(microOpts.every((o) => o.labType === 'micro'));
  const chemOpts = resolveTempRhAreaOptions(LAB_AREAS, [], 'chem');
  assert.ok(chemOpts.every((o) => o.labType === 'chem'));
});
