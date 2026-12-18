import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeSingleControlItemIntoArea } from './controlItemSave';
import { LabAreaConfig } from './types';

test('saves a single control item on a new area and merges subsequent items without overwriting previous ones', () => {
  const existingAreas: LabAreaConfig[] = [];

  // 1. Missing area code/name returns Vietnamese validation error
  const invalid = mergeSingleControlItemIntoArea(
    {
      section: 'temp_rh',
      code: '',
      name: 'Cấy mẫu',
      labType: 'micro',
      laboCode: 'VSCĐ',
      monitorTemperature: true,
      monitorHumidity: true,
      tempRhZone: 'micro_testing',
      customTempRh: { minTempC: 18, maxTempC: 27, minRhPct: null, maxRhPct: 70 },
      sectionAssignments: {},
    },
    existingAreas
  );
  assert.equal(invalid.ok, false);

  // 2. Save ONLY Temp & RH on brand new area VSCĐ-07
  const step1 = mergeSingleControlItemIntoArea(
    {
      section: 'temp_rh',
      code: 'VSCĐ-07',
      name: 'Cấy mẫu',
      labType: 'micro',
      laboCode: 'VSCĐ',
      monitorTemperature: true,
      monitorHumidity: true,
      tempRhZone: 'micro_testing',
      customTempRh: { minTempC: 18, maxTempC: 27, minRhPct: null, maxRhPct: 70 },
      sectionAssignments: {
        tempRhFrequency: 'Hàng ngày (1 lần/ngày)',
        tempRhEquipmentName: 'TH-VS-03/Extech',
        tempRhPerformerName: 'KTV. Nguyễn Minh Anh',
        tempRhApproverName: 'TS. Vũ Đình Long',
      },
    },
    existingAreas
  );
  assert.equal(step1.ok, true);
  if (!step1.ok) return;
  assert.equal(step1.isUpdate, false);
  assert.deepEqual(step1.area.categories, ['temp_rh']);
  assert.equal(step1.area.assignments?.tempRhEquipmentName, 'TH-VS-03/Extech');
  assert.equal(step1.area.assignments?.surfaceFrequency, undefined);

  const afterStep1 = [step1.area];

  // 3. Save Surface Micro on same area -> merges while keeping Temp & RH intact
  const step2 = mergeSingleControlItemIntoArea(
    {
      section: 'surface_micro',
      editingAreaId: step1.area.id,
      code: 'VSCĐ-07',
      name: 'Cấy mẫu',
      labType: 'micro',
      laboCode: 'VSCĐ',
      surfaceZone: 'processing',
      customSurface: { maxTpcCfu: 5, maxMoldCfu: 5, strictLess: false },
      sectionAssignments: {
        surfaceSamplingMethod: 'Tăm bông (100 cm², 10 mL dịch)',
        surfaceParameters: ['TPC', 'E. coli'],
        surfaceParameterThresholds: { 'E. coli': 'Không phát hiện (KPH)' },
        surfaceFrequency: 'Định kỳ hàng tháng',
        surfacePerformerName: 'KTV. Phạm Gia Huy',
      },
    },
    afterStep1
  );
  assert.equal(step2.ok, true);
  if (!step2.ok) return;
  assert.equal(step2.isUpdate, true);
  assert.deepEqual(step2.area.categories, ['temp_rh', 'surface_micro']);
  assert.equal(step2.area.assignments?.tempRhEquipmentName, 'TH-VS-03/Extech');
  assert.equal(step2.area.assignments?.tempRhFrequency, 'Hàng ngày (1 lần/ngày)');
  assert.equal(
    step2.area.assignments?.surfaceSamplingMethod,
    'Tăm bông (100 cm², 10 mL dịch)'
  );
  assert.deepEqual(step2.area.assignments?.surfaceParameters, ['TPC', 'E. coli']);
  assert.equal(step2.area.assignments?.surfaceFrequency, 'Định kỳ hàng tháng');

  const afterStep2 = [step2.area];

  // 4. Save Air Micro & UV Efficacy sequentially without losing Temp/RH or Surface
  const step3 = mergeSingleControlItemIntoArea(
    {
      section: 'air_micro',
      code: 'VSCĐ-07',
      name: 'Cấy mẫu',
      labType: 'micro',
      laboCode: 'VSCĐ',
      airZone: 'processing',
      customAir: { settleMaxTpc: 5, samplerMaxTpc: 10, maxMold: 5, strictLess: false },
      sectionAssignments: {
        airSamplingMethod: 'Hút bụi máy lấy mẫu không khí (CFU/m³)',
        airFrequency: 'Định kỳ hàng tháng',
        airApproverName: 'TS. Vũ Đình Long',
      },
    },
    afterStep2
  );
  assert.equal(step3.ok, true);
  if (!step3.ok) return;
  assert.deepEqual(step3.area.categories, ['temp_rh', 'surface_micro', 'air_micro']);
  assert.equal(
    step3.area.assignments?.surfaceSamplingMethod,
    'Tăm bông (100 cm², 10 mL dịch)'
  );
  assert.equal(
    step3.area.assignments?.airSamplingMethod,
    'Hút bụi máy lấy mẫu không khí (CFU/m³)'
  );

  const step4 = mergeSingleControlItemIntoArea(
    {
      section: 'uv_efficacy',
      code: 'VSCĐ-07',
      name: 'Cấy mẫu',
      labType: 'micro',
      laboCode: 'VSCĐ',
      uvZone: 'uv_standard',
      customUv: { minReductionPct: 80, maxLampHours: 2500 },
      sectionAssignments: {
        uvStrainAtccCode: 'ATCC 25922 (E. coli)',
        uvFrequency: '6 tháng / lần',
      },
    },
    [step3.area]
  );
  assert.equal(step4.ok, true);
  if (!step4.ok) return;
  assert.deepEqual(step4.area.categories, ['temp_rh', 'surface_micro', 'air_micro', 'uv_efficacy']);
  assert.equal(step4.area.assignments?.tempRhEquipmentName, 'TH-VS-03/Extech');
  assert.equal(step4.area.assignments?.surfaceFrequency, 'Định kỳ hàng tháng');
  assert.equal(step4.area.assignments?.airApproverName, 'TS. Vũ Đình Long');
  assert.equal(step4.area.assignments?.uvStrainAtccCode, 'ATCC 25922 (E. coli)');

  // 5. Re-saving Temp/RH with cleared approver clears ONLY tempRhApproverName, keeping other items intact
  const step5 = mergeSingleControlItemIntoArea(
    {
      section: 'temp_rh',
      editingAreaId: step4.area.id,
      code: 'VSCĐ-07',
      name: 'Cấy mẫu',
      labType: 'micro',
      laboCode: 'VSCĐ',
      monitorTemperature: true,
      monitorHumidity: false,
      tempRhZone: 'micro_testing',
      customTempRh: { minTempC: 20, maxTempC: 25, minRhPct: null, maxRhPct: 70 },
      sectionAssignments: {
        tempRhFrequency: 'Mỗi ca thử nghiệm',
        tempRhEquipmentName: 'TH-VS-05/Extech',
      },
    },
    [step4.area]
  );
  assert.equal(step5.ok, true);
  if (!step5.ok) return;
  assert.equal(step5.area.monitorHumidity, false);
  assert.equal(step5.area.assignments?.tempRhEquipmentName, 'TH-VS-05/Extech');
  assert.equal(step5.area.assignments?.tempRhApproverName, undefined);
  assert.equal(step5.area.assignments?.surfaceFrequency, 'Định kỳ hàng tháng');
  assert.equal(step5.area.assignments?.uvStrainAtccCode, 'ATCC 25922 (E. coli)');
});

