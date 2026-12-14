import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonitoringCatalogOptions,
  buildTempRhStandardOptions,
  DEFAULT_EQUIPMENT_CATALOG,
  DEFAULT_PERSONNEL_CATALOG,
  evaluateCalibrationStatus,
  extractStandardLabScope,
  filterAreasByLabo,
  findAreaCodeConflict,
  findDuplicateAreaCodes,
  findDuplicateEquipmentCodes,
  findDuplicatePersonnelCodes,
  findEquipmentCodeConflict,
  findPersonnelCodeConflict,
  formatAreaCategoryLabels,
  formatPersonnelResponsibilities,
  formatStandardAreaSummary,
  formatStandardCategories,
  formatStandardParameters,
  formatStandardZoneScope,
  generateAreasCsv,
  generateStandardsCsv,
  getDefaultAcceptanceGroupForCategory,
  getDefaultLaboForLabScope,
  getLabScopeForLabo,
  hasAcceptanceCriterion,
  inferLaboFromAreaCode,
  ISO_STANDARDS_CATALOG,
  parsePersonnelResponsibilities,
  parseStandardParameters,
  parseTempRhLimitsFromText,
  resolveAreaLaboCode,
  PRESET_ACCEPTANCE_CRITERIA_GROUPS,
  PRESET_AREA_CODES,
  PRESET_AREA_NAMES,
  PRESET_PERSONNEL_CODES,
  PRESET_STANDARD_LAB_SCOPES,
  PRESET_STANDARD_LABOS,
  PRESET_STANDARD_PARAMETERS,
  resolveMonitoringTarget,
  slugifyAreaCodeToAsciiId,
  sortAreasByCodeAsc,
  sortPersonnelByCodeAsc,
  toggleAcceptanceCriterion,
  validateAreaDraft,
  validateEquipmentDraft,
  validatePersonnelDraft,
  validateStandardDraft,
} from './catalogData';
import {
  applyVietnameseTelexStep,
  stripVietnameseDiacritics,
} from './vietnameseTelex';
import {
  evaluateAirMicro,
  evaluateSurfaceMicro,
  evaluateTempRh,
  formatMassLimitsShort,
  formatOvenTempLimitsShort,
  formatUvLimitsShort,
  getDefaultMassLimits,
  getDefaultOvenTempLimits,
  getDefaultUvLimits,
  LAB_AREAS,
} from './isoRules';
import {
  applyAllExceedanceSuggestions,
  getSopExceedanceSuggestionsForCategories,
  hasExceedanceSuggestion,
  SOP_BRANCHES,
  toggleExceedanceSuggestion,
} from './sopData';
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

