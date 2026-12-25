import {
  AirZoneType,
  CustomAirLimits,
  CustomSurfaceLimits,
  CustomUvLimits,
  SurfaceZoneType,
  UvZoneType,
} from './types';
import {
  formatAirLimitsShort,
  formatSurfaceLimitsShort,
  formatUvLimitsShort,
  getDefaultAirLimits,
  getDefaultSurfaceLimits,
  getDefaultUvLimits,
} from './isoRules';

export type ThresholdPresetCategory = 'temperature' | 'humidity' | 'surface' | 'air' | 'uv';

export interface TemperatureThresholdPreset {
  id: string;
  areaLabel: string;
  minTempC: number | null;
  maxTempC: number;
}

export interface HumidityThresholdPreset {
  id: string;
  areaLabel: string;
  minRhPct: number | null;
  maxRhPct: number;
  maxRhStrict: boolean;
}

export interface SurfaceThresholdPreset {
  id: string;
  areaLabel: string;
  baseZone: SurfaceZoneType;
  maxTpcCfu: number;
  maxMoldCfu: number;
  strictLess: boolean;
  /** Optional thresholds for specific non-TPC/non-Mold surface control indicators (e.g. E. coli, Salmonella spp., DNA ngoại nhiễm). */
  parameterLimits?: Record<string, string>;
}

export interface AirThresholdPreset {
  id: string;
  areaLabel: string;
  baseZone: AirZoneType;
  settleMaxTpc: number;
  samplerMaxTpc: number;
  maxMold: number;
  strictLess: boolean;
  /** Optional thresholds for specific non-TPC/non-Mold air control indicators (e.g. E. coli, Salmonella spp., DNA ngoại nhiễm). */
  parameterLimits?: Record<string, string>;
}

export interface UvThresholdPreset {
  id: string;
  areaLabel: string;
  baseZone: UvZoneType;
  minReductionPct: number;
  maxLampHours: number | null;
}

export interface AllowableThresholdCatalog {
  temperature: TemperatureThresholdPreset[];
  humidity: HumidityThresholdPreset[];
  surface: SurfaceThresholdPreset[];
  air: AirThresholdPreset[];
  uv: UvThresholdPreset[];
}

export interface MicroParameterThresholdSpec {
  defaultSurface: string;
  surfaceSuggestions: string[];
  defaultAir: string;
  airSuggestions: string[];
  unitHint: string;
}

export const MICRO_PARAMETER_THRESHOLD_SPECS: Record<string, MicroParameterThresholdSpec> = {
  'E. coli': {
    defaultSurface: 'Không phát hiện (KPH)',
    surfaceSuggestions: ['Không phát hiện (KPH)', '< 1 CFU/cm²', '0 CFU/25 cm²', '≤ 1 CFU/cm²'],
    defaultAir: 'Không phát hiện (KPH)',
    airSuggestions: ['Không phát hiện (KPH)', '< 1 CFU/đĩa', '0 CFU/m³'],
    unitHint: 'KPH hoặc CFU',
  },
  'B. cereus': {
    defaultSurface: 'Không phát hiện (KPH)',
    surfaceSuggestions: ['Không phát hiện (KPH)', '< 1 CFU/cm²', '0 CFU/25 cm²'],
    defaultAir: 'Không phát hiện (KPH)',
    airSuggestions: ['Không phát hiện (KPH)', '< 1 CFU/đĩa', '0 CFU/m³'],
    unitHint: 'KPH hoặc CFU',
  },
  Staphylococci: {
    defaultSurface: 'Không phát hiện (KPH)',
    surfaceSuggestions: ['Không phát hiện (KPH)', '< 1 CFU/cm²', '0 CFU/25 cm²'],
    defaultAir: 'Không phát hiện (KPH)',
    airSuggestions: ['Không phát hiện (KPH)', '< 1 CFU/đĩa', '0 CFU/m³'],
    unitHint: 'KPH hoặc CFU',
  },
  'P. aeruginosa': {
    defaultSurface: 'Không phát hiện (KPH)',
    surfaceSuggestions: ['Không phát hiện (KPH)', '< 1 CFU/cm²', '0 CFU/25 cm²'],
    defaultAir: 'Không phát hiện (KPH)',
    airSuggestions: ['Không phát hiện (KPH)', '< 1 CFU/đĩa', '0 CFU/m³'],
    unitHint: 'KPH hoặc CFU',
  },
  'Salmonella spp.': {
    defaultSurface: 'Không phát hiện (KPH)',
    surfaceSuggestions: ['Không phát hiện (KPH)', '0 CFU/bề mặt', 'Âm tính'],
    defaultAir: 'Không phát hiện (KPH)',
    airSuggestions: ['Không phát hiện (KPH)', '0 CFU/đĩa', 'Âm tính'],
    unitHint: 'KPH / Âm tính',
  },
  'Listeria spp.': {
    defaultSurface: 'Không phát hiện (KPH)',
    surfaceSuggestions: ['Không phát hiện (KPH)', '0 CFU/bề mặt', 'Âm tính'],
    defaultAir: 'Không phát hiện (KPH)',
    airSuggestions: ['Không phát hiện (KPH)', '0 CFU/đĩa', 'Âm tính'],
    unitHint: 'KPH / Âm tính',
  },
  'Vibrio spp.': {
    defaultSurface: 'Không phát hiện (KPH)',
    surfaceSuggestions: ['Không phát hiện (KPH)', '0 CFU/bề mặt', 'Âm tính'],
    defaultAir: 'Không phát hiện (KPH)',
    airSuggestions: ['Không phát hiện (KPH)', '0 CFU/đĩa', 'Âm tính'],
    unitHint: 'KPH / Âm tính',
  },
  'DNA ngoại nhiễm': {
    defaultSurface: 'Âm tính (KPH DNA)',
    surfaceSuggestions: ['Âm tính (KPH DNA)', 'Không phát hiện (Ct > 40)', 'Không phát hiện (KPH)'],
    defaultAir: 'Âm tính (KPH DNA)',
    airSuggestions: ['Âm tính (KPH DNA)', 'Không phát hiện (Ct > 40)', 'Không phát hiện (KPH)'],
    unitHint: 'Âm tính / Ct',
  },
};

export function getDefaultParameterThreshold(
  param: string,
  kind: 'surface' | 'air'
): string {
  const spec = MICRO_PARAMETER_THRESHOLD_SPECS[param];
  if (!spec) return 'Không phát hiện (KPH)';
  return kind === 'surface' ? spec.defaultSurface : spec.defaultAir;
}

export function getParameterThresholdSuggestions(
  param: string,
  kind: 'surface' | 'air'
): string[] {
  const spec = MICRO_PARAMETER_THRESHOLD_SPECS[param];
  if (!spec) {
    return kind === 'surface'
      ? ['Không phát hiện (KPH)', '< 1 CFU/cm²', '≤ 5 CFU/cm²', 'Âm tính']
      : ['Không phát hiện (KPH)', '< 1 CFU/đĩa', '≤ 5 CFU/m³', 'Âm tính'];
  }
  return kind === 'surface' ? spec.surfaceSuggestions : spec.airSuggestions;
}