test('persists independent per-location and per-BSC sampling methods for surface and air control items without cross-overwrite', async () => {
  const { buildAreaCatalogPayload } = await import('./firestoreSyncPayloads');

  const surfSaved = mergeSingleControlItemIntoArea(
    {
      section: 'surface_micro',
      code: 'VSCĐ-08',
      name: 'Phòng Cấy Mẫu Độc Lập',
      labType: 'micro',
      laboCode: 'VSCĐ',
      surfaceZone: 'processing',
      customSurface: { maxTpcCfu: 5, maxMoldCfu: 5, strictLess: false },
      sectionAssignments: {
        surfaceLocations: ['VT 1: Bàn cấy 1', 'VT 2: Kệ mẫu'],
        surfaceBscCodes: ['BSC-II-01', 'BSC-II-02'],
        surfaceLocationSamplingMethods: {
          'VT 1': 'Đĩa tiếp xúc (RODAC / Contact Plate 25 cm²)',
          'VT 2': 'Tăm bông (Swab) diện tích 100 cm²',
        },
        surfaceBscSamplingMethods: {
          'BSC-II-01': 'Gạc vải / Sponge bề mặt lớn',
          'BSC-II-02': 'Đĩa tiếp xúc (RODAC / Contact Plate 25 cm²)',
        },
        surfaceSamplingMethod: 'Đĩa tiếp xúc (RODAC / Contact Plate 25 cm²)',
      },
    },
    []
  );
  assert.equal(surfSaved.ok, true);
  if (!surfSaved.ok) return;

  assert.deepEqual(surfSaved.area.assignments?.surfaceLocationSamplingMethods, {
    'VT 1': 'Đĩa tiếp xúc (RODAC / Contact Plate 25 cm²)',
    'VT 2': 'Tăm bông (Swab) diện tích 100 cm²',
  });
  assert.deepEqual(surfSaved.area.assignments?.surfaceBscSamplingMethods, {
    'BSC-II-01': 'Gạc vải / Sponge bề mặt lớn',
    'BSC-II-02': 'Đĩa tiếp xúc (RODAC / Contact Plate 25 cm²)',
  });

  const airSaved = mergeSingleControlItemIntoArea(
    {
      section: 'air_micro',
      editingAreaId: surfSaved.area.id,
      code: 'VSCĐ-08',
      name: 'Phòng Cấy Mẫu Độc Lập',
      labType: 'micro',
      laboCode: 'VSCĐ',
      airZone: 'processing',
      customAir: { settleMaxTpc: 5, samplerMaxTpc: 10, maxMold: 5, strictLess: false },
      sectionAssignments: {
        airLocations: ['VT 1: Tâm phòng', 'VT 2: Gần cửa gió'],
        airBscCodes: ['BSC-II-01'],
        airLocationSamplingMethods: {
          'VT 1': 'Lắng bụi (Settle plate 15–30 phút)',
          'VT 2': 'Hút bụi máy lấy mẫu không khí (Air Sampler)',
        },
        airBscSamplingMethods: {
          'BSC-II-01': 'Lắng bụi tủ an toàn sinh học (30 phút)',
        },
      },
    },
    [surfSaved.area]
  );
  assert.equal(airSaved.ok, true);
  if (!airSaved.ok) return;

  // Surface per-item methods remain completely untouched after saving Air
  assert.deepEqual(airSaved.area.assignments?.surfaceLocationSamplingMethods, {
    'VT 1': 'Đĩa tiếp xúc (RODAC / Contact Plate 25 cm²)',
    'VT 2': 'Tăm bông (Swab) diện tích 100 cm²',
  });
  assert.deepEqual(airSaved.area.assignments?.surfaceBscSamplingMethods, {
    'BSC-II-01': 'Gạc vải / Sponge bề mặt lớn',
    'BSC-II-02': 'Đĩa tiếp xúc (RODAC / Contact Plate 25 cm²)',
  });
  assert.deepEqual(airSaved.area.assignments?.airLocationSamplingMethods, {
    'VT 1': 'Lắng bụi (Settle plate 15–30 phút)',
    'VT 2': 'Hút bụi máy lấy mẫu không khí (Air Sampler)',
  });
  assert.deepEqual(airSaved.area.assignments?.airBscSamplingMethods, {
    'BSC-II-01': 'Lắng bụi tủ an toàn sinh học (30 phút)',
  });

  // Firestore payload preserves all 4 maps while staying within <= 20 top-level payload keys
  const payload = buildAreaCatalogPayload(airSaved.area);
  assert.ok(Object.keys(payload).length <= 20);
  const assignPayload = payload.assignments as Record<string, unknown>;
  assert.deepEqual(assignPayload.surfaceLocationSamplingMethods, {
    'VT 1': 'Đĩa tiếp xúc (RODAC / Contact Plate 25 cm²)',
    'VT 2': 'Tăm bông (Swab) diện tích 100 cm²',
  });
  assert.deepEqual(assignPayload.surfaceBscSamplingMethods, {
    'BSC-II-01': 'Gạc vải / Sponge bề mặt lớn',
    'BSC-II-02': 'Đĩa tiếp xúc (RODAC / Contact Plate 25 cm²)',
  });
  assert.deepEqual(assignPayload.airLocationSamplingMethods, {
    'VT 1': 'Lắng bụi (Settle plate 15–30 phút)',
    'VT 2': 'Hút bụi máy lấy mẫu không khí (Air Sampler)',
  });
  assert.deepEqual(assignPayload.airBscSamplingMethods, {
    'BSC-II-01': 'Lắng bụi tủ an toàn sinh học (30 phút)',
  });
});

