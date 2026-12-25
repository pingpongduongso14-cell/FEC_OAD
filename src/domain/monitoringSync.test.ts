import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateLocationNumericValues,
  aggregateUvBatchEvaluation,
  applySyncedEvaluationOverrides,
  buildReadingDateSuggestions,
  buildReadingTimeSuggestions,
  collectSyncedSurfaceSamplingOptions,
  computeTotalSamplePoints,
  evaluateUvPointEntry,
  expandSamplingPointsByLocation,
  extractAreaControlItemSyncConfig,
  formatReadingDateDisplay,
  formatShortLocationLabel,
  getDefaultReadingTimePlaceholder,
  groupLocationThresholds,
  hydrateSamplingLocationConfigs,
  resolveActiveSurfaceSamplingMethod,
  resolveGroupSamplingMethod,
  resolvePointCriteria,
  splitSamplingPointsByKind,
  stripExpandedPointSuffix,
} from './monitoringSync';
import { normalizePointsPerLocation, sanitizeAreaAssignments } from './catalogData';
import { mergeSingleControlItemIntoArea } from './controlItemSave';
import {
  evaluateAirMicro,
  evaluateSurfaceMicro,
  evaluateTempRh,
  evaluateUvEfficacy,
} from './isoRules';
import {
  cloneDefaultThresholdCatalog,
  formatAirPresetOptionLabel,
  formatSurfacePresetOptionLabel,
} from './thresholdPresets';
import { LabAreaConfig } from './types';

const FULL_CONFIGURED_AREA: LabAreaConfig = {
  id: 'area-vscd-07',
  code: 'VSCĐ-07',
  name: 'Cấy mẫu',
  labType: 'micro',
  laboCode: 'VSCĐ',
  categories: ['temp_rh', 'surface_micro', 'air_micro', 'uv_efficacy'],
  monitorTemperature: true,
  monitorHumidity: true,
  tempRhZone: 'micro_testing',
  customTempRh: { minTempC: 19, maxTempC: 26, minRhPct: null, maxRhPct: 65, maxRhStrict: false },
  surfaceZone: 'processing',
  customSurface: { maxTpcCfu: 5, maxMoldCfu: 5, strictLess: false },
  airZone: 'processing',
  customAir: { settleMaxTpc: 5, samplerMaxTpc: 10, maxMold: 5, strictLess: false },
  uvZone: 'uv_strict',
  customUv: { minReductionPct: 90, maxLampHours: 1500 },
  assignments: {
    tempRhFrequency: 'Hàng ngày (2 lần/ngày: 08:00 & 14:00)',
    tempRhEquipmentName: 'TH-VS-05/Extech',
    tempRhPerformerName: 'KTV. Nguyễn Minh Anh',
    tempRhApproverName: 'TS. Vũ Đình Long',
    tempRhExceedanceAction: 'Bật điều hòa dự phòng và kiểm tra lại sau 30 phút.',
    surfaceSamplingMethod: 'swab',
    surfaceParameters: ['TPC', 'E. coli'],
    surfaceCultureMedia: { TPC: 'PCA', 'E. coli': 'TBX' },
    surfaceParameterThresholds: { 'E. coli': 'Không phát hiện (KPH)' },
    surfaceLocations: ['VT 1: Bàn cấy chính', 'VT 2: Mặt tủ ATSH'],
    surfaceBscCodes: ['BSC-II-01'],
    surfaceFrequency: 'Định kỳ hàng tháng',
    surfacePerformerName: 'KTV. Phạm Gia Huy',
    surfaceApproverName: 'TS. Vũ Đình Long',
    surfaceExceedanceAction: 'Khử trùng cồn 70% và lấy mẫu lại sau 24 giờ.',
    airSamplingMethod: 'air_sampler',
    airParameters: ['TPC', 'DNA ngoại nhiễm'],
    airCultureMedia: { TPC: 'PCA', 'DNA ngoại nhiễm': 'BPW' },
    airParameterThresholds: { 'DNA ngoại nhiễm': 'Không phát hiện (Âm tính)' },
    airLocations: ['VT 1: Tâm phòng cấy'],
    airBscCodes: ['BSC-II-01'],
    airFrequency: 'Định kỳ 2 tuần / lần',
    airPerformerName: 'KTV. Phạm Gia Huy',
    airApproverName: 'ThS. Đặng Ngọc Lan',
    airExceedanceAction: 'Chiếu đèn UV 60 phút và tái kiểm không khí.',
    uvLocations: ['VT 1: Khu vực tủ cấy'],
    uvBscCodes: ['BSC-II-01'],
    uvStrainAtccCode: 'E. coli ATCC 25922',
    uvStrainLabCode: 'PTN-UV-09',
    uvPcaLotNumber: 'LOT-PCA-99',
    uvFrequency: '6 tháng / lần',
    uvPerformerName: 'KTV. Nguyễn Minh Anh',
    uvApproverName: 'TS. Vũ Đình Long',
  },
};

test('extractAreaControlItemSyncConfig synchronizes all 4 control items accurately from Master Data', () => {
  const tempSync = extractAreaControlItemSyncConfig(FULL_CONFIGURED_AREA, 'temp_rh');
  assert.equal(tempSync.hasCatalogConfig, true);
  assert.equal(tempSync.equipmentLabel, 'TH-VS-05/Extech');
  assert.equal(tempSync.frequency, 'Hàng ngày (2 lần/ngày: 08:00 & 14:00)');
  assert.equal(tempSync.performerName, 'KTV. Nguyễn Minh Anh');
  assert.equal(tempSync.approverName, 'TS. Vũ Đình Long');
  assert.equal(tempSync.exceedanceAction, 'Bật điều hòa dự phòng và kiểm tra lại sau 30 phút.');

  const surfSync = extractAreaControlItemSyncConfig(FULL_CONFIGURED_AREA, 'surface_micro');
  assert.equal(surfSync.surfaceSamplingMethod, 'Tăm bông (100 cm², 10 mL dịch)');
  assert.equal(surfSync.hasExplicitParameters, true);
  assert.equal(surfSync.hasTpcParam, true);
  assert.equal(surfSync.hasMoldParam, false);
  assert.deepEqual(
    surfSync.parameters.map((p) => [p.name, p.cultureMedium, p.thresholdLabel]),
    [
      ['TPC', 'PCA', '≤ 5 CFU/cm²'],
      ['E. coli', 'TBX', 'Không phát hiện (KPH)'],
    ]
  );
  assert.equal(surfSync.locations.length, 2);
  assert.equal(surfSync.locations[0].label, 'VT 1: Bàn cấy chính');
  assert.deepEqual(surfSync.bscCodes, ['BSC-II-01']);

  const airSync = extractAreaControlItemSyncConfig(FULL_CONFIGURED_AREA, 'air_micro', {
    airMethod: 'air_sampler',
  });
  assert.equal(airSync.airSamplingMethod, 'Hút bụi máy lấy mẫu không khí (CFU/m³)');
  assert.equal(airSync.hasTpcParam, true);
  assert.equal(airSync.hasMoldParam, false);
  assert.equal(airSync.parameters[0].thresholdLabel, '≤ 10 CFU/m³');
  assert.equal(airSync.qualitativeParameters[0].name, 'DNA ngoại nhiễm');
  assert.equal(airSync.frequency, 'Định kỳ 2 tuần / lần');

  const uvSync = extractAreaControlItemSyncConfig(FULL_CONFIGURED_AREA, 'uv_efficacy');
  assert.equal(uvSync.uvLimits.minReductionPct, 90);
  assert.equal(uvSync.uvLimits.maxLampHours, 1500);
  assert.equal(uvSync.uvStrainAtccCode, 'E. coli ATCC 25922');
  assert.equal(uvSync.uvStrainLabCode, 'PTN-UV-09');
  assert.equal(uvSync.uvPcaLotNumber, 'LOT-PCA-99');
  assert.equal(uvSync.locations[0].label, 'VT 1: Khu vực tủ cấy');
});

