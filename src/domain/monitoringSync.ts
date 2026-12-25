import {
  AirMethod,
  AirZoneType,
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
  SamplingLocationConfig,
  SamplingLocationKind,
  SurfaceZoneType,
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
  normalizePointsPerLocation,
  normalizeSurfaceSamplingMethodLabel,
  parseSurfaceLocationEntry,
} from './catalogData';
import {
  airPresetToCustomLimits,
  AllowableThresholdCatalog,
  formatAirPresetOptionLabel,
  formatAirPresetParams,
  formatAirThresholdSummary,
  formatSurfacePresetOptionLabel,
  formatSurfacePresetParams,
  formatSurfaceThresholdSummary,
  getDefaultParameterThreshold,
  resolveActiveAirAcceptancePreset,
  resolveActiveSurfaceAcceptancePreset,
  resolveSelectedAirPresets,
  resolveSelectedSurfacePresets,
  surfacePresetToCustomLimits,
} from './thresholdPresets';
import {
  getManagedDefaultCultureMedium,
  loadManagedCultureMediaCatalog,
} from './cultureMediaPresets';
import { ControlItemSectionKey } from './controlItemSave';

export function collectSyncedSurfaceSamplingOptions(
  managedOptions: readonly string[],
  areas: readonly LabAreaConfig[],
  activeSyncConfig?: SyncedControlItemConfig | null
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const pushUnique = (raw: unknown) => {
    const normalized = normalizeSurfaceSamplingMethodLabel(raw);
    if (!normalized) return;
    const key = normalized.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(normalized);
  };

  for (const opt of managedOptions) {
    pushUnique(opt);
  }

  if (activeSyncConfig) {
    pushUnique(activeSyncConfig.locationSamplingMethod);
    pushUnique(activeSyncConfig.surfaceSamplingMethod);
    if (activeSyncConfig.locationSamplingMethods) {
      for (const val of Object.values(activeSyncConfig.locationSamplingMethods)) {
        pushUnique(val);
      }
    }
    if (activeSyncConfig.bscSamplingMethods) {
      for (const val of Object.values(activeSyncConfig.bscSamplingMethods)) {
        pushUnique(val);
      }
    }
  }

  for (const area of areas) {
    const assignments = area.assignments;
    if (!assignments) continue;
    pushUnique(assignments.surfaceLocationSamplingMethod);
    pushUnique(assignments.surfaceSamplingMethod);
    if (assignments.surfaceLocationSamplingMethods) {
      for (const val of Object.values(assignments.surfaceLocationSamplingMethods)) {
        pushUnique(val);
      }
    }
    if (assignments.surfaceBscSamplingMethods) {
      for (const val of Object.values(assignments.surfaceBscSamplingMethods)) {
        pushUnique(val);
      }
    }
  }

  return result;
}

export function resolveActiveSurfaceSamplingMethod(
  syncConfig: SyncedControlItemConfig,
  selectedLocations: readonly string[],
  selectedBscs: readonly string[]
): string {
  if (selectedLocations.length > 0) {
    if (syncConfig.locationSamplingMethod) {
      return syncConfig.locationSamplingMethod;
    }
    for (const label of selectedLocations) {
      const matchedLoc = syncConfig.locations.find((loc) => loc.label === label);
      if (matchedLoc?.samplingMethod) {
        return matchedLoc.samplingMethod;
      }
    }
  }

  if (selectedBscs.length > 0 && syncConfig.bscSamplingMethods) {
    for (const code of selectedBscs) {
      const bscMethod = (syncConfig.bscSamplingMethods[code] || '').trim();
      if (bscMethod) {
        return bscMethod;
      }
    }
  }

  if (selectedLocations.length === 0 && selectedBscs.length === 0) {
    return (syncConfig.surfaceSamplingMethod || '').trim();
  }

  return (syncConfig.surfaceSamplingMethod || '').trim();
}

export function resolveActiveAirSamplingMethod(
  syncConfig: SyncedControlItemConfig,
  selectedLocations: readonly string[],
  selectedBscs: readonly string[]
): string {
  if (selectedLocations.length > 0) {
    if (syncConfig.locationSamplingMethod) {
      return syncConfig.locationSamplingMethod;
    }
    for (const label of selectedLocations) {
      const matchedLoc = syncConfig.locations.find((loc) => loc.label === label);
      if (matchedLoc?.samplingMethod) {
        return matchedLoc.samplingMethod;
      }
    }
  }

  if (selectedBscs.length > 0 && syncConfig.bscSamplingMethods) {
    for (const code of selectedBscs) {
      const bscMethod = (syncConfig.bscSamplingMethods[code] || '').trim();
      if (bscMethod) {
        return bscMethod;
      }
    }
  }

  return (syncConfig.airSamplingMethod || '').trim();
}

export function computeTotalSamplePoints(
  locationCount: number,
  pointsPerLocation?: number | null
): number {
  const safeCount = Math.max(0, Math.round(locationCount));
  const perLoc = normalizePointsPerLocation(pointsPerLocation);
  if (perLoc !== undefined) {
    return safeCount * perLoc;
  }
  return safeCount;
}

export function normalizeLocationPointCount(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  const num = Number(raw);
  if (!Number.isFinite(num)) return undefined;
  const rounded = Math.round(num);
  if (rounded < 1 || rounded > 5) return undefined;
  return rounded;
}

export function formatSamplingLocationLabel(cfg: Pick<SamplingLocationConfig, 'code' | 'note'>): string {
  const code = (cfg.code || '').trim();
  const note = (cfg.note || '').trim();
  if (!code) return note;
  return note ? `${code}: ${note}` : code;
}

function normalizePointLabels(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cleaned = raw
    .slice(0, 5)
    .map((lbl) => String(lbl ?? '').trim().slice(0, 60));
  return cleaned.some((lbl) => lbl.length > 0) ? cleaned : undefined;
}

/**
 * Hydrates unified per-location configurations (BSC vs other), seamlessly falling back
 * to legacy flat arrays and shared fields when `savedConfigs` is absent.
 */
