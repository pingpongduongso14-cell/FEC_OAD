import {
  AirMethod,
  CatalogStandardItem,
  CustomAirLimits,
  CustomSurfaceLimits,
  CustomTempRhLimits,
  CustomUvLimits,
  EvaluationResult,
  LabAreaConfig,
  LabEquipmentItem,
  LaboCode,
  LabType,
} from './types';
import {
  formatAirLimitsShort,
  formatSurfaceLimitsShort,
  formatTempRhLimitsShort,
  formatUvLimitsShort,
  getDefaultAirLimits,
  getDefaultSurfaceLimits,
  getDefaultTempRhLimits,
  getDefaultUvLimits,
  sanitizeString,
} from './isoRules';
import {
  formatEquipmentDisplayLabel,
  formatHumidityLimitShort,
  formatTemperatureLimitShort,
  getDefaultCultureMediumForParam,
  normalizeAirSamplingMethodLabel,
  normalizeSurfaceSamplingMethodLabel,
  parseSurfaceLocationEntry,
} from './catalogData';
import {
  formatAirThresholdSummary,
  formatSurfaceThresholdSummary,
  getDefaultParameterThreshold,
} from './thresholdPresets';
import {
  getManagedDefaultCultureMedium,
  loadManagedCultureMediaCatalog,
} from './cultureMediaPresets';
import { ControlItemSectionKey } from './controlItemSave';

export type SyncedMicroParamKind = 'tpc' | 'mold' | 'qualitative';

export interface SyncedMicroParameter {
  name: string;
  kind: SyncedMicroParamKind;
  cultureMedium: string;
  thresholdLabel: string;
  isCustom?: boolean;
}

export interface SyncedLocationOption {
  raw: string;
  code: string;
  note: string;
  label: string;
  samplingMethod?: string;
}

export interface SyncedControlItemConfig {
  section: ControlItemSectionKey;
  formCode: string;
  hasCatalogConfig: boolean;
  areaId: string;
  areaCode: string;
  areaName: string;
  laboCode?: LaboCode;
  labType: LabType;
  frequency: string;
  performerName: string;
  approverName: string;
  exceedanceAction: string;
  equipmentLabel: string;
  locations: SyncedLocationOption[];
  bscCodes: string[];
  // Temp/RH
  monitorTemperature: boolean;
  monitorHumidity: boolean;
  tempLimits: CustomTempRhLimits;
  tempLimitLabel: string;
  rhLimitLabel: string;
  // Surface / Air
  surfaceSamplingMethod?: string;
  airSamplingMethod?: string;
  locationSamplingMethod?: string;
  locationSamplingMethods?: Record<string, string>;
  bscSamplingMethods?: Record<string, string>;
  surfaceLimits: CustomSurfaceLimits;
  airLimits: CustomAirLimits;
  parameters: SyncedMicroParameter[];
  hasExplicitParameters: boolean;
  hasTpcParam: boolean;
  hasMoldParam: boolean;
  qualitativeParameters: SyncedMicroParameter[];
  // UV
  uvLimits: CustomUvLimits;
  uvStrainAtccCode: string;
  uvStrainLabCode: string;
  uvPcaLotNumber: string;
  // Summary text for spec banner
  thresholdSummary: string;
  acceptanceCriteria?: string;
}

const FORM_CODES: Record<ControlItemSectionKey, string> = {
  temp_rh: 'BMCL 05/23',
  surface_micro: 'BHVS 001/1',
  air_micro: 'BHVS 001/2',
  uv_efficacy: 'BHVS 001/3',
};

function parseLocations(
  rawList: string[] | undefined,
  methodMap?: Record<string, string>,
  fallbackMethod?: string
): SyncedLocationOption[] {
  if (!rawList || rawList.length === 0) return [];
  return rawList
    .map((entry, idx) => {
      const trimmed = entry.trim();
      if (!trimmed) return null;
      const parsed = parseSurfaceLocationEntry(trimmed, idx);
      const label = parsed.note ? `${parsed.code}: ${parsed.note}` : parsed.code;
      const method = (methodMap?.[parsed.code] || fallbackMethod || '').trim();
      return {
        raw: trimmed,
        code: parsed.code,
        note: parsed.note,
        label,
        ...(method ? { samplingMethod: method } : {}),
      };
    })
    .filter((item): item is SyncedLocationOption => item !== null);
}

