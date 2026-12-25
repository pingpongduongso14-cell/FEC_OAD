import {
  AirMicroInput,
  AirZoneType,
  CapaTicket,
  ChemComfortInput,
  ComplianceSummary,
  CustomAirLimits,
  CustomMassLimits,
  CustomOvenTempLimits,
  CustomSurfaceLimits,
  CustomTempRhLimits,
  CustomUvLimits,
  EquipmentTempInput,
  EvaluationResult,
  LabAreaConfig,
  LabType,
  MassZoneType,
  MonitoringCategory,
  MonitoringLog,
  OvenTempZoneType,
  SurfaceMicroInput,
  SurfaceZoneType,
  TempRhInput,
  TempRhZoneType,
  UvEfficacyInput,
  UvZoneType,
} from './types';

export const LAB_AREAS: LabAreaConfig[] = [
  // Lĩnh vực Sinh học (VSCĐ & SHPT — HDVS 001 - LBH: 08)
  {
    id: 'vs-testing-1',
    code: 'PTN-VS-01',
    name: 'Phòng Thử nghiệm Vi sinh chính',
    labType: 'micro',
    laboCode: 'VSCĐ',
    categories: ['temp_rh', 'surface_micro', 'air_micro'],
    tempRhZone: 'micro_testing',
    surfaceZone: 'processing',
    airZone: 'processing',
  },
  {
    id: 'vs-pcr',
    code: 'PTN-SHPT-02',
    name: 'Phòng Sinh học phân tử (PCR / Ly trích DNA)',
    labType: 'micro',
    laboCode: 'SHPT',
    categories: ['temp_rh', 'surface_micro', 'air_micro'],
    tempRhZone: 'micro_testing',
    surfaceZone: 'processing',
    airZone: 'processing',
  },
  {
    id: 'vs-media-store',
    code: 'KHO-MT-01',
    name: 'Kho Môi trường chưa pha & Hóa chất Vi sinh',
    labType: 'micro',
    laboCode: 'VSCĐ',
    categories: ['temp_rh'],
    tempRhZone: 'storage_media_chem',
  },
  {
    id: 'vs-bsc-1',
    code: 'BSC-II-01',
    name: 'Tủ An toàn sinh học Cấp II (BSC-01)',
    labType: 'micro',
    laboCode: 'VSCĐ',
    categories: ['surface_micro', 'air_micro', 'uv_efficacy'],
    surfaceZone: 'bsc',
    airZone: 'bsc',
  },
  {
    id: 'vs-other',
    code: 'VS-PHUTRO-03',
    name: 'Khu vực Rửa dụng cụ & Pha chế môi trường',
    labType: 'micro',
    laboCode: 'VSCĐ',
    categories: ['temp_rh', 'surface_micro', 'air_micro'],
    tempRhZone: 'micro_testing',
    surfaceZone: 'other',
    airZone: 'other',
  },
  {
    id: 'vs-uv-room1',
    code: 'UV-CAY-01',
    name: 'Đèn UV Phòng Cấy vô trùng (UV-01)',
    labType: 'micro',
    laboCode: 'VSCĐ',
    categories: ['uv_efficacy'],
  },
  // Lĩnh vực Hóa học (HCCĐ & PTTP — ISO 17025 / GLP)
  {
    id: 'hh-balance-hplc',
    code: 'PTN-HH-CAN',
    name: 'Phòng Cân phân tích & Sắc ký HPLC/GC-MS',
    labType: 'chem',
    laboCode: 'PTTP',
    categories: ['temp_rh'],
    tempRhZone: 'chem_balance_instrument',
  },
  {
    id: 'hh-testing-main',
    code: 'PTN-HH-01',
    name: 'Phòng Thử nghiệm Hóa lý & Chuẩn bị mẫu',
    labType: 'chem',
    laboCode: 'HCCĐ',
    categories: ['temp_rh'],
    tempRhZone: 'chem_testing',
  },
  {
    id: 'hh-chem-store',
    code: 'KHO-HH-CRM',
    name: 'Kho Hóa chất & Chất chuẩn đối chiếu (CRM)',
    labType: 'chem',
    laboCode: 'HCCĐ',
    categories: ['temp_rh'],
    tempRhZone: 'chem_storage',
  },
];

export const ACTIVE_MONITORING_CATEGORIES: MonitoringCategory[] = [
  'temp_rh',
  'surface_micro',
  'air_micro',
  'uv_efficacy',
];

export const CATEGORY_LABELS: Record<MonitoringCategory, string> = {
  temp_rh: 'Nhiệt độ & Độ ẩm',
  surface_micro: 'Vi sinh bề mặt (BHVS 001/1)',
  air_micro: 'Vi sinh không khí (BHVS 001/2)',
  uv_efficacy: 'Hiệu năng đèn UV (BHVS 001/3)',
  chem_comfort: 'Tiện nghi & Tủ hút Hóa (BHHH 001/1)',
};

export const LAB_TYPE_LABELS: Record<LabType, string> = {
  micro: 'Vi sinh - SHPT',
  chem: 'Hóa học - Phân tích',
};

export const AIR_DISINFECTION_OPTIONS = [
  'Chiếu đèn UV khử trùng liên tục 30 phút – 1 giờ và kiểm tra lại (HDVS 002)',
  'Xông Formol 40% (40 mL) + KMnO4 (20 g)/m³ trong 15–20 phút, thông khí và kiểm tra lại',
  'Xịt khử trùng phòng + lau sàn theo HDVS 002 và lấy mẫu kiểm tra lại',
];

export const SURFACE_CORRECTION_OPTIONS = [
  'Thực hiện lại toàn bộ quy trình lau chùi, khử trùng bề mặt theo HDVS 002, truy tìm nguyên nhân và kiểm tra lại',
  'Khử trùng tăng cường bằng cồn 70% / dung dịch sát khuẩn phổ rộng và khóa bàn/tủ đến khi tái kiểm đạt',
  'Khử nhiễm DNA bằng dung dịch tẩy rửa chuyên dụng (DNA-Away / NaClO 1%) và kiểm tra lại mẫu đối chứng',
];

export const UV_CORRECTION_OPTIONS = [
  'Thay thế bóng đèn cực tím (UV) mới, vệ sinh máng phản xạ và thực hiện kiểm tra hiệu năng lại theo BHVS 001/3',
  'Kiểm tra nguồn cấp / chấn lưu đèn UV, lau sạch bụi bề mặt ống thủy tinh và đo kiểm chứng lại với K. aerogenes ATCC 13048',
];

export const CHEM_CORRECTION_OPTIONS = [
  'Tạm ngưng thao tác hóa chất bay hơi, điều chỉnh chiều cao cửa kính (sash ≤ 45 cm) và kiểm tra quạt hút / lọc khí',
  'Kiểm tra hệ thống cấp-hút khí HVAC cân bằng chênh áp phòng, báo bảo trì hiệu chuẩn lưu lượng tủ hút',
  'Thay lõi lọc trao đổi ion / đèn UV máy nước siêu sạch loại I, xả rửa và kiểm tra độ dẫn điện ≤ 0,1 µS/cm',
  'Bổ sung hoặc thay bóng đèn LED đạt chuẩn độ rọi ≥ 500 lux tại bàn chuẩn độ / phân tích',
];