test('validateAreaDraft accepts Vietnamese diacritics & spaces, rejects invalid symbols/duplicates, and creates Firestore-safe ASCII IDs', () => {
  const badCode = validateAreaDraft(
    {
      code: 'PTN@VS#99',
      name: 'Phòng mới',
      labType: 'micro',
      categories: ['temp_rh'],
    },
    LAB_AREAS
  );
  assert.equal(badCode.ok, false);

  const dup = validateAreaDraft(
    {
      code: 'ptn-vs-01',
      name: 'Phòng trùng mã',
      labType: 'micro',
      categories: ['temp_rh'],
    },
    LAB_AREAS
  );
  assert.equal(dup.ok, false);
  if (!dup.ok) {
    assert.match(dup.error, /trùng lắp/i);
  }

  // findAreaCodeConflict & findDuplicateAreaCodes detect case/space-insensitive duplicates
  assert.equal(findAreaCodeConflict('  ptn-vs-01 ', LAB_AREAS)?.id, LAB_AREAS[0].id);
  assert.equal(findAreaCodeConflict('PTN-VS-01', LAB_AREAS, LAB_AREAS[0].id), null);
  const dupAreasMap = findDuplicateAreaCodes([
    LAB_AREAS[0],
    { ...LAB_AREAS[0], id: 'dup-area-2', code: 'ptn-vs-01', name: 'Phòng trùng tên' },
  ]);
  assert.equal(dupAreasMap.size, 1);
  assert.equal(Array.from(dupAreasMap.values())[0].length, 2);

  // findEquipmentCodeConflict & findDuplicateEquipmentCodes detect duplicate equipment codes
  assert.equal(
    findEquipmentCodeConflict(
      ` ${DEFAULT_EQUIPMENT_CATALOG[0].code.toLowerCase()} `,
      DEFAULT_EQUIPMENT_CATALOG
    )?.id,
    DEFAULT_EQUIPMENT_CATALOG[0].id
  );
  assert.equal(
    findEquipmentCodeConflict(
      DEFAULT_EQUIPMENT_CATALOG[0].code,
      DEFAULT_EQUIPMENT_CATALOG,
      DEFAULT_EQUIPMENT_CATALOG[0].id
    ),
    null
  );
  const dupEqMap = findDuplicateEquipmentCodes([
    DEFAULT_EQUIPMENT_CATALOG[0],
    { ...DEFAULT_EQUIPMENT_CATALOG[0], id: 'dup-eq-2', name: 'Thiết bị trùng' },
  ]);
  assert.equal(dupEqMap.size, 1);

  const vnCode = validateAreaDraft(
    {
      code: 'PTN-VSCĐ-04',
      name: 'Phòng Nuôi cấy Nấm men - Mốc',
      labType: 'micro',
      laboCode: 'VSCĐ',
      categories: ['temp_rh', 'air_micro'],
      tempRhZone: 'micro_testing',
      airZone: 'processing',
    },
    LAB_AREAS
  );
  assert.equal(vnCode.ok, true);
  if (vnCode.ok) {
    assert.equal(vnCode.area.code, 'PTN-VSCĐ-04');
    assert.equal(vnCode.area.id, 'area-ptn-vscd-04');
    assert.match(vnCode.area.id, /^[a-zA-Z0-9_-]+$/);
    assert.equal(vnCode.area.tempRhZone, 'micro_testing');
  }

  const vnSpaced = validateAreaDraft(
    {
      code: 'Phòng Cấy 01',
      name: 'Phòng Cấy vô trùng trung tâm',
      labType: 'micro',
      laboCode: 'VSCĐ',
      categories: ['temp_rh'],
    },
    LAB_AREAS
  );
  assert.equal(vnSpaced.ok, true);
  if (vnSpaced.ok) {
    assert.equal(vnSpaced.area.code, 'Phòng Cấy 01');
    assert.equal(vnSpaced.area.id, 'area-phong-cay-01');
    assert.match(vnSpaced.area.id, /^[a-zA-Z0-9_-]+$/);

    // Distinct Vietnamese code that maps to the same ASCII slug must produce a unique ID
    const sameAsciiSlug = validateAreaDraft(
      {
        code: 'Phong Cay 01',
        name: 'Phòng Cấy phụ trợ',
        labType: 'micro',
        categories: ['temp_rh'],
      },
      [...LAB_AREAS, vnSpaced.area]
    );
    assert.equal(sameAsciiSlug.ok, true);
    if (sameAsciiSlug.ok) {
      assert.equal(sameAsciiSlug.area.id, 'area-phong-cay-01-2');
    }
  }

  assert.equal(PRESET_AREA_CODES.length, 30);
  assert.equal(PRESET_AREA_CODES[0], 'VSCĐ-01');
  assert.equal(PRESET_AREA_CODES[9], 'VSCĐ-10');
  assert.equal(PRESET_AREA_CODES[10], 'SHPT-01');
  assert.equal(PRESET_AREA_CODES[19], 'SHPT-10');
  assert.equal(PRESET_AREA_CODES[20], 'HCCĐ-01');
  assert.equal(PRESET_AREA_CODES[24], 'HCCĐ-05');
  assert.equal(PRESET_AREA_CODES[25], 'PTTP-01');
  assert.equal(PRESET_AREA_CODES[29], 'PTTP-05');
  assert.equal(inferLaboFromAreaCode('VSCĐ-01'), 'VSCĐ');
  assert.equal(inferLaboFromAreaCode('SHPT-10'), 'SHPT');
  assert.equal(inferLaboFromAreaCode('HCCĐ-03'), 'HCCĐ');
  assert.equal(inferLaboFromAreaCode('PTTP-05'), 'PTTP');
  assert.equal(inferLaboFromAreaCode('PTN-VS-01'), null);

  assert.equal(PRESET_AREA_NAMES.length, 15);
  assert.equal(PRESET_AREA_NAMES[0], 'Chuẩn bị mẫu');
  assert.equal(PRESET_AREA_NAMES[9], 'Đệm');
  assert.equal(PRESET_AREA_NAMES[14], 'Khuếch đại');

  const customArea = validateAreaDraft(
    {
      code: 'VSCĐ-05',
      name: 'Đệm',
      labType: 'micro',
      laboCode: 'VSCĐ',
      categories: ['temp_rh', 'surface_micro', 'air_micro'],
      tempRhZone: 'micro_testing',
      surfaceZone: 'processing',
      airZone: 'processing',
      customTempRh: { minTempC: 19, maxTempC: 26, minRhPct: 40, maxRhPct: 65, maxRhStrict: false },
      customSurface: { maxTpcCfu: 3, maxMoldCfu: 2, strictLess: false },
      customAir: { settleMaxTpc: 4, samplerMaxTpc: 8, maxMold: 3, strictLess: false },
    },
    LAB_AREAS
  );
  assert.equal(customArea.ok, true);
  if (customArea.ok) {
    assert.deepEqual(customArea.area.customTempRh, {
      minTempC: 19,
      maxTempC: 26,
      minRhPct: 40,
      maxRhPct: 65,
      maxRhStrict: false,
    });
    const tempFail = evaluateTempRh({
      areaId: customArea.area.id,
      areaName: customArea.area.name,
      labType: 'micro',
      zoneType: 'micro_testing',
      temperatureC: 26.5,
      humidityPct: 55,
      shift: 'morning',
      equipmentCode: 'TH-01',
      customLimits: customArea.area.customTempRh,
    });
    assert.equal(tempFail.status, 'fail');
    const surfFail = evaluateSurfaceMicro({
      areaId: customArea.area.id,
      areaName: customArea.area.name,
      zoneType: 'processing',
      method: 'contact_plate',
      samplePoints: 3,
      tpcCfuPerCm2: 4,
      yeastMoldCfuPerCm2: 1,
      pathogenOrDnaDetected: false,
      disinfectionRef: 'HDVS 002',
      customLimits: customArea.area.customSurface,
    });
    assert.equal(surfFail.status, 'fail');
    const airPass = evaluateAirMicro({
      areaId: customArea.area.id,
      areaName: customArea.area.name,
      zoneType: 'processing',
      method: 'settle_plate',
      blankCfu: 0,
      tpcCount: 4,
      yeastMoldCount: 3,
      pathogenOrDnaDetected: false,
      exposureMinutes: 15,
      customLimits: customArea.area.customAir,
    });
    assert.equal(airPass.status, 'pass');
  }

  const badCustomTemp = validateAreaDraft(
    {
      code: 'VSCĐ-06',
      name: 'Cấy mẫu',
      labType: 'micro',
      categories: ['temp_rh'],
      customTempRh: { minTempC: 28, maxTempC: 25, minRhPct: null, maxRhPct: 70 },
    },
    LAB_AREAS
  );
  assert.equal(badCustomTemp.ok, false);
});