test('evaluateUvEfficacy respects customUv minReductionPct and maxLampHours from catalog', () => {
  // 85% reduction fails strict 90% threshold, and 1800 hours fails <= 1500 hours
  const failRes = evaluateUvEfficacy({
    areaId: FULL_CONFIGURED_AREA.id,
    areaName: FULL_CONFIGURED_AREA.name,
    lampCode: 'BSC-II-01',
    strainLot: 'E. coli ATCC 25922 · PTN: PTN-UV-09',
    strainAtccCode: 'E. coli ATCC 25922',
    strainLabCode: 'PTN-UV-09',
    pcaLotNumber: 'LOT-PCA-99',
    controlPlate1: 200,
    controlPlate2: 200,
    uvPlate1: 30,
    uvPlate2: 30,
    exposureMinutes: 2,
    lampHoursUsed: 1800,
    uvZone: FULL_CONFIGURED_AREA.uvZone,
    customLimits: FULL_CONFIGURED_AREA.customUv,
  });
  assert.equal(failRes.status, 'fail');
  assert.ok(failRes.violationDetails.includes('90%'));
  assert.ok(failRes.violationDetails.includes('1500 giờ'));

  // 95% reduction + 1200 hours passes strict 90% / 1500h
  const passRes = evaluateUvEfficacy({
    areaId: FULL_CONFIGURED_AREA.id,
    areaName: FULL_CONFIGURED_AREA.name,
    lampCode: 'BSC-II-01',
    strainLot: 'E. coli ATCC 25922',
    strainAtccCode: 'E. coli ATCC 25922',
    controlPlate1: 220,
    controlPlate2: 220,
    uvPlate1: 11,
    uvPlate2: 11,
    exposureMinutes: 2,
    lampHoursUsed: 1200,
    uvZone: FULL_CONFIGURED_AREA.uvZone,
    customLimits: FULL_CONFIGURED_AREA.customUv,
  });
  assert.equal(passRes.status, 'pass');
});

test('applySyncedEvaluationOverrides flags qualitative indicator failures, prioritizes custom exceedance action, and stays within Firestore 20-key limit', () => {
  const surfSync = extractAreaControlItemSyncConfig(FULL_CONFIGURED_AREA, 'surface_micro');
  const baseSurf = evaluateSurfaceMicro({
    areaId: FULL_CONFIGURED_AREA.id,
    areaName: FULL_CONFIGURED_AREA.name,
    zoneType: 'processing',
    method: 'contact_plate',
    samplePoints: 2,
    tpcCfuPerCm2: 1,
    yeastMoldCfuPerCm2: 0,
    pathogenOrDnaDetected: false,
    disinfectionRef: 'HDVS 002',
    blankCfu: 0,
    customLimits: FULL_CONFIGURED_AREA.customSurface,
  });
  assert.equal(baseSurf.status, 'pass');

  const syncedFail = applySyncedEvaluationOverrides(baseSurf, surfSync, {
    frequency: surfSync.frequency,
    approverName: surfSync.approverName,
    selectedLocations: ['VT 1: Bàn cấy chính', 'VT 2: Mặt tủ ATSH'],
    selectedBscCodes: ['BSC-II-01'],
    qualitativeResults: { 'E. coli': true },
    mediaLots: { TPC: 'LOT-PCA-2601', 'E. coli': 'LOT-TBX-2602' },
  });

  assert.equal(syncedFail.status, 'fail');
  assert.equal(syncedFail.severity, 'critical');
  assert.ok(syncedFail.violationDetails.includes('E. coli'));
  assert.equal(
    syncedFail.recommendedActions[0],
    'Khử trùng cồn 70% và lấy mẫu lại sau 24 giờ.'
  );
  assert.ok(Object.keys(syncedFail.computedMetrics).length <= 20);
  assert.equal(syncedFail.computedMetrics.approver, 'TS. Vũ Đình Long');
  assert.equal(syncedFail.computedMetrics.mediaLots, 'PCA: LOT-PCA-2601; TBX: LOT-TBX-2602');
  assert.equal(syncedFail.computedMetrics.blankCfu, 0);
  assert.match(syncedFail.summaryText, /Trắng: 0/);
  assert.match(syncedFail.thresholdText, /Mẫu trắng: 0/);

  // Verify UV with many metrics also strictly stays <= 20 keys
  const uvSync = extractAreaControlItemSyncConfig(FULL_CONFIGURED_AREA, 'uv_efficacy');
  const baseUv = evaluateUvEfficacy({
    areaId: FULL_CONFIGURED_AREA.id,
    areaName: FULL_CONFIGURED_AREA.name,
    lampCode: 'BSC-II-01',
    strainLot: 'E. coli ATCC 25922',
    strainAtccCode: 'E. coli ATCC 25922',
    strainLabCode: 'PTN-UV-09',
    pcaLotNumber: 'LOT-PCA-99',
    controlPlate1: 220,
    controlPlate2: 220,
    uvPlate1: 10,
    uvPlate2: 10,
    exposureMinutes: 2,
    lampHoursUsed: 1200,
    customLimits: FULL_CONFIGURED_AREA.customUv,
  });
  const syncedUv = applySyncedEvaluationOverrides(baseUv, uvSync, {
    frequency: uvSync.frequency,
    approverName: uvSync.approverName,
    selectedLocations: ['VT 1: Khu vực tủ cấy'],
    selectedBscCodes: ['BSC-II-01'],
  });
  assert.ok(Object.keys(syncedUv.computedMetrics).length <= 20);

  // Verify Temp/RH failure prepends custom exceedance action
  const tempSync = extractAreaControlItemSyncConfig(FULL_CONFIGURED_AREA, 'temp_rh');
  const baseTempFail = evaluateTempRh({
    areaId: FULL_CONFIGURED_AREA.id,
    areaName: FULL_CONFIGURED_AREA.name,
    labType: 'micro',
    zoneType: 'micro_testing',
    temperatureC: 28.5,
    humidityPct: 60,
    shift: 'morning',
    equipmentCode: 'TH-VS-05/Extech',
    customLimits: FULL_CONFIGURED_AREA.customTempRh,
  });
  const syncedTempFail = applySyncedEvaluationOverrides(baseTempFail, tempSync, {
    frequency: tempSync.frequency,
    approverName: tempSync.approverName,
  });
  assert.equal(syncedTempFail.status, 'fail');
  assert.equal(
    syncedTempFail.recommendedActions[0],
    'Bật điều hòa dự phòng và kiểm tra lại sau 30 phút.'
  );
  assert.ok(Object.keys(syncedTempFail.computedMetrics).length <= 20);
});

test('evaluateAirMicro synced with explicit TPC + DNA hides inactive Men-Mốc cleanly', () => {
  const airSync = extractAreaControlItemSyncConfig(FULL_CONFIGURED_AREA, 'air_micro', {
    airMethod: 'settle_plate',
  });
  const baseAir = evaluateAirMicro({
    areaId: FULL_CONFIGURED_AREA.id,
    areaName: FULL_CONFIGURED_AREA.name,
    zoneType: 'processing',
    method: 'settle_plate',
    blankCfu: 0,
    tpcCount: 3,
    yeastMoldCount: 0,
    pathogenOrDnaDetected: false,
    exposureMinutes: 15,
    customLimits: FULL_CONFIGURED_AREA.customAir,
  });
  const synced = applySyncedEvaluationOverrides(baseAir, airSync, {
    airMethod: 'settle_plate',
    qualitativeResults: { 'DNA ngoại nhiễm': false },
  });
  assert.equal(synced.status, 'pass');
  assert.ok(synced.summaryText.includes('TPC: 3 CFU/15p'));
  assert.ok(synced.summaryText.includes('DNA ngoại nhiễm: KPH'));
  assert.equal(synced.summaryText.includes('Nấm:'), false);
});