export function resolveEffectiveMicroParams(
  selectedParams?: string[],
  customParam?: string
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  if (Array.isArray(selectedParams)) {
    for (const raw of selectedParams) {
      const clean = raw.trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
      }
    }
  }
  const cleanCustom = (customParam || '').trim();
  if (cleanCustom && !seen.has(cleanCustom)) {
    seen.add(cleanCustom);
    out.push(cleanCustom);
  }
  return out;
}

export interface ActiveMicroParamModes {
  allParams: string[];
  hasTpc: boolean;
  hasMold: boolean;
  otherParams: string[];
  /** True when user has not checked any specific micro indicator yet (show default TPC + Men-Mốc). */
  isDefaultUnfiltered: boolean;
}

export function getActiveMicroParamModes(
  selectedParams?: string[],
  customParam?: string
): ActiveMicroParamModes {
  const allParams = resolveEffectiveMicroParams(selectedParams, customParam);
  if (allParams.length === 0) {
    return {
      allParams: [],
      hasTpc: true,
      hasMold: true,
      otherParams: [],
      isDefaultUnfiltered: true,
    };
  }
  const hasTpc = allParams.includes('TPC');
  const hasMold = allParams.includes('Men-Mốc');
  const otherParams = allParams.filter((p) => p !== 'TPC' && p !== 'Men-Mốc');
  return {
    allParams,
    hasTpc,
    hasMold,
    otherParams,
    isDefaultUnfiltered: false,
  };
}

export function sanitizeParameterLimitsMap(
  raw?: Record<string, unknown> | null
): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (Object.keys(clean).length >= 20) break;
    const key = String(k).replace(/\s+/g, ' ').trim().slice(0, 60);
    const val = String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (key && val) {
      clean[key] = val;
    }
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

export const THRESHOLD_PRESETS_STORAGE_KEY = 'fec_allowable_threshold_presets_v1';

export const DEFAULT_TEMPERATURE_THRESHOLD_PRESETS: TemperatureThresholdPreset[] = [
  {
    id: 'temp_lab_18_27',
    areaLabel: 'Lab Sinh / Hóa lý',
    minTempC: 18,
    maxTempC: 27,
  },
  {
    id: 'temp_media_10_30',
    areaLabel: 'Lưu & bảo quản MT chưa pha chế',
    minTempC: 10,
    maxTempC: 30,
  },
  {
    id: 'temp_store_25',
    areaLabel: 'Kho môi trường / hóa chất Vi sinh',
    minTempC: null,
    maxTempC: 25,
  },
  {
    id: 'temp_balance_20_25',
    areaLabel: 'Khu vực cân Lab Hóa / HPLC',
    minTempC: 20,
    maxTempC: 25,
  },
  {
    id: 'temp_crm_15_25',
    areaLabel: 'Lưu hóa chất & chất chuẩn CRM',
    minTempC: 15,
    maxTempC: 25,
  },
];

export const DEFAULT_HUMIDITY_THRESHOLD_PRESETS: HumidityThresholdPreset[] = [
  {
    id: 'rh_lab_70',
    areaLabel: 'Labo VSCĐ / Hóa lý',
    minRhPct: null,
    maxRhPct: 70,
    maxRhStrict: false,
  },
  {
    id: 'rh_store_60',
    areaLabel: 'Lưu MT chưa pha / Hóa chất',
    minRhPct: null,
    maxRhPct: 60,
    maxRhStrict: true,
  },
  {
    id: 'rh_balance_35_60',
    areaLabel: 'Khu vực cân phân tích',
    minRhPct: 35,
    maxRhPct: 60,
    maxRhStrict: false,
  },
  {
    id: 'rh_pcr_40_65',
    areaLabel: 'Labo SHPT / PCR',
    minRhPct: 40,
    maxRhPct: 65,
    maxRhStrict: false,
  },
];

export const DEFAULT_SURFACE_THRESHOLD_PRESETS: SurfaceThresholdPreset[] = [
  {
    id: 'bsc',
    areaLabel: 'Tủ ATSH',
    baseZone: 'bsc',
    maxTpcCfu: 1,
    maxMoldCfu: 1,
    strictLess: true,
  },
  {
    id: 'processing',
    areaLabel: 'Chuẩn bị / Cấy mẫu',
    baseZone: 'processing',
    maxTpcCfu: 5,
    maxMoldCfu: 5,
    strictLess: false,
  },
  {
    id: 'other',
    areaLabel: 'Khu vực khác',
    baseZone: 'other',
    maxTpcCfu: 10,
    maxMoldCfu: 10,
    strictLess: false,
  },
];

export const DEFAULT_AIR_THRESHOLD_PRESETS: AirThresholdPreset[] = [
  {
    id: 'bsc',
    areaLabel: 'Tủ ATSH',
    baseZone: 'bsc',
    settleMaxTpc: 1,
    samplerMaxTpc: 1,
    maxMold: 1,
    strictLess: true,
  },
  {
    id: 'processing',
    areaLabel: 'Xử lý / Cấy',
    baseZone: 'processing',
    settleMaxTpc: 5,
    samplerMaxTpc: 10,
    maxMold: 5,
    strictLess: false,
  },
  {
    id: 'other',
    areaLabel: 'Khu vực khác',
    baseZone: 'other',
    settleMaxTpc: 15,
    samplerMaxTpc: 30,
    maxMold: 5,
    strictLess: false,
  },
];

export const DEFAULT_UV_THRESHOLD_PRESETS: UvThresholdPreset[] = [
  {
    id: 'uv_standard',
    areaLabel: 'Phòng cấy chuẩn',
    baseZone: 'uv_standard',
    minReductionPct: 80,
    maxLampHours: 2500,
  },
  {
    id: 'uv_bsc',
    areaLabel: 'Tủ ATSH cấp II',
    baseZone: 'uv_bsc',
    minReductionPct: 80,
    maxLampHours: 2000,
  },
  {
    id: 'uv_strict',
    areaLabel: 'Vô trùng nghiêm ngặt',
    baseZone: 'uv_strict',
    minReductionPct: 90,
    maxLampHours: 1500,
  },
];

export function cloneDefaultThresholdCatalog(): AllowableThresholdCatalog {
  return {
    temperature: DEFAULT_TEMPERATURE_THRESHOLD_PRESETS.map((item) => ({ ...item })),
    humidity: DEFAULT_HUMIDITY_THRESHOLD_PRESETS.map((item) => ({ ...item })),
    surface: DEFAULT_SURFACE_THRESHOLD_PRESETS.map((item) => ({
      ...item,
      ...(item.parameterLimits ? { parameterLimits: { ...item.parameterLimits } } : {}),
    })),
    air: DEFAULT_AIR_THRESHOLD_PRESETS.map((item) => ({
      ...item,
      ...(item.parameterLimits ? { parameterLimits: { ...item.parameterLimits } } : {}),
    })),
    uv: DEFAULT_UV_THRESHOLD_PRESETS.map((item) => ({ ...item })),
  };
}