export function hydrateSamplingLocationConfigs(params: {
  savedConfigs?: SamplingLocationConfig[];
  legacyLocations?: string[];
  legacyBscCodes?: string[];
  legacySharedMethod?: string;
  legacyLocMethods?: Record<string, string>;
  legacyBscMethods?: Record<string, string>;
  legacyPointsPerLocation?: number;
  defaultBscPresetId?: string;
  defaultOtherPresetId?: string;
  normalizeMethod?: (val: unknown) => string;
}): SamplingLocationConfig[] {
  const norm = params.normalizeMethod || ((v: unknown) => String(v ?? '').trim());
  if (Array.isArray(params.savedConfigs) && params.savedConfigs.length > 0) {
    return params.savedConfigs
      .map((cfg, idx) => {
        const kind: SamplingLocationKind = cfg.kind === 'bsc' ? 'bsc' : 'other';
        const code = (cfg.code || '').trim() || (kind === 'bsc' ? `BSC-${idx + 1}` : `VT ${idx + 1}`);
        const note = (cfg.note || '').trim();
        const samplingMethod = norm(cfg.samplingMethod);
        const pointsPerLocation = normalizeLocationPointCount(cfg.pointsPerLocation);
        const pointLabels = normalizePointLabels(cfg.pointLabels);
        const acceptancePresetId = (cfg.acceptancePresetId || '').trim();
        return {
          id: (cfg.id || `${kind}-${code}-${idx}`).trim(),
          kind,
          code,
          ...(note ? { note } : {}),
          ...(samplingMethod ? { samplingMethod } : {}),
          ...(pointsPerLocation !== undefined ? { pointsPerLocation } : {}),
          ...(pointLabels ? { pointLabels } : {}),
          ...(acceptancePresetId ? { acceptancePresetId } : {}),
        };
      });
  }

  const out: SamplingLocationConfig[] = [];
  const legacyPts = normalizeLocationPointCount(params.legacyPointsPerLocation);
  const sharedMethod = norm(params.legacySharedMethod);

  (params.legacyBscCodes || []).forEach((rawCode, idx) => {
    const code = (rawCode || '').trim();
    if (!code) return;
    const method = norm(params.legacyBscMethods?.[code]) || '';
    out.push({
      id: `bsc-${code}-${idx}`,
      kind: 'bsc',
      code,
      ...(method ? { samplingMethod: method } : {}),
      ...(legacyPts !== undefined ? { pointsPerLocation: legacyPts } : {}),
      ...(params.defaultBscPresetId ? { acceptancePresetId: params.defaultBscPresetId } : {}),
    });
  });

  (params.legacyLocations || []).forEach((rawEntry, idx) => {
    const trimmed = (rawEntry || '').trim();
    if (!trimmed) return;
    const { code, note } = parseSurfaceLocationEntry(trimmed, idx, true);
    const method =
      sharedMethod ||
      norm(params.legacyLocMethods?.[code]) ||
      norm(params.legacyLocMethods?.[trimmed]) ||
      '';
    out.push({
      id: `other-${code}-${idx}`,
      kind: 'other',
      code,
      ...(note ? { note } : {}),
      ...(method ? { samplingMethod: method } : {}),
      ...(legacyPts !== undefined ? { pointsPerLocation: legacyPts } : {}),
      ...(params.defaultOtherPresetId ? { acceptancePresetId: params.defaultOtherPresetId } : {}),
    });
  });

  return out;
}

export function computeTotalSamplePointsForSelection(
  locationLabels: readonly string[],
  bscCodes: readonly string[],
  fallbackPointsPerLocation?: number | null,
  perLocPointsMap?: Record<string, number>
): number {
  const expanded = expandSamplingPointsByLocation(
    locationLabels,
    bscCodes,
    fallbackPointsPerLocation,
    perLocPointsMap
  );
  return expanded.length;
}

/**
 * Strips an expanded sub-point suffix such as " · Đ1" so callers can match back to the base location.
 */
export function stripExpandedPointSuffix(label: string): string {
  return label.trim().replace(/\s*·\s*Đ\d+$/, '').trim();
}

/**
 * Expands configured locations and BSC codes into deduplicated measurement input points.
 * Uses per-location point counts when provided in `perLocPointsMap`, otherwise falls back to `pointsPerLocation`.
 */
export function expandSamplingPointsByLocation(
  locations: readonly string[],
  bscCodes: readonly string[],
  pointsPerLocation?: number | null,
  perLocPointsMap?: Record<string, number>
): string[] {
  const fallbackPerLoc = normalizePointsPerLocation(pointsPerLocation);
  const lookupPoints = (label: string): number | undefined => {
    if (perLocPointsMap) {
      if (perLocPointsMap[label] !== undefined) {
        return normalizeLocationPointCount(perLocPointsMap[label]);
      }
      const colonIdx = label.indexOf(':');
      if (colonIdx > 0) {
        const shortCode = label.slice(0, colonIdx).trim();
        if (perLocPointsMap[shortCode] !== undefined) {
          return normalizeLocationPointCount(perLocPointsMap[shortCode]);
        }
      }
    }
    return fallbackPerLoc;
  };

  const expanded: string[] = [];
  const seenExpanded = new Set<string>();
  const pushUnique = (val: string) => {
    const key = val.toLowerCase();
    if (seenExpanded.has(key)) return;
    seenExpanded.add(key);
    expanded.push(val);
  };

  const pushGroup = (items: readonly string[], isBsc: boolean) => {
    const seen = new Set<string>();
    for (const raw of items) {
      const clean = raw.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      // If a caller supplied per-location counts explicitly, honor them for BSCs too;
      // otherwise preserve legacy behavior where only regular locations expand by fallback `pointsPerLocation`.
      const hasExplicitBscCount =
        isBsc &&
        perLocPointsMap !== undefined &&
        (perLocPointsMap[clean] !== undefined ||
          (clean.indexOf(':') > 0 &&
            perLocPointsMap[clean.slice(0, clean.indexOf(':')).trim()] !== undefined));
      const perLoc = isBsc && !hasExplicitBscCount ? undefined : lookupPoints(clean);
      if (perLoc !== undefined && perLoc >= 2) {
        for (let i = 1; i <= perLoc; i++) {
          pushUnique(`${clean} · Đ${i}`);
        }
      } else {
        pushUnique(clean);
      }
    }
  };

  pushGroup(locations, false);
  pushGroup(bscCodes, true);

  return expanded;
}

export type SyncedMicroParamKind = 'tpc' | 'mold' | 'qualitative';

export interface SyncedMicroParameter {
  name: string;
  kind: SyncedMicroParamKind;
  cultureMedium: string;
  thresholdLabel: string;
  isCustom?: boolean;
}

export interface LocationAcceptanceInfo {
  presetId: string;
  areaLabel: string;
  baseZone: SurfaceZoneType | AirZoneType;
  surfaceLimits?: CustomSurfaceLimits;
  airLimits?: CustomAirLimits;
  summary: string;
}

