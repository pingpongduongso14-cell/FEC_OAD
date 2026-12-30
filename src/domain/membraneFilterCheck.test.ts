import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMembraneFilterRecord,
  computePrRatio,
  createEmptyMembraneRow,
  evaluateOverallMembraneStatus,
  evaluatePrRatio,
  evaluateRowProductivity,
  evaluateTextCriterion,
  filterMembraneFilterRecords,
  formatPrVi,
  generateMembraneFilterCsv,
} from './membraneFilterCheck';

test('computePrRatio calculates Ns/No accurately and handles invalid inputs', () => {
  assert.equal(computePrRatio(100, 92), 0.92);
  assert.equal(computePrRatio(80, 100), 1.25);
  assert.equal(computePrRatio(50, 0), 0);
  assert.equal(computePrRatio(0, 50), null);
  assert.equal(computePrRatio(-10, 50), null);
});

test('evaluatePrRatio enforces strict 0.7 < Pr < 1.4', () => {
  assert.equal(evaluatePrRatio(0.69), 'fail');
  assert.equal(evaluatePrRatio(0.7), 'fail');
  assert.equal(evaluatePrRatio(0.71), 'pass');
  assert.equal(evaluatePrRatio(1.0), 'pass');
  assert.equal(evaluatePrRatio(1.39), 'pass');
  assert.equal(evaluatePrRatio(1.4), 'fail');
  assert.equal(evaluatePrRatio(1.5), 'fail');
  assert.equal(evaluatePrRatio(null), null);
});

test('evaluateRowProductivity parses Vietnamese comma decimals and flags bad values', () => {
  const ok = evaluateRowProductivity('100', '92,5');
  assert.equal(ok.invalidInput, false);
  assert.equal(ok.pr, 0.93);
  assert.equal(ok.prStatus, 'pass');
  assert.equal(formatPrVi(ok.pr), '0,93');

  const badNo = evaluateRowProductivity('0', '50');
  assert.equal(badNo.invalidInput, true);

  const partial = evaluateRowProductivity('100', '');
  assert.equal(partial.invalidInput, false);
  assert.equal(partial.pr, null);
});

test('evaluateTextCriterion and evaluateOverallMembraneStatus combine criteria properly', () => {
  assert.equal(evaluateTextCriterion('Đ'), 'pass');
  assert.equal(evaluateTextCriterion('Đạt'), 'pass');
  assert.equal(evaluateTextCriterion('K'), 'fail');
  assert.equal(evaluateTextCriterion('Không đạt'), 'fail');
  assert.equal(evaluateTextCriterion('Không mọc'), null);

  assert.equal(
    evaluateOverallMembraneStatus('no', [
      { prStatus: 'pass', selectivityStatus: 'pass', specificityStatus: 'pass' },
    ]),
    'fail'
  );
  assert.equal(
    evaluateOverallMembraneStatus('yes', [
      { prStatus: 'pass', selectivityStatus: 'fail', specificityStatus: 'pass' },
    ]),
    'fail'
  );
  assert.equal(
    evaluateOverallMembraneStatus('yes', [
      { prStatus: 'pass', selectivityStatus: 'pass', specificityStatus: null },
    ]),
    'pass'
  );
});

test('buildMembraneFilterRecord validates required fields and builds record cleanly', () => {
  const missingLot = buildMembraneFilterRecord({
    filterLot: '',
    manufacturer: 'Sartorius',
    sterile: 'yes',
    targetStrain: 'E. coli ATCC 25922',
    targetLot: 'L01',
    selectivityStrain: '',
    selectivityLot: '',
    specificityStrain: '',
    specificityLot: '',
    criteriaText: '',
    mediumName: 'TSA',
    rows: [
      { ...createEmptyMembraneRow('2026-12-20'), noInput: '100', nsInput: '95' },
    ],
    mediaProductivity: 'TSA',
    mediaSelectivity: '',
    mediaSpecificity: '',
    mediaNotes: '',
    prepDateProductivity: '2026-12-19',
    prepDateSelectivity: '',
    prepDateSpecificity: '',
    prepDateNotes: '',
    analyst: 'Nguyễn An',
  });
  assert.equal(missingLot.ok, false);

  const built = buildMembraneFilterRecord({
    filterLot: 'MF-2026-08',
    manufacturer: 'Millipore',
    sterile: 'yes',
    targetStrain: 'E. coli ATCC 25922',
    targetLot: 'EC-01',
    selectivityStrain: 'B. subtilis ATCC 6633',
    selectivityLot: 'BS-01',
    specificityStrain: 'E. aerogenes ATCC 13048',
    specificityLot: 'EA-01',
    criteriaText: 'ISO 7704',
    mediumName: 'Chromogenic Coliform Agar (CCA)',
    rows: [
      {
        ...createEmptyMembraneRow('2026-12-20'),
        readDate: '2026-12-21',
        noInput: '100',
        nsInput: '88',
        selectivity: 'Đạt',
        specificity: 'Đạt',
        notes: 'Mọc điển hình',
      },
      {
        ...createEmptyMembraneRow('2026-12-20'),
        readDate: '2026-12-21',
        noInput: '100',
        nsInput: '65',
        selectivity: 'Đạt',
        specificity: 'Đạt',
        notes: 'Thấp hơn 0.7',
      },
      createEmptyMembraneRow('2026-12-20'), // blank row ignored
    ],
    mediaProductivity: 'TSA',
    mediaSelectivity: 'CCA',
    mediaSpecificity: 'CCA',
    mediaNotes: '',
    prepDateProductivity: '2026-12-19',
    prepDateSelectivity: '2026-12-19',
    prepDateSpecificity: '2026-12-19',
    prepDateNotes: '',
    analyst: 'Nguyễn An',
  });
  assert.equal(built.ok, true);
  if (built.ok) {
    assert.equal(built.record.rows.length, 2);
    assert.equal(built.record.rows[0].pr, 0.88);
    assert.equal(built.record.rows[0].prStatus, 'pass');
    assert.equal(built.record.rows[1].pr, 0.65);
    assert.equal(built.record.rows[1].prStatus, 'fail');
    assert.equal(built.record.overallStatus, 'fail');

    const filtered = filterMembraneFilterRecords([built.record], {
      statusFilter: 'fail',
      searchQuery: 'millipore',
    });
    assert.equal(filtered.length, 1);

    const csv = generateMembraneFilterCsv([built.record]);
    assert.ok(csv.startsWith('\uFEFF'));
    assert.ok(csv.includes('MF-2026-08'));
    assert.ok(csv.includes('0,88'));
  }
});