test('persists shared location sampling method across all VT 1..N while keeping BSC sampling methods independent', async () => {
  const { buildAreaCatalogPayload } = await import('./firestoreSyncPayloads');

  const surfSaved = mergeSingleControlItemIntoArea(
    {
      section: 'surface_micro',
      code: 'VSCĐ-11',
      name: 'Phòng Cấy Mẫu KT Chung VT',
      labType: 'micro',
      laboCode: 'VSCĐ',
      surfaceZone: 'processing',
      customSurface: { maxTpcCfu: 5, maxMoldCfu: 5, strictLess: false },
      sectionAssignments: {
        surfaceLocations: ['VT 1: Bàn cấy 1', 'VT 2: Bàn cấy 2', 'VT 3: Kệ mẫu'],
        surfaceLocationSamplingMethod: 'Tăm bông (Swab) diện tích 100 cm²',
        surfaceBscCodes: ['BSC-II-01', 'BSC-II-02'],
        surfaceBscSamplingMethods: {
          'BSC-II-01': 'Đĩa tiếp xúc (RODAC / Contact Plate 25 cm²)',
          'BSC-II-02': 'Gạc vải / Sponge bề mặt lớn',
        },
      },
    },
    []
  );
  assert.equal(surfSaved.ok, true);
  if (!surfSaved.ok) return;

  assert.equal(
    surfSaved.area.assignments?.surfaceLocationSamplingMethod,
    'Tăm bông (Swab) diện tích 100 cm²'
  );
  assert.deepEqual(surfSaved.area.assignments?.surfaceBscSamplingMethods, {
    'BSC-II-01': 'Đĩa tiếp xúc (RODAC / Contact Plate 25 cm²)',
    'BSC-II-02': 'Gạc vải / Sponge bề mặt lớn',
  });

  const airSaved = mergeSingleControlItemIntoArea(
    {
      section: 'air_micro',
      editingAreaId: surfSaved.area.id,
      code: 'VSCĐ-11',
      name: 'Phòng Cấy Mẫu KT Chung VT',
      labType: 'micro',
      laboCode: 'VSCĐ',
      airZone: 'processing',
      customAir: { settleMaxTpc: 5, samplerMaxTpc: 10, maxMold: 5, strictLess: false },
      sectionAssignments: {
        airLocations: ['VT 1: Tâm phòng', 'VT 2: Cửa gió', 'VT 3: Góc bàn'],
        airLocationSamplingMethod: 'Lắng bụi (Settle plate 15–30 phút)',
        airBscCodes: ['BSC-II-01'],
        airBscSamplingMethods: {
          'BSC-II-01': 'Hút bụi máy lấy mẫu không khí (Air Sampler)',
        },
      },
    },
    [surfSaved.area]
  );
  assert.equal(airSaved.ok, true);
  if (!airSaved.ok) return;

  assert.equal(
    airSaved.area.assignments?.surfaceLocationSamplingMethod,
    'Tăm bông (Swab) diện tích 100 cm²'
  );
  assert.equal(
    airSaved.area.assignments?.airLocationSamplingMethod,
    'Lắng bụi (Settle plate 15–30 phút)'
  );
  assert.deepEqual(airSaved.area.assignments?.airBscSamplingMethods, {
    'BSC-II-01': 'Hút bụi máy lấy mẫu không khí (Air Sampler)',
  });

  const payload = buildAreaCatalogPayload(airSaved.area);
  assert.ok(Object.keys(payload).length <= 20);
  const assignPayload = payload.assignments as Record<string, unknown>;
  assert.equal(
    assignPayload.surfaceLocationSamplingMethod,
    'Tăm bông (Swab) diện tích 100 cm²'
  );
  assert.equal(
    assignPayload.airLocationSamplingMethod,
    'Lắng bụi (Settle plate 15–30 phút)'
  );
  assert.deepEqual(assignPayload.surfaceBscSamplingMethods, {
    'BSC-II-01': 'Đĩa tiếp xúc (RODAC / Contact Plate 25 cm²)',
    'BSC-II-02': 'Gạc vải / Sponge bề mặt lớn',
  });
  assert.deepEqual(assignPayload.airBscSamplingMethods, {
    'BSC-II-01': 'Hút bụi máy lấy mẫu không khí (Air Sampler)',
  });
});