export interface SyncedLocationOption {
  raw: string;
  code: string;
  note: string;
  label: string;
  kind?: SamplingLocationKind;
  samplingMethod?: string;
  pointsPerLocation?: number;
  acceptancePresetId?: string;
  acceptanceLabel?: string;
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
  pointsPerLocation?: number;
  locationSamplingMethods?: Record<string, string>;
  bscSamplingMethods?: Record<string, string>;
  locationConfigs?: SamplingLocationConfig[];
  locationPointCounts?: Record<string, number>;
  locationAcceptanceMap?: Record<string, LocationAcceptanceInfo>;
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
  acceptancePresetOptions?: AcceptancePresetOption[];
  activeAcceptancePresetId?: string;
  activeAcceptancePresetLabel?: string;
  activeAcceptancePresetAreaLabel?: string;
  activeSurfaceZone?: SurfaceZoneType;
  activeAirZone?: AirZoneType;
}

export interface ResolvedPointCriteria {
  baseLabel: string;
  kind: SamplingLocationKind;
  samplingMethod: string;
  pointsPerLocation: number;
  acceptancePresetId?: string;
  acceptanceLabel?: string;
  unitLabel: string;
  tpcLimit: number;
  moldLimit: number;
  strictLess: boolean;
  tpcThresholdLabel: string;
  moldThresholdLabel: string;
}

export function resolvePointCriteria(
  pointLabel: string,
  syncConfig: SyncedControlItemConfig,
  airMethod: AirMethod = 'settle_plate'
): ResolvedPointCriteria {
  const isAir = syncConfig.section === 'air_micro';
  const baseLabel = stripExpandedPointSuffix(pointLabel);
  const shortCode = baseLabel.includes(':') ? baseLabel.slice(0, baseLabel.indexOf(':')).trim() : baseLabel;

  const matchedCfg = syncConfig.locationConfigs?.find(
    (c) =>
      formatSamplingLocationLabel(c) === baseLabel ||
      c.code.trim() === baseLabel ||
      c.code.trim() === shortCode
  );
  const kind: SamplingLocationKind =
    matchedCfg?.kind || (syncConfig.bscCodes.includes(baseLabel) ? 'bsc' : 'other');

  const acceptance =
    syncConfig.locationAcceptanceMap?.[baseLabel] ||
    syncConfig.locationAcceptanceMap?.[shortCode];

  const samplingMethod =
    matchedCfg?.samplingMethod ||
    syncConfig.bscSamplingMethods?.[baseLabel] ||
    syncConfig.bscSamplingMethods?.[shortCode] ||
    syncConfig.locationSamplingMethods?.[baseLabel] ||
    syncConfig.locationSamplingMethods?.[shortCode] ||
    syncConfig.locationSamplingMethod ||
    '';

  const pointsPerLocation =
    matchedCfg?.pointsPerLocation ||
    syncConfig.locationPointCounts?.[baseLabel] ||
    syncConfig.locationPointCounts?.[shortCode] ||
    syncConfig.pointsPerLocation ||
    1;

  if (isAir) {
    const limits = acceptance?.airLimits || syncConfig.airLimits;
    const zone = (acceptance?.baseZone as AirZoneType | undefined) || syncConfig.activeAirZone || 'processing';
    const unitLabel =
      airMethod === 'air_sampler'
        ? 'CFU/m³'
        : zone === 'bsc'
          ? 'CFU/30p'
          : 'CFU/15p';
    const strictLess = Boolean(limits.strictLess);
    const op = strictLess ? '<' : '≤';
    const tpcLimit = airMethod === 'air_sampler' ? limits.samplerMaxTpc : limits.settleMaxTpc;
    const moldLimit = limits.maxMold;
    return {
      baseLabel,
      kind,
      samplingMethod,
      pointsPerLocation,
      acceptancePresetId: acceptance?.presetId,
      acceptanceLabel: acceptance?.areaLabel || syncConfig.activeAcceptancePresetAreaLabel,
      unitLabel,
      tpcLimit,
      moldLimit,
      strictLess,
      tpcThresholdLabel: `${op} ${tpcLimit} ${unitLabel}`,
      moldThresholdLabel: `${op} ${moldLimit} ${unitLabel}`,
    };
  }

  const limits = acceptance?.surfaceLimits || syncConfig.surfaceLimits;
  const strictLess = Boolean(limits.strictLess);
  const op = strictLess ? '<' : '≤';
  const unitLabel = 'CFU/cm²';
  return {
    baseLabel,
    kind,
    samplingMethod,
    pointsPerLocation,
    acceptancePresetId: acceptance?.presetId,
    acceptanceLabel: acceptance?.areaLabel || syncConfig.activeAcceptancePresetAreaLabel,
    unitLabel,
    tpcLimit: limits.maxTpcCfu,
    moldLimit: limits.maxMoldCfu,
    strictLess,
    tpcThresholdLabel: `${op} ${limits.maxTpcCfu} ${unitLabel}`,
    moldThresholdLabel: `${op} ${limits.maxMoldCfu} ${unitLabel}`,
  };
}

export interface GroupedLocationThreshold {
  thresholdLabel: string;
  locations: string[];
  acceptanceLabels: string[];
}

/**
 * Groups resolved per-point criteria by unique threshold string so the Results
 * table can display exact location-to-threshold mappings without repeating Đ1/Đ2/Đ3.
 */
export function groupLocationThresholds(
  pointCrits: ResolvedPointCriteria[],
  metric: 'tpc' | 'mold'
): GroupedLocationThreshold[] {
  const byThreshold = new Map<
    string,
    { thresholdLabel: string; locations: string[]; locSet: Set<string>; acceptanceLabels: string[]; accSet: Set<string> }
  >();
  for (const crit of pointCrits) {
    const thresholdLabel = metric === 'tpc' ? crit.tpcThresholdLabel : crit.moldThresholdLabel;
    const shortCode = formatShortLocationLabel(stripExpandedPointSuffix(crit.baseLabel));
    let bucket = byThreshold.get(thresholdLabel);
    if (!bucket) {
      bucket = {
        thresholdLabel,
        locations: [],
        locSet: new Set(),
        acceptanceLabels: [],
        accSet: new Set(),
      };
      byThreshold.set(thresholdLabel, bucket);
    }
    if (shortCode && !bucket.locSet.has(shortCode)) {
      bucket.locSet.add(shortCode);
      bucket.locations.push(shortCode);
    }
    if (crit.acceptanceLabel && !bucket.accSet.has(crit.acceptanceLabel)) {
      bucket.accSet.add(crit.acceptanceLabel);
      bucket.acceptanceLabels.push(crit.acceptanceLabel);
    }
  }
  return Array.from(byThreshold.values()).map(({ thresholdLabel, locations, acceptanceLabels }) => ({
    thresholdLabel,
    locations,
    acceptanceLabels,
  }));
}