export function restoreDefaultCategoryPresets(
  catalog: AllowableThresholdCatalog,
  category: ThresholdPresetCategory
): AllowableThresholdCatalog {
  const defaults = cloneDefaultThresholdCatalog();
  return {
    ...catalog,
    [category]: defaults[category],
  };
}

function cleanLabel(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 120);
}

function normalizeForDupCheck(label: string): string {
  return cleanLabel(label).toLowerCase();
}

function createPresetId(prefix: string, existingIds: string[]): string {
  const used = new Set(existingIds);
  const stamp = Date.now().toString(36);
  let seq = 1;
  let candidate = `${prefix}_${stamp}`;
  while (used.has(candidate)) {
    seq += 1;
    candidate = `${prefix}_${stamp}_${seq}`;
  }
  return candidate;
}

export function formatTempPresetParams(
  preset: Pick<TemperatureThresholdPreset, 'minTempC' | 'maxTempC'>
): string {
  if (preset.minTempC !== null && preset.minTempC !== undefined) {
    return `${preset.minTempC}–${preset.maxTempC} °C`;
  }
  return `≤ ${preset.maxTempC} °C`;
}

export function formatTempPresetOptionLabel(preset: TemperatureThresholdPreset): string {
  return `${preset.areaLabel} (${formatTempPresetParams(preset)})`;
}

export function formatHumidityPresetParams(
  preset: Pick<HumidityThresholdPreset, 'minRhPct' | 'maxRhPct' | 'maxRhStrict'>
): string {
  const op = preset.maxRhStrict ? '<' : '≤';
  if (preset.minRhPct !== null && preset.minRhPct !== undefined) {
    return `${preset.minRhPct}–${preset.maxRhPct} %RH`;
  }
  return `${op} ${preset.maxRhPct} %RH`;
}

export function formatHumidityPresetOptionLabel(preset: HumidityThresholdPreset): string {
  return `${preset.areaLabel} (${formatHumidityPresetParams(preset)})`;
}

/**
 * Formats surface allowable thresholds strictly tailored to the active control indicators.
 * When no specific indicators are selected, falls back cleanly to standard TPC/Nấm summary
 * plus any custom per-indicator limits stored on the preset/area.
 */
export function formatSurfaceThresholdSummary(
  limits: CustomSurfaceLimits,
  selectedParams?: string[],
  parameterLimits?: Record<string, string>,
  customParam?: string
): string {
  const modes = getActiveMicroParamModes(selectedParams, customParam);
  const op = limits.strictLess ? '<' : '≤';
  const parts: string[] = [];

  if (modes.isDefaultUnfiltered) {
    parts.push(formatSurfaceLimitsShort(limits));
    if (parameterLimits) {
      for (const [param, val] of Object.entries(parameterLimits)) {
        if (param !== 'TPC' && param !== 'Men-Mốc' && val.trim()) {
          parts.push(`${param}: ${val.trim()}`);
        }
      }
    }
    return parts.join(' · ');
  }

  if (modes.hasTpc && modes.hasMold && limits.maxTpcCfu === limits.maxMoldCfu) {
    parts.push(`TPC & Men-Mốc ${op} ${limits.maxTpcCfu} CFU/cm²`);
  } else {
    if (modes.hasTpc) {
      parts.push(`TPC ${op} ${limits.maxTpcCfu} CFU/cm²`);
    }
    if (modes.hasMold) {
      parts.push(`Men-Mốc ${op} ${limits.maxMoldCfu} CFU/cm²`);
    }
  }

  for (const param of modes.otherParams) {
    const val = (parameterLimits?.[param] || '').trim() || getDefaultParameterThreshold(param, 'surface');
    parts.push(`${param}: ${val}`);
  }

  return parts.length > 0 ? parts.join(' · ') : formatSurfaceLimitsShort(limits);
}

/**
 * Formats air allowable thresholds strictly tailored to the active control indicators.
 */
export function formatAirThresholdSummary(
  limits: CustomAirLimits,
  selectedParams?: string[],
  parameterLimits?: Record<string, string>,
  customParam?: string
): string {
  const modes = getActiveMicroParamModes(selectedParams, customParam);
  const op = limits.strictLess ? '<' : '≤';
  const parts: string[] = [];

  if (modes.isDefaultUnfiltered) {
    parts.push(formatAirLimitsShort(limits));
    if (parameterLimits) {
      for (const [param, val] of Object.entries(parameterLimits)) {
        if (param !== 'TPC' && param !== 'Men-Mốc' && val.trim()) {
          parts.push(`${param}: ${val.trim()}`);
        }
      }
    }
    return parts.join(' · ');
  }

  if (modes.hasTpc) {
    if (limits.settleMaxTpc === limits.samplerMaxTpc) {
      parts.push(`TPC ${op} ${limits.settleMaxTpc} CFU`);
    } else {
      parts.push(`TPC ${op} ${limits.settleMaxTpc} lắng / ${op} ${limits.samplerMaxTpc} m³`);
    }
  }
  if (modes.hasMold) {
    parts.push(`Men-Mốc ${op} ${limits.maxMold} CFU`);
  }
  for (const param of modes.otherParams) {
    const val = (parameterLimits?.[param] || '').trim() || getDefaultParameterThreshold(param, 'air');
    parts.push(`${param}: ${val}`);
  }

  return parts.length > 0 ? parts.join(' · ') : formatAirLimitsShort(limits);
}

export function formatSurfacePresetParams(
  preset: Pick<SurfaceThresholdPreset, 'maxTpcCfu' | 'maxMoldCfu' | 'strictLess' | 'parameterLimits'>,
  selectedParams?: string[],
  customParam?: string
): string {
  const limits: CustomSurfaceLimits = {
    maxTpcCfu: preset.maxTpcCfu,
    maxMoldCfu: preset.maxMoldCfu,
    strictLess: preset.strictLess,
  };
  const extraKeys = preset.parameterLimits ? Object.keys(preset.parameterLimits) : [];
  if (selectedParams && selectedParams.length > 0) {
    return formatSurfaceThresholdSummary(limits, selectedParams, preset.parameterLimits, customParam);
  }
  if (extraKeys.length > 0) {
    return formatSurfaceThresholdSummary(limits, undefined, preset.parameterLimits);
  }
  return formatSurfaceLimitsShort(limits);
}

export function formatSurfacePresetOptionLabel(
  preset: SurfaceThresholdPreset,
  selectedParams?: string[],
  customParam?: string
): string {
  return `${preset.areaLabel} (${formatSurfacePresetParams(preset, selectedParams, customParam)})`;
}

