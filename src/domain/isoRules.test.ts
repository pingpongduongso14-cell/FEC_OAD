import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCapaFromLog,
  computeComplianceSummary,
  evaluateAirMicro,
  evaluateChemComfort,
  evaluateEquipmentTemp,
  evaluateSurfaceMicro,
  evaluateTempRh,
  evaluateUvEfficacy,
  generateCsvExport,
} from './isoRules';
import { SEED_CAPA_TICKETS, SEED_MONITORING_LOGS } from './seedData';

test('4.1 Temp/RH: Micro testing room boundaries (18-27 C, <= 70% RH)', () => {
  const passBoundary = evaluateTempRh({
    areaId: 'vs-testing-1',
    areaName: 'PTN Vi sinh',
    labType: 'micro',
    zoneType: 'micro_testing',
    temperatureC: 27.0,
    humidityPct: 70.0,
    shift: 'morning',
    equipmentCode: 'TH-01',
  });
  assert.equal(passBoundary.status, 'pass');

  const failHumidity = evaluateTempRh({
    areaId: 'vs-testing-1',
    areaName: 'PTN Vi sinh',
    labType: 'micro',
    zoneType: 'micro_testing',
    temperatureC: 24.0,
    humidityPct: 70.5,
    shift: 'afternoon',
    equipmentCode: 'TH-01',
  });
  assert.equal(failHumidity.status, 'fail');
  assert.match(failHumidity.recommendedActions[0], /TPC & nấm mốc/);
});

test('4.1 Temp/RH: Media storage requires strictly < 60% RH and <= 25 C', () => {
  const exactSixtyFails = evaluateTempRh({
    areaId: 'vs-media-store',
    areaName: 'Kho MT',
    labType: 'micro',
    zoneType: 'storage_media_chem',
    temperatureC: 24.5,
    humidityPct: 60.0,
    shift: 'morning',
    equipmentCode: 'TH-02',
  });
  assert.equal(exactSixtyFails.status, 'fail');
  assert.equal(exactSixtyFails.severity, 'critical');
  assert.match(exactSixtyFails.recommendedActions[0], /độ đông vón/);

  const justBelowPasses = evaluateTempRh({
    areaId: 'vs-media-store',
    areaName: 'Kho MT',
    labType: 'micro',
    zoneType: 'storage_media_chem',
    temperatureC: 25.0,
    humidityPct: 59.9,
    shift: 'morning',
    equipmentCode: 'TH-02',
  });
  assert.equal(justBelowPasses.status, 'pass');
});

test('4.2 Surface Micro (BHVS 001/1): BSC < 1, Processing <= 5, Other <= 10, Pathogen fails', () => {
  const bscFail = evaluateSurfaceMicro({
    areaId: 'vs-bsc-1',
    areaName: 'BSC-01',
    zoneType: 'bsc',
    method: 'contact_plate',
    samplePoints: 3,
    tpcCfuPerCm2: 1,
    yeastMoldCfuPerCm2: 0,
    pathogenOrDnaDetected: false,
    disinfectionRef: 'HDVS 002',
  });
  assert.equal(bscFail.status, 'fail');
  assert.equal(bscFail.formCode, 'BHVS 001/1');

  const pathogenFail = evaluateSurfaceMicro({
    areaId: 'vs-other',
    areaName: 'Khu vực khác',
    zoneType: 'other',
    method: 'swab',
    samplePoints: 2,
    tpcCfuPerCm2: 2,
    yeastMoldCfuPerCm2: 1,
    pathogenOrDnaDetected: true,
    disinfectionRef: 'HDVS 002',
  });
  assert.equal(pathogenFail.status, 'fail');
  assert.equal(pathogenFail.severity, 'critical');

  const blankPass = evaluateSurfaceMicro({
    areaId: 'vs-proc',
    areaName: 'Xử lý mẫu',
    zoneType: 'processing',
    method: 'contact_plate',
    samplePoints: 3,
    tpcCfuPerCm2: 1,
    yeastMoldCfuPerCm2: 0,
    pathogenOrDnaDetected: false,
    disinfectionRef: 'HDVS 002',
    blankCfu: 0,
  });
  assert.equal(blankPass.status, 'pass');
  assert.equal(blankPass.computedMetrics.blankCfu, 0);
  assert.match(blankPass.summaryText, /Trắng: 0/);
  assert.match(blankPass.thresholdText, /Mẫu trắng: 0/);

  const blankFail = evaluateSurfaceMicro({
    areaId: 'vs-proc',
    areaName: 'Xử lý mẫu',
    zoneType: 'processing',
    method: 'contact_plate',
    samplePoints: 3,
    tpcCfuPerCm2: 1,
    yeastMoldCfuPerCm2: 0,
    pathogenOrDnaDetected: false,
    disinfectionRef: 'HDVS 002',
    blankCfu: 1,
  });
  assert.equal(blankFail.status, 'fail');
  assert.equal(blankFail.severity, 'critical');
  assert.match(blankFail.violationDetails, /Mẫu trắng/);
});