test('extractAreaControlItemSyncConfig resolves frequency from linked catalog standard and equipment by ID when direct text is absent', () => {
  const areaWithLinkedItems: LabAreaConfig = {
    id: 'area-linked-01',
    code: 'PTN-LINK-01',
    name: 'Phòng Liên Kết',
    labType: 'micro',
    laboCode: 'VSCĐ',
    categories: ['temp_rh'],
    tempRhZone: 'micro_testing',
    assignments: {
      tempRhEquipmentId: 'eq-thermo-99',
    },
  };

  const sync = extractAreaControlItemSyncConfig(areaWithLinkedItems, 'temp_rh', {
    standards: [
      {
        id: 'std-linked',
        labType: 'micro',
        category: 'temp_rh',
        areaIds: ['area-linked-01'],
        formCode: 'BMCL 05/23',
        sopRef: 'HDVS 001',
        parameterName: 'Nhiệt độ & Độ ẩm',
        zoneScope: 'PTN-LINK-01',
        acceptanceCriteria: '18–27 °C · ≤ 70% RH',
        frequency: 'Hàng ngày (2 lần/ngày: 08:00 & 14:00)',
        exceedanceAction: 'Điều chỉnh HVAC',
      },
    ],
    equipment: [
      {
        id: 'eq-thermo-99',
        code: 'TH-VS-09/Extech',
        name: 'Nhiệt ẩm kế Extech 09',
        labType: 'micro',
        equipmentKind: 'thermo_hygrometer',
        areaId: 'area-linked-01',
        areaName: 'Phòng Liên Kết',
        calibrationCert: 'HC-09',
        calibrationDueDate: '2027-06-30',
        notes: '',
      },
    ],
  });

  assert.equal(sync.frequency, 'Hàng ngày (2 lần/ngày: 08:00 & 14:00)');
  assert.equal(sync.equipmentLabel, 'TH-VS-09/Extech · Nhiệt ẩm kế Extech 09');
});

test('extractAreaControlItemSyncConfig syncs distinct per-location and per-BSC sampling methods and supports legacy fallback', () => {
  const perItemArea: LabAreaConfig = {
    id: 'area-per-item-sampling',
    code: 'VSCĐ-09',
    name: 'Phòng Cấy Mẫu Kỹ Thuật Riêng',
    labType: 'micro',
    laboCode: 'VSCĐ',
    categories: ['surface_micro', 'air_micro'],
    surfaceZone: 'processing',
    airZone: 'processing',
    assignments: {
      surfaceLocations: ['VT 1: Bàn thao tác', 'VT 2: Tay nắm cửa'],
      surfaceBscCodes: ['BSC-II-01', 'BSC-II-02'],
      surfaceLocationSamplingMethods: {
        'VT 1': 'Đĩa tiếp xúc (RODAC)',
        'VT 2': 'Tăm bông (Swab 100 cm²)',
      },
      surfaceBscSamplingMethods: {
        'BSC-II-01': 'Gạc vải vô trùng',
      },
      airLocations: ['VT 1: Trung tâm phòng'],
      airBscCodes: ['BSC-II-01'],
      airLocationSamplingMethods: {
        'VT 1': 'Lắng bụi (Settle plate)',
      },
      airBscSamplingMethods: {
        'BSC-II-01': 'Hút bụi máy Air Sampler',
      },
    },
  };

  const surfSync = extractAreaControlItemSyncConfig(perItemArea, 'surface_micro');
  assert.equal(surfSync.locations[0].samplingMethod, 'Đĩa tiếp xúc (RODAC)');
  assert.equal(surfSync.locations[1].samplingMethod, 'Tăm bông (Swab 100 cm²)');
  assert.deepEqual(surfSync.locationSamplingMethods, {
    'VT 1': 'Đĩa tiếp xúc (RODAC)',
    'VT 2': 'Tăm bông (Swab 100 cm²)',
  });
  assert.deepEqual(surfSync.bscSamplingMethods, {
    'BSC-II-01': 'Gạc vải vô trùng',
  });
  assert.equal(surfSync.surfaceSamplingMethod, 'Đĩa tiếp xúc (RODAC)');

  const airSync = extractAreaControlItemSyncConfig(perItemArea, 'air_micro');
  assert.equal(airSync.locations[0].samplingMethod, 'Lắng bụi (Settle plate)');
  assert.deepEqual(airSync.bscSamplingMethods, {
    'BSC-II-01': 'Hút bụi máy Air Sampler',
  });
  assert.equal(airSync.airSamplingMethod, 'Lắng bụi (Settle plate)');

  // Legacy area with only single surfaceSamplingMethod falls back smoothly to locations & BSCs
  const legacyArea: LabAreaConfig = {
    id: 'area-legacy-sampling',
    code: 'VSCĐ-10',
    name: 'Phòng Cũ',
    labType: 'micro',
    laboCode: 'VSCĐ',
    categories: ['surface_micro'],
    surfaceZone: 'processing',
    assignments: {
      surfaceLocations: ['VT 1: Bàn cũ'],
      surfaceBscCodes: ['BSC-OLD-01'],
      surfaceSamplingMethod: 'Tăm bông (100 cm², 10 mL dịch)',
    },
  };
  const legacySync = extractAreaControlItemSyncConfig(legacyArea, 'surface_micro');
  assert.equal(legacySync.locations[0].samplingMethod, 'Tăm bông (100 cm², 10 mL dịch)');
  assert.equal(legacySync.bscSamplingMethods?.['BSC-OLD-01'], 'Tăm bông (100 cm², 10 mL dịch)');
});

test('extractAreaControlItemSyncConfig applies one shared locationSamplingMethod to all VT 1..N while keeping BSC sampling methods separate', () => {
  const sharedLocArea: LabAreaConfig = {
    id: 'area-shared-loc-sampling',
    code: 'VSCĐ-12',
    name: 'Phòng KT Chung Vị Trí',
    labType: 'micro',
    laboCode: 'VSCĐ',
    categories: ['surface_micro', 'air_micro'],
    surfaceZone: 'processing',
    airZone: 'processing',
    assignments: {
      surfaceLocations: ['VT 1: Bàn cấy 1', 'VT 2: Bàn cấy 2', 'VT 3: Cửa phòng'],
      surfaceLocationSamplingMethod: 'Tăm bông (Swab 100 cm²)',
      surfaceBscCodes: ['BSC-II-01', 'BSC-II-02'],
      surfaceBscSamplingMethods: {
        'BSC-II-01': 'Đĩa tiếp xúc (RODAC)',
        'BSC-II-02': 'Gạc vải vô trùng',
      },
      airLocations: ['VT 1: Tâm phòng', 'VT 2: Cửa gió'],
      airLocationSamplingMethod: 'Lắng bụi (Settle plate 15 phút)',
      airBscCodes: ['BSC-II-01'],
      airBscSamplingMethods: {
        'BSC-II-01': 'Hút bụi máy Air Sampler',
      },
    },
  };

  const surfSync = extractAreaControlItemSyncConfig(sharedLocArea, 'surface_micro');
  assert.equal(surfSync.locationSamplingMethod, 'Tăm bông (Swab 100 cm²)');
  assert.deepEqual(
    surfSync.locations.map((loc) => loc.samplingMethod),
    ['Tăm bông (Swab 100 cm²)', 'Tăm bông (Swab 100 cm²)', 'Tăm bông (Swab 100 cm²)']
  );
  assert.deepEqual(surfSync.bscSamplingMethods, {
    'BSC-II-01': 'Đĩa tiếp xúc (RODAC)',
    'BSC-II-02': 'Gạc vải vô trùng',
  });

  const airSync = extractAreaControlItemSyncConfig(sharedLocArea, 'air_micro');
  assert.equal(airSync.locationSamplingMethod, 'Lắng bụi (Settle plate 15 phút)');
  assert.deepEqual(
    airSync.locations.map((loc) => loc.samplingMethod),
    ['Lắng bụi (Settle plate 15 phút)', 'Lắng bụi (Settle plate 15 phút)']
  );
  assert.deepEqual(airSync.bscSamplingMethods, {
    'BSC-II-01': 'Hút bụi máy Air Sampler',
  });
});