function findMatchingPresetLabel(
  criteria: string,
  areaLabel: string,
  currentLabel: string,
  baseLabel: string,
  shortBase: string
): string | null {
  const trimmed = criteria.trim();
  if (!trimmed) return null;

  if (currentLabel && trimmed.includes(currentLabel)) return currentLabel;
  if (baseLabel && trimmed.includes(baseLabel)) return baseLabel;
  if (shortBase && trimmed.includes(shortBase)) return shortBase;

  const cleanArea = areaLabel.trim();
  if (!cleanArea) return null;
  const prefix = `${cleanArea} (`;

  let searchFrom = 0;
  while (searchFrom < trimmed.length) {
    const startIdx = trimmed.indexOf(prefix, searchFrom);
    if (startIdx === -1) break;
    const before = trimmed.slice(0, startIdx);
    const validStart = startIdx === 0 || /(?:^|\s)[·;]\s*$/.test(before);
    if (validStart) {
      let depth = 0;
      let endIdx = -1;
      for (let i = startIdx + prefix.length - 1; i < trimmed.length; i += 1) {
        const ch = trimmed[i];
        if (ch === '(') depth += 1;
        else if (ch === ')') {
          depth -= 1;
          if (depth === 0) {
            endIdx = i;
            break;
          }
        }
      }
      if (endIdx !== -1) {
        const after = trimmed.slice(endIdx + 1);
        const validEnd = after.length === 0 || /^\s*[·;](?:\s|$)/.test(after);
        if (validEnd) {
          return trimmed.slice(startIdx, endIdx + 1);
        }
      } else if (depth > 0) {
        return trimmed.slice(startIdx);
      }
    }
    searchFrom = startIdx + prefix.length;
  }

  return null;
}

/**
 * Finds the exact label substring representing `preset` inside `surfaceAcceptanceCriteria`.
 * Matches the current formatted label, the base preset label, or a delimiter-bounded
 * `${areaLabel} (...)` segment so multi-selected thresholds stay checked when indicators change.
 */
export function findMatchingSurfacePresetLabel(
  criteria: string,
  preset: SurfaceThresholdPreset,
  selectedParams?: string[],
  customParam?: string
): string | null {
  const currentLabel = formatSurfacePresetOptionLabel(preset, selectedParams, customParam).trim();
  const baseLabel = formatSurfacePresetOptionLabel(preset).trim();
  const shortBase = `${preset.areaLabel} (${formatSurfaceLimitsShort({
    maxTpcCfu: preset.maxTpcCfu,
    maxMoldCfu: preset.maxMoldCfu,
    strictLess: preset.strictLess,
  })})`.trim();
  return findMatchingPresetLabel(criteria, preset.areaLabel, currentLabel, baseLabel, shortBase);
}

export function formatAirPresetParams(
  preset: Pick<
    AirThresholdPreset,
    'settleMaxTpc' | 'samplerMaxTpc' | 'maxMold' | 'strictLess' | 'parameterLimits'
  >,
  selectedParams?: string[],
  customParam?: string
): string {
  const limits: CustomAirLimits = {
    settleMaxTpc: preset.settleMaxTpc,
    samplerMaxTpc: preset.samplerMaxTpc,
    maxMold: preset.maxMold,
    strictLess: preset.strictLess,
  };
  const extraKeys = preset.parameterLimits ? Object.keys(preset.parameterLimits) : [];
  if (selectedParams && selectedParams.length > 0) {
    return formatAirThresholdSummary(limits, selectedParams, preset.parameterLimits, customParam);
  }
  if (extraKeys.length > 0) {
    return formatAirThresholdSummary(limits, undefined, preset.parameterLimits);
  }
  return formatAirLimitsShort(limits);
}

export function formatAirPresetOptionLabel(
  preset: AirThresholdPreset,
  selectedParams?: string[],
  customParam?: string
): string {
  return `${preset.areaLabel} (${formatAirPresetParams(preset, selectedParams, customParam)})`;
}

/**
 * Finds the exact label substring representing `preset` inside `airAcceptanceCriteria`.
 * Matches the current formatted label, the base preset label, or a delimiter-bounded
 * `${areaLabel} (...)` segment so multi-selected air thresholds stay checked when indicators change.
 */
export function findMatchingAirPresetLabel(
  criteria: string,
  preset: AirThresholdPreset,
  selectedParams?: string[],
  customParam?: string
): string | null {
  const currentLabel = formatAirPresetOptionLabel(preset, selectedParams, customParam).trim();
  const baseLabel = formatAirPresetOptionLabel(preset).trim();
  const shortBase = `${preset.areaLabel} (${formatAirLimitsShort({
    settleMaxTpc: preset.settleMaxTpc,
    samplerMaxTpc: preset.samplerMaxTpc,
    maxMold: preset.maxMold,
    strictLess: preset.strictLess,
  })})`.trim();
  return findMatchingPresetLabel(criteria, preset.areaLabel, currentLabel, baseLabel, shortBase);
}

/**
 * Returns all surface threshold presets matched inside `criteria`, preserving catalog order.
 */
export function resolveSelectedSurfacePresets(
  criteria: string | undefined,
  presets: SurfaceThresholdPreset[] | undefined,
  selectedParams?: string[],
  customParam?: string
): SurfaceThresholdPreset[] {
  const raw = (criteria || '').trim();
  if (!raw || !presets || presets.length === 0) return [];
  return presets.filter((preset) =>
    Boolean(findMatchingSurfacePresetLabel(raw, preset, selectedParams, customParam))
  );
}

/**
 * Returns all air threshold presets matched inside `criteria`, preserving catalog order.
 */
export function resolveSelectedAirPresets(
  criteria: string | undefined,
  presets: AirThresholdPreset[] | undefined,
  selectedParams?: string[],
  customParam?: string
): AirThresholdPreset[] {
  const raw = (criteria || '').trim();
  if (!raw || !presets || presets.length === 0) return [];
  return presets.filter((preset) =>
    Boolean(findMatchingAirPresetLabel(raw, preset, selectedParams, customParam))
  );
}

/**
 * Resolves the active surface acceptance criterion preset for evaluation.
 * Preference order: explicit `preferredPresetId` -> saved `surfacePresetId` -> preset matching `surfaceZone` -> first selected preset.
 */
export function resolveActiveSurfaceAcceptancePreset(
  area:
    | {
        surfaceZone?: SurfaceZoneType;
        assignments?: {
          surfaceAcceptanceCriteria?: string;
          surfacePresetId?: string;
          surfaceParameters?: string[];
          surfaceCustomParameter?: string;
        };
      }
    | null
    | undefined,
  presets: SurfaceThresholdPreset[] | undefined,
  preferredPresetId?: string
): SurfaceThresholdPreset | null {
  if (!area || !presets || presets.length === 0) return null;
  const asg = area.assignments;
  const selected = resolveSelectedSurfacePresets(
    asg?.surfaceAcceptanceCriteria,
    presets,
    asg?.surfaceParameters,
    asg?.surfaceCustomParameter
  );
  if (selected.length === 0) return null;
  const pref = (preferredPresetId || '').trim();
  if (pref) {
    const byPref = selected.find((p) => p.id === pref);
    if (byPref) return byPref;
  }
  const savedId = (asg?.surfacePresetId || '').trim();
  if (savedId) {
    const bySaved = selected.find((p) => p.id === savedId);
    if (bySaved) return bySaved;
  }
  if (area.surfaceZone) {
    const byZone = selected.find((p) => p.baseZone === area.surfaceZone);
    if (byZone) return byZone;
  }
  return selected[0];
}

