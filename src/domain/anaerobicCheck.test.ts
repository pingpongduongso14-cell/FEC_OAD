import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANAEROBIC_FULL_REF,
  buildAnaerobicCheckRecord,
  createEmptyAnaerobicRow,
  evaluateAnaerobicConclusion,
  evaluateBiologicalIndicator,
  evaluateChemicalIndicator,
  filterAnaerobicRecords,
  generateAnaerobicCsv,
} from './anaerobicCheck';

test('evaluateChemicalIndicator checks color shift criterion', () => {
  assert.equal(evaluateChemicalIndicator('yes'), 'pass');
  assert.equal(evaluateChemicalIndicator('no'), 'fail');
  assert.equal(evaluateChemicalIndicator(''), null);
});

test('evaluateBiologicalIndicator enforces neg no_growth and pos growth', () => {
  assert.equal(evaluateBiologicalIndicator('no_growth', 'growth'), 'pass');
  assert.equal(evaluateBiologicalIndicator('growth', 'growth'), 'fail');
  assert.equal(evaluateBiologicalIndicator('no_growth', 'no_growth'), 'fail');
  assert.equal(evaluateBiologicalIndicator('growth', 'no_growth'), 'fail');
  assert.equal(evaluateBiologicalIndicator('no_growth', ''), null);
  assert.equal(evaluateBiologicalIndicator('', ''), null);
});

test('evaluateAnaerobicConclusion combines chemical and biological indicators', () => {
  assert.equal(evaluateAnaerobicConclusion('pass', 'pass'), 'pass');
  assert.equal(evaluateAnaerobicConclusion('fail', 'pass'), 'fail');
  assert.equal(evaluateAnaerobicConclusion('pass', 'fail'), 'fail');
  assert.equal(evaluateAnaerobicConclusion('fail', null), 'fail');
  assert.equal(evaluateAnaerobicConclusion('pass', null), null);
});

test('buildAnaerobicCheckRecord validates required controls and computes overall conclusion', () => {
  const incomplete = buildAnaerobicCheckRecord({
    labo: 'VSCĐ',
    gasPackName: 'AnaeroGen',
    gasPackManufacturer: 'Oxoid',
    gasPackLot: 'AG-01',
    gasPackExpiry: '2027-06-30',
    chemIndicatorName: 'Resazurin strip',
    chemIndicatorManufacturer: 'Oxoid',
    chemIndicatorLot: 'CI-01',
    chemIndicatorExpiry: '2027-06-30',
    negStrainLot: 'PA-01',
    posStrainLot: 'CS-01',
    mediaName: 'TSA',
    mediaManufacturer: 'Merck',
    mediaLot: 'M-01',
    mediaPrepLot: 'P-01',
    useJar: true,
    jarCode: 'BU-01',
    useIncubator: false,
    incubatorCode: '',
    rows: [
      {
        ...createEmptyAnaerobicRow('2026-12-20T09:00', 'An'),
        chemicalObs: 'yes',
        negControlObs: 'no_growth',
        posControlObs: '',
      },
    ],
  });
  assert.equal(incomplete.ok, false);

  const built = buildAnaerobicCheckRecord({
    labo: 'VSCĐ',
    gasPackName: 'AnaeroGen 2.5L',
    gasPackManufacturer: 'Oxoid',
    gasPackLot: 'AG-2612',
    gasPackExpiry: '2027-08-31',
    chemIndicatorName: 'Anaerobic Indicator BR0055B',
    chemIndicatorManufacturer: 'Oxoid',
    chemIndicatorLot: 'CI-2605',
    chemIndicatorExpiry: '2027-08-31',
    negStrainLot: 'PA-9027-01',
    posStrainLot: 'CS-19404-02',
    mediaName: 'Tryptic Soy Agar (TSA)',
    mediaManufacturer: 'Merck',
    mediaLot: 'MK-991',
    mediaPrepLot: 'TSA-191226',
    useJar: true,
    jarCode: 'BU-02',
    useIncubator: true,
    incubatorCode: 'TU-37-01',
    rows: [
      {
        ...createEmptyAnaerobicRow('2026-12-20T09:00', 'Nguyễn Minh Anh'),
        chemicalObs: 'yes',
        negControlObs: 'no_growth',
        posControlObs: 'growth',
      },
      {
        ...createEmptyAnaerobicRow('2026-12-21T09:00', 'Trần Bình'),
        chemicalObs: 'no',
        negControlObs: 'no_growth',
        posControlObs: 'growth',
      },
      createEmptyAnaerobicRow('2026-12-22T09:00', ''),
    ],
  });
  assert.equal(built.ok, true);
  if (built.ok) {
    assert.equal(built.record.rows.length, 2);
    assert.equal(built.record.rows[0].conclusion, 'pass');
    assert.equal(built.record.rows[1].conclusion, 'fail');
    assert.equal(built.record.overallStatus, 'fail');

    const filtered = filterAnaerobicRecords([built.record], {
      statusFilter: 'fail',
      searchQuery: 'bu-02',
    });
    assert.equal(filtered.length, 1);

    const csv = generateAnaerobicCsv([built.record]);
    assert.ok(csv.startsWith('\uFEFF'));
    assert.ok(csv.includes('AnaeroGen 2.5L'));
    assert.ok(csv.includes('Không PT'));
    assert.ok(ANAEROBIC_FULL_REF.includes('BMVS 021/18'));
  }
});