test('extractAreaControlItemSyncConfig syncs surface, air, and UV acceptanceCriteria from Master Data', () => {
  const areaWithAcceptance: LabAreaConfig = {
    id: 'area-acceptance-sync',
    code: 'VSCĐ-16',
    name: 'Phòng Đồng Bộ Mức Chấp Nhận',
    labType: 'micro',
    laboCode: 'VSCĐ',
    categories: ['surface_micro', 'air_micro', 'uv_efficacy'],
    surfaceZone: 'processing',
    airZone: 'processing',
    uvZone: 'uv_standard',
    assignments: {
      surfaceAcceptanceCriteria: 'Tủ ATSH (< 1 CFU/cm²) · Chuẩn bị / Cấy mẫu (≤ 5 CFU/cm²)',
      airAcceptanceCriteria: 'Mẫu trắng (Blank): 0 CFU · Tủ ATSH (< 1 CFU/30p | < 1 CFU/m³)',
      uvAcceptanceCriteria: 'Phòng cấy chuẩn (≥ 80% · ≤ 2500 giờ)',
    },
  };

  assert.equal(
    extractAreaControlItemSyncConfig(areaWithAcceptance, 'surface_micro').acceptanceCriteria,
    'Tủ ATSH (< 1 CFU/cm²) · Chuẩn bị / Cấy mẫu (≤ 5 CFU/cm²)'
  );
  assert.equal(
    extractAreaControlItemSyncConfig(areaWithAcceptance, 'air_micro').acceptanceCriteria,
    'Mẫu trắng (Blank): 0 CFU · Tủ ATSH (< 1 CFU/30p | < 1 CFU/m³)'
  );
  assert.equal(
    extractAreaControlItemSyncConfig(areaWithAcceptance, 'uv_efficacy').acceptanceCriteria,
    'Phòng cấy chuẩn (≥ 80% · ≤ 2500 giờ)'
  );
});

test('aggregateLocationNumericValues and applySyncedEvaluationOverrides evaluate per-location results cleanly', () => {
  assert.equal(formatShortLocationLabel('VT 1: Bàn cấy chính'), 'VT 1');
  assert.equal(formatShortLocationLabel('BSC-II-01'), 'BSC-II-01');

  const agg = aggregateLocationNumericValues(
    ['VT 1: Bàn cấy chính', 'VT 2: Mặt tủ ATSH', 'BSC-II-01'],
    { 'VT 1: Bàn cấy chính': '2', 'VT 2: Mặt tủ ATSH': '8', 'BSC-II-01': '0' },
    '0'
  );
  assert.equal(agg.valid, true);
  assert.equal(agg.maxValue, 8);
  assert.equal(agg.entries.length, 3);

  const surfSync = extractAreaControlItemSyncConfig(FULL_CONFIGURED_AREA, 'surface_micro');
  const baseSurfFail = evaluateSurfaceMicro({
    areaId: FULL_CONFIGURED_AREA.id,
    areaName: FULL_CONFIGURED_AREA.name,
    zoneType: 'processing',
    method: 'swab',
    samplePoints: 3,
    tpcCfuPerCm2: agg.maxValue,
    yeastMoldCfuPerCm2: 0,
    pathogenOrDnaDetected: false,
    disinfectionRef: 'HDVS 002',
    customLimits: FULL_CONFIGURED_AREA.customSurface,
  });
  const synced = applySyncedEvaluationOverrides(baseSurfFail, surfSync, {
    selectedLocations: ['VT 1: Bàn cấy chính', 'VT 2: Mặt tủ ATSH'],
    selectedBscCodes: ['BSC-II-01'],
    tpcLocationResults: agg.entries,
    qualitativeLocationResults: {
      'E. coli': {
        'VT 1: Bàn cấy chính': false,
        'VT 2: Mặt tủ ATSH': true,
        'BSC-II-01': false,
      },
    },
  });
  assert.equal(synced.status, 'fail');
  assert.ok(synced.summaryText.includes('VT 1=2'));
  assert.ok(synced.summaryText.includes('VT 2=8'));
  assert.ok(synced.violationDetails.includes('VT 2 (8)'));
  assert.ok(synced.violationDetails.includes('Phát hiện E. coli tại: VT 2'));
  assert.ok(Object.keys(synced.computedMetrics).length <= 20);
});

test('buildReadingDateSuggestions, formatReadingDateDisplay, readingTimes, and evaluationOverrides work accurately', () => {
  assert.equal(getDefaultReadingTimePlaceholder('TPC'), 'VD: 48–72 giờ...');
  assert.equal(getDefaultReadingTimePlaceholder('Men-Mốc'), 'VD: 3–5 ngày...');
  assert.equal(getDefaultReadingTimePlaceholder('E. coli'), 'VD: 24–48 giờ...');
  assert.equal(formatReadingDateDisplay('2026-12-20'), '20/12/2026');
  assert.equal(formatReadingDateDisplay('48 giờ'), '48 giờ');

  const dateSuggestions = buildReadingDateSuggestions('2026-12-18T08:30');
  assert.equal(dateSuggestions.length, 4);
  assert.equal(dateSuggestions[0].value, '2026-12-19');
  assert.equal(dateSuggestions[1].value, '2026-12-20');
  assert.ok(dateSuggestions[1].label.includes('20/12/2026'));
  assert.equal(dateSuggestions[3].value, '2026-12-23');

  const suggestions = buildReadingTimeSuggestions('2026-12-18T08:30');
  assert.ok(suggestions.includes('48–72 giờ'));
  assert.ok(suggestions.includes('20/12/2026 08:30 (48h)'));

  const surfSync = extractAreaControlItemSyncConfig(FULL_CONFIGURED_AREA, 'surface_micro');
  const baseSurf = evaluateSurfaceMicro({
    areaId: FULL_CONFIGURED_AREA.id,
    areaName: FULL_CONFIGURED_AREA.name,
    zoneType: 'processing',
    method: 'swab',
    samplePoints: 2,
    tpcCfuPerCm2: 0,
    yeastMoldCfuPerCm2: 0,
    pathogenOrDnaDetected: false,
    disinfectionRef: 'HDVS 002',
    customLimits: FULL_CONFIGURED_AREA.customSurface,
  });
  const syncedPass = applySyncedEvaluationOverrides(baseSurf, surfSync, {
    readingTimes: {
      TPC: '2026-12-20',
      'E. coli': '2026-12-19',
    },
    evaluationOverrides: {
      TPC: 'pass',
      'E. coli': 'pending',
    },
  });
  assert.equal(syncedPass.status, 'pass');
  assert.equal(
    syncedPass.computedMetrics.readingTimes,
    'TPC: 20/12/2026; E. coli: 19/12/2026'
  );
  assert.ok(syncedPass.summaryText.includes('Chờ đọc KQ: E. coli'));
  assert.equal(
    syncedPass.computedMetrics.indicatorEvaluations,
    'TPC: Đạt; E. coli: Chờ đọc KQ'
  );
  assert.ok(Object.keys(syncedPass.computedMetrics).length <= 20);

  const syncedFail = applySyncedEvaluationOverrides(baseSurf, surfSync, {
    evaluationOverrides: {
      TPC: 'fail',
    },
  });
  assert.equal(syncedFail.status, 'fail');
  assert.equal(syncedFail.severity, 'critical');
  assert.ok(syncedFail.violationDetails.includes('Đánh giá không đạt: TPC'));
  assert.ok(Object.keys(syncedFail.computedMetrics).length <= 20);
});