/**
 * Resolves the active air acceptance criterion preset for evaluation.
 * Preference order: explicit `preferredPresetId` -> preset matching `airZone` -> first selected preset.
 */
export function resolveActiveAirAcceptancePreset(
  area:
    | {
        airZone?: AirZoneType;
        assignments?: {
          airAcceptanceCriteria?: string;
          airParameters?: string[];
          airCustomParameter?: string;
        };
      }
    | null
    | undefined,
  presets: AirThresholdPreset[] | undefined,
  preferredPresetId?: string
): AirThresholdPreset | null {
  if (!area || !presets || presets.length === 0) return null;
  const asg = area.assignments;
  const selected = resolveSelectedAirPresets(
    asg?.airAcceptanceCriteria,
    presets,
    asg?.airParameters,
    asg?.airCustomParameter
  );
  if (selected.length === 0) return null;
  const pref = (preferredPresetId || '').trim();
  if (pref) {
    const byPref = selected.find((p) => p.id === pref);
    if (byPref) return byPref;
  }
  if (area.airZone) {
    const byZone = selected.find((p) => p.baseZone === area.airZone);
    if (byZone) return byZone;
  }
  return selected[0];
}

export function formatUvPresetParams(
  preset: Pick<UvThresholdPreset, 'minReductionPct' | 'maxLampHours'>
): string {
  return formatUvLimitsShort({
    minReductionPct: preset.minReductionPct,
    maxLampHours: preset.maxLampHours,
  });
}

export function formatUvPresetOptionLabel(preset: UvThresholdPreset): string {
  return `${preset.areaLabel} (${formatUvPresetParams(preset)})`;
}

export function matchTempPresetId(
  presets: TemperatureThresholdPreset[],
  minTempC: number | null | undefined,
  maxTempC: number | null | undefined
): string {
  if (maxTempC === null || maxTempC === undefined || Number.isNaN(maxTempC)) return 'custom';
  const normalizedMin = minTempC === undefined ? null : minTempC;
  const found = presets.find(
    (p) => p.minTempC === normalizedMin && p.maxTempC === maxTempC
  );
  return found ? found.id : 'custom';
}

export function matchHumidityPresetId(
  presets: HumidityThresholdPreset[],
  minRhPct: number | null | undefined,
  maxRhPct: number | null | undefined,
  maxRhStrict: boolean
): string {
  if (maxRhPct === null || maxRhPct === undefined || Number.isNaN(maxRhPct)) return 'custom';
  const normalizedMin = minRhPct === undefined ? null : minRhPct;
  const found = presets.find(
    (p) =>
      p.minRhPct === normalizedMin &&
      p.maxRhPct === maxRhPct &&
      p.maxRhStrict === Boolean(maxRhStrict)
  );
  return found ? found.id : 'custom';
}

function parameterLimitsMatchForParams(
  presetMap: Record<string, string> | undefined,
  activeMap: Record<string, string> | undefined,
  otherParams: string[],
  kind: 'surface' | 'air'
): boolean {
  if (otherParams.length === 0) return true;
  for (const param of otherParams) {
    const presetVal = (presetMap?.[param] || '').trim() || getDefaultParameterThreshold(param, kind);
    const activeVal = (activeMap?.[param] || '').trim() || getDefaultParameterThreshold(param, kind);
    if (presetVal !== activeVal) return false;
  }
  return true;
}

export function matchSurfacePresetId(
  presets: SurfaceThresholdPreset[],
  limits: CustomSurfaceLimits,
  preferredZone?: SurfaceZoneType,
  selectedParams?: string[],
  activeParameterThresholds?: Record<string, string>,
  customParam?: string,
  preferredPresetId?: string
): string {
  const modes = getActiveMicroParamModes(selectedParams, customParam);
  const matches = presets.filter((p) => {
    const tpcOk = !modes.hasTpc || p.maxTpcCfu === limits.maxTpcCfu;
    const moldOk = !modes.hasMold || p.maxMoldCfu === limits.maxMoldCfu;
    const strictOk =
      (!modes.hasTpc && !modes.hasMold) || Boolean(p.strictLess) === Boolean(limits.strictLess);
    const paramsOk = parameterLimitsMatchForParams(
      p.parameterLimits,
      activeParameterThresholds,
      modes.otherParams,
      'surface'
    );
    return tpcOk && moldOk && strictOk && paramsOk;
  });
  if (matches.length === 0) return 'custom';
  if (preferredPresetId) {
    const pinnedMatch = matches.find((p) => p.id === preferredPresetId);
    if (pinnedMatch) return pinnedMatch.id;
  }
  // Prefer a preset that explicitly defines parameterLimits for the active otherParams
  if (modes.otherParams.length > 0) {
    const explicitMatch = matches.find((p) =>
      modes.otherParams.some((param) => Boolean(p.parameterLimits?.[param]))
    );
    if (explicitMatch) return explicitMatch.id;
  }
  if (preferredZone) {
    const exactId = matches.find((p) => p.id === preferredZone);
    if (exactId) return exactId.id;
    const byZone = matches.find((p) => p.baseZone === preferredZone);
    if (byZone) return byZone.id;
  }
  return matches[0].id;
}

export function matchAirPresetId(
  presets: AirThresholdPreset[],
  limits: CustomAirLimits,
  preferredZone?: AirZoneType,
  selectedParams?: string[],
  activeParameterThresholds?: Record<string, string>,
  customParam?: string
): string {
  const modes = getActiveMicroParamModes(selectedParams, customParam);
  const matches = presets.filter((p) => {
    const tpcOk =
      !modes.hasTpc ||
      (p.settleMaxTpc === limits.settleMaxTpc && p.samplerMaxTpc === limits.samplerMaxTpc);
    const moldOk = !modes.hasMold || p.maxMold === limits.maxMold;
    const strictOk =
      (!modes.hasTpc && !modes.hasMold) || Boolean(p.strictLess) === Boolean(limits.strictLess);
    const paramsOk = parameterLimitsMatchForParams(
      p.parameterLimits,
      activeParameterThresholds,
      modes.otherParams,
      'air'
    );
    return tpcOk && moldOk && strictOk && paramsOk;
  });
  if (matches.length === 0) return 'custom';
  if (modes.otherParams.length > 0) {
    const explicitMatch = matches.find((p) =>
      modes.otherParams.some((param) => Boolean(p.parameterLimits?.[param]))
    );
    if (explicitMatch) return explicitMatch.id;
  }
  if (preferredZone) {
    const exactId = matches.find((p) => p.id === preferredZone);
    if (exactId) return exactId.id;
    const byZone = matches.find((p) => p.baseZone === preferredZone);
    if (byZone) return byZone.id;
  }
  return matches[0].id;
}

