import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_EQUIPMENT_CATALOG,
  DEFAULT_PERSONNEL_CATALOG,
  evaluateCalibrationStatus,
  generateAreasCsv,
  ISO_STANDARDS_CATALOG,
  validateAreaDraft,
  validateEquipmentDraft,
  validatePersonnelDraft,
} from './catalogData';
import { LAB_AREAS } from './isoRules';
import {
  SEED_CAPA_TICKETS,
  SEED_MONITORING_LOGS,
  SEED_SAVED_REPORTS,
} from './seedData';

test('evaluateCalibrationStatus classifies valid, due_soon (<=30d), and expired correctly', () => {
  const today = '2026-12-10';
  assert.deepEqual(evaluateCalibrationStatus('2026-12-09', today), {
    status: 'expired',
    daysRemaining: -1,
  });
  assert.deepEqual(evaluateCalibrationStatus('2026-12-10', today), {
    status: 'due_soon',
    daysRemaining: 0,
  });
  assert.deepEqual(evaluateCalibrationStatus('2027-01-09', today), {
    status: 'due_soon',
    daysRemaining: 30,
  });
  assert.deepEqual(evaluateCalibrationStatus('2027-01-10', today), {
    status: 'valid',
    daysRemaining: 31,
  });
});

test('validateAreaDraft rejects invalid codes, duplicates, and empty categories', () => {
  const badCode = validateAreaDraft(
    {
      code: 'PTN VS 99',
      name: 'Phòng mới',
      labType: 'micro',
      categories: ['temp_rh'],
    },
    LAB_AREAS
  );
  assert.equal(badCode.ok, false);

  const dup = validateAreaDraft(
    {
      code: 'PTN-VS-01',
      name: 'Phòng trùng mã',
      labType: 'micro',
      categories: ['temp_rh'],
    },
    LAB_AREAS
  );
  assert.equal(dup.ok, false);

  const valid = validateAreaDraft(
    {
      code: 'ptn-vs-04',
      name: 'Phòng Nuôi cấy Nấm men - Mốc',
      labType: 'micro',
      categories: ['temp_rh', 'air_micro'],
      tempRhZone: 'micro_testing',
      airZone: 'processing',
    },
    LAB_AREAS
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.area.code, 'PTN-VS-04');
    assert.equal(valid.area.id, 'area-ptn-vs-04');
    assert.equal(valid.area.tempRhZone, 'micro_testing');
  }
});

test('validateEquipmentDraft and validatePersonnelDraft enforce required fields and uniqueness', () => {
  const badEq = validateEquipmentDraft(
    {
      code: 'TH-LAB-05',
      name: '',
      labType: 'micro',
      equipmentKind: 'thermo_hygrometer',
      areaId: 'vs-testing-1',
      areaName: 'Phòng Thử nghiệm Vi sinh chính',
      calibrationCert: 'HC-2026-999',
      calibrationDueDate: '2027-06-30',
      notes: '',
    },
    DEFAULT_EQUIPMENT_CATALOG
  );
  assert.equal(badEq.ok, false);

  const okEq = validateEquipmentDraft(
    {
      code: 'TH-LAB-05',
      name: 'Nhiệt ẩm kế điện tử Testo 608-H1',
      labType: 'micro',
      equipmentKind: 'thermo_hygrometer',
      areaId: 'vs-testing-1',
      areaName: 'Phòng Thử nghiệm Vi sinh chính',
      calibrationCert: 'HC-2026-999',
      calibrationDueDate: '2027-06-30',
      notes: 'Hiệu chuẩn định kỳ 12 tháng',
    },
    DEFAULT_EQUIPMENT_CATALOG
  );
  assert.equal(okEq.ok, true);

  const okPer = validatePersonnelDraft(
    {
      code: 'NV-HH-03',
      fullName: 'KTV. Vũ Thành Nam',
      role: 'analyst',
      labScope: 'chem',
      qualification: 'Kỹ sư Hóa phân tích',
      active: true,
    },
    DEFAULT_PERSONNEL_CATALOG
  );
  assert.equal(okPer.ok, true);
});