function buildMicroParameters(
  section: 'surface_micro' | 'air_micro',
  selectedParams: string[] | undefined,
  customParam: string | undefined,
  cultureMedia: Record<string, string> | undefined,
  paramThresholds: Record<string, string> | undefined,
  surfaceLimits: CustomSurfaceLimits,
  airLimits: CustomAirLimits,
  airMethod: AirMethod = 'settle_plate',
  isAirBsc = false
): { parameters: SyncedMicroParameter[]; hasExplicit: boolean } {
  const cleanedSelected = (selectedParams || []).map((p) => p.trim()).filter(Boolean);
  const cleanedCustom = (customParam || '').trim();
  const hasExplicit = cleanedSelected.length > 0 || cleanedCustom.length > 0;

  const names = hasExplicit ? [...cleanedSelected] : ['TPC', 'Men-Mốc'];
  if (cleanedCustom && !names.some((n) => n.toLowerCase() === cleanedCustom.toLowerCase())) {
    names.push(cleanedCustom);
  }

  const surfOp = surfaceLimits.strictLess ? '<' : '≤';
  const airOp = airLimits.strictLess ? '<' : '≤';
  const airUnit =
    airMethod === 'air_sampler' ? 'CFU/m³' : isAirBsc ? 'CFU/30p' : 'CFU/15p';
  const airTpcVal =
    airMethod === 'air_sampler' ? airLimits.samplerMaxTpc : airLimits.settleMaxTpc;

  const managedMediaCatalog = loadManagedCultureMediaCatalog();
  const resolveDefaultMedium = (paramName: string): string =>
    getManagedDefaultCultureMedium(managedMediaCatalog, paramName) ||
    getDefaultCultureMediumForParam(paramName);

  const parameters: SyncedMicroParameter[] = names.map((name) => {
    const isCustom =
      Boolean(cleanedCustom) &&
      name.toLowerCase() === cleanedCustom.toLowerCase() &&
      !cleanedSelected.some((p) => p.toLowerCase() === name.toLowerCase());

    if (name === 'TPC') {
      return {
        name,
        kind: 'tpc',
        cultureMedium: (cultureMedia?.[name] || resolveDefaultMedium(name) || 'PCA').trim(),
        thresholdLabel:
          section === 'surface_micro'
            ? `${surfOp} ${surfaceLimits.maxTpcCfu} CFU/cm²`
            : `${airOp} ${airTpcVal} ${airUnit}`,
      };
    }

    if (name === 'Men-Mốc') {
      return {
        name,
        kind: 'mold',
        cultureMedium: (
          cultureMedia?.[name] ||
          resolveDefaultMedium(name) ||
          'YGC / DRBC / DG18'
        ).trim(),
        thresholdLabel:
          section === 'surface_micro'
            ? `${surfOp} ${surfaceLimits.maxMoldCfu} CFU/cm²`
            : `${airOp} ${airLimits.maxMold} ${airUnit}`,
      };
    }

    const categoryKey = section === 'surface_micro' ? 'surface' : 'air';
    return {
      name,
      kind: 'qualitative',
      cultureMedium: (cultureMedia?.[name] || resolveDefaultMedium(name) || 'Theo SOP').trim(),
      thresholdLabel: (
        paramThresholds?.[name] || getDefaultParameterThreshold(name, categoryKey)
      ).trim(),
      isCustom,
    };
  });

  return { parameters, hasExplicit };
}

function resolveLinkedStandardFrequency(
  area: LabAreaConfig | null,
  section: ControlItemSectionKey,
  standards?: CatalogStandardItem[]
): string {
  if (!area || !standards || standards.length === 0) return '';
  const direct = standards.find(
    (s) =>
      Array.isArray(s.areaIds) &&
      s.areaIds.includes(area.id) &&
      (s.category === section || (Array.isArray(s.categories) && s.categories.includes(section))) &&
      Boolean(s.frequency?.trim())
  );
  return direct?.frequency?.trim() || '';
}

function resolveTempRhEquipmentLabel(
  area: LabAreaConfig | null,
  equipment?: LabEquipmentItem[],
  resolvedEquipmentCode?: string | null
): string {
  const assignments = area?.assignments;
  const direct = (
    assignments?.tempRhEquipmentCode ||
    assignments?.tempRhEquipmentName ||
    ''
  ).trim();
  if (direct) return direct;
  if (assignments?.tempRhEquipmentId && equipment && equipment.length > 0) {
    const matched = equipment.find((eq) => eq.id === assignments.tempRhEquipmentId);
    if (matched) {
      return formatEquipmentDisplayLabel(matched.code, matched.name) || matched.code;
    }
  }
  return (resolvedEquipmentCode || '').trim();
}

/**
 * Extracts all Master Data settings configured in Danh mục dữ liệu for an area and control item
 * so the Monitoring Entry form renders and evaluates in complete synchronization.
 */