export function matchUvPresetId(
  presets: UvThresholdPreset[],
  limits: CustomUvLimits,
  preferredZone?: UvZoneType
): string {
  const normalizedHours = limits.maxLampHours === undefined ? null : limits.maxLampHours;
  const matches = presets.filter(
    (p) =>
      p.minReductionPct === limits.minReductionPct &&
      (p.maxLampHours ?? null) === normalizedHours
  );
  if (matches.length === 0) return 'custom';
  if (preferredZone) {
    const exactId = matches.find((p) => p.id === preferredZone);
    if (exactId) return exactId.id;
    const byZone = matches.find((p) => p.baseZone === preferredZone);
    if (byZone) return byZone.id;
  }
  return matches[0].id;
}

export function surfacePresetToCustomLimits(
  preset: SurfaceThresholdPreset
): CustomSurfaceLimits | null {
  const defaults = getDefaultSurfaceLimits(preset.baseZone);
  if (
    defaults.maxTpcCfu === preset.maxTpcCfu &&
    defaults.maxMoldCfu === preset.maxMoldCfu &&
    Boolean(defaults.strictLess) === Boolean(preset.strictLess)
  ) {
    return null;
  }
  return {
    maxTpcCfu: preset.maxTpcCfu,
    maxMoldCfu: preset.maxMoldCfu,
    strictLess: preset.strictLess,
  };
}

export function airPresetToCustomLimits(
  preset: AirThresholdPreset
): CustomAirLimits | null {
  const defaults = getDefaultAirLimits(preset.baseZone);
  if (
    defaults.settleMaxTpc === preset.settleMaxTpc &&
    defaults.samplerMaxTpc === preset.samplerMaxTpc &&
    defaults.maxMold === preset.maxMold &&
    Boolean(defaults.strictLess) === Boolean(preset.strictLess)
  ) {
    return null;
  }
  return {
    settleMaxTpc: preset.settleMaxTpc,
    samplerMaxTpc: preset.samplerMaxTpc,
    maxMold: preset.maxMold,
    strictLess: preset.strictLess,
  };
}

export function uvPresetToCustomLimits(
  preset: UvThresholdPreset
): CustomUvLimits | null {
  const defaults = getDefaultUvLimits(preset.baseZone);
  if (
    defaults.minReductionPct === preset.minReductionPct &&
    (defaults.maxLampHours ?? null) === (preset.maxLampHours ?? null)
  ) {
    return null;
  }
  return {
    minReductionPct: preset.minReductionPct,
    maxLampHours: preset.maxLampHours,
  };
}

export type UpsertResult<T> =
  | { ok: true; items: T[]; saved: T }
  | { ok: false; error: string };

export function upsertTemperaturePreset(
  list: TemperatureThresholdPreset[],
  draft: {
    id?: string | null;
    areaLabel: string;
    minTempC: number | null;
    maxTempC: number;
  }
): UpsertResult<TemperatureThresholdPreset> {
  const areaLabel = cleanLabel(draft.areaLabel);
  if (!areaLabel) {
    return { ok: false, error: 'Vui lòng nhập tên khu vực / phạm vi áp dụng.' };
  }
  if (!Number.isFinite(draft.maxTempC) || draft.maxTempC < -80 || draft.maxTempC > 120) {
    return { ok: false, error: 'Nhiệt độ max phải nằm trong khoảng -80 đến 120 °C.' };
  }
  if (draft.minTempC !== null) {
    if (!Number.isFinite(draft.minTempC) || draft.minTempC < -80 || draft.minTempC > 120) {
      return { ok: false, error: 'Nhiệt độ min phải nằm trong khoảng -80 đến 120 °C.' };
    }
    if (draft.minTempC > draft.maxTempC) {
      return { ok: false, error: 'Nhiệt độ min không được lớn hơn nhiệt độ max.' };
    }
  }
  const dup = list.find(
    (item) =>
      item.id !== draft.id &&
      normalizeForDupCheck(item.areaLabel) === normalizeForDupCheck(areaLabel)
  );
  if (dup) {
    return { ok: false, error: `Khu vực "${areaLabel}" đã tồn tại trong danh sách ngưỡng nhiệt độ.` };
  }

  const saved: TemperatureThresholdPreset = {
    id: draft.id || createPresetId('temp', list.map((i) => i.id)),
    areaLabel,
    minTempC: draft.minTempC,
    maxTempC: draft.maxTempC,
  };
  const exists = list.some((i) => i.id === saved.id);
  const items = exists
    ? list.map((i) => (i.id === saved.id ? saved : i))
    : [...list, saved];
  return { ok: true, items, saved };
}

export function upsertHumidityPreset(
  list: HumidityThresholdPreset[],
  draft: {
    id?: string | null;
    areaLabel: string;
    minRhPct: number | null;
    maxRhPct: number;
    maxRhStrict: boolean;
  }
): UpsertResult<HumidityThresholdPreset> {
  const areaLabel = cleanLabel(draft.areaLabel);
  if (!areaLabel) {
    return { ok: false, error: 'Vui lòng nhập tên khu vực / phạm vi áp dụng.' };
  }
  if (!Number.isFinite(draft.maxRhPct) || draft.maxRhPct < 1 || draft.maxRhPct > 100) {
    return { ok: false, error: 'Độ ẩm max phải nằm trong khoảng 1 đến 100 %RH.' };
  }
  if (draft.minRhPct !== null) {
    if (!Number.isFinite(draft.minRhPct) || draft.minRhPct < 0 || draft.minRhPct > 100) {
      return { ok: false, error: 'Độ ẩm min phải nằm trong khoảng 0 đến 100 %RH.' };
    }
    if (draft.minRhPct > draft.maxRhPct) {
      return { ok: false, error: 'Độ ẩm min không được lớn hơn độ ẩm max.' };
    }
  }
  const dup = list.find(
    (item) =>
      item.id !== draft.id &&
      normalizeForDupCheck(item.areaLabel) === normalizeForDupCheck(areaLabel)
  );
  if (dup) {
    return { ok: false, error: `Khu vực "${areaLabel}" đã tồn tại trong danh sách ngưỡng độ ẩm.` };
  }

  const saved: HumidityThresholdPreset = {
    id: draft.id || createPresetId('rh', list.map((i) => i.id)),
    areaLabel,
    minRhPct: draft.minRhPct,
    maxRhPct: draft.maxRhPct,
    maxRhStrict: Boolean(draft.maxRhStrict),
  };
  const exists = list.some((i) => i.id === saved.id);
  const items = exists
    ? list.map((i) => (i.id === saved.id ? saved : i))
    : [...list, saved];
  return { ok: true, items, saved };
}

function inferSurfaceBaseZone(maxTpcCfu: number, strictLess: boolean): SurfaceZoneType {
  if (strictLess && maxTpcCfu <= 1) return 'bsc';
  if (maxTpcCfu <= 5) return 'processing';
  return 'other';
}