test('Vietnamese Telex input engine converts shapes, tones, undo keys, and diacritic stripping cleanly', () => {
  const typeTelex = (seq: string): string => {
    let val = '';
    for (const ch of seq) {
      val = applyVietnameseTelexStep(val, val + ch, val.length + 1).value;
    }
    return val;
  };

  assert.equal(typeTelex('PTN-VSCDD-01'), 'PTN-VSCĐ-01');
  assert.equal(typeTelex('Phofng Caays 01'), 'Phòng Cấy 01');
  assert.equal(typeTelex('KHO-MOOI-TRUOWFNG'), 'KHO-MÔI-TRƯỜNG');
  assert.equal(typeTelex('KHO-HOAS-01'), 'KHO-HÓA-01');
  // Undo double-key escape preserves literal ASCII when repeated
  assert.equal(typeTelex('ddd'), 'dd');
  // Standard ASCII codes remain intact
  assert.equal(typeTelex('PTN-VS-04'), 'PTN-VS-04');
  assert.equal(stripVietnameseDiacritics('Phòng Cấy VSCĐ-01'), 'Phong Cay VSCD-01');
  assert.equal(slugifyAreaCodeToAsciiId('Phòng Cấy VSCĐ/01'), 'phong-cay-vscd-01');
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
      role: 'labo_head',
      labScopes: ['HCCĐ', 'PTTP'],
      qualification: 'Giám sát',
      active: true,
    },
    DEFAULT_PERSONNEL_CATALOG
  );
  assert.equal(okPer.ok, true);
  if (okPer.ok) {
    assert.equal(okPer.person.role, 'labo_head');
    assert.deepEqual(okPer.person.labScopes, ['HCCĐ', 'PTTP']);
    assert.equal(okPer.person.labScope, 'chem');
    assert.equal(okPer.person.qualification, 'Giám sát');
  }

  const emptyScopes = validatePersonnelDraft(
    {
      code: 'NV-HH-04',
      fullName: 'KTV. Lê Minh',
      role: 'staff',
      labScopes: [],
      qualification: 'Kiểm soát FEC',
      active: true,
    },
    DEFAULT_PERSONNEL_CATALOG
  );
  assert.equal(emptyScopes.ok, false);

  assert.equal(PRESET_PERSONNEL_CODES.length, 20);
  assert.equal(PRESET_PERSONNEL_CODES[0], 'HCNSTP-01');
  assert.equal(PRESET_PERSONNEL_CODES[19], 'HCNSTP-20');

  const multiResp = formatPersonnelResponsibilities(['Giám sát', 'Phê duyệt kết quả & CAPA']);
  assert.equal(multiResp, 'Phê duyệt kết quả & CAPA · Giám sát');
  assert.deepEqual(parsePersonnelResponsibilities(multiResp), [
    'Phê duyệt kết quả & CAPA',
    'Giám sát',
  ]);

  const unassignedPer = validatePersonnelDraft(
    {
      code: '-',
      fullName: 'KTV. Trần Minh Khoa',
      role: 'staff',
      labScopes: ['VSCĐ'],
      qualification: 'Kiểm soát FEC',
      active: true,
    },
    DEFAULT_PERSONNEL_CATALOG
  );
  assert.equal(unassignedPer.ok, true);
  if (unassignedPer.ok) {
    assert.equal(unassignedPer.person.code, '-');
    assert.equal(unassignedPer.person.id, 'per-unassigned');
  }

  const firstHcnstp02 = validatePersonnelDraft(
    {
      code: 'HCNSTP-02',
      fullName: 'KTV. Nguyễn Văn A',
      role: 'staff',
      labScopes: ['VSCĐ'],
      qualification: 'Kiểm soát FEC',
      active: true,
    },
    DEFAULT_PERSONNEL_CATALOG
  );
  assert.equal(firstHcnstp02.ok, true);
  if (firstHcnstp02.ok) {
    const withFirst = [...DEFAULT_PERSONNEL_CATALOG, firstHcnstp02.person];
    // Duplicate code (case-insensitive) must be rejected with clear error
    const duplicateHcnstp02 = validatePersonnelDraft(
      {
        code: 'hcnstp-02',
        fullName: 'KTV. Nguyễn Văn B',
        role: 'staff',
        labScopes: ['SHPT'],
        qualification: 'Giám sát',
        active: true,
      },
      withFirst
    );
    assert.equal(duplicateHcnstp02.ok, false);
    if (!duplicateHcnstp02.ok) {
      assert.match(duplicateHcnstp02.error, /HCNSTP-02/);
      assert.match(duplicateHcnstp02.error, /trùng lắp/i);
      assert.match(duplicateHcnstp02.error, /Nguyễn Văn A/);
    }

    // Editing the same personnel record with its own code must succeed
    const selfEdit = validatePersonnelDraft(
      {
        id: firstHcnstp02.person.id,
        code: 'HCNSTP-02',
        fullName: 'KTV. Nguyễn Văn A (Cập nhật)',
        role: 'labo_head',
        labScopes: ['VSCĐ', 'SHPT'],
        qualification: 'Giám sát',
        active: true,
      },
      withFirst
    );
    assert.equal(selfEdit.ok, true);

    // Multiple unassigned ('-') personnel records remain allowed with unique IDs
    const secondUnassigned = validatePersonnelDraft(
      {
        code: '-',
        fullName: 'KTV. Trần Thị C',
        role: 'staff',
        labScopes: ['VSCĐ'],
        qualification: 'Kiểm soát FEC',
        active: true,
      },
      unassignedPer.ok ? [...withFirst, unassignedPer.person] : withFirst
    );
    assert.equal(secondUnassigned.ok, true);
    if (secondUnassigned.ok && unassignedPer.ok) {
      assert.notEqual(secondUnassigned.person.id, unassignedPer.person.id);
    }

    // findDuplicatePersonnelCodes & findPersonnelCodeConflict detect duplicates accurately
    assert.equal(
      findPersonnelCodeConflict('HCNSTP-02', withFirst)?.id,
      firstHcnstp02.person.id
    );
    assert.equal(
      findPersonnelCodeConflict('HCNSTP-02', withFirst, firstHcnstp02.person.id),
      null
    );
    const dupMap = findDuplicatePersonnelCodes([
      ...withFirst,
      { ...firstHcnstp02.person, id: 'per-dup-2', fullName: 'KTV. Trùng Mã' },
      { ...firstHcnstp02.person, id: 'per-u-1', code: '-' },
      { ...firstHcnstp02.person, id: 'per-u-2', code: '-' },
    ]);
    assert.equal(dupMap.size, 1);
    assert.equal(dupMap.get('HCNSTP-02')?.length, 2);
  }

  const sorted = sortPersonnelByCodeAsc([
    { ...DEFAULT_PERSONNEL_CATALOG[0], id: 'p-u', code: '-', fullName: 'Unassigned' },
    { ...DEFAULT_PERSONNEL_CATALOG[0], id: 'p-10', code: 'HCNSTP-10', fullName: 'Mười' },
    { ...DEFAULT_PERSONNEL_CATALOG[0], id: 'p-02', code: 'HCNSTP-02', fullName: 'Hai' },
    { ...DEFAULT_PERSONNEL_CATALOG[0], id: 'p-nv', code: 'NV-VS-01', fullName: 'NV' },
    { ...DEFAULT_PERSONNEL_CATALOG[0], id: 'p-01', code: 'HCNSTP-01', fullName: 'Một' },
  ]);
  assert.deepEqual(
    sorted.map((p) => p.code),
    ['HCNSTP-01', 'HCNSTP-02', 'HCNSTP-10', 'NV-VS-01', '-']
  );
});