export function extractAreaControlItemSyncConfig(
  area: LabAreaConfig | null,
  section: ControlItemSectionKey,
  options?: {
    resolvedEquipmentCode?: string | null;
    airMethod?: AirMethod;
    standards?: CatalogStandardItem[];
    equipment?: LabEquipmentItem[];
  }
): SyncedControlItemConfig {
  const assignments = area?.assignments || {};
  const hasCatalogConfig = Boolean(area && area.categories.includes(section));
  const linkedStandardFrequency = resolveLinkedStandardFrequency(area, section, options?.standards);

  const tempLimits: CustomTempRhLimits =
    area?.customTempRh || getDefaultTempRhLimits(area?.tempRhZone || 'micro_testing');
  const monitorTemperature = area ? area.monitorTemperature !== false : true;
  const monitorHumidity = area ? area.monitorHumidity !== false : true;

  const tempLimitLabel = formatTemperatureLimitShort(
    tempLimits.minTempC ?? null,
    tempLimits.maxTempC
  );
  const rhLimitLabel = formatHumidityLimitShort(
    tempLimits.minRhPct ?? null,
    tempLimits.maxRhPct,
    Boolean(tempLimits.maxRhStrict)
  );

  const surfaceLimits: CustomSurfaceLimits =
    area?.customSurface || getDefaultSurfaceLimits(area?.surfaceZone || 'processing');
  const airLimits: CustomAirLimits =
    area?.customAir || getDefaultAirLimits(area?.airZone || 'processing');
  const uvLimits: CustomUvLimits =
    area?.customUv || getDefaultUvLimits(area?.uvZone || 'uv_standard');

  let frequency = '';
  let performerName = '';
  let approverName = '';
  let exceedanceAction = '';
  let equipmentLabel = '';
  let locations: SyncedLocationOption[] = [];
  let bscCodes: string[] = [];
  let locationSamplingMethod: string | undefined;
  let locationSamplingMethods: Record<string, string> | undefined;
  let bscSamplingMethods: Record<string, string> | undefined;
  let parameters: SyncedMicroParameter[] = [];
  let hasExplicitParameters = false;
  let thresholdSummary = '';

  const normalizedLegacySurfaceMethod = normalizeSurfaceSamplingMethodLabel(
    assignments.surfaceSamplingMethod
  );
  const normalizedLegacyAirMethod = normalizeAirSamplingMethodLabel(assignments.airSamplingMethod);
  const normalizedSurfaceSharedLocMethod = normalizeSurfaceSamplingMethodLabel(
    assignments.surfaceLocationSamplingMethod
  );
  const normalizedAirSharedLocMethod = normalizeAirSamplingMethodLabel(
    assignments.airLocationSamplingMethod
  );

  const normalizeMethodMap = (
    rawMap: Record<string, string> | undefined,
    normalizer: (val: unknown) => string
  ): Record<string, string> => {
    const out: Record<string, string> = {};
    if (!rawMap) return out;
    for (const [k, v] of Object.entries(rawMap)) {
      const key = k.trim();
      const val = normalizer(v);
      if (key && val) out[key] = val;
    }
    return out;
  };

  const surfaceLocMethodsMap = normalizeMethodMap(
    assignments.surfaceLocationSamplingMethods,
    normalizeSurfaceSamplingMethodLabel
  );
  const surfaceBscMethodsMap = normalizeMethodMap(
    assignments.surfaceBscSamplingMethods,
    normalizeSurfaceSamplingMethodLabel
  );
  const hasPerItemSurfaceMethods =
    Boolean(normalizedSurfaceSharedLocMethod) ||
    Object.keys(surfaceLocMethodsMap).length > 0 ||
    Object.keys(surfaceBscMethodsMap).length > 0;

  const airLocMethodsMap = normalizeMethodMap(
    assignments.airLocationSamplingMethods,
    normalizeAirSamplingMethodLabel
  );
  const airBscMethodsMap = normalizeMethodMap(
    assignments.airBscSamplingMethods,
    normalizeAirSamplingMethodLabel
  );
  const hasPerItemAirMethods =
    Boolean(normalizedAirSharedLocMethod) ||
    Object.keys(airLocMethodsMap).length > 0 ||
    Object.keys(airBscMethodsMap).length > 0;

  if (section === 'temp_rh') {
    frequency = (assignments.tempRhFrequency || linkedStandardFrequency || '').trim();
    performerName = (assignments.tempRhPerformerName || assignments.performerName || '').trim();
    approverName = (assignments.tempRhApproverName || assignments.approverName || '').trim();
    exceedanceAction = (assignments.tempRhExceedanceAction || '').trim();
    equipmentLabel = resolveTempRhEquipmentLabel(
      area,
      options?.equipment,
      options?.resolvedEquipmentCode
    );

    const parts: string[] = [];
    if (monitorTemperature) parts.push(`Nhiệt độ: ${tempLimitLabel}`);
    if (monitorHumidity) parts.push(`Độ ẩm: ${rhLimitLabel}`);
    thresholdSummary =
      parts.length > 0 ? parts.join(' · ') : formatTempRhLimitsShort(tempLimits);
  } else if (section === 'surface_micro') {
    frequency = (assignments.surfaceFrequency || linkedStandardFrequency || '').trim();
    performerName = (assignments.surfacePerformerName || assignments.performerName || '').trim();
    approverName = (assignments.surfaceApproverName || assignments.approverName || '').trim();
    exceedanceAction = (assignments.surfaceExceedanceAction || '').trim();
    const legacyFallback = !hasPerItemSurfaceMethods ? normalizedLegacySurfaceMethod : '';
    const sharedLocFallback = normalizedSurfaceSharedLocMethod || legacyFallback;
    if (sharedLocFallback) {
      locationSamplingMethod = sharedLocFallback;
    }
    locations = parseLocations(
      assignments.surfaceLocations,
      normalizedSurfaceSharedLocMethod ? undefined : surfaceLocMethodsMap,
      sharedLocFallback
    );
    bscCodes = (assignments.surfaceBscCodes || []).map((c) => c.trim()).filter(Boolean);

    const resolvedLocMethods: Record<string, string> = {};
    locations.forEach((loc) => {
      if (loc.samplingMethod) resolvedLocMethods[loc.code] = loc.samplingMethod;
    });
    const resolvedBscMethods: Record<string, string> = {};
    bscCodes.forEach((code) => {
      const m = (surfaceBscMethodsMap[code] || legacyFallback || '').trim();
      if (m) resolvedBscMethods[code] = m;
    });
    if (Object.keys(resolvedLocMethods).length > 0) {
      locationSamplingMethods = resolvedLocMethods;
    }
    if (Object.keys(resolvedBscMethods).length > 0) {
      bscSamplingMethods = resolvedBscMethods;
    }

    const built = buildMicroParameters(
      'surface_micro',
      assignments.surfaceParameters,
      assignments.surfaceCustomParameter,
      assignments.surfaceCultureMedia,
      assignments.surfaceParameterThresholds,
      surfaceLimits,
      airLimits
    );
    parameters = built.parameters;
    hasExplicitParameters = built.hasExplicit;
    thresholdSummary = hasExplicitParameters
      ? formatSurfaceThresholdSummary(
          surfaceLimits,
          assignments.surfaceParameters || [],
          assignments.surfaceParameterThresholds || {},
          assignments.surfaceCustomParameter || ''
        )
      : formatSurfaceLimitsShort(surfaceLimits);
  } else if (section === 'air_micro') {
    frequency = (assignments.airFrequency || linkedStandardFrequency || '').trim();
    performerName = (assignments.airPerformerName || assignments.performerName || '').trim();
    approverName = (assignments.airApproverName || assignments.approverName || '').trim();
    exceedanceAction = (assignments.airExceedanceAction || '').trim();
    const legacyFallback = !hasPerItemAirMethods ? normalizedLegacyAirMethod : '';
    const sharedLocFallback = normalizedAirSharedLocMethod || legacyFallback;
    if (sharedLocFallback) {
      locationSamplingMethod = sharedLocFallback;
    }
    locations = parseLocations(
      assignments.airLocations,
      normalizedAirSharedLocMethod ? undefined : airLocMethodsMap,
      sharedLocFallback
    );
    bscCodes = (assignments.airBscCodes || []).map((c) => c.trim()).filter(Boolean);

    const resolvedLocMethods: Record<string, string> = {};
    locations.forEach((loc) => {
      if (loc.samplingMethod) resolvedLocMethods[loc.code] = loc.samplingMethod;
    });
    const resolvedBscMethods: Record<string, string> = {};
    bscCodes.forEach((code) => {
      const m = (airBscMethodsMap[code] || legacyFallback || '').trim();
      if (m) resolvedBscMethods[code] = m;
    });
    if (Object.keys(resolvedLocMethods).length > 0) {
      locationSamplingMethods = resolvedLocMethods;
    }
    if (Object.keys(resolvedBscMethods).length > 0) {
      bscSamplingMethods = resolvedBscMethods;
    }

    const built = buildMicroParameters(
      'air_micro',
      assignments.airParameters,
      assignments.airCustomParameter,
      assignments.airCultureMedia,
      assignments.airParameterThresholds,
      surfaceLimits,
      airLimits,
      options?.airMethod || 'settle_plate',
      area?.airZone === 'bsc'
    );
    parameters = built.parameters;
    hasExplicitParameters = built.hasExplicit;
    thresholdSummary = hasExplicitParameters
      ? formatAirThresholdSummary(
          airLimits,
          assignments.airParameters || [],
          assignments.airParameterThresholds || {},
          assignments.airCustomParameter || ''
        )
      : formatAirLimitsShort(airLimits);
  } else if (section === 'uv_efficacy') {
    frequency = (assignments.uvFrequency || linkedStandardFrequency || '').trim();
    performerName = (assignments.uvPerformerName || assignments.performerName || '').trim();
    approverName = (assignments.uvApproverName || assignments.approverName || '').trim();
    locations = parseLocations(assignments.uvLocations);
    bscCodes = (assignments.uvBscCodes || []).map((c) => c.trim()).filter(Boolean);
    equipmentLabel = (
      options?.resolvedEquipmentCode ||
      bscCodes[0] ||
      area?.code ||
      'UV-CAY-01'
    ).trim();
    thresholdSummary = formatUvLimitsShort(uvLimits);
  }

  const hasTpcParam = parameters.some((p) => p.kind === 'tpc');
  const hasMoldParam = parameters.some((p) => p.kind === 'mold');
  const qualitativeParameters = parameters.filter((p) => p.kind === 'qualitative');

  const firstSurfacePerItemMethod =
    normalizedSurfaceSharedLocMethod ||
    Object.values(surfaceLocMethodsMap)[0] ||
    Object.values(surfaceBscMethodsMap)[0] ||
    '';
  const firstAirPerItemMethod =
    normalizedAirSharedLocMethod ||
    Object.values(airLocMethodsMap)[0] ||
    Object.values(airBscMethodsMap)[0] ||
    '';

  const acceptanceCriteria =
    section === 'surface_micro'
      ? (assignments.surfaceAcceptanceCriteria || '').trim()
      : section === 'air_micro'
        ? (assignments.airAcceptanceCriteria || '').trim()
        : section === 'uv_efficacy'
          ? (assignments.uvAcceptanceCriteria || '').trim()
          : '';

  return {
    section,
    formCode: FORM_CODES[section],
    hasCatalogConfig,
    areaId: area?.id || '',
    areaCode: area?.code || '',
    areaName: area?.name || '',
    laboCode: area?.laboCode,
    labType: area?.labType || 'micro',
    frequency,
    performerName,
    approverName,
    exceedanceAction,
    equipmentLabel,
    locations,
    bscCodes,
    monitorTemperature,
    monitorHumidity,
    tempLimits,
    tempLimitLabel,
    rhLimitLabel,
    surfaceSamplingMethod: firstSurfacePerItemMethod || normalizedLegacySurfaceMethod || undefined,
    airSamplingMethod: firstAirPerItemMethod || normalizedLegacyAirMethod || undefined,
    ...(locationSamplingMethod ? { locationSamplingMethod } : {}),
    ...(locationSamplingMethods ? { locationSamplingMethods } : {}),
    ...(bscSamplingMethods ? { bscSamplingMethods } : {}),
    surfaceLimits,
    airLimits,
    parameters,
    hasExplicitParameters,
    hasTpcParam,
    hasMoldParam,
    qualitativeParameters,
    uvLimits,
    uvStrainAtccCode: (assignments.uvStrainAtccCode || '').trim(),
    uvStrainLabCode: (assignments.uvStrainLabCode || '').trim(),
    uvPcaLotNumber: (assignments.uvPcaLotNumber || '').trim(),
    thresholdSummary,
    ...(acceptanceCriteria ? { acceptanceCriteria } : {}),
  };
}