test('collectSyncedSurfaceSamplingOptions and resolveActiveSurfaceSamplingMethod synchronize with Danh mục dữ liệu', () => {
  const customArea: LabAreaConfig = {
    id: 'area-surf-sync',
    code: 'PTN-VS-99',
    name: 'Phòng cấy kiểm thử',
    labType: 'micro',
    categories: ['surface_micro'],
    surfaceZone: 'processing',
    assignments: {
      surfaceLocations: ['VT 1: Bàn cấy chính', 'VT 2: Bàn cân'],
      surfaceBscCodes: ['BSC-II-09'],
      surfaceLocationSamplingMethod: 'Màng lọc tiếp xúc 50 cm²',
      surfaceBscSamplingMethods: {
        'BSC-II-09': 'swab',
      },
    },
  };

  const sync = extractAreaControlItemSyncConfig(customArea, 'surface_micro');
  const mergedOptions = collectSyncedSurfaceSamplingOptions(
    ['Đĩa tiếp xúc (25 cm², ấn 10–15s)'],
    [customArea],
    sync
  );
  assert.deepEqual(mergedOptions, [
    'Đĩa tiếp xúc (25 cm², ấn 10–15s)',
    'Màng lọc tiếp xúc 50 cm²',
    'Tăm bông (100 cm², 10 mL dịch)',
  ]);

  assert.equal(
    resolveActiveSurfaceSamplingMethod(sync, ['VT 1: Bàn cấy chính'], ['BSC-II-09']),
    'Màng lọc tiếp xúc 50 cm²'
  );
  assert.equal(
    resolveActiveSurfaceSamplingMethod(sync, [], ['BSC-II-09']),
    'Tăm bông (100 cm², 10 mL dịch)'
  );
  assert.equal(
    resolveActiveSurfaceSamplingMethod(sync, [], []),
    'Màng lọc tiếp xúc 50 cm²'
  );
});

test('pointsPerLocation normalizes, persists across section merges, and computes total sample points', () => {
  assert.equal(normalizePointsPerLocation(undefined), undefined);
  assert.equal(normalizePointsPerLocation(null), undefined);
  assert.equal(normalizePointsPerLocation(''), undefined);
  assert.equal(normalizePointsPerLocation('   '), undefined);
  assert.equal(normalizePointsPerLocation(0), undefined);
  assert.equal(normalizePointsPerLocation(1), undefined);
  assert.equal(normalizePointsPerLocation(-2), undefined);
  assert.equal(normalizePointsPerLocation(6), undefined);
  assert.equal(normalizePointsPerLocation('abc'), undefined);
  assert.equal(normalizePointsPerLocation(2), 2);
  assert.equal(normalizePointsPerLocation('3'), 3);
  assert.equal(normalizePointsPerLocation('2.6'), 3);
  assert.equal(normalizePointsPerLocation(5), 5);

  const sanitized = sanitizeAreaAssignments({
    surfaceLocationSamplingMethod: 'Đĩa tiếp xúc',
    surfacePointsPerLocation: 2,
    airLocationSamplingMethod: 'Lắng bụi',
    airPointsPerLocation: 4,
  });
  assert.equal(sanitized?.surfacePointsPerLocation, 2);
  assert.equal(sanitized?.airPointsPerLocation, 4);

  const sanitizedCleared = sanitizeAreaAssignments({
    surfacePointsPerLocation: 1,
    airPointsPerLocation: 6,
  });
  assert.equal(sanitizedCleared, undefined);

  const area: LabAreaConfig = {
    id: 'area-pts-1',
    code: 'PTN-VS-PTS',
    name: 'Phòng thử số điểm',
    labType: 'micro',
    laboCode: 'VSCĐ',
    categories: ['surface_micro', 'air_micro'],
    surfaceZone: 'processing',
    airZone: 'processing',
    assignments: sanitized,
  };

  // Updating air_micro preserves surfacePointsPerLocation
  const airMerged = mergeSingleControlItemIntoArea(
    {
      section: 'air_micro',
      editingAreaId: area.id,
      code: area.code,
      name: area.name,
      labType: area.labType,
      laboCode: 'VSCĐ',
      airZone: 'processing',
      sectionAssignments: {
        airLocations: ['VT 1', 'VT 2', 'VT 3'],
        airPointsPerLocation: 5,
      },
    },
    [area]
  );
  assert.equal(airMerged.ok, true);
  if (airMerged.ok) {
    assert.equal(airMerged.area.assignments?.surfacePointsPerLocation, 2);
    assert.equal(airMerged.area.assignments?.airPointsPerLocation, 5);

    const surfSync = extractAreaControlItemSyncConfig(airMerged.area, 'surface_micro');
    const airSync = extractAreaControlItemSyncConfig(airMerged.area, 'air_micro');
    assert.equal(surfSync.pointsPerLocation, 2);
    assert.equal(airSync.pointsPerLocation, 5);
    assert.equal(computeTotalSamplePoints(3, surfSync.pointsPerLocation), 6);
    assert.equal(computeTotalSamplePoints(3, airSync.pointsPerLocation), 15);
    assert.equal(computeTotalSamplePoints(3, undefined), 3);
  }
});