test('ISO standards catalog covers the 4 active monitoring categories (excluding chem_comfort) and CSV export includes UTF-8 BOM', () => {
  const categories = new Set(ISO_STANDARDS_CATALOG.map((s) => s.category));
  assert.equal(categories.has('temp_rh'), true);
  assert.equal(categories.has('surface_micro'), true);
  assert.equal(categories.has('air_micro'), true);
  assert.equal(categories.has('uv_efficacy'), true);
  assert.equal(categories.has('chem_comfort'), false);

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

test('buildMonitoringCatalogOptions & resolveMonitoringTarget link areas and calibrated equipment dynamically', () => {
  const tempGroups = buildMonitoringCatalogOptions(LAB_AREAS, DEFAULT_EQUIPMENT_CATALOG, 'temp_rh');
  assert.equal(tempGroups.matchingAreas.length + tempGroups.otherAreas.length, LAB_AREAS.length);
  assert.equal(tempGroups.matchingEquipment.length, 4); // 4 thermo_hygrometers

  // Selecting an area auto-resolves its linked thermo_hygrometer
  const resolvedMediaStore = resolveMonitoringTarget(
    'vs-media-store',
    LAB_AREAS,
    DEFAULT_EQUIPMENT_CATALOG,
    'temp_rh'
  );
  assert.equal(resolvedMediaStore.area?.id, 'vs-media-store');
  assert.equal(resolvedMediaStore.selectedEquipment, null);
  assert.equal(resolvedMediaStore.recommendedEquipmentCode, 'TH-KHO-01');

  // Selecting an equipment item directly resolves its parent area and equipment code
  const resolvedEq = resolveMonitoringTarget(
    'eq::eq-th-03',
    LAB_AREAS,
    DEFAULT_EQUIPMENT_CATALOG,
    'temp_rh'
  );
  assert.equal(resolvedEq.selectedEquipment?.code, 'TH-HH-CAN');
  assert.equal(resolvedEq.area?.id, 'hh-balance-hplc');
  assert.equal(resolvedEq.recommendedEquipmentCode, 'TH-HH-CAN');

  // UV category resolves UV lamps from catalog
  const uvGroups = buildMonitoringCatalogOptions(LAB_AREAS, DEFAULT_EQUIPMENT_CATALOG, 'uv_efficacy');
  assert.equal(uvGroups.matchingEquipment.length, 1);
  assert.equal(uvGroups.matchingEquipment[0].code, 'UV-CAY-01');
});

test('validateStandardDraft validates required fields, preserves ID on edit, generates ASCII Firestore-safe IDs, and generateStandardsCsv exports UTF-8 BOM', () => {
  const missingCriteria = validateStandardDraft(
    {
      labType: 'micro',
      category: 'temp_rh',
      formCode: 'BM-VS-009/0',
      sopRef: 'HDVS 001 (§4.1)',
      parameterName: 'Nhiệt độ khu vực PCR',
      zoneScope: 'Phòng PCR',
      acceptanceCriteria: '',
      frequency: 'Hàng ngày',
      exceedanceAction: 'Điều chỉnh HVAC và ghi nhận lại',
    },
    ISO_STANDARDS_CATALOG
  );
  assert.equal(missingCriteria.ok, false);

  const created = validateStandardDraft(
    {
      labType: 'micro',
      category: 'air_micro',
      formCode: 'BHVS 001/4',
      sopRef: 'HDVS 001 - LBH: 08 (§4.4)',
      parameterName: 'Chênh áp phòng sạch PCR',
      zoneScope: 'Phòng Ly trích & Khuếch đại DNA',
      acceptanceCriteria: 'Chênh áp dương +10 đến +15 Pa',
      frequency: 'Hàng ngày (08:00 & 14:00)',
      exceedanceAction: 'Kiểm tra hệ thống lọc HEPA và hiệu chỉnh quạt cấp khí.',
    },
    ISO_STANDARDS_CATALOG
  );
  assert.equal(created.ok, true);
  if (created.ok) {
    assert.match(created.item.id, /^std-[a-z0-9_-]+$/);
    assert.equal(created.item.formCode, 'BHVS 001/4');

    // Duplicate formCode gets deduplicated ASCII ID
    const duplicate = validateStandardDraft(
      {
        labType: 'micro',
        category: 'air_micro',
        formCode: 'BHVS 001/4',
        sopRef: 'HDVS 001 (§4.4b)',
        parameterName: 'Chênh áp phòng Đệm',
        zoneScope: 'Phòng Đệm',
        acceptanceCriteria: '+5 đến +10 Pa',
        frequency: 'Hàng ngày',
        exceedanceAction: 'Báo bảo trì HVAC.',
      },
      [...ISO_STANDARDS_CATALOG, created.item]
    );
    assert.equal(duplicate.ok, true);
    if (duplicate.ok) {
      assert.notEqual(duplicate.item.id, created.item.id);
      assert.match(duplicate.item.id, /^std-[a-z0-9_-]+-2$/);
    }

    // Editing an existing standard preserves its exact ID
    const edited = validateStandardDraft(
      {
        id: 'std-vs-temp-1',
        labType: 'micro',
        category: 'temp_rh',
        formCode: 'BM-VS-001/0',
        sopRef: 'HDVS 001 - LBH: 09 (§4.1)',
        parameterName: 'Nhiệt độ & Độ ẩm khu vực thử nghiệm Vi sinh / SHPT',
        zoneScope: 'Phòng thử nghiệm Vi sinh, PCR',
        acceptanceCriteria: '18,0–26,0 °C · Độ ẩm ≤ 65,0 %RH',
        frequency: 'Hàng ngày (2 lần/ngày)',
        exceedanceAction: 'Bật máy hút ẩm, kiểm tra TPC & nấm mốc và theo dõi lại.',
      },
      ISO_STANDARDS_CATALOG
    );
    assert.equal(edited.ok, true);
    if (edited.ok) {
      assert.equal(edited.item.id, 'std-vs-temp-1');
      assert.equal(edited.item.acceptanceCriteria, '18,0–26,0 °C · Độ ẩm ≤ 65,0 %RH');
    }

    const csv = generateStandardsCsv([created.item]);
    assert.equal(csv.startsWith('\uFEFF'), true);
    assert.match(csv, /BHVS 001\/4/);
    assert.match(csv, /Chênh áp dương \+10 đến \+15 Pa/);
  }

  assert.deepEqual(PRESET_STANDARD_LABOS, ['VSCĐ', 'SHPT', 'HCCĐ', 'PTTP']);
  assert.deepEqual(PRESET_STANDARD_LAB_SCOPES, ['Sinh học', 'Hóa học']);
  assert.equal(PRESET_STANDARD_PARAMETERS.length, 11);
  assert.equal(PRESET_STANDARD_PARAMETERS[0], 'Nhiệt độ & Độ ẩm');
  assert.equal(PRESET_STANDARD_PARAMETERS.includes('DNA ngoại nhiễm'), true);

  const pttpStandard = validateStandardDraft(
    {
      labType: 'micro',
      laboCode: 'PTTP',
      category: 'temp_rh',
      formCode: 'BM-HH-002/0',
      sopRef: 'ISO 17025 §6.3',
      parameterName: 'Nhiệt độ',
      zoneScope: 'Hóa học',
      acceptanceCriteria: '20,0–25,0 °C',
      frequency: 'Hàng ngày',
      exceedanceAction: 'Tạm ngưng cân chuẩn và ổn định HVAC.',
    },
    ISO_STANDARDS_CATALOG
  );
  assert.equal(pttpStandard.ok, true);
  if (pttpStandard.ok) {
    assert.equal(pttpStandard.item.laboCode, 'PTTP');
    assert.equal(pttpStandard.item.labType, 'chem');
  }
});

test('validateAreaDraft and formatAreaCategoryLabels support splitting Nhiệt độ and Độ ẩm independently', () => {
  const tempOnly = validateAreaDraft(
    {
      code: 'VSCĐ-01',
      name: 'Chuẩn bị mẫu',
      labType: 'micro',
      laboCode: 'VSCĐ',
      categories: ['temp_rh', 'surface_micro'],
      monitorTemperature: true,
      monitorHumidity: false,
    },
    LAB_AREAS
  );
  assert.equal(tempOnly.ok, true);
  if (tempOnly.ok) {
    assert.equal(tempOnly.area.categories.includes('temp_rh'), true);
    assert.equal(tempOnly.area.monitorTemperature, true);
    assert.equal(tempOnly.area.monitorHumidity, false);
    assert.deepEqual(formatAreaCategoryLabels(tempOnly.area), [
      'Nhiệt độ',
      'Vi sinh bề mặt (BHVS 001/1)',
    ]);
  }

  const humidityOnly = validateAreaDraft(
    {
      code: 'SHPT-01',
      name: 'Ly trích mẫu',
      labType: 'micro',
      laboCode: 'SHPT',
      categories: [],
      monitorTemperature: false,
      monitorHumidity: true,
    },
    LAB_AREAS
  );
  assert.equal(humidityOnly.ok, true);
  if (humidityOnly.ok) {
    assert.equal(humidityOnly.area.categories.includes('temp_rh'), true);
    assert.equal(humidityOnly.area.monitorTemperature, false);
    assert.equal(humidityOnly.area.monitorHumidity, true);
    assert.deepEqual(formatAreaCategoryLabels(humidityOnly.area), ['Độ ẩm']);
  }

  const neitherSelected = validateAreaDraft(
    {
      code: 'HCCĐ-01',
      name: 'Đệm',
      labType: 'chem',
      laboCode: 'HCCĐ',
      categories: [],
      monitorTemperature: false,
      monitorHumidity: false,
    },
    LAB_AREAS
  );
  assert.equal(neitherSelected.ok, false);
});

test('validateAreaDraft and helpers support Khối lượng, UV, balance mass, and oven temperature thresholds', () => {
  assert.equal(formatUvLimitsShort(getDefaultUvLimits('uv_strict')), 'Giảm ≥ 90% · ≤ 1500 giờ');
  assert.equal(
    formatMassLimitsShort(getDefaultMassLimits('analytical_balance')),
    '± 0.2 mg · Quả chuẩn 100 g'
  );
  assert.equal(
    formatOvenTempLimitsShort(getDefaultOvenTempLimits('drying_oven_105')),
    'Đặt 105 °C · 103–107 °C'
  );

  // Standalone Khối lượng + Oven temp without room Temp/RH
  const balanceOvenArea = validateAreaDraft(
    {
      code: 'PTTP-05',
      name: 'Cân kỹ thuật & Tủ sấy',
      labType: 'chem',
      laboCode: 'PTTP',
      categories: [],
      monitorTemperature: false,
      monitorHumidity: false,
      monitorMass: true,
      monitorOvenTemp: true,
      massZone: 'precision_balance',
      customMass: { maxTolerance: 1.5, unit: 'mg', checkWeightG: 200 },
      ovenTempZone: 'drying_oven_105',
      customOvenTemp: { targetTempC: 105, minTempC: 103, maxTempC: 107 },
    },
    LAB_AREAS
  );
  assert.equal(balanceOvenArea.ok, true);
  if (balanceOvenArea.ok) {
    assert.equal(balanceOvenArea.area.monitorMass, true);
    assert.equal(balanceOvenArea.area.monitorOvenTemp, true);
    assert.equal(balanceOvenArea.area.monitorTemperature, false);
    assert.equal(balanceOvenArea.area.monitorHumidity, false);
    assert.deepEqual(formatAreaCategoryLabels(balanceOvenArea.area), [
      'Khối lượng',
      'Nhiệt độ tủ ấm/tủ sấy',
    ]);
    assert.deepEqual(balanceOvenArea.area.customMass, {
      maxTolerance: 1.5,
      unit: 'mg',
      checkWeightG: 200,
    });
    assert.deepEqual(balanceOvenArea.area.customOvenTemp, {
      targetTempC: 105,
      minTempC: 103,
      maxTempC: 107,
    });
  }

  // Invalid custom bounds are rejected
  const invalidUv = validateAreaDraft(
    {
      code: 'VSCĐ-09',
      name: 'Đèn UV thử nghiệm',
      labType: 'micro',
      categories: ['uv_efficacy'],
      uvZone: 'uv_standard',
      customUv: { minReductionPct: 120, maxLampHours: 2000 },
    },
    LAB_AREAS
  );
  assert.equal(invalidUv.ok, false);

  const invalidMass = validateAreaDraft(
    {
      code: 'PTTP-04',
      name: 'Cân phân tích 01',
      labType: 'chem',
      categories: [],
      monitorTemperature: false,
      monitorHumidity: false,
      monitorMass: true,
      customMass: { maxTolerance: 0, unit: 'mg', checkWeightG: 100 },
    },
    LAB_AREAS
  );
  assert.equal(invalidMass.ok, false);

  const invalidOven = validateAreaDraft(
    {
      code: 'VSCĐ-10',
      name: 'Tủ ấm 37 độ',
      labType: 'micro',
      categories: [],
      monitorTemperature: false,
      monitorHumidity: false,
      monitorOvenTemp: true,
      customOvenTemp: { targetTempC: 37, minTempC: 39, maxTempC: 36 },
    },
    LAB_AREAS
  );
  assert.equal(invalidOven.ok, false);
});

test('sortAreasByCodeAsc sorts area codes naturally in Vietnamese order and applies to CSV and monitoring options', () => {
  const unsorted = [
    { ...LAB_AREAS[0], id: 'a-10', code: 'VSCĐ-10', name: 'Khu 10' },
    { ...LAB_AREAS[0], id: 'a-blank', code: '-', name: 'Chưa gán' },
    { ...LAB_AREAS[0], id: 'a-02', code: 'VSCĐ-02', name: 'Khu 2' },
    { ...LAB_AREAS[0], id: 'a-hccd', code: 'HCCĐ-01', name: 'Hóa cơ bản' },
    { ...LAB_AREAS[0], id: 'a-01', code: 'VSCĐ-01', name: 'Khu 1' },
    { ...LAB_AREAS[0], id: 'a-shpt', code: 'SHPT-02', name: 'SHPT 2' },
  ];

  const sorted = sortAreasByCodeAsc(unsorted);
  assert.deepEqual(
    sorted.map((a) => a.code),
    ['HCCĐ-01', 'SHPT-02', 'VSCĐ-01', 'VSCĐ-02', 'VSCĐ-10', '-']
  );

  // CSV export rows follow sorted area code order
  const csvLines = generateAreasCsv(unsorted).replace(/^\uFEFF/, '').split('\r\n');
  assert.equal(csvLines[1].startsWith('HCCĐ-01,'), true);
  assert.equal(csvLines[2].startsWith('SHPT-02,'), true);
  assert.equal(csvLines[3].startsWith('VSCĐ-01,'), true);
  assert.equal(csvLines[4].startsWith('VSCĐ-02,'), true);
  assert.equal(csvLines[5].startsWith('VSCĐ-10,'), true);

  // Monitoring catalog options sort matchingAreas by code ascending
  const groups = buildMonitoringCatalogOptions(unsorted, DEFAULT_EQUIPMENT_CATALOG, 'temp_rh');
  assert.deepEqual(
    groups.matchingAreas.map((a) => a.code),
    ['HCCĐ-01', 'SHPT-02', 'VSCĐ-01', 'VSCĐ-02', 'VSCĐ-10', '-']
  );
});

test('standard multi-select parameters (merged Nhiệt độ & Độ ẩm) and multi-select areas format, parse, and validate cleanly', () => {
  const formattedParams = formatStandardParameters(['TPC', 'Nhiệt độ & Độ ẩm']);
  assert.equal(formattedParams, 'Nhiệt độ & Độ ẩm · TPC');

  const parsedFromText = parseStandardParameters(formattedParams);
  assert.deepEqual(parsedFromText.selected, ['Nhiệt độ & Độ ẩm', 'TPC']);
  assert.equal(parsedFromText.customLabel, '');

  const parsedLegacySplit = parseStandardParameters({ parameters: ['Nhiệt độ', 'Độ ẩm', 'TPC'] });
  assert.deepEqual(parsedLegacySplit.selected, ['Nhiệt độ & Độ ẩm', 'TPC']);
  assert.equal(parsedLegacySplit.customLabel, '');

  const parsedLegacy = parseStandardParameters('Nhiệt độ & Độ ẩm khu vực thử nghiệm Vi sinh');
  assert.deepEqual(parsedLegacy.selected, []);
  assert.equal(parsedLegacy.customLabel, 'Nhiệt độ & Độ ẩm khu vực thử nghiệm Vi sinh');

  const areaA = LAB_AREAS[0];
  const areaB = LAB_AREAS[1];
  const multiScope = formatStandardZoneScope(
    'Sinh học',
    [areaA.id, areaB.id],
    LAB_AREAS
  );
  assert.equal(multiScope, 'Sinh học · PTN-SHPT-02, PTN-VS-01');
  assert.equal(extractStandardLabScope(multiScope, 'micro', true), 'Sinh học');

  const saved = validateStandardDraft(
    {
      labType: 'micro',
      laboCode: 'VSCĐ',
      category: 'temp_rh',
      formCode: 'BMCL-05/23',
      sopRef: 'HDVS 001 (§4.1)',
      parameterName: formattedParams,
      parameters: ['Nhiệt độ & Độ ẩm', 'TPC'],
      zoneScope: multiScope,
      areaIds: [areaA.id, areaB.id],
      acceptanceCriteria: '18–27 °C · ≤ 70% RH',
      frequency: 'Hàng ngày',
      exceedanceAction: 'Điều chỉnh HVAC và ghi nhận lại.',
    },
    ISO_STANDARDS_CATALOG
  );
  assert.equal(saved.ok, true);
  if (saved.ok) {
    assert.deepEqual(saved.item.parameters, ['Nhiệt độ & Độ ẩm', 'TPC']);
    assert.deepEqual(saved.item.areaIds, [areaA.id, areaB.id]);
    assert.equal(saved.item.parameterName, 'Nhiệt độ & Độ ẩm · TPC');
    assert.equal(saved.item.zoneScope, 'Sinh học · PTN-SHPT-02, PTN-VS-01');
  }
});

test('PRESET_ACCEPTANCE_CRITERIA_GROUPS merges Nhiệt độ & Độ ẩm and toggles criteria cleanly', () => {
  const groupLabels = PRESET_ACCEPTANCE_CRITERIA_GROUPS.map((g) => g.label);
  assert.deepEqual(groupLabels, [
    'Nhiệt độ & Độ ẩm',
    'Vi sinh bề mặt',
    'Vi sinh không khí',
    'Hiệu năng đèn UV',
    'Chất lượng nước cất',
  ]);
  for (const group of PRESET_ACCEPTANCE_CRITERIA_GROUPS) {
    assert.ok(group.options.length >= 3, `Group ${group.label} should have preset options`);
  }

  const surfaceGroup = PRESET_ACCEPTANCE_CRITERIA_GROUPS[1];
  assert.equal(surfaceGroup.options.length, 3);
  assert.equal(
    surfaceGroup.options[0].label,
    'Tủ An toàn sinh học: < 1 CFU/cm² · VSV gây bệnh/DNA: Không có'
  );
  assert.equal(
    surfaceGroup.options[1].label,
    'Khu vực Chuẩn bị mẫu/Cấy mẫu: ≤ 5 CFU/cm² · VSV gây bệnh/DNA: Không có'
  );

  const tempRhGroup = PRESET_ACCEPTANCE_CRITERIA_GROUPS[0];
  assert.equal(tempRhGroup.options[0].label, 'Lab Sinh (18,0–27,0 °C)');
  assert.equal(
    tempRhGroup.options[1].label,
    'Lưu và bảo quản môi trường nuôi cấy chưa pha chế (10,0–30,0 °C)'
  );
  assert.equal(tempRhGroup.options[1].value, 'Nhiệt độ: 10,0–30,0 °C');
  assert.equal(tempRhGroup.options[2].label, 'Khu vực cân Lab Hóa (20,0–25,0 °C)');
  assert.equal(tempRhGroup.options[3].label, 'Lưu hóa chất & chất chuẩn (15,0–25,0 °C)');
  assert.equal(tempRhGroup.options.some((o) => o.id === 'temp-media-store'), false);
  assert.equal(tempRhGroup.options.some((o) => o.id === 'temp-fridge-2-8'), false);
  assert.equal(tempRhGroup.options.some((o) => o.id === 'temp-freezer-neg20'), false);
  assert.equal(tempRhGroup.options.some((o) => o.id === 'temp-incubator-37'), false);
  assert.equal(tempRhGroup.options.some((o) => o.id === 'temp-incubator-30'), false);
  assert.equal(tempRhGroup.options[4].label, 'Labo VSCĐ (≤ 70 %RH)');
  assert.equal(
    tempRhGroup.options[5].label,
    'Lưu và bảo quản môi trường nuôi cấy chưa pha chế/Hóa chất (< 60,0 %RH)'
  );
  assert.equal(tempRhGroup.options[6].label, 'Khu vực cân (35,0–60,0 %RH)');
  assert.equal(tempRhGroup.options[7].label, 'Labo SHPT (40,0–65,0 %RH)');

  const tempOpt = tempRhGroup.options[0].value;
  const rhOpt = tempRhGroup.options.find((o) => o.id === 'rh-lab-70')!.value;
  const waterOpt = PRESET_ACCEPTANCE_CRITERIA_GROUPS[4].options[0].value;

  let val = toggleAcceptanceCriterion('', tempOpt);
  assert.equal(val, tempOpt);
  assert.equal(hasAcceptanceCriterion(val, tempOpt), true);

  val = toggleAcceptanceCriterion(val, rhOpt);
  assert.equal(val, `${tempOpt} · ${rhOpt}`);
  assert.equal(hasAcceptanceCriterion(val, tempOpt), true);
  assert.equal(hasAcceptanceCriterion(val, rhOpt), true);

  val = toggleAcceptanceCriterion(val, waterOpt);
  assert.equal(hasAcceptanceCriterion(val, waterOpt), true);

  // Removing the middle item preserves leading & trailing items cleanly
  val = toggleAcceptanceCriterion(val, rhOpt);
  assert.equal(val, `${tempOpt} · ${waterOpt}`);
  assert.equal(hasAcceptanceCriterion(val, rhOpt), false);

  // Removing remaining items returns empty string
  val = toggleAcceptanceCriterion(val, tempOpt);
  assert.equal(val, waterOpt);
  val = toggleAcceptanceCriterion(val, waterOpt);
  assert.equal(val, '');

  assert.equal(getDefaultAcceptanceGroupForCategory('temp_rh'), 'temp_rh');
  assert.equal(getDefaultAcceptanceGroupForCategory('surface_micro'), 'surface_micro');
  assert.equal(getDefaultAcceptanceGroupForCategory('air_micro'), 'air_micro');
  assert.equal(getDefaultAcceptanceGroupForCategory('uv_efficacy'), 'uv_efficacy');

  // Multi-category validation rejects empty categories and preserves multiple categories
  const emptyCatResult = validateStandardDraft(
    {
      labType: 'micro',
      laboCode: 'VSCĐ',
      category: 'temp_rh',
      categories: [],
      formCode: 'BM-MULTI-01',
      sopRef: 'HDVS 001',
      parameterName: 'Nhiệt độ · Độ ẩm',
      parameters: ['Nhiệt độ', 'Độ ẩm'],
      zoneScope: 'Sinh học',
      acceptanceCriteria: 'Nhiệt độ: 18,0–27,0 °C',
      frequency: 'Hàng ngày',
      exceedanceAction: 'Kiểm tra và lập CAPA',
    },
    ISO_STANDARDS_CATALOG
  );
  assert.equal(emptyCatResult.ok, false);

  const multiCatResult = validateStandardDraft(
    {
      labType: 'micro',
      laboCode: 'VSCĐ',
      category: 'temp_rh',
      categories: ['temp_rh', 'surface_micro', 'air_micro', 'uv_efficacy'],
      formCode: 'BM-MULTI-01',
      sopRef: 'HDVS 001',
      parameterName: 'Nhiệt độ · Độ ẩm',
      parameters: ['Nhiệt độ', 'Độ ẩm'],
      zoneScope: 'Sinh học',
      acceptanceCriteria: 'Nhiệt độ: 18,0–27,0 °C',
      frequency: 'Hàng ngày',
      exceedanceAction: 'Kiểm tra và lập CAPA',
    },
    ISO_STANDARDS_CATALOG
  );
  assert.equal(multiCatResult.ok, true);
  if (multiCatResult.ok) {
    assert.equal(multiCatResult.item.category, 'temp_rh');
    assert.deepEqual(multiCatResult.item.categories, [
      'temp_rh',
      'surface_micro',
      'air_micro',
      'uv_efficacy',
    ]);
  }
});

test('filterAreasByLabo, Lab/Labo sync helpers, and Standards table formatters work accurately', () => {
  assert.equal(getLabScopeForLabo('VSCĐ'), 'Sinh học');
  assert.equal(getLabScopeForLabo('SHPT'), 'Sinh học');
  assert.equal(getLabScopeForLabo('HCCĐ'), 'Hóa học');
  assert.equal(getLabScopeForLabo('PTTP'), 'Hóa học');
  assert.equal(getDefaultLaboForLabScope('Sinh học'), 'VSCĐ');
  assert.equal(getDefaultLaboForLabScope('Hóa học'), 'HCCĐ');

  const vscdAreas = filterAreasByLabo(LAB_AREAS, 'VSCĐ');
  const shptAreas = filterAreasByLabo(LAB_AREAS, 'SHPT');
  const hccdAreas = filterAreasByLabo(LAB_AREAS, 'HCCĐ');
  const pttpAreas = filterAreasByLabo(LAB_AREAS, 'PTTP');

  assert.equal(vscdAreas.length, 5);
  assert.ok(vscdAreas.every((a) => resolveAreaLaboCode(a) === 'VSCĐ'));
  assert.deepEqual(
    shptAreas.map((a) => a.code),
    ['PTN-SHPT-02']
  );
  assert.deepEqual(
    hccdAreas.map((a) => a.code),
    ['KHO-HH-CRM', 'PTN-HH-01']
  );
  assert.deepEqual(
    pttpAreas.map((a) => a.code),
    ['PTN-HH-CAN']
  );

  // Fallback labo resolution when laboCode is omitted
  const inferredShpt = resolveAreaLaboCode({
    ...LAB_AREAS[0],
    code: 'SHPT-03',
    laboCode: undefined,
  });
  assert.equal(inferredShpt, 'SHPT');

  const multiStd = {
    ...ISO_STANDARDS_CATALOG[0],
    categories: ['temp_rh', 'surface_micro', 'uv_efficacy'] as ('temp_rh' | 'surface_micro' | 'uv_efficacy')[],
    areaIds: ['vs-testing-1', 'vs-media-store'],
  };
  assert.deepEqual(formatStandardCategories(multiStd), [
    'Nhiệt độ & Độ ẩm',
    'Vi sinh bề mặt',
    'Hiệu năng đèn UV',
  ]);
  assert.deepEqual(formatStandardAreaSummary(multiStd, LAB_AREAS), [
    'KHO-MT-01 — Kho Môi trường chưa pha & Hóa chất Vi sinh',
    'PTN-VS-01 — Phòng Thử nghiệm Vi sinh chính',
  ]);

  // Legacy standard without areaIds falls back to zoneScope and single category
  assert.deepEqual(formatStandardCategories(ISO_STANDARDS_CATALOG[2]), ['Vi sinh bề mặt']);
  assert.deepEqual(formatStandardAreaSummary(ISO_STANDARDS_CATALOG[0], LAB_AREAS), [
    ISO_STANDARDS_CATALOG[0].zoneScope,
  ]);
});

test('SOP-linked exceedance suggestions map each monitoring category to Quy trình and toggle/apply cleanly', () => {
  assert.equal(SOP_BRANCHES.length, 4);

  const tempSuggestions = getSopExceedanceSuggestionsForCategories(['temp_rh']);
  assert.equal(tempSuggestions.length, 3);
  assert.equal(
    tempSuggestions[0].value,
    'RH > 70%: Tăng cường kiểm tra TPC và Nấm mốc/men.'
  );
  assert.equal(
    tempSuggestions[2].value,
    'RH vượt ngưỡng (35–60%): Tạm ngưng cân, kiểm tra lại độ ổn định.'
  );

  const surfSuggestions = getSopExceedanceSuggestionsForCategories(['surface_micro']);
  assert.equal(surfSuggestions.length, 1);
  assert.match(surfSuggestions[0].value, /HDVS 002/);

  const airSuggestions = getSopExceedanceSuggestionsForCategories(['air_micro']);
  assert.equal(airSuggestions.length, 4);
  assert.match(airSuggestions[0].value, /Chiếu UV/);

  const uvSuggestions = getSopExceedanceSuggestionsForCategories(['uv_efficacy']);
  assert.equal(uvSuggestions.length, 1);
  assert.match(uvSuggestions[0].value, /bóng đèn UV mới/);

  // Multi-category combination includes suggestions from all selected categories in order
  const multiSuggestions = getSopExceedanceSuggestionsForCategories([
    'surface_micro',
    'uv_efficacy',
  ]);
  assert.equal(multiSuggestions.length, 2);
  assert.equal(multiSuggestions[0].category, 'surface_micro');
  assert.equal(multiSuggestions[1].category, 'uv_efficacy');

  // Toggle add & remove preserves other selections cleanly
  let actionText = toggleExceedanceSuggestion('', tempSuggestions[0].value);
  assert.equal(hasExceedanceSuggestion(actionText, tempSuggestions[0].value), true);
  actionText = toggleExceedanceSuggestion(actionText, tempSuggestions[1].value);
  assert.equal(
    actionText,
    `${tempSuggestions[0].value} · ${tempSuggestions[1].value}`
  );
  actionText = toggleExceedanceSuggestion(actionText, tempSuggestions[0].value);
  assert.equal(actionText, tempSuggestions[1].value);

  // Apply all adds missing suggestions without duplicating existing ones
  const allApplied = applyAllExceedanceSuggestions(actionText, tempSuggestions);
  for (const s of tempSuggestions) {
    assert.equal(hasExceedanceSuggestion(allApplied, s.value), true);
  }
});

test('buildTempRhStandardOptions and parseTempRhLimitsFromText link Ngưỡng tham chiếu to Area Temp/RH selector', () => {
  const opts = buildTempRhStandardOptions(ISO_STANDARDS_CATALOG, LAB_AREAS);
  assert.equal(opts.length, 3);
  assert.equal(opts[0].value, 'std::std-vs-temp-1');
  assert.deepEqual(opts[0].limits, {
    minTempC: 18,
    maxTempC: 27,
    minRhPct: null,
    maxRhPct: 70,
    maxRhStrict: false,
  });

  assert.equal(opts[1].value, 'std::std-vs-temp-2');
  assert.deepEqual(opts[1].limits, {
    minTempC: null,
    maxTempC: 25,
    minRhPct: null,
    maxRhPct: 60,
    maxRhStrict: true,
  });

  const parsedBalance = parseTempRhLimitsFromText(
    'Nhiệt độ: 20,0–25,0 °C · Độ ẩm: 35,0–60,0 %RH',
    'chem_balance_instrument'
  );
  assert.deepEqual(parsedBalance, {
    minTempC: 20,
    maxTempC: 25,
    minRhPct: 35,
    maxRhPct: 60,
    maxRhStrict: false,
  });

  const parsedCustomStorage = parseTempRhLimitsFromText(
    'Nhiệt độ: 10,0–30,0 °C · Độ ẩm: < 60,0 %RH',
    'storage_media_chem'
  );
  assert.deepEqual(parsedCustomStorage, {
    minTempC: 10,
    maxTempC: 30,
    minRhPct: null,
    maxRhPct: 60,
    maxRhStrict: true,
  });
});