export interface SyncedLocationNumericResult {
  location: string;
  value: number;
}

export type MicroIndicatorEvaluationOverride = 'auto' | 'pass' | 'fail' | 'pending';

export interface SyncedEvaluationExtras {
  frequency?: string;
  approverName?: string;
  selectedLocations?: string[];
  selectedBscCodes?: string[];
  qualitativeResults?: Record<string, boolean>; // true = Detected (Fail), false = Not Detected (Pass)
  qualitativeLocationResults?: Record<string, Record<string, boolean>>; // param -> location -> detected
  tpcLocationResults?: SyncedLocationNumericResult[];
  moldLocationResults?: SyncedLocationNumericResult[];
  mediaLots?: Record<string, string>;
  readingTimes?: Record<string, string>;
  evaluationOverrides?: Record<string, MicroIndicatorEvaluationOverride>;
  airMethod?: AirMethod;
}

export function getDefaultReadingTimePlaceholder(paramName: string): string {
  const lower = paramName.trim().toLowerCase();
  if (lower.includes('men') || lower.includes('mốc') || lower.includes('nấm')) {
    return 'VD: 3–5 ngày...';
  }
  if (lower.includes('tpc') || lower.includes('tổng')) {
    return 'VD: 48–72 giờ...';
  }
  return 'VD: 24–48 giờ...';
}