test('extractAreaControlItemSyncConfig and evaluation reference selected acceptance criteria presets accurately', () => {
  const catalog = cloneDefaultThresholdCatalog();
  const bscSurf = catalog.surface[0];
  const procSurf = catalog.surface[1];
  const bscAir = catalog.air[0];
  const procAir = catalog.air[1];

  // Surface area with stale customSurface (≤ 10 CFU/cm²), but only Tủ ATSH (< 1 CFU/cm²) selected
  const singleSurfArea: LabAreaConfig = {
    id: 'area-ref-single-surf',
    code: 'BSC-II-01',
    name: 'Tủ ATSH cấp II',
    labType: 'micro',
    laboCode: 'VSCĐ',
    categories: ['surface_micro'],
    surfaceZone: 'other',
    customSurface: { maxTpcCfu: 10, maxMoldCfu: 10, strictLess: false },
    assignments: {
      surfaceAcceptanceCriteria: formatSurfacePresetOptionLabel(bscSurf),
      surfaceParameters: ['TPC', 'Men-Mốc'],
    },
  };

  const singleSurfSync = extractAreaControlItemSyncConfig(singleSurfArea, 'surface_micro', {
    thresholdPresets: catalog,
  });
  assert.equal(singleSurfSync.activeAcceptancePresetId, bscSurf.id);
  assert.equal(singleSurfSync.activeSurfaceZone, 'bsc');
  assert.deepEqual(singleSurfSync.surfaceLimits, { maxTpcCfu: 1, maxMoldCfu: 1, strictLess: true });
  assert.equal(singleSurfSync.acceptancePresetOptions?.length, 1);

  const singleSurfEval = applySyncedEvaluationOverrides(
    evaluateSurfaceMicro({
      areaId: singleSurfArea.id,
      areaName: singleSurfArea.name,
      zoneType: singleSurfSync.activeSurfaceZone!,
      method: 'contact_plate',
      samplePoints: 1,
      tpcCfuPerCm2: 3,
      yeastMoldCfuPerCm2: 0,
      pathogenOrDnaDetected: false,
      disinfectionRef: 'HDVS 002',
      customLimits: singleSurfSync.surfaceLimits,
    }),
    singleSurfSync,
    {}
  );
  assert.equal(singleSurfEval.status, 'fail');
  assert.ok(singleSurfEval.thresholdText.includes(bscSurf.areaLabel));

  // Multi-selected surface presets: switching referenceAcceptancePresetId flips TPC = 3 from fail -> pass
  const multiSurfArea: LabAreaConfig = {
    ...singleSurfArea,
    id: 'area-ref-multi-surf',
    assignments: {
      surfaceAcceptanceCriteria: [
        formatSurfacePresetOptionLabel(bscSurf),
        formatSurfacePresetOptionLabel(procSurf),
      ].join(' · '),
      surfacePresetId: bscSurf.id,
      surfaceParameters: ['TPC', 'Men-Mốc'],
    },
  };
  const multiSurfSyncBsc = extractAreaControlItemSyncConfig(multiSurfArea, 'surface_micro', {
    thresholdPresets: catalog,
  });
  assert.equal(multiSurfSyncBsc.acceptancePresetOptions?.length, 2);
  assert.equal(multiSurfSyncBsc.activeAcceptancePresetId, bscSurf.id);

  const multiSurfSyncProc = extractAreaControlItemSyncConfig(multiSurfArea, 'surface_micro', {
    thresholdPresets: catalog,
    referenceAcceptancePresetId: procSurf.id,
  });
  assert.equal(multiSurfSyncProc.activeAcceptancePresetId, procSurf.id);
  assert.equal(multiSurfSyncProc.activeSurfaceZone, 'processing');
  assert.deepEqual(multiSurfSyncProc.surfaceLimits, { maxTpcCfu: 5, maxMoldCfu: 5, strictLess: false });

  const surfEvalPass = applySyncedEvaluationOverrides(
    evaluateSurfaceMicro({
      areaId: multiSurfArea.id,
      areaName: multiSurfArea.name,
      zoneType: multiSurfSyncProc.activeSurfaceZone!,
      method: 'contact_plate',
      samplePoints: 1,
      tpcCfuPerCm2: 3,
      yeastMoldCfuPerCm2: 0,
      pathogenOrDnaDetected: false,
      disinfectionRef: 'HDVS 002',
      customLimits: multiSurfSyncProc.surfaceLimits,
    }),
    multiSurfSyncProc,
    {}
  );
  assert.equal(surfEvalPass.status, 'pass');
  assert.ok(surfEvalPass.thresholdText.includes(procSurf.areaLabel));

  // Air multi-selected presets: settle TPC = 3 fails Tủ ATSH (< 1), passes Xử lý / Cấy (≤ 5)
  const multiAirArea: LabAreaConfig = {
    id: 'area-ref-multi-air',
    code: 'VSCĐ-AIR',
    name: 'Phòng không khí',
    labType: 'micro',
    laboCode: 'VSCĐ',
    categories: ['air_micro'],
    airZone: 'bsc',
    customAir: { settleMaxTpc: 10, samplerMaxTpc: 20, maxMold: 10, strictLess: false },
    assignments: {
      airAcceptanceCriteria: [
        formatAirPresetOptionLabel(bscAir),
        formatAirPresetOptionLabel(procAir),
      ].join(' · '),
      airParameters: ['TPC', 'Men-Mốc'],
    },
  };

  const airSyncBsc = extractAreaControlItemSyncConfig(multiAirArea, 'air_micro', {
    thresholdPresets: catalog,
    airMethod: 'settle_plate',
  });
  assert.equal(airSyncBsc.activeAcceptancePresetId, bscAir.id);
  const airFail = applySyncedEvaluationOverrides(
    evaluateAirMicro({
      areaId: multiAirArea.id,
      areaName: multiAirArea.name,
      zoneType: airSyncBsc.activeAirZone!,
      method: 'settle_plate',
      blankCfu: 0,
      tpcCount: 3,
      yeastMoldCount: 0,
      pathogenOrDnaDetected: false,
      exposureMinutes: 30,
      customLimits: airSyncBsc.airLimits,
    }),
    airSyncBsc,
    { airMethod: 'settle_plate' }
  );
  assert.equal(airFail.status, 'fail');
  assert.ok(airFail.thresholdText.includes(bscAir.areaLabel));

  const airSyncProc = extractAreaControlItemSyncConfig(multiAirArea, 'air_micro', {
    thresholdPresets: catalog,
    airMethod: 'settle_plate',
    referenceAcceptancePresetId: procAir.id,
  });
  assert.equal(airSyncProc.activeAcceptancePresetId, procAir.id);
  const airPass = applySyncedEvaluationOverrides(
    evaluateAirMicro({
      areaId: multiAirArea.id,
      areaName: multiAirArea.name,
      zoneType: airSyncProc.activeAirZone!,
      method: 'settle_plate',
      blankCfu: 0,
      tpcCount: 3,
      yeastMoldCount: 0,
      pathogenOrDnaDetected: false,
      exposureMinutes: 30,
      customLimits: airSyncProc.airLimits,
    }),
    airSyncProc,
    { airMethod: 'settle_plate' }
  );
  assert.equal(airPass.status, 'pass');
  assert.ok(airPass.thresholdText.includes(procAir.areaLabel));

  // Clearing criteria falls back cleanly to area customSurface / customAir
  const clearedArea: LabAreaConfig = {
    ...singleSurfArea,
    assignments: { surfaceAcceptanceCriteria: '' },
  };
  const clearedSync = extractAreaControlItemSyncConfig(clearedArea, 'surface_micro', {
    thresholdPresets: catalog,
  });
  assert.equal(clearedSync.activeAcceptancePresetId, undefined);
  assert.deepEqual(clearedSync.surfaceLimits, { maxTpcCfu: 10, maxMoldCfu: 10, strictLess: false });
});

test('expandSamplingPointsByLocation deduplicates, expands pointsPerLocation, strips suffixes, and preserves short labels', () => {
  assert.deepEqual(
    expandSamplingPointsByLocation(['VT 1: Bàn cấy', 'VT 2', 'vt 1: bàn cấy'], ['BSC-II-01', 'BSC-II-01'], undefined),
    ['VT 1: Bàn cấy', 'VT 2', 'BSC-II-01']
  );

  const expanded = expandSamplingPointsByLocation(
    ['VT 1: Bàn cấy chính', 'VT 2: Cửa tủ'],
    ['BSC-II-01'],
    2
  );
  assert.deepEqual(expanded, [
    'VT 1: Bàn cấy chính · Đ1',
    'VT 1: Bàn cấy chính · Đ2',
    'VT 2: Cửa tủ · Đ1',
    'VT 2: Cửa tủ · Đ2',
    'BSC-II-01',
  ]);
  assert.equal(stripExpandedPointSuffix('VT 1: Bàn cấy chính · Đ2'), 'VT 1: Bàn cấy chính');
  assert.equal(stripExpandedPointSuffix('BSC-II-01'), 'BSC-II-01');
  assert.equal(formatShortLocationLabel('VT 1: Bàn cấy chính · Đ2'), 'VT 1 · Đ2');
  assert.equal(formatShortLocationLabel('VT 2 · Đ1'), 'VT 2 · Đ1');
});