export function upsertSurfacePreset(
  list: SurfaceThresholdPreset[],
  draft: {
    id?: string | null;
    areaLabel: string;
    baseZone?: SurfaceZoneType;
    maxTpcCfu: number;
    maxMoldCfu: number;
    strictLess: boolean;
    parameterLimits?: Record<string, string>;
  }
): UpsertResult<SurfaceThresholdPreset> {
  const areaLabel = cleanLabel(draft.areaLabel);
  if (!areaLabel) {
    return { ok: false, error: 'Vui lòng nhập tên khu vực / phạm vi áp dụng.' };
  }
  if (!Number.isFinite(draft.maxTpcCfu) || draft.maxTpcCfu < 0) {
    return { ok: false, error: 'Ngưỡng TPC max phải là số không âm.' };
  }
  if (!Number.isFinite(draft.maxMoldCfu) || draft.maxMoldCfu < 0) {
    return { ok: false, error: 'Ngưỡng Men-Mốc max phải là số không âm.' };
  }
  const dup = list.find(
    (item) =>
      item.id !== draft.id &&
      normalizeForDupCheck(item.areaLabel) === normalizeForDupCheck(areaLabel)
  );
  if (dup) {
    return { ok: false, error: `Khu vực "${areaLabel}" đã tồn tại trong danh sách ngưỡng bề mặt.` };
  }

  const existing = draft.id ? list.find((i) => i.id === draft.id) : undefined;
  const cleanParamLimits = sanitizeParameterLimitsMap(draft.parameterLimits);
  const saved: SurfaceThresholdPreset = {
    id: draft.id || createPresetId('surf', list.map((i) => i.id)),
    areaLabel,
    baseZone:
      draft.baseZone ||
      existing?.baseZone ||
      inferSurfaceBaseZone(draft.maxTpcCfu, Boolean(draft.strictLess)),
    maxTpcCfu: draft.maxTpcCfu,
    maxMoldCfu: draft.maxMoldCfu,
    strictLess: Boolean(draft.strictLess),
    ...(cleanParamLimits ? { parameterLimits: cleanParamLimits } : {}),
  };
  const items = existing
    ? list.map((i) => (i.id === saved.id ? saved : i))
    : [...list, saved];
  return { ok: true, items, saved };
}

function inferAirBaseZone(settleMaxTpc: number, strictLess: boolean): AirZoneType {
  if (strictLess && settleMaxTpc <= 1) return 'bsc';
  if (settleMaxTpc <= 5) return 'processing';
  return 'other';
}

export function upsertAirPreset(
  list: AirThresholdPreset[],
  draft: {
    id?: string | null;
    areaLabel: string;
    baseZone?: AirZoneType;
    settleMaxTpc: number;
    samplerMaxTpc: number;
    maxMold: number;
    strictLess: boolean;
    parameterLimits?: Record<string, string>;
  }
): UpsertResult<AirThresholdPreset> {
  const areaLabel = cleanLabel(draft.areaLabel);
  if (!areaLabel) {
    return { ok: false, error: 'Vui lòng nhập tên khu vực / phạm vi áp dụng.' };
  }
  if (
    !Number.isFinite(draft.settleMaxTpc) ||
    draft.settleMaxTpc < 0 ||
    !Number.isFinite(draft.samplerMaxTpc) ||
    draft.samplerMaxTpc < 0 ||
    !Number.isFinite(draft.maxMold) ||
    draft.maxMold < 0
  ) {
    return { ok: false, error: 'Các thông số lắng bụi, hút khí và Men-Mốc max phải là số không âm.' };
  }
  const dup = list.find(
    (item) =>
      item.id !== draft.id &&
      normalizeForDupCheck(item.areaLabel) === normalizeForDupCheck(areaLabel)
  );
  if (dup) {
    return { ok: false, error: `Khu vực "${areaLabel}" đã tồn tại trong danh sách ngưỡng không khí.` };
  }

  const existing = draft.id ? list.find((i) => i.id === draft.id) : undefined;
  const cleanParamLimits = sanitizeParameterLimitsMap(draft.parameterLimits);
  const saved: AirThresholdPreset = {
    id: draft.id || createPresetId('air', list.map((i) => i.id)),
    areaLabel,
    baseZone:
      draft.baseZone ||
      existing?.baseZone ||
      inferAirBaseZone(draft.settleMaxTpc, Boolean(draft.strictLess)),
    settleMaxTpc: draft.settleMaxTpc,
    samplerMaxTpc: draft.samplerMaxTpc,
    maxMold: draft.maxMold,
    strictLess: Boolean(draft.strictLess),
    ...(cleanParamLimits ? { parameterLimits: cleanParamLimits } : {}),
  };
  const items = existing
    ? list.map((i) => (i.id === saved.id ? saved : i))
    : [...list, saved];
  return { ok: true, items, saved };
}

function inferUvBaseZone(minReductionPct: number, maxLampHours: number | null): UvZoneType {
  if (minReductionPct >= 90) return 'uv_strict';
  if (maxLampHours !== null && maxLampHours <= 2000) return 'uv_bsc';
  return 'uv_standard';
}

export function upsertUvPreset(
  list: UvThresholdPreset[],
  draft: {
    id?: string | null;
    areaLabel: string;
    baseZone?: UvZoneType;
    minReductionPct: number;
    maxLampHours: number | null;
  }
): UpsertResult<UvThresholdPreset> {
  const areaLabel = cleanLabel(draft.areaLabel);
  if (!areaLabel) {
    return { ok: false, error: 'Vui lòng nhập tên khu vực / phạm vi áp dụng.' };
  }
  if (!Number.isFinite(draft.minReductionPct) || draft.minReductionPct < 1 || draft.minReductionPct > 100) {
    return { ok: false, error: 'Hiệu suất diệt khuẩn tối thiểu phải nằm trong khoảng 1 đến 100%.' };
  }
  if (draft.maxLampHours !== null) {
    if (!Number.isFinite(draft.maxLampHours) || draft.maxLampHours <= 0) {
      return { ok: false, error: 'Số giờ đèn tối đa phải lớn hơn 0 (hoặc để trống).' };
    }
  }
  const dup = list.find(
    (item) =>
      item.id !== draft.id &&
      normalizeForDupCheck(item.areaLabel) === normalizeForDupCheck(areaLabel)
  );
  if (dup) {
    return { ok: false, error: `Khu vực "${areaLabel}" đã tồn tại trong danh sách ngưỡng đèn UV.` };
  }

  const existing = draft.id ? list.find((i) => i.id === draft.id) : undefined;
  const saved: UvThresholdPreset = {
    id: draft.id || createPresetId('uv', list.map((i) => i.id)),
    areaLabel,
    baseZone:
      draft.baseZone ||
      existing?.baseZone ||
      inferUvBaseZone(draft.minReductionPct, draft.maxLampHours),
    minReductionPct: draft.minReductionPct,
    maxLampHours: draft.maxLampHours,
  };
  const items = existing
    ? list.map((i) => (i.id === saved.id ? saved : i))
    : [...list, saved];
  return { ok: true, items, saved };
}

export function deleteThresholdPreset<T extends { id: string }>(list: T[], id: string): T[] {
  return list.filter((item) => item.id !== id);
}