export interface SplitSamplingPoints {
  bscPoints: string[];
  controlAreaPoints: string[];
}

/**
 * Splits expanded sampling points into two groups linked from configuration:
 * Biosafety Cabinets (kind === 'bsc') and Control Area locations (kind !== 'bsc').
 */
export function splitSamplingPointsByKind(
  samplingPoints: readonly string[],
  syncConfig: SyncedControlItemConfig,
  airMethod: AirMethod = 'settle_plate'
): SplitSamplingPoints {
  const bscPoints: string[] = [];
  const controlAreaPoints: string[] = [];
  for (const pt of samplingPoints) {
    const crit = resolvePointCriteria(pt, syncConfig, airMethod);
    if (crit.kind === 'bsc') {
      bscPoints.push(pt);
    } else {
      controlAreaPoints.push(pt);
    }
  }
  return { bscPoints, controlAreaPoints };
}

/**
 * Resolves unique configured sampling method label(s) for a specific location group
 * without leaking control-area shared methods onto Biosafety Cabinets.
 */
export function resolveGroupSamplingMethod(
  points: readonly string[],
  kind: SamplingLocationKind,
  syncConfig: SyncedControlItemConfig
): string {
  const methods: string[] = [];
  const seen = new Set<string>();
  const pushUnique = (raw?: string) => {
    const clean = (raw || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    methods.push(clean);
  };

  for (const pt of points) {
    const baseLabel = stripExpandedPointSuffix(pt);
    const shortCode = baseLabel.includes(':')
      ? baseLabel.slice(0, baseLabel.indexOf(':')).trim()
      : baseLabel;
    const matchedCfg = syncConfig.locationConfigs?.find(
      (c) =>
        formatSamplingLocationLabel(c) === baseLabel ||
        c.code.trim() === baseLabel ||
        c.code.trim() === shortCode
    );
    if (kind === 'bsc') {
      pushUnique(
        matchedCfg?.samplingMethod ||
          syncConfig.bscSamplingMethods?.[baseLabel] ||
          syncConfig.bscSamplingMethods?.[shortCode]
      );
    } else {
      pushUnique(
        matchedCfg?.samplingMethod ||
          syncConfig.locationSamplingMethods?.[baseLabel] ||
          syncConfig.locationSamplingMethods?.[shortCode]
      );
    }
  }

  if (methods.length === 0 && kind !== 'bsc') {
    pushUnique(syncConfig.locationSamplingMethod);
  }
  return methods.join(' · ');
}

export interface AcceptancePresetOption {
  id: string;
  areaLabel: string;
  baseZone: SurfaceZoneType | AirZoneType;
  summary: string;
  optionLabel: string;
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
    thresholdPresets?: AllowableThresholdCatalog;
    referenceAcceptancePresetId?: string;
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

  const selectedSurfacePresets =
    section === 'surface_micro' && options?.thresholdPresets
      ? resolveSelectedSurfacePresets(
          assignments.surfaceAcceptanceCriteria,
          options.thresholdPresets.surface,
          assignments.surfaceParameters,
          assignments.surfaceCustomParameter
        )
      : [];
  const activeSurfacePreset =
    section === 'surface_micro' && options?.thresholdPresets
      ? resolveActiveSurfaceAcceptancePreset(
          area,
          options.thresholdPresets.surface,
          options.referenceAcceptancePresetId
        )
      : null;

  const selectedAirPresets =
    section === 'air_micro' && options?.thresholdPresets
      ? resolveSelectedAirPresets(
          assignments.airAcceptanceCriteria,
          options.thresholdPresets.air,
          assignments.airParameters,
          assignments.airCustomParameter
        )
      : [];
  const activeAirPreset =
    section === 'air_micro' && options?.thresholdPresets
      ? resolveActiveAirAcceptancePreset(
          area,
          options.thresholdPresets.air,
          options.referenceAcceptancePresetId
        )
      : null;

  const activeSurfaceZone: SurfaceZoneType =
    activeSurfacePreset?.baseZone || area?.surfaceZone || 'processing';
  const activeAirZone: AirZoneType =
    activeAirPreset?.baseZone || area?.airZone || 'processing';

  const surfaceLimits: CustomSurfaceLimits = activeSurfacePreset
    ? surfacePresetToCustomLimits(activeSurfacePreset) ||
      getDefaultSurfaceLimits(activeSurfacePreset.baseZone)
    : area?.customSurface || getDefaultSurfaceLimits(area?.surfaceZone || 'processing');
  const airLimits: CustomAirLimits = activeAirPreset
    ? airPresetToCustomLimits(activeAirPreset) ||
      getDefaultAirLimits(activeAirPreset.baseZone)
    : area?.customAir || getDefaultAirLimits(area?.airZone || 'processing');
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
  let pointsPerLocation: number | undefined;
  let locationSamplingMethods: Record<string, string> | undefined;
  let bscSamplingMethods: Record<string, string> | undefined;
  let locationConfigs: SamplingLocationConfig[] | undefined;
  let locationPointCounts: Record<string, number> | undefined;
  let locationAcceptanceMap: Record<string, LocationAcceptanceInfo> | undefined;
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
    const savedSurfaceConfigs =
      Array.isArray(assignments.surfaceLocationConfigs) &&
      assignments.surfaceLocationConfigs.length > 0
        ? assignments.surfaceLocationConfigs
        : undefined;
    const legacyFallback = !hasPerItemSurfaceMethods ? normalizedLegacySurfaceMethod : '';
    const sharedLocFallback = normalizedSurfaceSharedLocMethod || legacyFallback;
    if (sharedLocFallback) {
      locationSamplingMethod = sharedLocFallback;
    }
    pointsPerLocation = normalizePointsPerLocation(assignments.surfacePointsPerLocation);

    const surfacePresetsList = options?.thresholdPresets?.surface || [];
    const hydratedConfigs = hydrateSamplingLocationConfigs({
      savedConfigs: savedSurfaceConfigs,
      legacyLocations: assignments.surfaceLocations,
      legacyBscCodes: assignments.surfaceBscCodes,
      legacySharedMethod: sharedLocFallback,
      legacyLocMethods: normalizedSurfaceSharedLocMethod ? undefined : surfaceLocMethodsMap,
      legacyBscMethods: surfaceBscMethodsMap,
      legacyPointsPerLocation: assignments.surfacePointsPerLocation,
      defaultBscPresetId: surfacePresetsList.find((p) => p.baseZone === 'bsc')?.id,
      defaultOtherPresetId: activeSurfacePreset?.id,
      normalizeMethod: normalizeSurfaceSamplingMethodLabel,
    });
    if (savedSurfaceConfigs) {
      locationConfigs = hydratedConfigs;
    }

    const ptMap: Record<string, number> = {};
    const accMap: Record<string, LocationAcceptanceInfo> = {};
    const resolvedLocMethods: Record<string, string> = {};
    const resolvedBscMethods: Record<string, string> = {};

    const buildSurfaceAcceptanceInfo = (presetId?: string): LocationAcceptanceInfo | undefined => {
      if (!presetId) return undefined;
      const preset = surfacePresetsList.find((p) => p.id === presetId);
      if (!preset) return undefined;
      const lim =
        surfacePresetToCustomLimits(preset) || getDefaultSurfaceLimits(preset.baseZone);
      return {
        presetId: preset.id,
        areaLabel: preset.areaLabel,
        baseZone: preset.baseZone,
        surfaceLimits: lim,
        summary: formatSurfaceLimitsShort(lim),
      };
    };

    if (savedSurfaceConfigs) {
      locations = [];
      bscCodes = [];
      hydratedConfigs.forEach((cfg) => {
        const label = formatSamplingLocationLabel(cfg);
        const acc = buildSurfaceAcceptanceInfo(cfg.acceptancePresetId);
        if (cfg.pointsPerLocation !== undefined) {
          ptMap[label] = cfg.pointsPerLocation;
          ptMap[cfg.code] = cfg.pointsPerLocation;
        }
        if (acc) {
          accMap[label] = acc;
          accMap[cfg.code] = acc;
        }
        if (cfg.kind === 'bsc') {
          bscCodes.push(label);
          if (cfg.samplingMethod) {
            resolvedBscMethods[label] = cfg.samplingMethod;
            resolvedBscMethods[cfg.code] = cfg.samplingMethod;
          }
        } else {
          locations.push({
            raw: label,
            code: cfg.code,
            note: cfg.note || '',
            label,
            kind: 'other',
            ...(cfg.samplingMethod ? { samplingMethod: cfg.samplingMethod } : {}),
            ...(cfg.pointsPerLocation !== undefined
              ? { pointsPerLocation: cfg.pointsPerLocation }
              : {}),
            ...(cfg.acceptancePresetId ? { acceptancePresetId: cfg.acceptancePresetId } : {}),
            ...(acc ? { acceptanceLabel: acc.areaLabel } : {}),
          });
          if (cfg.samplingMethod) {
            resolvedLocMethods[cfg.code] = cfg.samplingMethod;
            resolvedLocMethods[label] = cfg.samplingMethod;
          }
        }
      });
    } else {
      locations = parseLocations(
        assignments.surfaceLocations,
        normalizedSurfaceSharedLocMethod ? undefined : surfaceLocMethodsMap,
        sharedLocFallback
      );
      bscCodes = (assignments.surfaceBscCodes || []).map((c) => c.trim()).filter(Boolean);
      locations.forEach((loc) => {
        if (loc.samplingMethod) resolvedLocMethods[loc.code] = loc.samplingMethod;
      });
      bscCodes.forEach((code) => {
        const m = (surfaceBscMethodsMap[code] || legacyFallback || '').trim();
        if (m) resolvedBscMethods[code] = m;
      });
    }

    if (Object.keys(ptMap).length > 0) locationPointCounts = ptMap;
    if (Object.keys(accMap).length > 0) locationAcceptanceMap = accMap;
    if (Object.keys(resolvedLocMethods).length > 0) {
      locationSamplingMethods = resolvedLocMethods;
    }
    if (Object.keys(resolvedBscMethods).length > 0) {
      bscSamplingMethods = resolvedBscMethods;
    }

    const effectiveSurfaceThresholds: Record<string, string> = {
      ...(activeSurfacePreset?.parameterLimits || {}),
      ...(assignments.surfaceParameterThresholds || {}),
    };
    const built = buildMicroParameters(
      'surface_micro',
      assignments.surfaceParameters,
      assignments.surfaceCustomParameter,
      assignments.surfaceCultureMedia,
      effectiveSurfaceThresholds,
      surfaceLimits,
      airLimits
    );
    parameters = built.parameters;
    hasExplicitParameters = built.hasExplicit;
    thresholdSummary = hasExplicitParameters
      ? formatSurfaceThresholdSummary(
          surfaceLimits,
          assignments.surfaceParameters || [],
          effectiveSurfaceThresholds,
          assignments.surfaceCustomParameter || ''
        )
      : formatSurfaceLimitsShort(surfaceLimits);
  } else if (section === 'air_micro') {
    frequency = (assignments.airFrequency || linkedStandardFrequency || '').trim();
    performerName = (assignments.airPerformerName || assignments.performerName || '').trim();
    approverName = (assignments.airApproverName || assignments.approverName || '').trim();
    exceedanceAction = (assignments.airExceedanceAction || '').trim();
    const savedAirConfigs =
      Array.isArray(assignments.airLocationConfigs) && assignments.airLocationConfigs.length > 0
        ? assignments.airLocationConfigs
        : undefined;
    const legacyFallback = !hasPerItemAirMethods ? normalizedLegacyAirMethod : '';
    const sharedLocFallback = normalizedAirSharedLocMethod || legacyFallback;
    if (sharedLocFallback) {
      locationSamplingMethod = sharedLocFallback;
    }
    pointsPerLocation = normalizePointsPerLocation(assignments.airPointsPerLocation);

    const airPresetsList = options?.thresholdPresets?.air || [];
    const hydratedConfigs = hydrateSamplingLocationConfigs({
      savedConfigs: savedAirConfigs,
      legacyLocations: assignments.airLocations,
      legacyBscCodes: assignments.airBscCodes,
      legacySharedMethod: sharedLocFallback,
      legacyLocMethods: normalizedAirSharedLocMethod ? undefined : airLocMethodsMap,
      legacyBscMethods: airBscMethodsMap,
      legacyPointsPerLocation: assignments.airPointsPerLocation,
      defaultBscPresetId: airPresetsList.find((p) => p.baseZone === 'bsc')?.id,
      defaultOtherPresetId: activeAirPreset?.id,
      normalizeMethod: normalizeAirSamplingMethodLabel,
    });
    if (savedAirConfigs) {
      locationConfigs = hydratedConfigs;
    }

    const ptMap: Record<string, number> = {};
    const accMap: Record<string, LocationAcceptanceInfo> = {};
    const resolvedLocMethods: Record<string, string> = {};
    const resolvedBscMethods: Record<string, string> = {};

    const buildAirAcceptanceInfo = (presetId?: string): LocationAcceptanceInfo | undefined => {
      if (!presetId) return undefined;
      const preset = airPresetsList.find((p) => p.id === presetId);
      if (!preset) return undefined;
      const lim = airPresetToCustomLimits(preset) || getDefaultAirLimits(preset.baseZone);
      return {
        presetId: preset.id,
        areaLabel: preset.areaLabel,
        baseZone: preset.baseZone,
        airLimits: lim,
        summary: formatAirLimitsShort(lim),
      };
    };

    if (savedAirConfigs) {
      locations = [];
      bscCodes = [];
      hydratedConfigs.forEach((cfg) => {
        const label = formatSamplingLocationLabel(cfg);
        const acc = buildAirAcceptanceInfo(cfg.acceptancePresetId);
        if (cfg.pointsPerLocation !== undefined) {
          ptMap[label] = cfg.pointsPerLocation;
          ptMap[cfg.code] = cfg.pointsPerLocation;
        }
        if (acc) {
          accMap[label] = acc;
          accMap[cfg.code] = acc;
        }
        if (cfg.kind === 'bsc') {
          bscCodes.push(label);
          if (cfg.samplingMethod) {
            resolvedBscMethods[label] = cfg.samplingMethod;
            resolvedBscMethods[cfg.code] = cfg.samplingMethod;
          }
        } else {
          locations.push({
            raw: label,
            code: cfg.code,
            note: cfg.note || '',
            label,
            kind: 'other',
            ...(cfg.samplingMethod ? { samplingMethod: cfg.samplingMethod } : {}),
            ...(cfg.pointsPerLocation !== undefined
              ? { pointsPerLocation: cfg.pointsPerLocation }
              : {}),
            ...(cfg.acceptancePresetId ? { acceptancePresetId: cfg.acceptancePresetId } : {}),
            ...(acc ? { acceptanceLabel: acc.areaLabel } : {}),
          });
          if (cfg.samplingMethod) {
            resolvedLocMethods[cfg.code] = cfg.samplingMethod;
            resolvedLocMethods[label] = cfg.samplingMethod;
          }
        }
      });
    } else {
      locations = parseLocations(
        assignments.airLocations,
        normalizedAirSharedLocMethod ? undefined : airLocMethodsMap,
        sharedLocFallback
      );
      bscCodes = (assignments.airBscCodes || []).map((c) => c.trim()).filter(Boolean);
      locations.forEach((loc) => {
        if (loc.samplingMethod) resolvedLocMethods[loc.code] = loc.samplingMethod;
      });
      bscCodes.forEach((code) => {
        const m = (airBscMethodsMap[code] || legacyFallback || '').trim();
        if (m) resolvedBscMethods[code] = m;
      });
    }

    if (Object.keys(ptMap).length > 0) locationPointCounts = ptMap;
    if (Object.keys(accMap).length > 0) locationAcceptanceMap = accMap;
    if (Object.keys(resolvedLocMethods).length > 0) {
      locationSamplingMethods = resolvedLocMethods;
    }
    if (Object.keys(resolvedBscMethods).length > 0) {
      bscSamplingMethods = resolvedBscMethods;
    }

    const effectiveAirThresholds: Record<string, string> = {
      ...(activeAirPreset?.parameterLimits || {}),
      ...(assignments.airParameterThresholds || {}),
    };
    const built = buildMicroParameters(
      'air_micro',
      assignments.airParameters,
      assignments.airCustomParameter,
      assignments.airCultureMedia,
      effectiveAirThresholds,
      surfaceLimits,
      airLimits,
      options?.airMethod || 'settle_plate',
      activeAirZone === 'bsc'
    );
    parameters = built.parameters;
    hasExplicitParameters = built.hasExplicit;
    thresholdSummary = hasExplicitParameters
      ? formatAirThresholdSummary(
          airLimits,
          assignments.airParameters || [],
          effectiveAirThresholds,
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

  const acceptancePresetOptions: AcceptancePresetOption[] =
    section === 'surface_micro'
      ? selectedSurfacePresets.map((preset) => ({
          id: preset.id,
          areaLabel: preset.areaLabel,
          baseZone: preset.baseZone,
          summary: formatSurfacePresetParams(
            preset,
            assignments.surfaceParameters,
            assignments.surfaceCustomParameter
          ),
          optionLabel: formatSurfacePresetOptionLabel(
            preset,
            assignments.surfaceParameters,
            assignments.surfaceCustomParameter
          ),
        }))
      : section === 'air_micro'
        ? selectedAirPresets.map((preset) => ({
            id: preset.id,
            areaLabel: preset.areaLabel,
            baseZone: preset.baseZone,
            summary: formatAirPresetParams(
              preset,
              assignments.airParameters,
              assignments.airCustomParameter
            ),
            optionLabel: formatAirPresetOptionLabel(
              preset,
              assignments.airParameters,
              assignments.airCustomParameter
            ),
          }))
        : [];

  const activePresetOption =
    section === 'surface_micro' && activeSurfacePreset
      ? acceptancePresetOptions.find((o) => o.id === activeSurfacePreset.id)
      : section === 'air_micro' && activeAirPreset
        ? acceptancePresetOptions.find((o) => o.id === activeAirPreset.id)
        : undefined;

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
    ...(pointsPerLocation !== undefined ? { pointsPerLocation } : {}),
    ...(locationSamplingMethods ? { locationSamplingMethods } : {}),
    ...(bscSamplingMethods ? { bscSamplingMethods } : {}),
    ...(locationConfigs ? { locationConfigs } : {}),
    ...(locationPointCounts ? { locationPointCounts } : {}),
    ...(locationAcceptanceMap ? { locationAcceptanceMap } : {}),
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
    ...(acceptancePresetOptions.length > 0 ? { acceptancePresetOptions } : {}),
    ...(activePresetOption
      ? {
          activeAcceptancePresetId: activePresetOption.id,
          activeAcceptancePresetLabel: activePresetOption.optionLabel,
          activeAcceptancePresetAreaLabel: activePresetOption.areaLabel,
        }
      : {}),
    ...(section === 'surface_micro' ? { activeSurfaceZone } : {}),
    ...(section === 'air_micro' ? { activeAirZone } : {}),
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
  const pointMatch = trimmed.match(/^(.*?)\s*·\s*(Đ\d+)$/);
  if (pointMatch) {
    const base = pointMatch[1].trim();
    const pointSuffix = pointMatch[2];
    const colonIdx = base.indexOf(':');
    const shortBase = colonIdx > 0 ? base.slice(0, colonIdx).trim() : base;
    return `${shortBase} · ${pointSuffix}`;
  }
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
    const hasPerLocAcceptance = Boolean(
      syncConfig.locationAcceptanceMap &&
        Object.keys(syncConfig.locationAcceptanceMap).length > 0 &&
        (tpcLocEntries.length > 0 || moldLocEntries.length > 0)
    );

    const failedTpcLocs = tpcLocEntries.filter((e) => {
      const crit = resolvePointCriteria(e.location, syncConfig, extras.airMethod);
      return crit.strictLess ? e.value >= crit.tpcLimit : e.value > crit.tpcLimit;
    });
    const failedMoldLocs = moldLocEntries.filter((e) => {
      const crit = resolvePointCriteria(e.location, syncConfig, extras.airMethod);
      return crit.strictLess ? e.value >= crit.moldLimit : e.value > crit.moldLimit;
    });

    if (hasPerLocAcceptance) {
      const blankNum = Number(baseEval.computedMetrics.blankCfu ?? 0);
      const blankFailed = Number.isFinite(blankNum) && blankNum > 0;
      const qualFailed = detectedNames.length > 0;
      const rebuiltViolations: string[] = [];
      if (blankFailed) {
        rebuiltViolations.push(`Mẫu trắng Blank = ${blankNum} CFU (yêu cầu = 0)`);
      }
      if (qualFailed) {
        for (const name of detectedNames) {
          const hitLocs = detectedLocsByParam[name];
          rebuiltViolations.push(
            hitLocs && hitLocs.length > 0
              ? `Phát hiện ${name} tại: ${hitLocs.map(formatShortLocationLabel).join(', ')}`
              : `Phát hiện chỉ tiêu không cho phép: ${name}`
          );
        }
      }
      if (failedTpcLocs.length > 0) {
        rebuiltViolations.push(
          `TPC vượt ngưỡng tại: ${failedTpcLocs
            .map((e) => {
              const crit = resolvePointCriteria(e.location, syncConfig, extras.airMethod);
              return `${formatShortLocationLabel(e.location)} (${e.value} / ${crit.tpcThresholdLabel})`;
            })
            .join(', ')}`
        );
      }
      if (failedMoldLocs.length > 0) {
        rebuiltViolations.push(
          `Nấm men-mốc vượt ngưỡng tại: ${failedMoldLocs
            .map((e) => {
              const crit = resolvePointCriteria(e.location, syncConfig, extras.airMethod);
              return `${formatShortLocationLabel(e.location)} (${e.value} / ${crit.moldThresholdLabel})`;
            })
            .join(', ')}`
        );
      }
      violationParts.length = 0;
      violationParts.push(...rebuiltViolations);
      status = rebuiltViolations.length > 0 ? 'fail' : 'pass';
      if (qualFailed || blankFailed) severity = 'critical';
    } else {
      if (failedTpcLocs.length > 0) {
        status = 'fail';
        const locDetail = `TPC vượt ngưỡng tại: ${failedTpcLocs
          .map((e) => `${formatShortLocationLabel(e.location)} (${e.value})`)
          .join(', ')}`;
        if (!violationParts.some((v) => v.includes(locDetail))) {
          violationParts.push(locDetail);
        }
      }

      if (failedMoldLocs.length > 0) {
        status = 'fail';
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
        if (typeof baseEval.computedMetrics.blankCfu === 'number') {
          summaryParts.push(`Trắng: ${baseEval.computedMetrics.blankCfu}`);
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
      if (hasPerLocAcceptance) {
        const distinctLocLimits = Array.from(
          new Set(
            (tpcLocEntries.length > 0 ? tpcLocEntries : moldLocEntries).map((e) => {
              const c = resolvePointCriteria(e.location, syncConfig, extras.airMethod);
              const kindLabel = c.kind === 'bsc' ? 'ATSH' : 'VT khác';
              const lim = tpcLocEntries.length > 0 ? c.tpcThresholdLabel : c.moldThresholdLabel;
              return c.acceptanceLabel ? `${c.acceptanceLabel}: ${lim}` : `${kindLabel}: ${lim}`;
            })
          )
        );
        if (distinctLocLimits.length > 1) {
          const includeBlankPrefix =
            (syncConfig.section === 'air_micro' && extras.airMethod !== 'dna_check') ||
            (syncConfig.section === 'surface_micro' &&
              typeof baseEval.computedMetrics.blankCfu === 'number');
          thresholdText = `${includeBlankPrefix ? 'Mẫu trắng: 0 · ' : ''}Theo vị trí (${distinctLocLimits.join('; ')})`;
        } else if (distinctLocLimits.length === 1) {
          const includeBlankPrefix =
            (syncConfig.section === 'air_micro' && extras.airMethod !== 'dna_check') ||
            (syncConfig.section === 'surface_micro' &&
              typeof baseEval.computedMetrics.blankCfu === 'number');
          thresholdText = `${includeBlankPrefix ? 'Mẫu trắng: 0 · ' : ''}${distinctLocLimits[0]}`;
        } else if (syncConfig.hasExplicitParameters && syncConfig.thresholdSummary) {
          const includeBlankPrefix =
            (syncConfig.section === 'air_micro' && extras.airMethod !== 'dna_check') ||
            (syncConfig.section === 'surface_micro' &&
              typeof baseEval.computedMetrics.blankCfu === 'number');
          const baseThreshold = includeBlankPrefix
            ? `Mẫu trắng: 0 · ${syncConfig.thresholdSummary}`
            : syncConfig.thresholdSummary;
          thresholdText =
            syncConfig.activeAcceptancePresetAreaLabel &&
            !baseThreshold.includes(syncConfig.activeAcceptancePresetAreaLabel)
              ? `${syncConfig.activeAcceptancePresetAreaLabel} · ${baseThreshold}`
              : baseThreshold;
        }
      } else if (syncConfig.hasExplicitParameters && syncConfig.thresholdSummary) {
        const includeBlankPrefix =
          (syncConfig.section === 'air_micro' && extras.airMethod !== 'dna_check') ||
          (syncConfig.section === 'surface_micro' &&
            typeof baseEval.computedMetrics.blankCfu === 'number');
        const baseThreshold = includeBlankPrefix
          ? `Mẫu trắng: 0 · ${syncConfig.thresholdSummary}`
          : syncConfig.thresholdSummary;
        thresholdText =
          syncConfig.activeAcceptancePresetAreaLabel &&
          !baseThreshold.includes(syncConfig.activeAcceptancePresetAreaLabel)
            ? `${syncConfig.activeAcceptancePresetAreaLabel} · ${baseThreshold}`
            : baseThreshold;
      } else if (
        syncConfig.activeAcceptancePresetAreaLabel &&
        syncConfig.thresholdSummary &&
        !thresholdText.includes(syncConfig.activeAcceptancePresetAreaLabel)
      ) {
        thresholdText = `${syncConfig.activeAcceptancePresetAreaLabel} (${syncConfig.thresholdSummary})`;
      }
    } else if (
      syncConfig.activeAcceptancePresetAreaLabel &&
      syncConfig.thresholdSummary &&
      !thresholdText.includes(syncConfig.activeAcceptancePresetAreaLabel)
    ) {
      thresholdText = `${syncConfig.activeAcceptancePresetAreaLabel} (${syncConfig.thresholdSummary})`;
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

export interface UvPointEntry {
  a1: string;
  a2: string;
  b1: string;
  b2: string;
  hours: string;
}

export interface UvPointEvaluation {
  label: string;
  shortLabel: string;
  kind: SamplingLocationKind;
  status: 'empty' | 'pass' | 'fail';
  meanA: number;
  meanB: number;
  reductionPct: number;
  hours: number;
  a1: number;
  a2: number;
  b1: number;
  b2: number;
  inoculumWarning: boolean;
  violations: string[];
}

export interface UvBatchEvaluation {
  status: 'pass' | 'fail';
  evaluatedCount: number;
  passCount: number;
  failCount: number;
  emptyCount: number;
  summaryText: string;
  violationDetails: string;
  minReductionPct: number;
  primaryItem: UvPointEvaluation;
  items: UvPointEvaluation[];
}

/**
 * Evaluates a single configured UV inspection area or Biosafety Cabinet row.
 */
export function evaluateUvPointEntry(
  label: string,
  kind: SamplingLocationKind,
  entry: UvPointEntry | undefined,
  limits: CustomUvLimits
): UvPointEvaluation {
  const shortLabel = formatShortLocationLabel(label) || label.trim();
  const minReductionPct = limits.minReductionPct ?? 80;
  const maxLampHours =
    limits.maxLampHours !== undefined && limits.maxLampHours !== null ? limits.maxLampHours : null;

  const baseEmpty: UvPointEvaluation = {
    label,
    shortLabel,
    kind,
    status: 'empty',
    meanA: 0,
    meanB: 0,
    reductionPct: 0,
    hours: 0,
    a1: 0,
    a2: 0,
    b1: 0,
    b2: 0,
    inoculumWarning: false,
    violations: [],
  };

  if (!entry) return baseEmpty;
  if ([entry.a1, entry.a2, entry.b1, entry.b2].some((s) => s.trim() === '')) {
    return baseEmpty;
  }

  const a1 = Number(entry.a1);
  const a2 = Number(entry.a2);
  const b1 = Number(entry.b1);
  const b2 = Number(entry.b2);
  const rawHours = entry.hours.trim() === '' ? 0 : Number(entry.hours);
  if ([a1, a2, b1, b2].some((v) => Number.isNaN(v) || v < 0) || Number.isNaN(rawHours) || rawHours < 0) {
    return baseEmpty;
  }

  const meanA = (a1 + a2) / 2;
  const meanB = (b1 + b2) / 2;
  const violations: string[] = [];
  let reductionPct = 0;

  if (meanA <= 0) {
    violations.push(`${shortLabel}: TB đối chứng (A) = 0`);
  } else {
    reductionPct = ((meanA - meanB) / meanA) * 100;
    if (reductionPct < 0) reductionPct = 0;
    if (reductionPct < minReductionPct) {
      violations.push(
        `${shortLabel}: Diệt khuẩn ${reductionPct.toFixed(1)}% < ${minReductionPct}% (A=${meanA.toFixed(1)}, B=${meanB.toFixed(1)})`
      );
    }
  }

  if (maxLampHours !== null && Number.isFinite(maxLampHours) && maxLampHours > 0 && rawHours > maxLampHours) {
    violations.push(`${shortLabel}: Giờ đèn ${rawHours}h > ${maxLampHours}h`);
  }

  return {
    label,
    shortLabel,
    kind,
    status: violations.length === 0 ? 'pass' : 'fail',
    meanA: Number(meanA.toFixed(1)),
    meanB: Number(meanB.toFixed(1)),
    reductionPct: Number(reductionPct.toFixed(1)),
    hours: rawHours,
    a1,
    a2,
    b1,
    b2,
    inoculumWarning: meanA > 0 && (meanA < 200 || meanA > 250),
    violations,
  };
}

/**
 * Aggregates per-location UV evaluations into a single submission-ready summary
 * while preserving the primary/worst item metrics for reports and alerts.
 */
export function aggregateUvBatchEvaluation(
  items: UvPointEvaluation[],
  limits: CustomUvLimits
): UvBatchEvaluation | null {
  const evaluated = items.filter((item) => item.status !== 'empty');
  if (evaluated.length === 0) return null;

  const minReductionPct = limits.minReductionPct ?? 80;
  const passCount = evaluated.filter((item) => item.status === 'pass').length;
  const failCount = evaluated.filter((item) => item.status === 'fail').length;
  const emptyCount = items.length - evaluated.length;

  const primaryItem =
    evaluated.find((item) => item.status === 'fail') ||
    [...evaluated].sort((a, b) => a.reductionPct - b.reductionPct)[0];

  const summaryParts = evaluated.map((item) => {
    const hrs = item.hours > 0 ? ` (${item.hours}h)` : '';
    return `${item.shortLabel}: ${item.reductionPct.toFixed(1)}%${hrs}`;
  });
  const summaryText =
    evaluated.length === 1
      ? `Diệt khuẩn ${evaluated[0].shortLabel}: ${evaluated[0].reductionPct.toFixed(1)}% (Đ/C A: ${evaluated[0].meanA.toFixed(1)} · UV B: ${evaluated[0].meanB.toFixed(1)} CFU)`
      : `Diệt khuẩn (${passCount}/${evaluated.length} đạt) · ${summaryParts.join(' · ')}`;

  const violationDetails = evaluated.flatMap((item) => item.violations).join('; ');

  return {
    status: failCount > 0 ? 'fail' : 'pass',
    evaluatedCount: evaluated.length,
    passCount,
    failCount,
    emptyCount,
    summaryText: sanitizeString(summaryText, 300),
    violationDetails: sanitizeString(violationDetails, 500),
    minReductionPct,
    primaryItem,
    items,
  };
}