test('per-location configs differentiate BSC vs other locations for method, points, and acceptance criteria', () => {
  const catalog = cloneDefaultThresholdCatalog();
  const bscSurf = catalog.surface.find((p) => p.baseZone === 'bsc')!;
  const procSurf = catalog.surface.find((p) => p.baseZone === 'processing')!;

  const area: LabAreaConfig = {
    id: 'area-mixed-locs',
    code: 'VSCĐ-MIX',
    name: 'Phòng thử nghiệm hỗn hợp',
    labType: 'micro',
    categories: ['surface_micro'],
    surfaceZone: 'bsc',
    assignments: {
      surfaceLocationConfigs: [
        {
          id: 'loc-bsc-1',
          kind: 'bsc',
          code: 'BSC-II-01',
          note: 'Tủ cấy chính',
          samplingMethod: 'Đĩa tiếp xúc (25 cm², ấn 10–15s)',
          pointsPerLocation: 2,
          acceptancePresetId: bscSurf.id,
        },
        {
          id: 'loc-other-1',
          kind: 'other',
          code: 'VT 1',
          note: 'Bàn cân',
          samplingMethod: 'Tăm bông (100 cm², 10 mL dịch)',
          pointsPerLocation: 3,
          acceptancePresetId: procSurf.id,
        },
      ],
    },
  };

  const sync = extractAreaControlItemSyncConfig(area, 'surface_micro', {
    thresholdPresets: catalog,
  });

  // Separate BSC vs other lists preserved
  assert.deepEqual(sync.bscCodes, ['BSC-II-01: Tủ cấy chính']);
  assert.deepEqual(
    sync.locations.map((l) => l.label),
    ['VT 1: Bàn cân']
  );

  // Per-location expansion expands each location by its OWN pointsPerLocation (2 for BSC, 3 for VT 1)
  const expanded = expandSamplingPointsByLocation(
    sync.locations.map((l) => l.label),
    sync.bscCodes,
    sync.pointsPerLocation,
    sync.locationPointCounts
  );
  assert.deepEqual(expanded, [
    'VT 1: Bàn cân · Đ1',
    'VT 1: Bàn cân · Đ2',
    'VT 1: Bàn cân · Đ3',
    'BSC-II-01: Tủ cấy chính · Đ1',
    'BSC-II-01: Tủ cấy chính · Đ2',
  ]);

  // Resolved criteria differ per location
  const bscCrit = resolvePointCriteria('BSC-II-01: Tủ cấy chính · Đ1', sync);
  const otherCrit = resolvePointCriteria('VT 1: Bàn cân · Đ2', sync);
  assert.equal(bscCrit.kind, 'bsc');
  assert.equal(bscCrit.tpcLimit, bscSurf.maxTpcCfu);
  assert.equal(bscCrit.samplingMethod, 'Đĩa tiếp xúc (25 cm², ấn 10–15s)');
  assert.equal(otherCrit.kind, 'other');
  assert.equal(otherCrit.tpcLimit, procSurf.maxTpcCfu);
  assert.equal(otherCrit.samplingMethod, 'Tăm bông (100 cm², 10 mL dịch)');

  // Value = 2 passes at VT 1 (<= procSurf.maxTpcCfu) even though it would fail BSC (< 1)
  const passMix = applySyncedEvaluationOverrides(
    evaluateSurfaceMicro({
      areaId: area.id,
      areaName: area.name,
      zoneType: 'bsc',
      method: 'contact_plate',
      samplePoints: expanded.length,
      tpcCfuPerCm2: 2,
      yeastMoldCfuPerCm2: 0,
      pathogenOrDnaDetected: false,
      disinfectionRef: 'HDVS 002',
      blankCfu: 0,
    }),
    sync,
    {
      tpcLocationResults: [
        { location: 'VT 1: Bàn cân · Đ1', value: 2 },
        { location: 'BSC-II-01: Tủ cấy chính · Đ1', value: 0 },
      ],
      moldLocationResults: [
        { location: 'VT 1: Bàn cân · Đ1', value: 0 },
        { location: 'BSC-II-01: Tủ cấy chính · Đ1', value: 0 },
      ],
    }
  );
  assert.equal(passMix.status, 'pass');

  // Value = 2 at BSC fails strictly against BSC threshold
  const failBsc = applySyncedEvaluationOverrides(
    evaluateSurfaceMicro({
      areaId: area.id,
      areaName: area.name,
      zoneType: 'bsc',
      method: 'contact_plate',
      samplePoints: expanded.length,
      tpcCfuPerCm2: 2,
      yeastMoldCfuPerCm2: 0,
      pathogenOrDnaDetected: false,
      disinfectionRef: 'HDVS 002',
      blankCfu: 0,
    }),
    sync,
    {
      tpcLocationResults: [
        { location: 'VT 1: Bàn cân · Đ1', value: 2 },
        { location: 'BSC-II-01: Tủ cấy chính · Đ1', value: 2 },
      ],
      moldLocationResults: [
        { location: 'VT 1: Bàn cân · Đ1', value: 0 },
        { location: 'BSC-II-01: Tủ cấy chính · Đ1', value: 0 },
      ],
    }
  );
  assert.equal(failBsc.status, 'fail');
  assert.ok(failBsc.violationDetails.includes('BSC-II-01 · Đ1'));
  assert.ok(!failBsc.violationDetails.includes('VT 1 · Đ1'));

  // Legacy hydration migrates old BSC codes & flat locations smoothly
  const migrated = hydrateSamplingLocationConfigs({
    legacyLocations: ['VT 1: Bàn mẫu'],
    legacyBscCodes: ['BSC-II-09'],
    legacySharedMethod: 'Tăm bông',
    legacyBscMethods: { 'BSC-II-09': 'Đĩa tiếp xúc' },
    legacyPointsPerLocation: 2,
    defaultBscPresetId: bscSurf.id,
    defaultOtherPresetId: procSurf.id,
  });
  assert.equal(migrated.length, 2);
  assert.equal(migrated[0].kind, 'bsc');
  assert.equal(migrated[0].code, 'BSC-II-09');
  assert.equal(migrated[0].samplingMethod, 'Đĩa tiếp xúc');
  assert.equal(migrated[0].acceptancePresetId, bscSurf.id);
  assert.equal(migrated[1].kind, 'other');
  assert.equal(migrated[1].code, 'VT 1');
  assert.equal(migrated[1].note, 'Bàn mẫu');
  assert.equal(migrated[1].samplingMethod, 'Tăm bông');
  assert.equal(migrated[1].acceptancePresetId, procSurf.id);

  // pointLabels preserved when non-empty, omitted when blank
  const withLabels = hydrateSamplingLocationConfigs({
    savedConfigs: [
      {
        id: 'bsc-lbl',
        kind: 'bsc',
        code: 'BSC-II-01',
        pointsPerLocation: 3,
        pointLabels: ['  Trái  ', '', 'Phải'],
      },
      {
        id: 'vt-blank',
        kind: 'other',
        code: 'VT1',
        pointsPerLocation: 2,
        pointLabels: ['', '   '],
      },
    ],
  });
  assert.deepEqual(withLabels[0].pointLabels, ['Trái', '', 'Phải']);
  assert.equal(withLabels[1].pointLabels, undefined);

  // groupLocationThresholds groups expanded points cleanly by unique threshold without repeating Đ1/Đ2/Đ3
  const grouped = groupLocationThresholds(
    expanded.map((pt) => resolvePointCriteria(pt, sync)),
    'tpc'
  );
  assert.deepEqual(
    grouped.map((g) => ({
      thresholdLabel: g.thresholdLabel,
      locations: g.locations,
      acceptanceLabels: g.acceptanceLabels,
    })),
    [
      {
        thresholdLabel: `≤ ${procSurf.maxTpcCfu} CFU/cm²`,
        locations: ['VT 1'],
        acceptanceLabels: [procSurf.areaLabel],
      },
      {
        thresholdLabel: `< ${bscSurf.maxTpcCfu} CFU/cm²`,
        locations: ['BSC-II-01'],
        acceptanceLabels: [bscSurf.areaLabel],
      },
    ]
  );

  // When all locations share one configured preset (different from area default), thresholdText reflects that preset
  const uniformArea: LabAreaConfig = {
    ...area,
    surfaceZone: 'bsc',
    assignments: {
      surfaceLocationConfigs: [
        { id: 'l1', kind: 'other', code: 'VT 1', acceptancePresetId: procSurf.id },
        { id: 'l2', kind: 'other', code: 'VT 2', acceptancePresetId: procSurf.id },
      ],
    },
  };
  const uniformSync = extractAreaControlItemSyncConfig(uniformArea, 'surface_micro', {
    thresholdPresets: catalog,
  });
  const uniformEval = applySyncedEvaluationOverrides(
    evaluateSurfaceMicro({
      areaId: uniformArea.id,
      areaName: uniformArea.name,
      zoneType: 'bsc',
      method: 'contact_plate',
      samplePoints: 2,
      tpcCfuPerCm2: 4,
      yeastMoldCfuPerCm2: 0,
      pathogenOrDnaDetected: false,
      disinfectionRef: 'HDVS 002',
      blankCfu: 0,
    }),
    uniformSync,
    {
      tpcLocationResults: [
        { location: 'VT 1', value: 4 },
        { location: 'VT 2', value: 3 },
      ],
      moldLocationResults: [
        { location: 'VT 1', value: 0 },
        { location: 'VT 2', value: 0 },
      ],
    }
  );
  assert.equal(uniformEval.status, 'pass');
  assert.ok(uniformEval.thresholdText.includes(procSurf.areaLabel));
  assert.ok(uniformEval.thresholdText.includes(`≤ ${procSurf.maxTpcCfu} CFU/cm²`));
});