const VALID_SURFACE_ZONES = new Set<SurfaceZoneType>(['bsc', 'processing', 'other']);
const VALID_AIR_ZONES = new Set<AirZoneType>(['bsc', 'processing', 'other']);
const VALID_UV_ZONES = new Set<UvZoneType>(['uv_standard', 'uv_bsc', 'uv_strict']);

export function sanitizeThresholdPresetsCatalog(raw: unknown): AllowableThresholdCatalog {
  const fallback = cloneDefaultThresholdCatalog();
  if (!raw || typeof raw !== 'object') return fallback;
  const src = raw as Record<string, unknown>;

  const temperature: TemperatureThresholdPreset[] = Array.isArray(src.temperature)
    ? src.temperature
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => {
          const areaLabel = typeof item.areaLabel === 'string' ? cleanLabel(item.areaLabel) : '';
          const maxTempC = Number(item.maxTempC);
          const minTempC =
            item.minTempC === null || item.minTempC === undefined || item.minTempC === ''
              ? null
              : Number(item.minTempC);
          if (!areaLabel || !Number.isFinite(maxTempC)) return null;
          if (minTempC !== null && (!Number.isFinite(minTempC) || minTempC > maxTempC)) return null;
          return {
            id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : createPresetId('temp', []),
            areaLabel,
            minTempC,
            maxTempC,
          };
        })
        .filter((item): item is TemperatureThresholdPreset => item !== null)
    : fallback.temperature;

  const humidity: HumidityThresholdPreset[] = Array.isArray(src.humidity)
    ? src.humidity
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => {
          const areaLabel = typeof item.areaLabel === 'string' ? cleanLabel(item.areaLabel) : '';
          const maxRhPct = Number(item.maxRhPct);
          const minRhPct =
            item.minRhPct === null || item.minRhPct === undefined || item.minRhPct === ''
              ? null
              : Number(item.minRhPct);
          if (!areaLabel || !Number.isFinite(maxRhPct) || maxRhPct < 1 || maxRhPct > 100) return null;
          if (minRhPct !== null && (!Number.isFinite(minRhPct) || minRhPct < 0 || minRhPct > maxRhPct)) {
            return null;
          }
          return {
            id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : createPresetId('rh', []),
            areaLabel,
            minRhPct,
            maxRhPct,
            maxRhStrict: Boolean(item.maxRhStrict),
          };
        })
        .filter((item): item is HumidityThresholdPreset => item !== null)
    : fallback.humidity;

  const surface: SurfaceThresholdPreset[] = Array.isArray(src.surface)
    ? src.surface
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => {
          const areaLabel = typeof item.areaLabel === 'string' ? cleanLabel(item.areaLabel) : '';
          const maxTpcCfu = Number(item.maxTpcCfu);
          const maxMoldCfu = Number(item.maxMoldCfu);
          const strictLess = Boolean(item.strictLess);
          if (!areaLabel || !Number.isFinite(maxTpcCfu) || maxTpcCfu < 0 || !Number.isFinite(maxMoldCfu) || maxMoldCfu < 0) {
            return null;
          }
          const baseZone = VALID_SURFACE_ZONES.has(item.baseZone as SurfaceZoneType)
            ? (item.baseZone as SurfaceZoneType)
            : inferSurfaceBaseZone(maxTpcCfu, strictLess);
          const parameterLimits = sanitizeParameterLimitsMap(
            item.parameterLimits as Record<string, unknown> | undefined
          );
          return {
            id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : createPresetId('surf', []),
            areaLabel,
            baseZone,
            maxTpcCfu,
            maxMoldCfu,
            strictLess,
            ...(parameterLimits ? { parameterLimits } : {}),
          };
        })
        .filter((item): item is SurfaceThresholdPreset => item !== null)
    : fallback.surface;

  const air: AirThresholdPreset[] = Array.isArray(src.air)
    ? src.air
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => {
          const areaLabel = typeof item.areaLabel === 'string' ? cleanLabel(item.areaLabel) : '';
          const settleMaxTpc = Number(item.settleMaxTpc);
          const samplerMaxTpc = Number(item.samplerMaxTpc);
          const maxMold = Number(item.maxMold);
          const strictLess = Boolean(item.strictLess);
          if (
            !areaLabel ||
            !Number.isFinite(settleMaxTpc) ||
            settleMaxTpc < 0 ||
            !Number.isFinite(samplerMaxTpc) ||
            samplerMaxTpc < 0 ||
            !Number.isFinite(maxMold) ||
            maxMold < 0
          ) {
            return null;
          }
          const baseZone = VALID_AIR_ZONES.has(item.baseZone as AirZoneType)
            ? (item.baseZone as AirZoneType)
            : inferAirBaseZone(settleMaxTpc, strictLess);
          const parameterLimits = sanitizeParameterLimitsMap(
            item.parameterLimits as Record<string, unknown> | undefined
          );
          return {
            id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : createPresetId('air', []),
            areaLabel,
            baseZone,
            settleMaxTpc,
            samplerMaxTpc,
            maxMold,
            strictLess,
            ...(parameterLimits ? { parameterLimits } : {}),
          };
        })
        .filter((item): item is AirThresholdPreset => item !== null)
    : fallback.air;

  const uv: UvThresholdPreset[] = Array.isArray(src.uv)
    ? src.uv
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => {
          const areaLabel = typeof item.areaLabel === 'string' ? cleanLabel(item.areaLabel) : '';
          const minReductionPct = Number(item.minReductionPct);
          const maxLampHours =
            item.maxLampHours === null || item.maxLampHours === undefined || item.maxLampHours === ''
              ? null
              : Number(item.maxLampHours);
          if (!areaLabel || !Number.isFinite(minReductionPct) || minReductionPct < 1 || minReductionPct > 100) {
            return null;
          }
          if (maxLampHours !== null && (!Number.isFinite(maxLampHours) || maxLampHours <= 0)) {
            return null;
          }
          const baseZone = VALID_UV_ZONES.has(item.baseZone as UvZoneType)
            ? (item.baseZone as UvZoneType)
            : inferUvBaseZone(minReductionPct, maxLampHours);
          return {
            id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : createPresetId('uv', []),
            areaLabel,
            baseZone,
            minReductionPct,
            maxLampHours,
          };
        })
        .filter((item): item is UvThresholdPreset => item !== null)
    : fallback.uv;

  return { temperature, humidity, surface, air, uv };
}

export function loadThresholdPresetsCatalog(): AllowableThresholdCatalog {
  if (typeof window === 'undefined' || !window.localStorage) {
    return cloneDefaultThresholdCatalog();
  }
  try {
    const raw = window.localStorage.getItem(THRESHOLD_PRESETS_STORAGE_KEY);
    if (!raw) return cloneDefaultThresholdCatalog();
    return sanitizeThresholdPresetsCatalog(JSON.parse(raw));
  } catch {
    return cloneDefaultThresholdCatalog();
  }
}

export function saveThresholdPresetsCatalog(catalog: AllowableThresholdCatalog): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(THRESHOLD_PRESETS_STORAGE_KEY, JSON.stringify(catalog));
  } catch {
    // Ignore quota / privacy mode storage errors
  }
}