export function sanitizeString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function isValidFirestoreId(id: string): boolean {
  return id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

export function getDefaultTempRhLimits(zone: TempRhZoneType): CustomTempRhLimits {
  switch (zone) {
    case 'storage_media_chem':
      return { minTempC: null, maxTempC: 25, minRhPct: null, maxRhPct: 60, maxRhStrict: true };
    case 'chem_balance_instrument':
      return { minTempC: 20, maxTempC: 25, minRhPct: 35, maxRhPct: 60, maxRhStrict: false };
    case 'chem_storage':
      return { minTempC: 15, maxTempC: 25, minRhPct: null, maxRhPct: 60, maxRhStrict: true };
    case 'chem_testing':
    case 'micro_testing':
    default:
      return { minTempC: 18, maxTempC: 27, minRhPct: null, maxRhPct: 70, maxRhStrict: false };
  }
}

export function getDefaultSurfaceLimits(zone: SurfaceZoneType): CustomSurfaceLimits {
  if (zone === 'bsc') return { maxTpcCfu: 1, maxMoldCfu: 1, strictLess: true };
  if (zone === 'processing') return { maxTpcCfu: 5, maxMoldCfu: 5, strictLess: false };
  return { maxTpcCfu: 10, maxMoldCfu: 10, strictLess: false };
}

export function getDefaultAirLimits(zone: AirZoneType): CustomAirLimits {
  if (zone === 'bsc') return { settleMaxTpc: 1, samplerMaxTpc: 1, maxMold: 1, strictLess: true };
  if (zone === 'processing') return { settleMaxTpc: 5, samplerMaxTpc: 10, maxMold: 5, strictLess: false };
  return { settleMaxTpc: 15, samplerMaxTpc: 30, maxMold: 5, strictLess: false };
}

export function getDefaultUvLimits(zone: UvZoneType): CustomUvLimits {
  if (zone === 'uv_strict') return { minReductionPct: 90, maxLampHours: 1500 };
  if (zone === 'uv_bsc') return { minReductionPct: 80, maxLampHours: 2000 };
  return { minReductionPct: 80, maxLampHours: 2500 };
}

export function getDefaultMassLimits(zone: MassZoneType): CustomMassLimits {
  switch (zone) {
    case 'analytical_balance':
      return { maxTolerance: 0.2, unit: 'mg', checkWeightG: 100 };
    case 'precision_balance':
      return { maxTolerance: 2, unit: 'mg', checkWeightG: 200 };
    case 'moisture_balance':
      return { maxTolerance: 0.1, unit: 'g', checkWeightG: 50 };
    case 'technical_balance':
    default:
      return { maxTolerance: 0.02, unit: 'g', checkWeightG: 500 };
  }
}

export function getDefaultOvenTempLimits(zone: OvenTempZoneType): CustomOvenTempLimits {
  switch (zone) {
    case 'incubator_30':
      return { targetTempC: 30, minTempC: 29, maxTempC: 31 };
    case 'incubator_44':
      return { targetTempC: 44, minTempC: 43.5, maxTempC: 44.5 };
    case 'drying_oven_105':
      return { targetTempC: 105, minTempC: 103, maxTempC: 107 };
    case 'sterilizing_oven_170':
      return { targetTempC: 170, minTempC: 165, maxTempC: 175 };
    case 'fridge_2_8':
      return { targetTempC: 5, minTempC: 2, maxTempC: 8 };
    case 'freezer_neg20':
      return { targetTempC: -20, minTempC: -25, maxTempC: -15 };
    case 'incubator_37':
    default:
      return { targetTempC: 37, minTempC: 36, maxTempC: 38 };
  }
}

export function formatTempRhLimitsShort(limits: CustomTempRhLimits): string {
  const tempPart =
    limits.minTempC !== null && limits.minTempC !== undefined
      ? `${limits.minTempC}–${limits.maxTempC} °C`
      : `≤ ${limits.maxTempC} °C`;
  const rhOp = limits.maxRhStrict ? '<' : '≤';
  const rhPart =
    limits.minRhPct !== null && limits.minRhPct !== undefined
      ? `${limits.minRhPct}–${limits.maxRhPct}% RH`
      : `${rhOp} ${limits.maxRhPct}% RH`;
  return `${tempPart} · ${rhPart}`;
}

export function formatSurfaceLimitsShort(limits: CustomSurfaceLimits): string {
  const op = limits.strictLess ? '<' : '≤';
  if (limits.maxTpcCfu === limits.maxMoldCfu) {
    return `${op} ${limits.maxTpcCfu} CFU/cm²`;
  }
  return `TPC ${op} ${limits.maxTpcCfu} · Nấm ${op} ${limits.maxMoldCfu} CFU/cm²`;
}

export function formatAirLimitsShort(limits: CustomAirLimits): string {
  const op = limits.strictLess ? '<' : '≤';
  if (limits.settleMaxTpc === limits.samplerMaxTpc && limits.settleMaxTpc === limits.maxMold) {
    return `${op} ${limits.settleMaxTpc} CFU`;
  }
  return `${op} ${limits.settleMaxTpc} lắng / ${op} ${limits.samplerMaxTpc} m³ · Nấm ${op} ${limits.maxMold}`;
}

export function formatUvLimitsShort(limits: CustomUvLimits): string {
  const hrsPart =
    limits.maxLampHours !== null && limits.maxLampHours !== undefined
      ? ` · ≤ ${limits.maxLampHours} giờ`
      : '';
  return `Giảm ≥ ${limits.minReductionPct}%${hrsPart}`;
}

export function formatMassLimitsShort(limits: CustomMassLimits): string {
  const weightPart =
    limits.checkWeightG !== null && limits.checkWeightG !== undefined
      ? ` · Quả chuẩn ${limits.checkWeightG} g`
      : '';
  return `± ${limits.maxTolerance} ${limits.unit}${weightPart}`;
}

export function formatOvenTempLimitsShort(limits: CustomOvenTempLimits): string {
  const targetPart =
    limits.targetTempC !== null && limits.targetTempC !== undefined
      ? `Đặt ${limits.targetTempC} °C · `
      : '';
  return `${targetPart}${limits.minTempC}–${limits.maxTempC} °C`;
}

/**
 * 4.1. NHIỆT ĐỘ & ĐỘ ẨM (HDVS 001 - LBH: 08 & ISO 17025/GLP Hóa)
 */
export function evaluateTempRh(input: TempRhInput): EvaluationResult {
  const violations: string[] = [];
  const recommendedActions: string[] = [];
  let tempThresholdText = '';
  let rhThresholdText = '';
  const formCode = 'BMCL 05/23';
  let severity: 'high' | 'critical' = 'high';

  const checkTemp = input.monitorTemperature !== false;
  const checkRh = input.monitorHumidity !== false;

  if (input.customLimits) {
    const lim = input.customLimits;
    tempThresholdText =
      lim.minTempC !== null && lim.minTempC !== undefined
        ? `${lim.minTempC.toFixed(1).replace('.', ',')}–${lim.maxTempC.toFixed(1).replace('.', ',')} °C`
        : `≤ ${lim.maxTempC.toFixed(1).replace('.', ',')} °C`;
    const rhOp = lim.maxRhStrict ? '<' : '≤';
    rhThresholdText =
      lim.minRhPct !== null && lim.minRhPct !== undefined
        ? `Độ ẩm ${lim.minRhPct.toFixed(1).replace('.', ',')}–${lim.maxRhPct.toFixed(1).replace('.', ',')} %RH`
        : `Độ ẩm ${rhOp} ${lim.maxRhPct.toFixed(1).replace('.', ',')} %RH`;

    if (checkTemp) {
      const belowMinT =
        lim.minTempC !== null && lim.minTempC !== undefined && input.temperatureC < lim.minTempC;
      const aboveMaxT = input.temperatureC > lim.maxTempC;
      if (belowMinT || aboveMaxT) {
        violations.push(
          `Nhiệt độ ${input.temperatureC.toFixed(1)} °C ngoài ngưỡng ${
            lim.minTempC !== null && lim.minTempC !== undefined
              ? `${lim.minTempC}–${lim.maxTempC} °C`
              : `≤ ${lim.maxTempC} °C`
          }`
        );
      }
    }

    if (checkRh) {
      const belowMinRh =
        lim.minRhPct !== null && lim.minRhPct !== undefined && input.humidityPct < lim.minRhPct;
      const aboveMaxRh = lim.maxRhStrict
        ? input.humidityPct >= lim.maxRhPct
        : input.humidityPct > lim.maxRhPct;
      if (belowMinRh || aboveMaxRh) {
        violations.push(
          `Độ ẩm ${input.humidityPct.toFixed(1)} %RH ngoài ngưỡng ${
            lim.minRhPct !== null && lim.minRhPct !== undefined
              ? `${lim.minRhPct}–${lim.maxRhPct}%`
              : `${rhOp} ${lim.maxRhPct}%`
          }`
        );
        if (lim.maxRhStrict) severity = 'critical';
      }
    }

    if (violations.length > 0) {
      recommendedActions.push(
        'Kiểm tra và điều chỉnh hệ thống điều hòa / hút ẩm về đúng ngưỡng quy định, theo dõi lại sau 30 phút và đánh giá ảnh hưởng phép thử'
      );
    }
  } else switch (input.zoneType) {
    case 'micro_testing': {
      tempThresholdText = '18,0–27,0 °C';
      rhThresholdText = 'Độ ẩm ≤ 70,0 %RH';
      if (checkTemp && (input.temperatureC < 18 || input.temperatureC > 27)) {
        violations.push(`Nhiệt độ ${input.temperatureC.toFixed(1)} °C ngoài ngưỡng 18–27 °C`);
      }
      if (checkRh && input.humidityPct > 70) {
        violations.push(`Độ ẩm ${input.humidityPct.toFixed(1)} %RH vượt ngưỡng ≤ 70%`);
        recommendedActions.push(
          'RH > 70% (khu vực thử nghiệm): Tăng cường kiểm tra TPC & nấm mốc theo HDVS 001, bật máy hút ẩm bổ sung'
        );
      }
      if (violations.length > 0 && recommendedActions.length === 0) {
        recommendedActions.push(
          'Kiểm tra và điều chỉnh điều hòa HVAC về dải 18–27 °C, theo dõi lại sau 30 phút và đánh giá ảnh hưởng phép thử'
        );
      }
      break;
    }
    case 'storage_media_chem': {
      tempThresholdText = '≤ 25,0 °C';
      rhThresholdText = 'Độ ẩm < 60,0 %RH';
      if (checkTemp && input.temperatureC > 25) {
        violations.push(`Nhiệt độ kho ${input.temperatureC.toFixed(1)} °C vượt ngưỡng ≤ 25 °C`);
      }
      // HDVS 001 specifies strictly < 60% RH
      if (checkRh && input.humidityPct >= 60) {
        violations.push(`Độ ẩm kho ${input.humidityPct.toFixed(1)} %RH không đạt (< 60%)`);
        severity = 'critical';
        recommendedActions.push(
          'RH ≥ 60% (kho môi trường/hóa chất): Kiểm tra độ đông vón môi trường bột & đánh giá lại hiệu năng môi trường sau pha (HDVS 001)'
        );
      }
      if (violations.length > 0 && recommendedActions.length === 0) {
        recommendedActions.push(
          'Hạ nhiệt độ kho bảo quản xuống ≤ 25 °C, kiểm tra tình trạng đóng gói môi trường/hóa chất nhạy nhiệt'
        );
      }
      break;
    }
    case 'chem_balance_instrument': {
      tempThresholdText = '20,0–25,0 °C';
      rhThresholdText = 'Độ ẩm 35,0–60,0 %RH';
      if (checkTemp && (input.temperatureC < 20 || input.temperatureC > 25)) {
        violations.push(`Nhiệt độ phòng cân/thiết bị ${input.temperatureC.toFixed(1)} °C ngoài ngưỡng 20–25 °C`);
        severity = 'critical';
      }
      if (checkRh && (input.humidityPct < 35 || input.humidityPct > 60)) {
        violations.push(`Độ ẩm phòng cân/thiết bị ${input.humidityPct.toFixed(1)} %RH ngoài ngưỡng 35–60%`);
      }
      if (violations.length > 0) {
        recommendedActions.push(
          'Tạm ngưng cân chuẩn / kiểm tra độ trôi chuẩn thiết bị HPLC/GC-MS, ổn định HVAC và thực hiện kiểm tra nội kiểm (check-standard) trước khi phân tích lại'
        );
      }
      break;
    }
    case 'chem_storage': {
      tempThresholdText = '15,0–25,0 °C';
      rhThresholdText = 'Độ ẩm < 60,0 %RH';
      if (checkTemp && (input.temperatureC < 15 || input.temperatureC > 25)) {
        violations.push(`Nhiệt độ kho hóa chất ${input.temperatureC.toFixed(1)} °C ngoài ngưỡng 15–25 °C`);
      }
      if (checkRh && input.humidityPct >= 60) {
        violations.push(`Độ ẩm kho hóa chất ${input.humidityPct.toFixed(1)} %RH không đạt (< 60%)`);
        severity = 'critical';
      }
      if (violations.length > 0) {
        recommendedActions.push(
          'Kiểm tra niêm phong hóa chất hút ẩm, đánh giá độ ổn định chất chuẩn CRM và vận hành máy hút ẩm kho'
        );
      }
      break;
    }
    case 'chem_testing':
    default: {
      tempThresholdText = '18,0–27,0 °C';
      rhThresholdText = 'Độ ẩm ≤ 70,0 %RH';
      if (checkTemp && (input.temperatureC < 18 || input.temperatureC > 27)) {
        violations.push(`Nhiệt độ ${input.temperatureC.toFixed(1)} °C ngoài ngưỡng 18–27 °C`);
      }
      if (checkRh && input.humidityPct > 70) {
        violations.push(`Độ ẩm ${input.humidityPct.toFixed(1)} %RH vượt ngưỡng ≤ 70%`);
      }
      if (violations.length > 0) {
        recommendedActions.push(
          'Điều chỉnh hệ thống điều hòa/hút ẩm phòng Hóa lý, đánh giá ảnh hưởng đến mẫu dễ hút ẩm và chuẩn độ'
        );
      }
      break;
    }
  }

  const thresholdParts: string[] = [];
  if (checkTemp) thresholdParts.push(tempThresholdText);
  if (checkRh) thresholdParts.push(rhThresholdText);
  const thresholdText = thresholdParts.join('; ');

  const status = violations.length === 0 ? 'pass' : 'fail';
  const shiftLabel = input.shift === 'morning' ? 'Ca sáng' : 'Ca chiều';

  const summaryParts: string[] = [];
  if (checkTemp) summaryParts.push(`${input.temperatureC.toFixed(1)} °C`);
  if (checkRh) summaryParts.push(`${input.humidityPct.toFixed(1)} %RH`);

  const computedMetrics: Record<string, number | string | boolean> = {
    shift: input.shift,
    zoneType: input.zoneType,
    equipmentCode: sanitizeString(input.equipmentCode || 'TH-01', 40),
  };
  if (checkTemp) {
    computedMetrics.temperatureC = Number(input.temperatureC.toFixed(2));
  }
  if (checkRh) {
    computedMetrics.humidityPct = Number(input.humidityPct.toFixed(2));
  }
  if (!checkTemp || !checkRh) {
    computedMetrics.monitorTemperature = checkTemp;
    computedMetrics.monitorHumidity = checkRh;
  }

  return {
    status,
    formCode,
    summaryText: `${summaryParts.join(' · ')} (${shiftLabel})`,
    thresholdText,
    violationDetails: violations.join('; '),
    recommendedActions,
    severity,
    computedMetrics,
  };
}

/**
 * NHIỆT ĐỘ THIẾT BỊ (Tủ mát, tủ đông, tủ ấm, tủ sấy · Biểu mẫu BMCL 05/23)
 */
export function evaluateEquipmentTemp(input: EquipmentTempInput): EvaluationResult {
  const violations: string[] = [];
  const recommendedActions: string[] = [];
  const minT = Math.min(input.minTempC, input.maxTempC);
  const maxT = Math.max(input.minTempC, input.maxTempC);
  const thresholdText = `${minT.toFixed(1).replace('.', ',')}–${maxT.toFixed(1).replace('.', ',')} °C`;
  const eqCode = sanitizeString(input.equipmentCode || 'TB-01', 40);

  if (input.temperatureC < minT || input.temperatureC > maxT) {
    violations.push(
      `Nhiệt độ thiết bị ${eqCode} (${input.temperatureC.toFixed(1)} °C) ngoài ngưỡng quy định ${thresholdText}`
    );
    recommendedActions.push(
      'Kiểm tra bộ điều nhiệt/cảm biến thiết bị, chuyển mẫu/môi trường sang thiết bị dự phòng nếu cần và đánh giá ảnh hưởng kết quả thử nghiệm'
    );
  }

  const status = violations.length === 0 ? 'pass' : 'fail';
  const shiftLabel = input.shift === 'morning' ? 'Ca sáng' : 'Ca chiều';

  return {
    status,
    formCode: 'BMCL 05/23',
    summaryText: `Nhiệt độ thiết bị ${eqCode}: ${input.temperatureC.toFixed(1)} °C (${shiftLabel})`,
    thresholdText,
    violationDetails: violations.join('; '),
    recommendedActions,
    severity: 'high',
    computedMetrics: {
      mode: 'equipment_temp',
      temperatureC: Number(input.temperatureC.toFixed(2)),
      minTempC: Number(minT.toFixed(2)),
      maxTempC: Number(maxT.toFixed(2)),
      shift: input.shift,
      equipmentCode: eqCode,
    },
  };
}

/**
 * 4.2. VI SINH BỀ MẶT (HDVS 001 - LBH: 08 · Biểu mẫu BHVS 001/1 - LBH: 08)
 */
export function evaluateSurfaceMicro(input: SurfaceMicroInput): EvaluationResult {
  const violations: string[] = [];
  let thresholdText = '';
  let severity: 'high' | 'critical' = 'high';

  const totalCfu = Math.max(input.tpcCfuPerCm2, input.yeastMoldCfuPerCm2);

  if (input.customLimits) {
    const lim = input.customLimits;
    const op = lim.strictLess ? '<' : '≤';
    const zoneLabel =
      input.zoneType === 'bsc'
        ? 'Tủ ATSH'
        : input.zoneType === 'processing'
          ? 'Xử lý/cân/cấy'
          : 'Khu vực khác';
    thresholdText =
      lim.maxTpcCfu === lim.maxMoldCfu
        ? `${zoneLabel}: ${op} ${lim.maxTpcCfu} CFU/cm²; VSV gây bệnh/DNA: Không có`
        : `${zoneLabel}: TPC ${op} ${lim.maxTpcCfu}, Nấm ${op} ${lim.maxMoldCfu} CFU/cm²; VSV gây bệnh/DNA: Không có`;
    const tpcFail = lim.strictLess
      ? input.tpcCfuPerCm2 >= lim.maxTpcCfu
      : input.tpcCfuPerCm2 > lim.maxTpcCfu;
    const moldFail = lim.strictLess
      ? input.yeastMoldCfuPerCm2 >= lim.maxMoldCfu
      : input.yeastMoldCfuPerCm2 > lim.maxMoldCfu;
    if (tpcFail) {
      violations.push(
        `TPC bề mặt ${input.tpcCfuPerCm2} CFU/cm² vượt ngưỡng ${op} ${lim.maxTpcCfu} CFU/cm²`
      );
      if (lim.strictLess) severity = 'critical';
    }
    if (moldFail) {
      violations.push(
        `Nấm men-mốc ${input.yeastMoldCfuPerCm2} CFU/cm² vượt ngưỡng ${op} ${lim.maxMoldCfu} CFU/cm²`
      );
      if (lim.strictLess) severity = 'critical';
    }
  } else if (input.zoneType === 'bsc') {
    thresholdText = 'Tủ ATSH: < 1 CFU/cm²; VSV gây bệnh/DNA: Không có';
    if (input.tpcCfuPerCm2 >= 1) {
      violations.push(`TPC bề mặt ${input.tpcCfuPerCm2} CFU/cm² (yêu cầu < 1 CFU/cm²)`);
      severity = 'critical';
    }
    if (input.yeastMoldCfuPerCm2 >= 1) {
      violations.push(`Nấm men-mốc ${input.yeastMoldCfuPerCm2} CFU/cm² (yêu cầu < 1 CFU/cm²)`);
      severity = 'critical';
    }
  } else if (input.zoneType === 'processing') {
    thresholdText = 'Xử lý/cân/cấy/ly trích: ≤ 5 CFU/cm²; VSV gây bệnh/DNA: Không có';
    if (input.tpcCfuPerCm2 > 5) {
      violations.push(`TPC bề mặt ${input.tpcCfuPerCm2} CFU/cm² vượt ngưỡng ≤ 5 CFU/cm²`);
    }
    if (input.yeastMoldCfuPerCm2 > 5) {
      violations.push(`Nấm men-mốc ${input.yeastMoldCfuPerCm2} CFU/cm² vượt ngưỡng ≤ 5 CFU/cm²`);
    }
  } else {
    thresholdText = 'Khu vực khác: ≤ 10 CFU/cm²; VSV gây bệnh/DNA: Không có';
    if (input.tpcCfuPerCm2 > 10) {
      violations.push(`TPC bề mặt ${input.tpcCfuPerCm2} CFU/cm² vượt ngưỡng ≤ 10 CFU/cm²`);
    }
    if (input.yeastMoldCfuPerCm2 > 10) {
      violations.push(`Nấm men-mốc ${input.yeastMoldCfuPerCm2} CFU/cm² vượt ngưỡng ≤ 10 CFU/cm²`);
    }
  }

  if (typeof input.blankCfu === 'number' && input.blankCfu > 0) {
    violations.push(
      `Mẫu trắng (Blank) = ${input.blankCfu} CFU (yêu cầu = 0 — nghi nhiễm chéo môi trường/thao tác)`
    );
    severity = 'critical';
  }

  if (input.pathogenOrDnaDetected) {
    violations.push('Phát hiện VSV gây bệnh / DNA ngoại nhiễm (yêu cầu: Không được có)');
    severity = 'critical';
  }

  const hasBlank = typeof input.blankCfu === 'number';
  if (hasBlank) {
    thresholdText = `Mẫu trắng: 0 · ${thresholdText}`;
  }

  const methodLabels: Record<SurfaceMicroInput['method'], string> = {
    contact_plate: 'Đĩa tiếp xúc (25 cm²)',
    swab: 'Tăm bông (100 cm²)',
    gauze: 'Gạc vải 2x2 cm (200 cm²)',
  };

  const status = violations.length === 0 ? 'pass' : 'fail';
  const computedMetrics: Record<string, number | string | boolean> = {
    zoneType: input.zoneType,
    method: input.method,
    methodLabel: methodLabels[input.method],
    samplePoints: input.samplePoints,
    tpcCfuPerCm2: input.tpcCfuPerCm2,
    yeastMoldCfuPerCm2: input.yeastMoldCfuPerCm2,
    maxCfuPerCm2: totalCfu,
    pathogenOrDnaDetected: input.pathogenOrDnaDetected,
  };
  if (hasBlank) {
    computedMetrics.blankCfu = input.blankCfu as number;
  }

  return {
    status,
    formCode: 'BHVS 001/1',
    summaryText: `TPC: ${input.tpcCfuPerCm2} · Nấm: ${input.yeastMoldCfuPerCm2} CFU/cm²${
      hasBlank ? ` · Trắng: ${input.blankCfu}` : ''
    } · VSV/DNA: ${input.pathogenOrDnaDetected ? 'Phát hiện' : 'Âm tính'}`,
    thresholdText,
    violationDetails: violations.join('; '),
    recommendedActions: status === 'fail' ? SURFACE_CORRECTION_OPTIONS : [],
    severity,
    computedMetrics,
  };
}

/**
 * 4.3. VI SINH KHÔNG KHÍ (HDVS 001 - LBH: 08 · Biểu mẫu BHVS 001/2 - LBH: 08)
 */
export function evaluateAirMicro(input: AirMicroInput): EvaluationResult {
  const violations: string[] = [];
  let thresholdText = '';
  let severity: 'high' | 'critical' = 'high';

  // Mẫu trắng luôn phải = 0
  if (input.blankCfu > 0) {
    violations.push(`Mẫu trắng (Blank) = ${input.blankCfu} CFU (yêu cầu = 0 — nghi nhiễm chéo môi trường/thao tác)`);
    severity = 'critical';
  }

  if (input.method === 'dna_check') {
    thresholdText = 'DNA ngoại nhiễm (0,5 mL BPW mở 30 phút): Không được có';
    if (input.pathogenOrDnaDetected) {
      violations.push('Phát hiện DNA ngoại nhiễm trong không khí (ống BPW 30 phút)');
      severity = 'critical';
    }
  } else {
    const isSettle = input.method === 'settle_plate';
    const unit = isSettle
      ? input.zoneType === 'bsc'
        ? 'CFU/30p'
        : 'CFU/15p'
      : 'CFU/m³';

    if (input.customLimits) {
      const lim = input.customLimits;
      const op = lim.strictLess ? '<' : '≤';
      const tpcLimit = isSettle ? lim.settleMaxTpc : lim.samplerMaxTpc;
      const moldLimit = lim.maxMold;
      const zoneLabel =
        input.zoneType === 'bsc'
          ? 'Tủ ATSH'
          : input.zoneType === 'processing'
            ? 'Xử lý/cấy/ly trích'
            : 'Khu vực khác';
      thresholdText = `Mẫu trắng: 0 · ${zoneLabel}: ${op} ${tpcLimit} ${unit} (Nấm ${op} ${moldLimit})`;
      const tpcFail = lim.strictLess ? input.tpcCount >= tpcLimit : input.tpcCount > tpcLimit;
      const moldFail = lim.strictLess
        ? input.yeastMoldCount >= moldLimit
        : input.yeastMoldCount > moldLimit;
      if (tpcFail) {
        violations.push(`TPC không khí = ${input.tpcCount} ${unit} vượt ngưỡng ${op} ${tpcLimit}`);
        if (lim.strictLess) severity = 'critical';
      }
      if (moldFail) {
        violations.push(
          `Nấm men-mốc không khí = ${input.yeastMoldCount} ${unit} vượt ngưỡng ${op} ${moldLimit}`
        );
        if (lim.strictLess) severity = 'critical';
      }
    } else if (input.zoneType === 'bsc') {
      thresholdText = isSettle
        ? 'Mẫu trắng: 0 · Tủ ATSH: < 1 CFU/30p'
        : 'Mẫu trắng: 0 · Tủ ATSH: < 1 CFU/m³';
      if (input.tpcCount >= 1) {
        violations.push(`TPC không khí tủ ATSH = ${input.tpcCount} ${unit} (yêu cầu < 1)`);
        severity = 'critical';
      }
      if (input.yeastMoldCount >= 1) {
        violations.push(`Nấm men-mốc tủ ATSH = ${input.yeastMoldCount} ${unit} (yêu cầu < 1)`);
        severity = 'critical';
      }
    } else if (input.zoneType === 'processing') {
      const limit = isSettle ? 5 : 10;
      thresholdText = isSettle
        ? 'Mẫu trắng: 0 · Xử lý/cấy/ly trích: ≤ 5 CFU/15p'
        : 'Mẫu trắng: 0 · Xử lý/cấy/ly trích: ≤ 10 CFU/m³';
      if (input.tpcCount > limit) {
        violations.push(`TPC không khí = ${input.tpcCount} ${unit} vượt ngưỡng ≤ ${limit}`);
      }
      if (input.yeastMoldCount > limit) {
        violations.push(`Nấm men-mốc = ${input.yeastMoldCount} ${unit} vượt ngưỡng ≤ ${limit}`);
      }
    } else {
      const tpcLimit = isSettle ? 15 : 30;
      const moldLimit = 5;
      thresholdText = isSettle
        ? 'Mẫu trắng: 0 · Khu vực khác: ≤ 15 CFU/15p (Nấm ≤ 5)'
        : 'Mẫu trắng: 0 · Khu vực khác: ≤ 30 CFU/m³ (Nấm ≤ 5)';
      if (input.tpcCount > tpcLimit) {
        violations.push(`TPC không khí = ${input.tpcCount} ${unit} vượt ngưỡng ≤ ${tpcLimit}`);
      }
      if (input.yeastMoldCount > moldLimit) {
        violations.push(`Nấm men-mốc không khí = ${input.yeastMoldCount} ${unit} vượt ngưỡng ≤ ${moldLimit}`);
      }
    }

    if (input.pathogenOrDnaDetected) {
      violations.push('Phát hiện VSV gây bệnh / DNA ngoại nhiễm trong không khí');
      severity = 'critical';
    }
  }

  const unitShort =
    input.method === 'dna_check'
      ? 'BPW 30p'
      : input.method === 'air_sampler'
      ? 'CFU/m³'
      : input.zoneType === 'bsc'
      ? 'CFU/30p'
      : 'CFU/15p';

  const status = violations.length === 0 ? 'pass' : 'fail';

  return {
    status,
    formCode: 'BHVS 001/2',
    summaryText:
      input.method === 'dna_check'
        ? `DNA ngoại nhiễm (BPW 30p): ${input.pathogenOrDnaDetected ? 'Dương tính' : 'Âm tính'}`
        : `TPC: ${input.tpcCount} · Nấm: ${input.yeastMoldCount} ${unitShort} · Trắng: ${input.blankCfu}`,
    thresholdText,
    violationDetails: violations.join('; '),
    recommendedActions: status === 'fail' ? AIR_DISINFECTION_OPTIONS : [],
    severity,
    computedMetrics: {
      zoneType: input.zoneType,
      method: input.method,
      blankCfu: input.blankCfu,
      tpcCount: input.tpcCount,
      yeastMoldCount: input.yeastMoldCount,
      pathogenOrDnaDetected: input.pathogenOrDnaDetected,
      exposureMinutes: input.exposureMinutes,
    },
  };
}

/**
 * 5. HIỆU NĂNG ĐÈN UV (HDVS 001 - LBH: 08 · Biểu mẫu BHVS 001/3 - LBH: 00)
 * Chủng Klebsiella aerogenes ATCC 13048 (0,5 mL chứa 200–250 CFU), 4 đĩa PCA
 * Công thức: [(A) - (B)] / A * 100%, Đạt khi >= 80%
 */
export function evaluateUvEfficacy(input: UvEfficacyInput): EvaluationResult {
  const meanA = (input.controlPlate1 + input.controlPlate2) / 2;
  const meanB = (input.uvPlate1 + input.uvPlate2) / 2;

  const effectiveLimits =
    input.customLimits ||
    (input.uvZone ? getDefaultUvLimits(input.uvZone) : { minReductionPct: 80, maxLampHours: null });
  const minReductionPct = effectiveLimits.minReductionPct ?? 80;
  const maxLampHours =
    effectiveLimits.maxLampHours !== undefined ? effectiveLimits.maxLampHours : null;

  const violations: string[] = [];
  let reductionPct = 0;

  if (meanA <= 0) {
    violations.push('Số khuẩn lạc trung bình nhóm đối chứng (A) bằng 0 — phép thử không hợp lệ');
  } else {
    reductionPct = ((meanA - meanB) / meanA) * 100;
    if (reductionPct < 0) reductionPct = 0;
    if (reductionPct < minReductionPct) {
      violations.push(
        `Tỷ lệ diệt khuẩn ${reductionPct.toFixed(1)}% thấp hơn tiêu chí đạt ≥ ${minReductionPct}% (A=${meanA.toFixed(
          1
        )}, B=${meanB.toFixed(1)} CFU)`
      );
    }
  }

  if (
    maxLampHours !== null &&
    Number.isFinite(maxLampHours) &&
    maxLampHours > 0 &&
    input.lampHoursUsed > maxLampHours
  ) {
    violations.push(
      `Thời gian sử dụng bóng đèn (${input.lampHoursUsed} giờ) vượt ngưỡng thay bóng ≤ ${maxLampHours} giờ`
    );
  }

  const inoculumWarning =
    meanA > 0 && (meanA < 200 || meanA > 250)
      ? `Lưu ý mật độ chủng đối chứng A=${meanA.toFixed(1)} CFU (khuyến cáo 200–250 CFU)`
      : '';

  const status = violations.length === 0 ? 'pass' : 'fail';
  const cleanAtcc = sanitizeString(input.strainAtccCode || '', 80);
  const cleanLabCode = sanitizeString(input.strainLabCode || '', 60);
  const cleanPcaLot = sanitizeString(input.pcaLotNumber || '', 60);
  const composedStrainLot =
    sanitizeString(input.strainLot || '', 60) ||
    [cleanAtcc, cleanLabCode ? `PTN: ${cleanLabCode}` : ''].filter(Boolean).join(' · ') ||
    'ATCC 13048';

  const thresholdStrainLabel = cleanAtcc || 'K. aerogenes ATCC 13048';
  const hoursThresholdPart =
    maxLampHours !== null && Number.isFinite(maxLampHours) && maxLampHours > 0
      ? ` · Bóng ≤ ${maxLampHours} giờ`
      : '';
  const thresholdText = sanitizeString(
    `Tỷ lệ giảm ≥ ${minReductionPct.toFixed(1).replace('.', ',')}%${hoursThresholdPart} (${thresholdStrainLabel})`,
    200
  );

  return {
    status,
    formCode: 'BHVS 001/3',
    summaryText: sanitizeString(
      `Diệt khuẩn: ${reductionPct.toFixed(1)}% (Đ/C A: ${meanA.toFixed(1)} · UV B: ${meanB.toFixed(
        1
      )} CFU)`,
      300
    ),
    thresholdText,
    violationDetails: sanitizeString(
      [violations.join('; '), inoculumWarning].filter(Boolean).join(' · '),
      500
    ),
    recommendedActions: status === 'fail' ? UV_CORRECTION_OPTIONS : [],
    severity: 'critical',
    computedMetrics: {
      lampCode: sanitizeString(input.lampCode || 'UV-01', 40),
      strainLot: composedStrainLot,
      ...(cleanAtcc ? { strainAtccCode: cleanAtcc } : {}),
      ...(cleanLabCode ? { strainLabCode: cleanLabCode } : {}),
      ...(cleanPcaLot ? { pcaLotNumber: cleanPcaLot } : {}),
      controlPlate1: input.controlPlate1,
      controlPlate2: input.controlPlate2,
      uvPlate1: input.uvPlate1,
      uvPlate2: input.uvPlate2,
      meanControlA: Number(meanA.toFixed(1)),
      meanUvB: Number(meanB.toFixed(1)),
      reductionPct: Number(reductionPct.toFixed(1)),
      lampHoursUsed: input.lampHoursUsed,
    },
  };
}

/**
 * TIỆN NGHI & AN TOÀN PHÒNG HÓA (ISO 17025 §6.3 / GLP · Biểu mẫu BHHH 001/1 - LBH: 02)
 */
export function evaluateChemComfort(input: ChemComfortInput): EvaluationResult {
  const violations: string[] = [];
  let severity: 'high' | 'critical' = 'high';

  // Face velocity: 0.40 - 0.60 m/s
  if (input.fumeHoodVelocityMs < 0.4 || input.fumeHoodVelocityMs > 0.6) {
    violations.push(
      `Tốc độ gió tủ hút ${input.fumeHoodVelocityMs.toFixed(2)} m/s ngoài ngưỡng 0,40–0,60 m/s`
    );
    severity = 'critical';
  }

  // Differential Pressure
  let pressureThreshold = '';
  if (input.pressureZone === 'negative_chem_lab') {
    pressureThreshold = 'Áp âm -15 đến -5 Pa';
    if (input.differentialPressurePa > -5 || input.differentialPressurePa < -15) {
      violations.push(
        `Chênh áp phòng Hóa ${input.differentialPressurePa.toFixed(1)} Pa ngoài ngưỡng -15 đến -5 Pa`
      );
    }
  } else {
    pressureThreshold = 'Áp dương +5 đến +15 Pa';
    if (input.differentialPressurePa < 5 || input.differentialPressurePa > 15) {
      violations.push(
        `Chênh áp phòng Cân/Sắc ký ${input.differentialPressurePa.toFixed(1)} Pa ngoài ngưỡng +5 đến +15 Pa`
      );
    }
  }

  // Illuminance >= 500 lux
  if (input.illuminanceLux < 500) {
    violations.push(`Độ rọi bàn thử nghiệm ${input.illuminanceLux} lux thấp hơn ngưỡng ≥ 500 lux`);
  }

  // Type I ultrapure water conductivity <= 0.1 µS/cm
  if (input.waterConductivityUsCm > 0.1) {
    violations.push(
      `Độ dẫn điện nước siêu sạch ${input.waterConductivityUsCm.toFixed(3)} µS/cm vượt ngưỡng ≤ 0,100 µS/cm`
    );
    severity = 'critical';
  }

  const status = violations.length === 0 ? 'pass' : 'fail';

  return {
    status,
    formCode: 'BHHH 001/1',
    summaryText: `Gió: ${input.fumeHoodVelocityMs.toFixed(2)} m/s · Áp: ${
      input.differentialPressurePa > 0 ? '+' : ''
    }${input.differentialPressurePa.toFixed(1)} Pa · ${input.illuminanceLux} lux · H2O: ${input.waterConductivityUsCm.toFixed(
      3
    )} µS/cm`,
    thresholdText: `Gió 0,40–0,60 m/s · ${pressureThreshold} · ≥ 500 lux · H2O ≤ 0,1 µS/cm`,
    violationDetails: violations.join('; '),
    recommendedActions: status === 'fail' ? CHEM_CORRECTION_OPTIONS : [],
    severity,
    computedMetrics: {
      pressureZone: input.pressureZone,
      fumeHoodVelocityMs: Number(input.fumeHoodVelocityMs.toFixed(2)),
      differentialPressurePa: Number(input.differentialPressurePa.toFixed(1)),
      illuminanceLux: input.illuminanceLux,
      waterConductivityUsCm: Number(input.waterConductivityUsCm.toFixed(3)),
      sashHeightCm: input.sashHeightCm,
    },
  };
}

export function buildCapaFromLog(
  log: MonitoringLog,
  evaluation: EvaluationResult,
  capaId: string,
  nowDate = new Date()
): CapaTicket {
  const dueOffsetHours = evaluation.severity === 'critical' ? 24 : 72;
  const dueDateObj = new Date(nowDate.getTime() + dueOffsetHours * 3600 * 1000);
  const dueDate = dueDateObj.toISOString().slice(0, 10);

  return {
    id: capaId,
    ownerId: log.ownerId,
    logId: log.id,
    labType: log.labType,
    category: log.category,
    formCode: log.formCode,
    areaName: log.areaName,
    severity: evaluation.severity,
    status: 'open',
    deviationSummary: sanitizeString(
      evaluation.violationDetails || `Vượt ngưỡng tại ${log.areaName}: ${log.summaryText}`,
      400
    ),
    recommendedAction: sanitizeString(
      evaluation.recommendedActions[0] ||
        'Kiểm tra nguyên nhân, thực hiện biện pháp khắc phục theo SOP và đo kiểm chứng lại',
      500
    ),
    selectedAction: '',
    rootCause: '',
    retestResult: '',
    assignee: log.recordedBy || 'Trưởng Labo',
    verifiedBy: '',
    dueDate,
    closedAt: '',
    createdAtIso: nowDate.toISOString(),
  };
}

export function computeComplianceSummary(
  logs: MonitoringLog[],
  capas: CapaTicket[]
): ComplianceSummary {
  const totalRecords = logs.length;
  const passRecords = logs.filter((l) => l.status === 'pass').length;
  const failRecords = totalRecords - passRecords;
  const complianceRate = totalRecords === 0 ? 100 : Number(((passRecords / totalRecords) * 100).toFixed(1));

  const microLogs = logs.filter((l) => l.labType === 'micro');
  const microPass = microLogs.filter((l) => l.status === 'pass').length;
  const microPassRate =
    microLogs.length === 0 ? 100 : Number(((microPass / microLogs.length) * 100).toFixed(1));

  const chemLogs = logs.filter((l) => l.labType === 'chem');
  const chemPass = chemLogs.filter((l) => l.status === 'pass').length;
  const chemPassRate =
    chemLogs.length === 0 ? 100 : Number(((chemPass / chemLogs.length) * 100).toFixed(1));

  const openCapas = capas.filter((c) => c.status !== 'closed').length;
  const criticalOpenCapas = capas.filter(
    (c) => c.status !== 'closed' && c.severity === 'critical'
  ).length;
  const closedCapas = capas.filter((c) => c.status === 'closed').length;

  const categories: MonitoringCategory[] = [
    'temp_rh',
    'surface_micro',
    'air_micro',
    'uv_efficacy',
    'chem_comfort',
  ];

  const byCategory = {} as ComplianceSummary['byCategory'];
  for (const cat of categories) {
    const catLogs = logs.filter((l) => l.category === cat);
    const pass = catLogs.filter((l) => l.status === 'pass').length;
    const fail = catLogs.length - pass;
    byCategory[cat] = {
      total: catLogs.length,
      pass,
      fail,
      rate: catLogs.length === 0 ? 100 : Number(((pass / catLogs.length) * 100).toFixed(1)),
    };
  }

  return {
    totalRecords,
    passRecords,
    failRecords,
    complianceRate,
    microTotal: microLogs.length,
    microPassRate,
    chemTotal: chemLogs.length,
    chemPassRate,
    openCapas,
    criticalOpenCapas,
    closedCapas,
    byCategory,
  };
}

function escapeCsvCell(val: string | number | boolean): string {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function generateCsvExport(logs: MonitoringLog[]): string {
  const headers = [
    'Mã bản ghi',
    'Thời điểm đo',
    'Lĩnh vực',
    'Mã biểu mẫu',
    'Hạng mục kiểm soát',
    'Khu vực / Thiết bị',
    'Kết quả thực đo',
    'Ngưỡng chấp nhận ISO/GLP',
    'Đánh giá',
    'Chi tiết vượt ngưỡng',
    'Mã phiếu CAPA',
    'Người thực hiện',
    'Ghi chú',
  ];

  const rows = logs.map((log) => [
    log.id,
    log.recordedAt,
    LAB_TYPE_LABELS[log.labType],
    log.formCode,
    CATEGORY_LABELS[log.category],
    log.areaName,
    log.summaryText,
    log.thresholdText,
    log.status === 'pass' ? 'ĐẠT' : 'KHÔNG ĐẠT',
    log.violationDetails,
    log.capaId || '',
    log.recordedBy,
    log.notes,
  ]);

  // UTF-8 BOM for proper Vietnamese rendering in Microsoft Excel
  return (
    '\uFEFF' +
    [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n')
  );
}

export function generateHtmlReport(
  logs: MonitoringLog[],
  capas: CapaTicket[],
  summary: ComplianceSummary,
  meta: { title: string; periodLabel: string; labScopeLabel: string; preparedBy: string }
): string {
  const escapeHtml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const logRows = logs
    .map(
      (l, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${escapeHtml(l.recordedAt.replace('T', ' ').slice(0, 16))}</td>
        <td>${escapeHtml(l.formCode)}</td>
        <td>${escapeHtml(l.areaName)}</td>
        <td>${escapeHtml(l.summaryText)}</td>
        <td>${escapeHtml(l.thresholdText)}</td>
        <td style="font-weight:600;color:${l.status === 'pass' ? '#047857' : '#be123c'}">${
          l.status === 'pass' ? 'ĐẠT' : 'KHÔNG ĐẠT'
        }</td>
        <td>${escapeHtml(l.recordedBy)}</td>
      </tr>`
    )
    .join('');

  const capaRows = capas
    .map(
      (c, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${escapeHtml(c.id)}</td>
        <td>${escapeHtml(c.areaName)} (${escapeHtml(c.formCode)})</td>
        <td>${escapeHtml(c.deviationSummary)}</td>
        <td>${escapeHtml(c.selectedAction || c.recommendedAction)}</td>
        <td>${escapeHtml(c.retestResult || 'Đang thực hiện')}</td>
        <td>${escapeHtml(c.status === 'closed' ? 'Đã đóng (Đạt)' : 'Đang xử lý')}</td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(meta.title)}</title>
<style>
  body { font-family: 'IBM Plex Sans', Arial, sans-serif; color: #0f172a; margin: 32px; line-height: 1.5; }
  h1, h2 { margin: 0 0 8px; }
  .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 20px; }
  .meta { font-size: 13px; color: #475569; }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
  .kpi { border: 1px solid #cbd5e1; padding: 12px; }
  .kpi-label { font-size: 11px; color: #64748b; text-transform: uppercase; }
  .kpi-val { font-size: 22px; font-weight: 700; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 24px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-weight: 600; }
  .sigs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 36px; text-align: center; font-size: 13px; }
  .sig-space { height: 72px; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${escapeHtml(meta.title)}</h1>
      <div class="meta">Phạm vi: ${escapeHtml(meta.labScopeLabel)} · Kỳ báo cáo: ${escapeHtml(meta.periodLabel)}</div>
    </div>
    <div class="meta" style="text-align:right">
      <div><strong>ISO/IEC 17025:2017 (§6.3) &amp; OECD GLP</strong></div>
      <div>Mã TL tham chiếu: HDVS 001 - LBH: 08 · HDHH 001</div>
    </div>
  </div>
  <div class="kpi-grid">
    <div class="kpi"><div class="kpi-label">Tổng số lượt đo</div><div class="kpi-val">${summary.totalRecords}</div></div>
    <div class="kpi"><div class="kpi-label">Tỷ lệ tuân thủ</div><div class="kpi-val">${summary.complianceRate}%</div></div>
    <div class="kpi"><div class="kpi-label">Số lượt vượt ngưỡng</div><div class="kpi-val">${summary.failRecords}</div></div>
    <div class="kpi"><div class="kpi-label">CAPA đang mở</div><div class="kpi-val">${summary.openCapas}</div></div>
  </div>
  <h2>1. Nhật ký Kiểm soát Điều kiện Tiện nghi</h2>
  <table>
    <thead>
      <tr><th>STT</th><th>Thời điểm</th><th>Biểu mẫu</th><th>Khu vực</th><th>Kết quả thực đo</th><th>Ngưỡng ISO/GLP</th><th>Đánh giá</th><th>Người đo</th></tr>
    </thead>
    <tbody>${logRows || '<tr><td colspan="8">Không có dữ liệu trong kỳ</td></tr>'}</tbody>
  </table>
  <h2>2. Theo dõi Cảnh báo &amp; Hành động Khắc phục (CAPA)</h2>
  <table>
    <thead>
      <tr><th>STT</th><th>Mã CAPA</th><th>Khu vực</th><th>Nội dung vượt ngưỡng</th><th>Biện pháp khắc phục</th><th>Kết quả tái kiểm</th><th>Trạng thái</th></tr>
    </thead>
    <tbody>${capaRows || '<tr><td colspan="7">Không có sự cố vượt ngưỡng trong kỳ</td></tr>'}</tbody>
  </table>
  <div class="sigs">
    <div><strong>Người lập báo cáo</strong><div class="sig-space"></div><div>${escapeHtml(meta.preparedBy)}</div></div>
    <div><strong>Trưởng Labo Vi sinh / Hóa</strong><div class="sig-space"></div><div>(Ký và ghi rõ họ tên)</div></div>
    <div><strong>Quản lý Chất lượng (QA)</strong><div class="sig-space"></div><div>(Ký phê duyệt ISO 17025)</div></div>
  </div>
</body>
</html>`;
}