test('splitSamplingPointsByKind and resolveGroupSamplingMethod cleanly separate BSC from control area locations', () => {
  const catalog = cloneDefaultThresholdCatalog();
  const bscAir = catalog.air.find((p) => p.baseZone === 'bsc')!;
  const otherAir = catalog.air.find((p) => p.baseZone === 'processing')!;

  const area: LabAreaConfig = {
    id: 'area-split-1',
    code: 'PTN-VS-SPLIT',
    name: 'Phòng Vi sinh tách mục',
    labType: 'micro',
    categories: ['air_micro'],
    airZone: 'processing',
    assignments: {
      airLocationConfigs: [
        {
          id: 'bsc-1',
          kind: 'bsc',
          code: 'BSC-II-01',
          samplingMethod: 'Hút bụi máy Air Sampler',
          pointsPerLocation: 2,
          acceptancePresetId: bscAir.id,
        },
        {
          id: 'vt-1',
          kind: 'other',
          code: 'VT1',
          note: 'Bàn thao tác chính',
          samplingMethod: 'Lắng bụi (đĩa mở nắp PCA / YGC / DG18)',
          pointsPerLocation: 2,
          acceptancePresetId: otherAir.id,
        },
      ],
    },
  };

  const sync = extractAreaControlItemSyncConfig(area, 'air_micro', {
    thresholdPresets: catalog,
  });
  const expanded = expandSamplingPointsByLocation(
    sync.locations.map((l) => l.label),
    sync.bscCodes,
    sync.pointsPerLocation,
    sync.locationPointCounts
  );

  const split = splitSamplingPointsByKind(expanded, sync, 'settle_plate');
  assert.deepEqual(split.bscPoints, ['BSC-II-01 · Đ1', 'BSC-II-01 · Đ2']);
  assert.deepEqual(split.controlAreaPoints, [
    'VT1: Bàn thao tác chính · Đ1',
    'VT1: Bàn thao tác chính · Đ2',
  ]);

  assert.equal(
    resolveGroupSamplingMethod(split.bscPoints, 'bsc', sync),
    'Hút bụi máy Air Sampler'
  );
  assert.equal(
    resolveGroupSamplingMethod(split.controlAreaPoints, 'other', sync),
    'Lắng bụi (đĩa mở nắp PCA / YGC / DG18)'
  );

  // BSC must NOT leak shared control-area locationSamplingMethod when BSC has none
  const bscNoMethodArea: LabAreaConfig = {
    ...area,
    assignments: {
      airLocationSamplingMethod: 'Lắng bụi chung cho khu vực',
      airLocationConfigs: [
        { id: 'bsc-empty', kind: 'bsc', code: 'BSC-II-02', pointsPerLocation: 1 },
        { id: 'vt-only', kind: 'other', code: 'VT2', pointsPerLocation: 1 },
      ],
    },
  };
  const syncNoMethod = extractAreaControlItemSyncConfig(bscNoMethodArea, 'air_micro', {
    thresholdPresets: catalog,
  });
  const expandedNoMethod = expandSamplingPointsByLocation(
    syncNoMethod.locations.map((l) => l.label),
    syncNoMethod.bscCodes,
    syncNoMethod.pointsPerLocation,
    syncNoMethod.locationPointCounts
  );
  const splitNoMethod = splitSamplingPointsByKind(expandedNoMethod, syncNoMethod, 'settle_plate');
  assert.deepEqual(splitNoMethod.bscPoints, ['BSC-II-02']);
  assert.deepEqual(splitNoMethod.controlAreaPoints, ['VT2']);
  assert.equal(resolveGroupSamplingMethod(splitNoMethod.bscPoints, 'bsc', syncNoMethod), '');
  assert.equal(
    resolveGroupSamplingMethod(splitNoMethod.controlAreaPoints, 'other', syncNoMethod),
    'Lắng bụi chung cho khu vực'
  );
});

test('evaluateUvPointEntry and aggregateUvBatchEvaluation evaluate per-area and per-BSC UV results accurately', () => {
  const limits = { minReductionPct: 80, maxLampHours: 2000 };

  const passArea = evaluateUvPointEntry(
    'VT 1: Phòng cấy vô trùng',
    'other',
    { a1: '220', a2: '240', b1: '10', b2: '14', hours: '1200' },
    limits
  );
  assert.equal(passArea.status, 'pass');
  assert.equal(passArea.meanA, 230);
  assert.equal(passArea.meanB, 12);
  assert.equal(passArea.reductionPct, 94.8);
  assert.equal(passArea.inoculumWarning, false);

  const failBscHours = evaluateUvPointEntry(
    'BSC-II-01',
    'bsc',
    { a1: '210', a2: '230', b1: '5', b2: '7', hours: '2400' },
    limits
  );
  assert.equal(failBscHours.status, 'fail');
  assert.ok(failBscHours.violations.some((v) => v.includes('2400h > 2000h')));

  const emptyRow = evaluateUvPointEntry(
    'VT 2',
    'other',
    { a1: '', a2: '200', b1: '5', b2: '5', hours: '500' },
    limits
  );
  assert.equal(emptyRow.status, 'empty');

  const batch = aggregateUvBatchEvaluation([passArea, failBscHours, emptyRow], limits);
  assert.ok(batch);
  assert.equal(batch.status, 'fail');
  assert.equal(batch.evaluatedCount, 2);
  assert.equal(batch.passCount, 1);
  assert.equal(batch.failCount, 1);
  assert.equal(batch.emptyCount, 1);
  assert.equal(batch.primaryItem.label, 'BSC-II-01');
  assert.ok(batch.summaryText.includes('VT 1: 94.8%'));
  assert.ok(batch.summaryText.includes('BSC-II-01: 97.3%'));
  assert.ok(batch.violationDetails.includes('BSC-II-01'));

  assert.equal(aggregateUvBatchEvaluation([emptyRow], limits), null);
});