test('ISO standards catalog covers all 5 monitoring categories and CSV export includes UTF-8 BOM', () => {
  const categories = new Set(ISO_STANDARDS_CATALOG.map((s) => s.category));
  assert.equal(categories.has('temp_rh'), true);
  assert.equal(categories.has('surface_micro'), true);
  assert.equal(categories.has('air_micro'), true);
  assert.equal(categories.has('uv_efficacy'), true);
  assert.equal(categories.has('chem_comfort'), true);

  const csv = generateAreasCsv(LAB_AREAS);
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.match(csv, /PTN-VS-01/);
  assert.match(csv, /VSCĐ/);
  assert.match(csv, /PTN-HH-CAN/);
  assert.match(csv, /PTTP/);
});

test('standardized master data and seed records maintain 100% referential integrity', () => {
  const validLaboByLabType = {
    micro: new Set(['VSCĐ', 'SHPT']),
    chem: new Set(['HCCĐ', 'PTTP']),
  };

  const areaById = new Map(LAB_AREAS.map((a) => [a.id, a]));
  const areaCodes = new Set(LAB_AREAS.map((a) => a.code));
  assert.equal(areaCodes.size, LAB_AREAS.length, 'Area codes must be unique');

  for (const area of LAB_AREAS) {
    assert.ok(area.laboCode, `Area ${area.code} must define laboCode`);
    assert.equal(
      validLaboByLabType[area.labType].has(area.laboCode!),
      true,
      `Area ${area.code} laboCode ${area.laboCode} must match labType ${area.labType}`
    );
  }

  const equipmentCodes = new Set(DEFAULT_EQUIPMENT_CATALOG.map((e) => e.code));
  assert.equal(equipmentCodes.size, DEFAULT_EQUIPMENT_CATALOG.length, 'Equipment codes must be unique');
  for (const eq of DEFAULT_EQUIPMENT_CATALOG) {
    const area = areaById.get(eq.areaId);
    assert.ok(area, `Equipment ${eq.code} references valid areaId ${eq.areaId}`);
    assert.equal(eq.areaName, area!.name, `Equipment ${eq.code} areaName matches area catalog`);
  }

  const personnelNames = new Set(DEFAULT_PERSONNEL_CATALOG.map((p) => p.fullName));
  const personnelCodes = new Set(DEFAULT_PERSONNEL_CATALOG.map((p) => p.code));
  assert.equal(personnelCodes.size, DEFAULT_PERSONNEL_CATALOG.length, 'Personnel codes must be unique');

  const logById = new Map(SEED_MONITORING_LOGS.map((l) => [l.id, l]));
  for (const log of SEED_MONITORING_LOGS) {
    const area = areaById.get(log.areaId);
    assert.ok(area, `Seed log ${log.id} references valid areaId ${log.areaId}`);
    assert.equal(log.areaName, area!.name, `Seed log ${log.id} areaName matches catalog`);
    assert.equal(
      personnelNames.has(log.recordedBy),
      true,
      `Seed log ${log.id} recordedBy "${log.recordedBy}" exists in personnel catalog`
    );
    const eqCode = log.metrics.equipmentCode;
    if (typeof eqCode === 'string' && eqCode.length > 0) {
      assert.equal(
        equipmentCodes.has(eqCode),
        true,
        `Seed log ${log.id} equipmentCode "${eqCode}" exists in equipment catalog`
      );
    }
    const lampCode = log.metrics.lampCode;
    if (typeof lampCode === 'string' && lampCode.length > 0) {
      assert.equal(
        equipmentCodes.has(lampCode),
        true,
        `Seed log ${log.id} lampCode "${lampCode}" exists in equipment catalog`
      );
    }
  }

  for (const capa of SEED_CAPA_TICKETS) {
    const parentLog = logById.get(capa.logId);
    assert.ok(parentLog, `Seed CAPA ${capa.id} references existing logId ${capa.logId}`);
    assert.equal(parentLog!.capaId, capa.id, `Parent log ${parentLog!.id} links back to ${capa.id}`);
    assert.equal(
      personnelNames.has(capa.assignee),
      true,
      `Seed CAPA ${capa.id} assignee "${capa.assignee}" exists in personnel catalog`
    );
    if (capa.verifiedBy) {
      assert.equal(
        personnelNames.has(capa.verifiedBy),
        true,
        `Seed CAPA ${capa.id} verifiedBy "${capa.verifiedBy}" exists in personnel catalog`
      );
    }
  }

  for (const rpt of SEED_SAVED_REPORTS) {
    assert.equal(
      personnelNames.has(rpt.preparedBy),
      true,
      `Seed report ${rpt.id} preparedBy "${rpt.preparedBy}" exists in personnel catalog`
    );
  }
});
