import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateLocationNumericValues,
  applySyncedEvaluationOverrides,
  buildReadingDateSuggestions,
  buildReadingTimeSuggestions,
  extractAreaControlItemSyncConfig,
  formatReadingDateDisplay,
  formatShortLocationLabel,
  getDefaultReadingTimePlaceholder,
} from './monitoringSync';
import {
  evaluateAirMicro,
  evaluateSurfaceMicro,
  evaluateTempRh,
  evaluateUvEfficacy,
} from './isoRules';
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