test('4.3 Air Micro (BHVS 001/2): Blank > 0 fails, Other Mold <= 5, Disinfection has 3 SOP options', () => {
  const blankFail = evaluateAirMicro({
    areaId: 'vs-testing-1',
    areaName: 'PTN Vi sinh',
    zoneType: 'processing',
    method: 'settle_plate',
    blankCfu: 1,
    tpcCount: 2,
    yeastMoldCount: 0,
    pathogenOrDnaDetected: false,
    exposureMinutes: 15,
  });
  assert.equal(blankFail.status, 'fail');
  assert.equal(blankFail.recommendedActions.length, 3);

  const moldFail = evaluateAirMicro({
    areaId: 'vs-other',
    areaName: 'Khu vực khác',
    zoneType: 'other',
    method: 'air_sampler',
    blankCfu: 0,
    tpcCount: 25,
    yeastMoldCount: 6,
    pathogenOrDnaDetected: false,
    exposureMinutes: 15,
  });
  assert.equal(moldFail.status, 'fail');
  assert.match(moldFail.violationDetails, /Nấm men-mốc/);
});

test('5. UV Lamp Efficacy (BHVS 001/3): Formula ((A-B)/A)*100 >= 80%', () => {
  const passExact = evaluateUvEfficacy({
    areaId: 'vs-uv-room1',
    areaName: 'Đèn UV-01',
    lampCode: 'UV-01',
    strainLot: '',
    strainAtccCode: 'K. aerogenes ATCC 13048',
    strainLabCode: 'PTN-VSCĐ-01',
    pcaLotNumber: 'LOT-PCA-2603',
    controlPlate1: 200,
    controlPlate2: 200,
    uvPlate1: 40,
    uvPlate2: 40,
    exposureMinutes: 2,
    lampHoursUsed: 500,
  });
  assert.equal(passExact.status, 'pass');
  assert.equal(passExact.computedMetrics.reductionPct, 80);
  assert.equal(passExact.computedMetrics.strainAtccCode, 'K. aerogenes ATCC 13048');
  assert.equal(passExact.computedMetrics.strainLabCode, 'PTN-VSCĐ-01');
  assert.equal(passExact.computedMetrics.pcaLotNumber, 'LOT-PCA-2603');
  assert.equal(passExact.computedMetrics.strainLot, 'K. aerogenes ATCC 13048 · PTN: PTN-VSCĐ-01');
  assert.ok(Object.keys(passExact.computedMetrics).length <= 20);

  const failLow = evaluateUvEfficacy({
    areaId: 'vs-uv-room1',
    areaName: 'Đèn UV-01',
    lampCode: 'UV-01',
    strainLot: 'ATCC 13048',
    controlPlate1: 220,
    controlPlate2: 230,
    uvPlate1: 60,
    uvPlate2: 65,
    exposureMinutes: 2,
    lampHoursUsed: 2800,
  });
  assert.equal(failLow.status, 'fail');
  assert.equal(failLow.computedMetrics.reductionPct, 72.2);
  assert.match(failLow.recommendedActions[0], /Thay thế bóng đèn/);
});

test('Chemistry Comfort (BHHH 001/1): Fume hood velocity, pressure, lux, Type I water', () => {
  const passChem = evaluateChemComfort({
    areaId: 'hh-fumehood-1',
    areaName: 'FH-01',
    pressureZone: 'negative_chem_lab',
    fumeHoodVelocityMs: 0.5,
    differentialPressurePa: -8,
    illuminanceLux: 550,
    waterConductivityUsCm: 0.055,
    sashHeightCm: 40,
  });
  assert.equal(passChem.status, 'pass');

  const failChem = evaluateChemComfort({
    areaId: 'hh-fumehood-1',
    areaName: 'FH-01',
    pressureZone: 'negative_chem_lab',
    fumeHoodVelocityMs: 0.32,
    differentialPressurePa: 2,
    illuminanceLux: 420,
    waterConductivityUsCm: 0.25,
    sashHeightCm: 55,
  });
  assert.equal(failChem.status, 'fail');
  assert.equal(failChem.severity, 'critical');
});