test('builds, selects all, toggles, and persists Mức chấp nhận acceptance criteria for surface, air, and UV control items', async () => {
  const {
    buildAcceptanceCriteriaSuggestions,
    applyAllAcceptanceSuggestions,
    toggleAcceptanceSuggestion,
    hasAcceptanceSuggestion,
  } = await import('./sopData');
  const { buildAreaCatalogPayload } = await import('./firestoreSyncPayloads');

  const surfSuggestions = buildAcceptanceCriteriaSuggestions('surface_micro', [
    { id: 'bsc', label: 'Tủ ATSH (< 1 CFU/cm²)' },
    { id: 'processing', label: 'Chuẩn bị / Cấy mẫu (≤ 5 CFU/cm²)' },
    { id: 'other', label: 'Khu vực khác (≤ 10 CFU/cm²)' },
  ]);
  assert.equal(surfSuggestions.length, 4);
  const surfAll = applyAllAcceptanceSuggestions('', surfSuggestions);
  for (const s of surfSuggestions) {
    assert.equal(hasAcceptanceSuggestion(surfAll, s.value), true);
  }
  const surfAfterToggleOff = toggleAcceptanceSuggestion(surfAll, surfSuggestions[0].value);
  assert.equal(hasAcceptanceSuggestion(surfAfterToggleOff, surfSuggestions[0].value), false);
  assert.equal(hasAcceptanceSuggestion(surfAfterToggleOff, surfSuggestions[1].value), true);

  const airSuggestions = buildAcceptanceCriteriaSuggestions('air_micro', [
    { id: 'bsc', label: 'Tủ ATSH (< 1 CFU/30p | < 1 CFU/m³)' },
  ]);
  assert.ok(airSuggestions.some((s) => s.value.includes('Mẫu trắng')));
  const airAll = applyAllAcceptanceSuggestions('', airSuggestions);

  const uvSuggestions = buildAcceptanceCriteriaSuggestions('uv_efficacy', [
    { id: 'uv_standard', label: 'Phòng cấy chuẩn (≥ 80% · ≤ 2500 giờ)' },
  ]);
  assert.ok(uvSuggestions.some((s) => s.value.includes('HDVS 001 §5')));
  const uvAll = applyAllAcceptanceSuggestions('', uvSuggestions);

  const s1 = mergeSingleControlItemIntoArea(
    {
      section: 'surface_micro',
      code: 'VSCĐ-15',
      name: 'Phòng Mức Chấp Nhận',
      labType: 'micro',
      laboCode: 'VSCĐ',
      surfaceZone: 'processing',
      sectionAssignments: { surfaceAcceptanceCriteria: surfAll },
    },
    []
  );
  assert.equal(s1.ok, true);
  if (!s1.ok) return;
  assert.equal(s1.area.assignments?.surfaceAcceptanceCriteria, surfAll);

  const s2 = mergeSingleControlItemIntoArea(
    {
      section: 'air_micro',
      editingAreaId: s1.area.id,
      code: 'VSCĐ-15',
      name: 'Phòng Mức Chấp Nhận',
      labType: 'micro',
      laboCode: 'VSCĐ',
      airZone: 'processing',
      sectionAssignments: { airAcceptanceCriteria: airAll },
    },
    [s1.area]
  );
  assert.equal(s2.ok, true);
  if (!s2.ok) return;

  const s3 = mergeSingleControlItemIntoArea(
    {
      section: 'uv_efficacy',
      editingAreaId: s2.area.id,
      code: 'VSCĐ-15',
      name: 'Phòng Mức Chấp Nhận',
      labType: 'micro',
      laboCode: 'VSCĐ',
      uvZone: 'uv_standard',
      sectionAssignments: { uvAcceptanceCriteria: uvAll },
    },
    [s2.area]
  );
  assert.equal(s3.ok, true);
  if (!s3.ok) return;
  assert.equal(s3.area.assignments?.surfaceAcceptanceCriteria, surfAll);
  assert.equal(s3.area.assignments?.airAcceptanceCriteria, airAll);
  assert.equal(s3.area.assignments?.uvAcceptanceCriteria, uvAll);

  const payload = buildAreaCatalogPayload(s3.area);
  assert.ok(Object.keys(payload).length <= 20);
  const assignPayload = payload.assignments as Record<string, unknown>;
  assert.equal(assignPayload.surfaceAcceptanceCriteria, surfAll);
  assert.equal(assignPayload.airAcceptanceCriteria, airAll);
  assert.equal(assignPayload.uvAcceptanceCriteria, uvAll);
});

