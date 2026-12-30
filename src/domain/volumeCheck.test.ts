import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVolumeCheckRecordsFromBatch,
  computeVolumeDeviationPct,
  evaluateVolumeDeviation,
  filterVolumeCheckRecords,
  formatDeviationPctVi,
  generateVolumeChecksCsv,
  parseDecimalVi,
  VOLUME_CHECK_FULL_REF,
} from './volumeCheck';

test('parseDecimalVi parses Vietnamese comma and dot decimals cleanly', () => {
  assert.equal(parseDecimalVi('9,05'), 9.05);
  assert.equal(parseDecimalVi(' 10.25 '), 10.25);
  assert.ok(Number.isNaN(parseDecimalVi('')));
  assert.ok(Number.isNaN(parseDecimalVi('abc')));
});

test('computeVolumeDeviationPct and evaluateVolumeDeviation match BHVS 012/1 formula and ±2% boundary', () => {
  // Exact zero deviation
  assert.equal(computeVolumeDeviationPct(9, 9), 0);
  assert.deepEqual(evaluateVolumeDeviation(9, 9), { deviationPct: 0, status: 'pass' });

  // Evaporation loss: after < before => positive deviation
  assert.equal(computeVolumeDeviationPct(9, 8.85), 1.67);
  assert.deepEqual(evaluateVolumeDeviation(9, 8.85), { deviationPct: 1.67, status: 'pass' });

  // Condensation gain: after > before => negative deviation
  assert.equal(computeVolumeDeviationPct(9, 9.2), -2.22);
  assert.deepEqual(evaluateVolumeDeviation(9, 9.2), { deviationPct: -2.22, status: 'fail' });

  // Exact ±2.00% boundary passes
  assert.deepEqual(evaluateVolumeDeviation(10, 9.8), { deviationPct: 2, status: 'pass' });
  assert.deepEqual(evaluateVolumeDeviation(10, 10.2), { deviationPct: -2, status: 'pass' });

  // Just outside ±2% fails
  assert.deepEqual(evaluateVolumeDeviation(10, 9.79), { deviationPct: 2.1, status: 'fail' });
  assert.deepEqual(evaluateVolumeDeviation(10, 10.21), { deviationPct: -2.1, status: 'fail' });

  // Vietnamese comma strings
  assert.deepEqual(evaluateVolumeDeviation('9,00', '8,82'), { deviationPct: 2, status: 'pass' });

  // Invalid inputs guard
  assert.equal(computeVolumeDeviationPct(0, 9), null);
  assert.equal(computeVolumeDeviationPct(9, -1), null);
  assert.deepEqual(evaluateVolumeDeviation('', '9'), { deviationPct: null, status: null });
});

test('formatDeviationPctVi formats sign and Vietnamese decimal comma', () => {
  assert.equal(formatDeviationPctVi(1.67), '+1,67%');
  assert.equal(formatDeviationPctVi(-2.22), '-2,22%');
  assert.equal(formatDeviationPctVi(0), '0,00%');
  assert.equal(formatDeviationPctVi(null), '—');
});

test('buildVolumeCheckRecordsFromBatch validates batch fields and skips blank extra rows', () => {
  const missingMedium = buildVolumeCheckRecordsFromBatch({
    mediumName: '',
    date: '2026-12-28',
    totalTubesRaw: '100',
    testedCountRaw: '3',
    unit: 'g',
    inspector: 'KTV. An',
    rows: [{ rowKey: '1', tubeIndex: '1', beforeInput: '9', afterInput: '8.9', notes: '' }],
  });
  assert.equal(missingMedium.ok, false);

  const testedExceedsTotal = buildVolumeCheckRecordsFromBatch({
    mediumName: 'BPW 0,1%',
    date: '2026-12-28',
    totalTubesRaw: '2',
    testedCountRaw: '5',
    unit: 'g',
    inspector: 'KTV. An',
    rows: [{ rowKey: '1', tubeIndex: '1', beforeInput: '9', afterInput: '8.9', notes: '' }],
  });
  assert.equal(testedExceedsTotal.ok, false);

  const valid = buildVolumeCheckRecordsFromBatch({
    mediumName: 'Peptone Water 0,1% (BPW)',
    date: '2026-12-28',
    totalTubesRaw: '120',
    testedCountRaw: '3',
    unit: 'g',
    inspector: 'KTV. Minh',
    nowIso: '2026-12-28T08:00:00.000Z',
    rows: [
      { rowKey: '1', tubeIndex: '1', beforeInput: '9,00', afterInput: '8,90', notes: 'Ổn định' },
      { rowKey: '2', tubeIndex: '2', beforeInput: '9,00', afterInput: '8,70', notes: 'Hụt thể tích' },
      { rowKey: '3', tubeIndex: '3', beforeInput: '', afterInput: '', notes: '' },
    ],
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.records.length, 2);
    assert.equal(valid.records[0].status, 'pass');
    assert.equal(valid.records[0].deviationPct, 1.11);
    assert.equal(valid.records[1].status, 'fail');
    assert.equal(valid.records[1].deviationPct, 3.33);
  }
});

test('filterVolumeCheckRecords and generateVolumeChecksCsv work accurately', () => {
  const built = buildVolumeCheckRecordsFromBatch({
    lab: 'SHPT',
    mediumName: 'NaCl 0,85%',
    date: '2026-12-28',
    totalTubesRaw: '50',
    testedCountRaw: '2',
    unit: 'ml',
    inspector: 'KTV. Hoa',
    nowIso: '2026-12-28T09:00:00.000Z',
    rows: [
      { rowKey: '1', tubeIndex: '1', beforeInput: '9', afterInput: '8.95', notes: '' },
      { rowKey: '2', tubeIndex: '2', beforeInput: '9', afterInput: '9.3', notes: 'Kiểm tra nắp' },
    ],
  });
  assert.equal(built.ok, true);
  if (!built.ok) return;
  assert.equal(built.records[0].lab, 'SHPT');

  const wrongLab = filterVolumeCheckRecords(built.records, {
    labFilter: 'VSCĐ',
    mediumFilter: 'all',
    statusFilter: 'all',
    searchQuery: '',
  });
  assert.equal(wrongLab.length, 0);

  const failedOnly = filterVolumeCheckRecords(built.records, {
    labFilter: 'SHPT',
    mediumFilter: 'all',
    statusFilter: 'fail',
    searchQuery: '',
  });
  assert.equal(failedOnly.length, 1);
  assert.equal(failedOnly[0].tubeIndex, '2');

  const csv = generateVolumeChecksCsv(built.records);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes(VOLUME_CHECK_FULL_REF));
  assert.ok(csv.includes(',Labo,'));
  assert.ok(csv.includes('SHPT'));
  assert.ok(csv.includes('NaCl 0,85%'));
  assert.ok(csv.includes('Kiểm tra nắp'));
});
