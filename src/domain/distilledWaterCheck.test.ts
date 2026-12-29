import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConductivityRecord,
  buildMonthlyConductivitySlots,
  buildPeriodicRecord,
  DISTILLED_WATER_FULL_REF,
  evaluateChlorine,
  evaluateConductivity,
  evaluatePh,
  evaluateTpc,
  filterConductivityRecords,
  filterPeriodicRecords,
  generateDistilledWaterCsv,
  parseLabValueVi,
} from './distilledWaterCheck';

test('parseLabValueVi supports Vietnamese decimals, inequalities, powers, and KPH', () => {
  assert.deepEqual(parseLabValueVi(''), { kind: 'empty' });
  assert.deepEqual(parseLabValueVi('6,5'), { kind: 'value', operator: '=', num: 6.5 });
  assert.deepEqual(parseLabValueVi('< 0,1'), { kind: 'value', operator: '<', num: 0.1 });
  assert.deepEqual(parseLabValueVi('≤ 25'), { kind: 'value', operator: '<=', num: 25 });
  assert.deepEqual(parseLabValueVi('< 10²'), { kind: 'value', operator: '<', num: 100 });
  assert.deepEqual(parseLabValueVi('10^2'), { kind: 'value', operator: '=', num: 100 });
  assert.deepEqual(parseLabValueVi('KPH'), { kind: 'value', operator: '=', num: 0 });
  assert.deepEqual(parseLabValueVi('abc'), { kind: 'invalid' });
});

test('evaluatePh checks inclusive range 5,0 – 7,5', () => {
  assert.equal(evaluatePh('5,0'), 'pass');
  assert.equal(evaluatePh('6.5'), 'pass');
  assert.equal(evaluatePh('7,5'), 'pass');
  assert.equal(evaluatePh('4,99'), 'fail');
  assert.equal(evaluatePh('7,51'), 'fail');
  assert.equal(evaluatePh('15'), null);
  assert.equal(evaluatePh('< 6'), null);
});

test('evaluateChlorine enforces strict < 0,1 ppm', () => {
  assert.equal(evaluateChlorine('0'), 'pass');
  assert.equal(evaluateChlorine('0,05'), 'pass');
  assert.equal(evaluateChlorine('KPH'), 'pass');
  assert.equal(evaluateChlorine('< 0,1'), 'pass');
  assert.equal(evaluateChlorine('< 0,05'), 'pass');
  assert.equal(evaluateChlorine('0,1'), 'fail');
  assert.equal(evaluateChlorine('0.15'), 'fail');
  assert.equal(evaluateChlorine('<= 0,1'), 'fail');
  assert.equal(evaluateChlorine('< 0,5'), 'fail');
  assert.equal(evaluateChlorine('> 0,1'), 'fail');
});

test('evaluateTpc enforces strict < 10² CFU/ml', () => {
  assert.equal(evaluateTpc('0'), 'pass');
  assert.equal(evaluateTpc('KPH'), 'pass');
  assert.equal(evaluateTpc('< 1'), 'pass');
  assert.equal(evaluateTpc('< 10'), 'pass');
  assert.equal(evaluateTpc('< 10²'), 'pass');
  assert.equal(evaluateTpc('99'), 'pass');
  assert.equal(evaluateTpc('100'), 'fail');
  assert.equal(evaluateTpc('10^2'), 'fail');
  assert.equal(evaluateTpc('120'), 'fail');
  assert.equal(evaluateTpc('<= 100'), 'fail');
});

test('evaluateConductivity enforces ≤ 25 µS/cm inclusive', () => {
  assert.deepEqual(evaluateConductivity('18,5'), { value: 18.5, status: 'pass' });
  assert.deepEqual(evaluateConductivity('25'), { value: 25, status: 'pass' });
  assert.deepEqual(evaluateConductivity('25,01'), { value: 25.01, status: 'fail' });
  assert.deepEqual(evaluateConductivity('-1'), { value: null, status: null });
  assert.deepEqual(evaluateConductivity('bad'), { value: null, status: null });
});