test('CAPA builder, compliance summary, and UTF-8 BOM CSV export work accurately', () => {
  const summary = computeComplianceSummary(SEED_MONITORING_LOGS, SEED_CAPA_TICKETS);
  assert.equal(summary.totalRecords, 8);
  assert.equal(summary.passRecords, 6);
  assert.equal(summary.failRecords, 2);
  assert.equal(summary.openCapas, 1);
  assert.equal(summary.closedCapas, 1);
  assert.equal(
    SEED_MONITORING_LOGS.some((l) => l.category === 'chem_comfort'),
    false
  );
  assert.equal(
    SEED_CAPA_TICKETS.some((c) => c.category === 'chem_comfort'),
    false
  );

  const uvEval = evaluateUvEfficacy({
    areaId: 'vs-uv-room1',
    areaName: 'Đèn UV-01',
    lampCode: 'UV-01',
    strainLot: 'ATCC 13048',
    controlPlate1: 220,
    controlPlate2: 220,
    uvPlate1: 70,
    uvPlate2: 70,
    exposureMinutes: 2,
    lampHoursUsed: 3000,
  });
  const capa = buildCapaFromLog(SEED_MONITORING_LOGS[0], uvEval, 'CAPA-TEST-01');
  assert.equal(capa.status, 'open');
  assert.equal(capa.severity, 'critical');

  const csv = generateCsvExport(SEED_MONITORING_LOGS);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.match(csv, /BHVS 001\/1/);
  assert.match(csv, /BM-HH-001\/0/);
});

test('Temp/RH and Equipment Temp use BMCL 05/23 and evaluateEquipmentTemp validates min/max range', () => {
  const roomPass = evaluateTempRh({
    areaId: 'vs-testing-1',
    areaName: 'PTN Vi sinh',
    labType: 'micro',
    zoneType: 'micro_testing',
    temperatureC: 23.0,
    humidityPct: 58.0,
    shift: 'morning',
    equipmentCode: 'TH-01',
  });
  assert.equal(roomPass.formCode, 'BMCL 05/23');

  const eqPass = evaluateEquipmentTemp({
    areaId: 'vs-testing-1',
    areaName: 'PTN Vi sinh',
    equipmentCode: 'TM-VS-01',
    temperatureC: 5.0,
    minTempC: 2.0,
    maxTempC: 8.0,
    shift: 'morning',
  });
  assert.equal(eqPass.status, 'pass');
  assert.equal(eqPass.formCode, 'BMCL 05/23');
  assert.equal(eqPass.computedMetrics.mode, 'equipment_temp');

  const eqFail = evaluateEquipmentTemp({
    areaId: 'vs-testing-1',
    areaName: 'PTN Vi sinh',
    equipmentCode: 'TM-VS-01',
    temperatureC: 9.5,
    minTempC: 2.0,
    maxTempC: 8.0,
    shift: 'afternoon',
  });
  assert.equal(eqFail.status, 'fail');
  assert.equal(eqFail.formCode, 'BMCL 05/23');
  assert.ok(eqFail.violationDetails.includes('9.5 °C'));
  assert.ok(eqFail.recommendedActions.length > 0);
});

test('evaluateTempRh respects independent monitorTemperature and monitorHumidity flags', () => {
  // Temperature-only area: high humidity value must be ignored and omitted from summary/metrics
  const tempOnly = evaluateTempRh({
    areaId: 'eq-fridge',
    areaName: 'Tủ mát mẫu',
    labType: 'micro',
    zoneType: 'micro_testing',
    temperatureC: 23.0,
    humidityPct: 95.0,
    shift: 'morning',
    equipmentCode: 'TH-01',
    monitorTemperature: true,
    monitorHumidity: false,
  });
  assert.equal(tempOnly.status, 'pass');
  assert.equal(tempOnly.summaryText, '23.0 °C (Ca sáng)');
  assert.equal(tempOnly.thresholdText, '18,0–27,0 °C');
  assert.equal('temperatureC' in tempOnly.computedMetrics, true);
  assert.equal('humidityPct' in tempOnly.computedMetrics, false);

  // Humidity-only area: out-of-range temperature must be ignored and omitted from summary/metrics
  const rhOnly = evaluateTempRh({
    areaId: 'room-rh',
    areaName: 'Kho khô',
    labType: 'micro',
    zoneType: 'storage_media_chem',
    temperatureC: 40.0,
    humidityPct: 62.0,
    shift: 'afternoon',
    equipmentCode: 'TH-02',
    monitorTemperature: false,
    monitorHumidity: true,
  });
  assert.equal(rhOnly.status, 'fail');
  assert.equal(rhOnly.summaryText, '62.0 %RH (Ca chiều)');
  assert.equal(rhOnly.thresholdText, 'Độ ẩm < 60,0 %RH');
  assert.equal('temperatureC' in rhOnly.computedMetrics, false);
  assert.equal('humidityPct' in rhOnly.computedMetrics, true);
});