export function formatReadingDateDisplay(raw: string): string {
  const trimmed = raw.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  return trimmed;
}

export interface ReadingDateSuggestion {
  value: string;
  label: string;
}

export function buildReadingDateSuggestions(recordedAt?: string): ReadingDateSuggestion[] {
  const raw = (recordedAt || '').trim();
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const baseDate = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();
  if (Number.isNaN(baseDate.getTime())) return [];

  const pad = (n: number) => String(n).padStart(2, '0');
  const offsets: { days: number; note: string }[] = [
    { days: 1, note: '+1 ngày (24h)' },
    { days: 2, note: '+2 ngày (48h)' },
    { days: 3, note: '+3 ngày (72h)' },
    { days: 5, note: '+5 ngày' },
  ];

  return offsets.map(({ days, note }) => {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + days);
    const yyyy = d.getFullYear();
    const mm = pad(d.getMonth() + 1);
    const dd = pad(d.getDate());
    return {
      value: `${yyyy}-${mm}-${dd}`,
      label: `${dd}/${mm}/${yyyy} (${note})`,
    };
  });
}

export function buildReadingTimeSuggestions(recordedAt?: string): string[] {
  const basePresets = [
    '24 giờ',
    '48 giờ',
    '48–72 giờ',
    '72 giờ',
    '3–5 ngày',
    '5 ngày',
  ];
  const raw = (recordedAt || '').trim();
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return basePresets;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const baseDate = new Date(year, month - 1, day, hour, minute);
  if (Number.isNaN(baseDate.getTime())) return basePresets;

  const pad = (n: number) => String(n).padStart(2, '0');
  const formatOffset = (hours: number, tag: string) => {
    const d = new Date(baseDate.getTime() + hours * 3600 * 1000);
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())} (${tag})`;
  };

  return [
    ...basePresets,
    formatOffset(24, '24h'),
    formatOffset(48, '48h'),
    formatOffset(72, '72h'),
    formatOffset(120, '5 ngày'),
  ];
}

export function formatShortLocationLabel(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return '';
  const colonIdx = trimmed.indexOf(':');
  return colonIdx > 0 ? trimmed.slice(0, colonIdx).trim() : trimmed;
}

export function aggregateLocationNumericValues(
  locations: string[],
  valuesByLocation: Record<string, string>,
  fallbackValue: string
): {
  valid: boolean;
  maxValue: number;
  entries: SyncedLocationNumericResult[];
} {
  if (locations.length === 0) {
    const trimmed = fallbackValue.trim();
    const num = Number(fallbackValue);
    if (trimmed === '' || Number.isNaN(num) || num < 0) {
      return { valid: false, maxValue: 0, entries: [] };
    }
    return { valid: true, maxValue: num, entries: [] };
  }

  const entries: SyncedLocationNumericResult[] = [];
  let maxValue = 0;
  for (const loc of locations) {
    const raw = valuesByLocation[loc] ?? fallbackValue;
    const trimmed = raw.trim();
    const num = Number(raw);
    if (trimmed === '' || Number.isNaN(num) || num < 0) {
      return { valid: false, maxValue: 0, entries: [] };
    }
    entries.push({ location: loc, value: num });
    if (num > maxValue) maxValue = num;
  }
  return { valid: true, maxValue, entries };
}

/**
 * Merges synced Master Data criteria (configured indicators, qualitative detections,
 * custom exceedance actions, and operational metadata) into the core EvaluationResult
 * while strictly keeping `computedMetrics` <= 20 keys and all strings within Firestore limits.
 */
export function applySyncedEvaluationOverrides(
  baseEval: EvaluationResult,
  syncConfig: SyncedControlItemConfig,
  extras: SyncedEvaluationExtras = {}
): EvaluationResult {
  let status = baseEval.status;
  let severity = baseEval.severity;
  let summaryText = baseEval.summaryText;
  let thresholdText = baseEval.thresholdText;
  const violationParts = baseEval.violationDetails ? [baseEval.violationDetails] : [];

  // Handle Surface / Air customized indicator sets and qualitative checks
  if (syncConfig.section === 'surface_micro' || syncConfig.section === 'air_micro') {
    const qualParams = syncConfig.qualitativeParameters;
    const qualResults = extras.qualitativeResults || {};
    const qualByLoc = extras.qualitativeLocationResults || {};
    const activePointLabels = [
      ...(extras.selectedLocations || []),
      ...(extras.selectedBscCodes || []),
    ]
      .map((s) => s.trim())
      .filter(Boolean);

    const detectedLocsByParam: Record<string, string[]> = {};
    const detectedNames: string[] = [];
    for (const p of qualParams) {
      const perLocMap = qualByLoc[p.name];
      if (perLocMap && activePointLabels.length > 0) {
        const hitLocs = activePointLabels.filter((loc) => Boolean(perLocMap[loc]));
        if (hitLocs.length > 0) {
          detectedNames.push(p.name);
          detectedLocsByParam[p.name] = hitLocs;
        }
      } else if (qualResults[p.name]) {
        detectedNames.push(p.name);
      }
    }

    if (detectedNames.length > 0) {
      status = 'fail';
      severity = 'critical';
      for (const name of detectedNames) {
        const hitLocs = detectedLocsByParam[name];
        const detail =
          hitLocs && hitLocs.length > 0
            ? `Phát hiện ${name} tại: ${hitLocs.map(formatShortLocationLabel).join(', ')}`
            : `Phát hiện chỉ tiêu không cho phép: ${name}`;
        if (!violationParts.some((v) => v.includes(detail))) {
          violationParts.push(detail);
        }
      }
    }

    const tpcLocEntries = extras.tpcLocationResults || [];
    const moldLocEntries = extras.moldLocationResults || [];

    if (tpcLocEntries.length > 0) {
      const limit =
        syncConfig.section === 'surface_micro'
          ? syncConfig.surfaceLimits.maxTpcCfu
          : extras.airMethod === 'air_sampler'
            ? syncConfig.airLimits.samplerMaxTpc
            : syncConfig.airLimits.settleMaxTpc;
      const strict =
        syncConfig.section === 'surface_micro'
          ? Boolean(syncConfig.surfaceLimits.strictLess)
          : Boolean(syncConfig.airLimits.strictLess);
      const failedTpcLocs = tpcLocEntries.filter((e) =>
        strict ? e.value >= limit : e.value > limit
      );
      if (failedTpcLocs.length > 0) {
        const locDetail = `TPC vượt ngưỡng tại: ${failedTpcLocs
          .map((e) => `${formatShortLocationLabel(e.location)} (${e.value})`)
          .join(', ')}`;
        if (!violationParts.some((v) => v.includes(locDetail))) {
          violationParts.push(locDetail);
        }
      }
    }

    if (moldLocEntries.length > 0) {
      const limit =
        syncConfig.section === 'surface_micro'
          ? syncConfig.surfaceLimits.maxMoldCfu
          : syncConfig.airLimits.maxMold;
      const strict =
        syncConfig.section === 'surface_micro'
          ? Boolean(syncConfig.surfaceLimits.strictLess)
          : Boolean(syncConfig.airLimits.strictLess);
      const failedMoldLocs = moldLocEntries.filter((e) =>
        strict ? e.value >= limit : e.value > limit
      );
      if (failedMoldLocs.length > 0) {
        const locDetail = `Nấm men-mốc vượt ngưỡng tại: ${failedMoldLocs
          .map((e) => `${formatShortLocationLabel(e.location)} (${e.value})`)
          .join(', ')}`;
        if (!violationParts.some((v) => v.includes(locDetail))) {
          violationParts.push(locDetail);
        }
      }
    }

    if (syncConfig.hasExplicitParameters || tpcLocEntries.length > 0 || moldLocEntries.length > 0) {
      const summaryParts: string[] = [];
      const formatLocSeries = (entries: SyncedLocationNumericResult[]) =>
        entries.map((e) => `${formatShortLocationLabel(e.location)}=${e.value}`).join(', ');

      if (syncConfig.section === 'surface_micro') {
        if (syncConfig.hasTpcParam || !syncConfig.hasExplicitParameters) {
          if (tpcLocEntries.length > 0) {
            summaryParts.push(`TPC: ${formatLocSeries(tpcLocEntries)} CFU/cm²`);
          } else {
            summaryParts.push(`TPC: ${baseEval.computedMetrics.tpcCfuPerCm2} CFU/cm²`);
          }
        }
        if (syncConfig.hasMoldParam || !syncConfig.hasExplicitParameters) {
          if (moldLocEntries.length > 0) {
            summaryParts.push(`Nấm: ${formatLocSeries(moldLocEntries)} CFU/cm²`);
          } else {
            summaryParts.push(`Nấm: ${baseEval.computedMetrics.yeastMoldCfuPerCm2} CFU/cm²`);
          }
        }
      } else {
        if (extras.airMethod === 'dna_check') {
          summaryParts.push(
            `DNA ngoại nhiễm: ${
              baseEval.computedMetrics.pathogenOrDnaDetected || detectedNames.length > 0
                ? 'Dương tính'
                : 'Âm tính'
            }`
          );
        } else {
          const unitShort =
            extras.airMethod === 'air_sampler'
              ? 'CFU/m³'
              : baseEval.computedMetrics.zoneType === 'bsc'
                ? 'CFU/30p'
                : 'CFU/15p';
          if (syncConfig.hasTpcParam || !syncConfig.hasExplicitParameters) {
            if (tpcLocEntries.length > 0) {
              summaryParts.push(`TPC: ${formatLocSeries(tpcLocEntries)} ${unitShort}`);
            } else {
              summaryParts.push(`TPC: ${baseEval.computedMetrics.tpcCount} ${unitShort}`);
            }
          }
          if (syncConfig.hasMoldParam || !syncConfig.hasExplicitParameters) {
            if (moldLocEntries.length > 0) {
              summaryParts.push(`Nấm: ${formatLocSeries(moldLocEntries)} ${unitShort}`);
            } else {
              summaryParts.push(`Nấm: ${baseEval.computedMetrics.yeastMoldCount} ${unitShort}`);
            }
          }
          summaryParts.push(`Trắng: ${baseEval.computedMetrics.blankCfu}`);
        }
      }

      if (qualParams.length > 0) {
        if (detectedNames.length > 0) {
          summaryParts.push(`Phát hiện: ${detectedNames.join(', ')}`);
        } else {
          summaryParts.push(`${qualParams.map((p) => p.name).join(', ')}: KPH`);
        }
      } else if (baseEval.computedMetrics.pathogenOrDnaDetected) {
        summaryParts.push('VSV/DNA: Phát hiện');
      } else if (!syncConfig.hasExplicitParameters && syncConfig.section === 'surface_micro') {
        summaryParts.push('VSV/DNA: Âm tính');
      }

      if (summaryParts.length > 0) {
        summaryText = summaryParts.join(' · ');
      }
      if (syncConfig.hasExplicitParameters && syncConfig.thresholdSummary) {
        thresholdText =
          syncConfig.section === 'air_micro' && extras.airMethod !== 'dna_check'
            ? `Mẫu trắng: 0 · ${syncConfig.thresholdSummary}`
            : syncConfig.thresholdSummary;
      }
    }
  }

  // Apply explicit per-indicator evaluation overrides (pass / fail / pending)
  const evalOverrideLabels: string[] = [];
  if (extras.evaluationOverrides && syncConfig.parameters.length > 0) {
    const manualFailNames: string[] = [];
    const pendingNames: string[] = [];
    for (const p of syncConfig.parameters) {
      const ov = extras.evaluationOverrides[p.name];
      if (!ov || ov === 'auto') continue;
      if (ov === 'fail') {
        manualFailNames.push(p.name);
        evalOverrideLabels.push(`${p.name}: Không đạt`);
      } else if (ov === 'pending') {
        pendingNames.push(p.name);
        evalOverrideLabels.push(`${p.name}: Chờ đọc KQ`);
      } else if (ov === 'pass') {
        evalOverrideLabels.push(`${p.name}: Đạt`);
      }
    }
    if (manualFailNames.length > 0) {
      status = 'fail';
      severity = 'critical';
      const detail = `Đánh giá không đạt: ${manualFailNames.join(', ')}`;
      if (!violationParts.some((v) => v.includes(detail))) {
        violationParts.push(detail);
      }
    }
    if (pendingNames.length > 0) {
      summaryText = `${summaryText} · Chờ đọc KQ: ${pendingNames.join(', ')}`;
    }
  }

  // Prioritize the area's configured exceedance action from Danh mục dữ liệu when FAIL
  const recommendedActions = [...baseEval.recommendedActions];
  if (status === 'fail' && syncConfig.exceedanceAction) {
    const customAct = syncConfig.exceedanceAction.trim();
    if (customAct && !recommendedActions.includes(customAct)) {
      recommendedActions.unshift(customAct);
    }
  }

  // Attach compact synced metadata while strictly enforcing Firestore rules <= 20 keys
  const mergedMetrics: Record<string, number | string | boolean> = {
    ...baseEval.computedMetrics,
  };

  const optionalEntries: [string, string][] = [];
  const freq = (extras.frequency || syncConfig.frequency || '').trim();
  if (freq) optionalEntries.push(['frequency', sanitizeString(freq, 80)]);

  const approver = (extras.approverName || syncConfig.approverName || '').trim();
  if (approver) optionalEntries.push(['approver', sanitizeString(approver, 80)]);

  const locs = (extras.selectedLocations || []).map((l) => l.trim()).filter(Boolean);
  if (locs.length > 0) optionalEntries.push(['locations', sanitizeString(locs.join(', '), 140)]);

  const bscs = (extras.selectedBscCodes || []).map((c) => c.trim()).filter(Boolean);
  if (bscs.length > 0) optionalEntries.push(['bscCodes', sanitizeString(bscs.join(', '), 100)]);

  if (extras.mediaLots) {
    const lotParts = syncConfig.parameters
      .map((p) => {
        const lot = (extras.mediaLots?.[p.name] || '').trim();
        return lot ? `${p.cultureMedium || p.name}: ${lot}` : '';
      })
      .filter(Boolean);
    if (lotParts.length > 0) {
      optionalEntries.push(['mediaLots', sanitizeString(lotParts.join('; '), 160)]);
    }
  }

  if (extras.readingTimes) {
    const readingParts = syncConfig.parameters
      .map((p) => {
        const rt = formatReadingDateDisplay(extras.readingTimes?.[p.name] || '');
        return rt ? `${p.name}: ${rt}` : '';
      })
      .filter(Boolean);
    if (readingParts.length > 0) {
      optionalEntries.push(['readingTimes', sanitizeString(readingParts.join('; '), 160)]);
    }
  }

  if (evalOverrideLabels.length > 0) {
    optionalEntries.push([
      'indicatorEvaluations',
      sanitizeString(evalOverrideLabels.join('; '), 160),
    ]);
  }

  if (syncConfig.parameters.length > 0) {
    optionalEntries.push([
      'indicators',
      sanitizeString(syncConfig.parameters.map((p) => p.name).join(', '), 120),
    ]);
  }

  for (const [k, v] of optionalEntries) {
    if (Object.keys(mergedMetrics).length >= 20 && !(k in mergedMetrics)) {
      break;
    }
    mergedMetrics[k] = v;
  }

  return {
    ...baseEval,
    status,
    severity,
    summaryText: sanitizeString(summaryText, 300),
    thresholdText: sanitizeString(thresholdText, 200),
    violationDetails: sanitizeString(violationParts.filter(Boolean).join('; '), 500),
    recommendedActions,
    computedMetrics: mergedMetrics,
  };
}