test('buildPeriodicRecord allows partial subset and detects overall pass/fail', () => {
  const emptyRes = buildPeriodicRecord({
    date: '2026-12-15',
    phResult: '',
    phAnalyst: '',
    chlorineResult: '',
    chlorineAnalyst: '',
    tpc22Result: '',
    tpc22ReadInfo: '',
    tpc36Result: '',
    tpc36ReadInfo: '',
    notes: '',
  });
  assert.equal(emptyRes.ok, false);

  const weeklyPass = buildPeriodicRecord({
    date: '2026-12-15',
    phResult: '6,8',
    phAnalyst: 'Nguyễn Văn A',
    chlorineResult: '< 0,1',
    chlorineAnalyst: 'Nguyễn Văn A',
    tpc22Result: '',
    tpc22ReadInfo: '',
    tpc36Result: '',
    tpc36ReadInfo: '',
    notes: 'Kiểm định kỳ tuần',
    nowIso: '2026-12-15T08:00:00.000Z',
  });
  assert.equal(weeklyPass.ok, true);
  if (weeklyPass.ok) {
    assert.equal(weeklyPass.record.phStatus, 'pass');
    assert.equal(weeklyPass.record.chlorineStatus, 'pass');
    assert.equal(weeklyPass.record.tpc22Result, undefined);
    assert.equal(weeklyPass.record.overallStatus, 'pass');
  }

  const monthlyFail = buildPeriodicRecord({
    date: '2026-12-18',
    phResult: '6,5',
    phAnalyst: 'Trần B',
    chlorineResult: '0,05',
    chlorineAnalyst: 'Trần B',
    tpc22Result: '15',
    tpc22ReadInfo: '21/12 - Trần B',
    tpc36Result: '120',
    tpc36ReadInfo: '20/12 - Trần B',
    notes: 'Vượt ngưỡng TPC 36°C',
    nowIso: '2026-12-18T08:00:00.000Z',
  });
  assert.equal(monthlyFail.ok, true);
  if (monthlyFail.ok) {
    assert.equal(monthlyFail.record.tpc22Status, 'pass');
    assert.equal(monthlyFail.record.tpc36Status, 'fail');
    assert.equal(monthlyFail.record.overallStatus, 'fail');
  }
});

test('buildConductivityRecord validates inputs and maps into 31-day matrix', () => {
  const missingAnalyst = buildConductivityRecord({
    date: '2026-12-15',
    valueRaw: '12,4',
    analyst: '',
    notes: '',
  });
  assert.equal(missingAnalyst.ok, false);

  const r1 = buildConductivityRecord({
    date: '2026-12-15',
    valueRaw: '12,4',
    analyst: 'Lê C',
    notes: 'Sáng',
    nowIso: '2026-12-15T07:00:00.000Z',
  });
  const r2 = buildConductivityRecord({
    date: '2026-12-15',
    valueRaw: '26,2',
    analyst: 'Lê C',
    notes: 'Đo lại',
    nowIso: '2026-12-15T10:00:00.000Z',
  });
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, true);
  if (r1.ok && r2.ok) {
    const slots = buildMonthlyConductivitySlots([r1.record, r2.record], '2026-12');
    assert.equal(slots.length, 31);
    assert.equal(slots[14].day, 15);
    assert.equal(slots[14].record?.value, 26.2); // newest entry wins
    assert.equal(slots[14].record?.status, 'fail');
    assert.equal(slots[0].record, null);

    const filteredFail = filterConductivityRecords([r1.record, r2.record], {
      statusFilter: 'fail',
      searchQuery: 'đo lại',
    });
    assert.equal(filteredFail.length, 1);

    const csv = generateDistilledWaterCsv({ periodic: [], conductivity: [r1.record] });
    assert.ok(csv.startsWith('\uFEFF'));
    assert.ok(csv.includes(DISTILLED_WATER_FULL_REF));
    assert.ok(csv.includes('12,4'));
  }
});

test('filterPeriodicRecords filters by status and search text', () => {
  const p1 = buildPeriodicRecord({
    date: '2026-12-01',
    phResult: '6,5',
    phAnalyst: 'An',
    chlorineResult: '',
    chlorineAnalyst: '',
    tpc22Result: '',
    tpc22ReadInfo: '',
    tpc36Result: '',
    tpc36ReadInfo: '',
    notes: 'Ổn định',
  });
  const p2 = buildPeriodicRecord({
    date: '2026-12-08',
    phResult: '8,2',
    phAnalyst: 'Bình',
    chlorineResult: '',
    chlorineAnalyst: '',
    tpc22Result: '',
    tpc22ReadInfo: '',
    tpc36Result: '',
    tpc36ReadInfo: '',
    notes: 'pH cao',
  });
  assert.ok(p1.ok && p2.ok);
  if (p1.ok && p2.ok) {
    assert.equal(
      filterPeriodicRecords([p1.record, p2.record], { statusFilter: 'fail', searchQuery: '' }).length,
      1
    );
    assert.equal(
      filterPeriodicRecords([p1.record, p2.record], { statusFilter: 'all', searchQuery: 'bình' })
        .length,
      1
    );
  }
});