test('persists surfacePresetId across single surface_micro save and Firestore catalog payload', async () => {
  const { buildAreaCatalogPayload } = await import('./firestoreSyncPayloads');

  const saved = mergeSingleControlItemIntoArea(
    {
      section: 'surface_micro',
      code: 'VSCĐ-18',
      name: 'Phòng Cấy ISO 7',
      labType: 'micro',
      laboCode: 'VSCĐ',
      surfaceZone: 'processing',
      customSurface: { maxTpcCfu: 3, maxMoldCfu: 2, strictLess: false },
      sectionAssignments: {
        surfacePresetId: 'surf_iso7_custom',
        surfaceAcceptanceCriteria: 'Phòng sạch ISO 7 (TPC ≤ 3 · Nấm ≤ 2 CFU/cm²)',
      },
    },
    []
  );
  assert.equal(saved.ok, true);
  if (!saved.ok) return;
  assert.equal(saved.area.assignments?.surfacePresetId, 'surf_iso7_custom');
  assert.deepEqual(saved.area.customSurface, {
    maxTpcCfu: 3,
    maxMoldCfu: 2,
    strictLess: false,
  });

  const payload = buildAreaCatalogPayload(saved.area);
  assert.ok(Object.keys(payload).length <= 20);
  const assignPayload = payload.assignments as Record<string, unknown>;
  assert.equal(assignPayload.surfacePresetId, 'surf_iso7_custom');
});



