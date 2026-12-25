import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_SURFACE_LOCATIONS,
  formatEquipmentDisplayLabel,
  formatEquipmentInputValue,
  formatSurfaceLocationEntry,
  getNextSurfaceLocationCode,
  isMicrobiologicalParameter,
  normalizeAirSamplingMethodLabel,
  normalizePointsPerLocation,
  normalizeSurfaceSamplingMethodLabel,
  parseSurfaceLocationEntry,
  PRESET_MICRO_PARAMETERS,
  resolveEquipmentInput,
  resolvePersonnelInput,
} from '../domain/catalogData';
import {
  CONTROL_ITEM_SECTION_LABELS,
  ControlItemSectionKey,
  mergeSingleControlItemIntoArea,
} from '../domain/controlItemSave';
import {
  getManagedDefaultCultureMedium,
  loadManagedCultureMediaCatalog,
} from '../domain/cultureMediaPresets';
import {
  getDefaultTempRhLimits,
} from '../domain/isoRules';
import {
  AllowableThresholdCatalog,
  getDefaultParameterThreshold,
  loadThresholdPresetsCatalog,
  saveThresholdPresetsCatalog,
} from '../domain/thresholdPresets';
import {
  formatSamplingLocationLabel,
  hydrateSamplingLocationConfigs,
} from '../domain/monitoringSync';
import {
  AirZoneType,
  AreaPersonnelAssignments,
  CustomAirLimits,
  CustomSurfaceLimits,
  CustomTempRhLimits,
  CustomUvLimits,
  LabAreaConfig,
  LabEquipmentItem,
  LaboCode,
  LabPersonnelItem,
  LabType,
  MonitoringCategory,
  SamplingLocationConfig,
  SurfaceZoneType,
  TempRhZoneType,
  UvZoneType,
} from '../domain/types';
import { AreaControlItemsPanel } from './AreaControlItemsPanel';

function parseOptNum(raw: string): number | null | typeof Number.NaN {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : Number.NaN;
}

function parseReqNum(raw: string): number {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) return Number.NaN;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : Number.NaN;
}

function formatLocationArray(rawList: string[]): string[] {
  return rawList
    .map((loc, idx) => {
      const { code, note } = parseSurfaceLocationEntry(loc, idx);
      return formatSurfaceLocationEntry(code, note);
    })
    .filter(Boolean);
}

export interface UseUnifiedAreaConfigArgs {
  activeArea?: LabAreaConfig;
  activeTab: ControlItemSectionKey;
  allAreas: LabAreaConfig[];
  equipment: LabEquipmentItem[];
  personnel: LabPersonnelItem[];
  onUpsertArea?: (area: LabAreaConfig) => Promise<void>;
  onAreaSaved?: (area: LabAreaConfig) => void;
}

export function useUnifiedAreaConfig({
  activeArea,
  activeTab,
  allAreas,
  equipment,
  personnel,
  onUpsertArea,
  onAreaSaved,
}: UseUnifiedAreaConfigArgs) {
  const [thresholdPresets, setThresholdPresets] = useState<AllowableThresholdCatalog>(() =>
    loadThresholdPresetsCatalog()
  );
  const handleChangeThresholdPresets = useCallback((next: AllowableThresholdCatalog) => {
    setThresholdPresets(next);
    saveThresholdPresetsCatalog(next);
  }, []);

  const [areaCodeInput, setAreaCodeInput] = useState<string>('');
  const [areaNameInput, setAreaNameInput] = useState<string>('');
  const [areaLabo, setAreaLabo] = useState<LaboCode>('VSCĐ');
  const [areaLabType, setAreaLabType] = useState<LabType>('micro');
  const [isCategoryEnabled, setIsCategoryEnabled] = useState<boolean>(true);
  const [areaMonitorTemp, setAreaMonitorTemp] = useState<boolean>(true);
  const [areaMonitorRh, setAreaMonitorRh] = useState<boolean>(true);
  const [areaTempZone, setAreaTempZone] = useState<TempRhZoneType>('micro_testing');
  const [tempMinInput, setTempMinInput] = useState<string>('18');
  const [tempMaxInput, setTempMaxInput] = useState<string>('27');
  const [rhMinInput, setRhMinInput] = useState<string>('');
  const [rhMaxInput, setRhMaxInput] = useState<string>('70');
  const [rhMaxStrict, setRhMaxStrict] = useState<boolean>(false);

  const [areaSurfaceZone, setAreaSurfaceZone] = useState<SurfaceZoneType>('processing');
  const [areaSurfacePresetId, setAreaSurfacePresetId] = useState<string>('');
  const [editingSurfaceLimits, setEditingSurfaceLimits] = useState<boolean>(false);
  const [customSurfaceLimits, setCustomSurfaceLimits] = useState<CustomSurfaceLimits | null>(null);

  const [areaAirZone, setAreaAirZone] = useState<AirZoneType>('processing');
  const [editingAirLimits, setEditingAirLimits] = useState<boolean>(false);
  const [customAirLimits, setCustomAirLimits] = useState<CustomAirLimits | null>(null);

  const [areaUvZone, setAreaUvZone] = useState<UvZoneType>('uv_standard');
  const [editingUvLimits, setEditingUvLimits] = useState<boolean>(false);
  const [customUvLimits, setCustomUvLimits] = useState<CustomUvLimits | null>(null);

  // Shared per-section assignment drafts (edited in Part 1 of unified form!)
  const [frequencyInput, setFrequencyInput] = useState<string>('');
  const [equipmentInput, setEquipmentInput] = useState<string>('');
  const [performerInput, setPerformerInput] = useState<string>('');
  const [approverInput, setApproverInput] = useState<string>('');

  // Temp/RH
  const [tempRhExceedanceAction, setTempRhExceedanceAction] = useState<string>('');

  // Surface
  const [surfaceLocationSamplingMethod, setSurfaceLocationSamplingMethod] = useState<string>('');
  const [surfacePointsPerLocationInput, setSurfacePointsPerLocationInput] = useState<string>('');
  const [surfaceSelectedParams, setSurfaceSelectedParams] = useState<string[]>([]);
  const [surfaceCustomParam, setSurfaceCustomParam] = useState<string>('');
  const [surfaceCultureMedia, setSurfaceCultureMedia] = useState<Record<string, string>>({});
  const [surfaceParameterThresholds, setSurfaceParameterThresholds] = useState<
    Record<string, string>
  >({});
  const [surfaceLocations, setSurfaceLocations] = useState<string[]>(() => [
    ...DEFAULT_SURFACE_LOCATIONS,
  ]);
  const [surfaceBscCodes, setSurfaceBscCodes] = useState<string[]>(['']);
  const [surfaceBscSamplingMethods, setSurfaceBscSamplingMethods] = useState<string[]>(['']);
  const [surfaceLocationConfigs, setSurfaceLocationConfigs] = useState<SamplingLocationConfig[]>(
    []
  );
  const [surfaceAcceptanceCriteria, setSurfaceAcceptanceCriteria] = useState<string>('');
  const [surfaceExceedanceAction, setSurfaceExceedanceAction] = useState<string>('');

  // Air
  const [airLocationSamplingMethod, setAirLocationSamplingMethod] = useState<string>('');
  const [airPointsPerLocationInput, setAirPointsPerLocationInput] = useState<string>('');
  const [airSelectedParams, setAirSelectedParams] = useState<string[]>([]);
  const [airCustomParam, setAirCustomParam] = useState<string>('');
  const [airCultureMedia, setAirCultureMedia] = useState<Record<string, string>>({});
  const [airParameterThresholds, setAirParameterThresholds] = useState<Record<string, string>>({});
  const [airLocations, setAirLocations] = useState<string[]>(() => [...DEFAULT_SURFACE_LOCATIONS]);
  const [airBscCodes, setAirBscCodes] = useState<string[]>(['']);
  const [airBscSamplingMethods, setAirBscSamplingMethods] = useState<string[]>(['']);
  const [airLocationConfigs, setAirLocationConfigs] = useState<SamplingLocationConfig[]>([]);
  const [airAcceptanceCriteria, setAirAcceptanceCriteria] = useState<string>('');
  const [airExceedanceAction, setAirExceedanceAction] = useState<string>('');

  // UV
  const [uvLocations, setUvLocations] = useState<string[]>(() => [...DEFAULT_SURFACE_LOCATIONS]);
  const [uvBscCodes, setUvBscCodes] = useState<string[]>(['']);
  const [uvStrainAtccInput, setUvStrainAtccInput] = useState<string>('');
  const [uvStrainLabCodeInput, setUvStrainLabCodeInput] = useState<string>('');
  const [uvPcaLotInput, setUvPcaLotInput] = useState<string>('');
  const [uvAcceptanceCriteria, setUvAcceptanceCriteria] = useState<string>('');

  const [savingConfig, setSavingConfig] = useState<boolean>(false);
  const [configFeedback, setConfigFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const justSavedAreaIdRef = useRef<string | null>(null);

  const hydrateFromArea = useCallback(
    (area: LabAreaConfig | undefined, tab: ControlItemSectionKey) => {
      if (area && justSavedAreaIdRef.current === area.id) {
        justSavedAreaIdRef.current = null;
      } else {
        setConfigFeedback(null);
      }
      setIsDirty(false);
      if (!area) {
        setAreaCodeInput('');
        setAreaNameInput('');
        return;
      }

      setAreaCodeInput(area.code || '');
      setAreaNameInput(area.name || '');
      const labo: LaboCode = area.laboCode || (area.labType === 'micro' ? 'VSCĐ' : 'HCCĐ');
      setAreaLabo(labo);
      setAreaLabType(area.labType);
      setIsCategoryEnabled(area.categories.includes(tab));

      const asg = area.assignments;
      const managedMediaCatalog = loadManagedCultureMediaCatalog();

      // Temp/RH hydrate
      const hasTemp = area.categories.includes('temp_rh') ? area.monitorTemperature !== false : true;
      const hasRh = area.categories.includes('temp_rh') ? area.monitorHumidity !== false : true;
      setAreaMonitorTemp(hasTemp);
      setAreaMonitorRh(hasRh);
      const resolvedTempZone: TempRhZoneType =
        area.tempRhZone || (area.labType === 'micro' ? 'micro_testing' : 'chem_testing');
      setAreaTempZone(resolvedTempZone);
      const resolvedTempLimits = area.customTempRh
        ? { ...area.customTempRh }
        : getDefaultTempRhLimits(resolvedTempZone);
      setTempMinInput(
        resolvedTempLimits.minTempC === null || resolvedTempLimits.minTempC === undefined
          ? ''
          : String(resolvedTempLimits.minTempC)
      );
      setTempMaxInput(String(resolvedTempLimits.maxTempC));
      setRhMinInput(
        resolvedTempLimits.minRhPct === null || resolvedTempLimits.minRhPct === undefined
          ? ''
          : String(resolvedTempLimits.minRhPct)
      );
      setRhMaxInput(String(resolvedTempLimits.maxRhPct));
      setRhMaxStrict(Boolean(resolvedTempLimits.maxRhStrict));
      setTempRhExceedanceAction(asg?.tempRhExceedanceAction || '');

      // Surface hydrate
      setAreaSurfaceZone(area.surfaceZone || 'processing');
      setAreaSurfacePresetId(asg?.surfacePresetId || '');
      setCustomSurfaceLimits(area.customSurface ? { ...area.customSurface } : null);
      setEditingSurfaceLimits(Boolean(area.customSurface));
      const savedSurfParams = Array.isArray(asg?.surfaceParameters)
        ? asg.surfaceParameters.filter((p) => PRESET_MICRO_PARAMETERS.includes(p))
        : [];
      const savedSurfMedia: Record<string, string> = { ...(asg?.surfaceCultureMedia || {}) };
      const savedSurfThresholds: Record<string, string> = {
        ...(asg?.surfaceParameterThresholds || {}),
      };
      savedSurfParams.forEach((p) => {
        if (isMicrobiologicalParameter(p) && !savedSurfMedia[p]) {
          savedSurfMedia[p] = getManagedDefaultCultureMedium(managedMediaCatalog, p);
        }
      });
      const nextSurfLocs =
        Array.isArray(asg?.surfaceLocations) && asg.surfaceLocations.length > 0
          ? [...asg.surfaceLocations]
          : [...DEFAULT_SURFACE_LOCATIONS];
      const nextSurfBscs =
        Array.isArray(asg?.surfaceBscCodes) && asg.surfaceBscCodes.length > 0
          ? [...asg.surfaceBscCodes]
          : [''];
      const legacySurfMethod = normalizeSurfaceSamplingMethodLabel(asg?.surfaceSamplingMethod);
      const savedSurfSharedLoc = normalizeSurfaceSamplingMethodLabel(
        asg?.surfaceLocationSamplingMethod
      );
      const savedSurfLocMap = asg?.surfaceLocationSamplingMethods || {};
      const firstLegacySurfLoc = normalizeSurfaceSamplingMethodLabel(
        Object.values(savedSurfLocMap).find((v) => typeof v === 'string' && v.trim())
      );
      const savedSurfBscMap = asg?.surfaceBscSamplingMethods || {};
      const hasSurfSplit =
        Boolean(savedSurfSharedLoc) ||
        Boolean(firstLegacySurfLoc) ||
        Object.keys(savedSurfBscMap).length > 0;
      setSurfaceLocationSamplingMethod(
        savedSurfSharedLoc || firstLegacySurfLoc || (!hasSurfSplit ? legacySurfMethod : '')
      );
      setSurfacePointsPerLocationInput(
        asg?.surfacePointsPerLocation !== undefined ? String(asg.surfacePointsPerLocation) : ''
      );
      setSurfaceSelectedParams(savedSurfParams);
      setSurfaceCustomParam(asg?.surfaceCustomParameter || '');
      setSurfaceCultureMedia(savedSurfMedia);
      setSurfaceParameterThresholds(savedSurfThresholds);
      setSurfaceLocations(nextSurfLocs);
      setSurfaceBscCodes(nextSurfBscs);
      setSurfaceBscSamplingMethods(
        nextSurfBscs.map((code) => {
          const trimmed = code.trim();
          if (trimmed && savedSurfBscMap[trimmed]) {
            return normalizeSurfaceSamplingMethodLabel(savedSurfBscMap[trimmed]);
          }
          if (!hasSurfSplit && legacySurfMethod && trimmed) {
            return legacySurfMethod;
          }
          return '';
        })
      );
      const hydratedSurfConfigs = hydrateSamplingLocationConfigs({
        savedConfigs: asg?.surfaceLocationConfigs,
        legacyLocations: nextSurfLocs,
        legacyBscCodes: nextSurfBscs,
        legacySharedMethod: savedSurfSharedLoc || firstLegacySurfLoc || (!hasSurfSplit ? legacySurfMethod : ''),
        legacyLocMethods: savedSurfLocMap,
        legacyBscMethods: savedSurfBscMap,
        legacyPointsPerLocation: asg?.surfacePointsPerLocation,
        normalizeMethod: normalizeSurfaceSamplingMethodLabel,
      });
      setSurfaceLocationConfigs(hydratedSurfConfigs);
      setSurfaceAcceptanceCriteria(asg?.surfaceAcceptanceCriteria || '');
      setSurfaceExceedanceAction(asg?.surfaceExceedanceAction || '');

      // Air hydrate
      setAreaAirZone(area.airZone || 'processing');
      setCustomAirLimits(area.customAir ? { ...area.customAir } : null);
      setEditingAirLimits(Boolean(area.customAir));
      const savedAirParams = Array.isArray(asg?.airParameters)
        ? asg.airParameters.filter((p) => PRESET_MICRO_PARAMETERS.includes(p))
        : [];
      const savedAirMedia: Record<string, string> = { ...(asg?.airCultureMedia || {}) };
      const savedAirThresholds: Record<string, string> = {
        ...(asg?.airParameterThresholds || {}),
      };
      savedAirParams.forEach((p) => {
        if (isMicrobiologicalParameter(p) && !savedAirMedia[p]) {
          savedAirMedia[p] = getManagedDefaultCultureMedium(managedMediaCatalog, p);
        }
      });
      const nextAirLocs =
        Array.isArray(asg?.airLocations) && asg.airLocations.length > 0
          ? [...asg.airLocations]
          : [...DEFAULT_SURFACE_LOCATIONS];
      const nextAirBscs =
        Array.isArray(asg?.airBscCodes) && asg.airBscCodes.length > 0 ? [...asg.airBscCodes] : [''];
      const legacyAirMethod = normalizeAirSamplingMethodLabel(asg?.airSamplingMethod);
      const savedAirSharedLoc = normalizeAirSamplingMethodLabel(asg?.airLocationSamplingMethod);
      const savedAirLocMap = asg?.airLocationSamplingMethods || {};
      const firstLegacyAirLoc = normalizeAirSamplingMethodLabel(
        Object.values(savedAirLocMap).find((v) => typeof v === 'string' && v.trim())
      );
      const savedAirBscMap = asg?.airBscSamplingMethods || {};
      const hasAirSplit =
        Boolean(savedAirSharedLoc) ||
        Boolean(firstLegacyAirLoc) ||
        Object.keys(savedAirBscMap).length > 0;
      setAirLocationSamplingMethod(
        savedAirSharedLoc || firstLegacyAirLoc || (!hasAirSplit ? legacyAirMethod : '')
      );
      setAirPointsPerLocationInput(
        asg?.airPointsPerLocation !== undefined ? String(asg.airPointsPerLocation) : ''
      );
      setAirSelectedParams(savedAirParams);
      setAirCustomParam(asg?.airCustomParameter || '');
      setAirCultureMedia(savedAirMedia);
      setAirParameterThresholds(savedAirThresholds);
      setAirLocations(nextAirLocs);
      setAirBscCodes(nextAirBscs);
      setAirBscSamplingMethods(
        nextAirBscs.map((code) => {
          const trimmed = code.trim();
          if (trimmed && savedAirBscMap[trimmed]) {
            return normalizeAirSamplingMethodLabel(savedAirBscMap[trimmed]);
          }
          if (!hasAirSplit && legacyAirMethod && trimmed) {
            return legacyAirMethod;
          }
          return '';
        })
      );
      const hydratedAirConfigs = hydrateSamplingLocationConfigs({
        savedConfigs: asg?.airLocationConfigs,
        legacyLocations: nextAirLocs,
        legacyBscCodes: nextAirBscs,
        legacySharedMethod: savedAirSharedLoc || firstLegacyAirLoc || (!hasAirSplit ? legacyAirMethod : ''),
        legacyLocMethods: savedAirLocMap,
        legacyBscMethods: savedAirBscMap,
        legacyPointsPerLocation: asg?.airPointsPerLocation,
        normalizeMethod: normalizeAirSamplingMethodLabel,
      });
      setAirLocationConfigs(hydratedAirConfigs);
      setAirAcceptanceCriteria(asg?.airAcceptanceCriteria || '');
      setAirExceedanceAction(asg?.airExceedanceAction || '');

      // UV hydrate
      setAreaUvZone(area.uvZone || 'uv_standard');
      setCustomUvLimits(area.customUv ? { ...area.customUv } : null);
      setEditingUvLimits(Boolean(area.customUv));
      setUvLocations(
        Array.isArray(asg?.uvLocations) && asg.uvLocations.length > 0
          ? [...asg.uvLocations]
          : [...DEFAULT_SURFACE_LOCATIONS]
      );
      setUvBscCodes(
        Array.isArray(asg?.uvBscCodes) && asg.uvBscCodes.length > 0 ? [...asg.uvBscCodes] : ['']
      );
      setUvStrainAtccInput(asg?.uvStrainAtccCode || '');
      setUvStrainLabCodeInput(asg?.uvStrainLabCode || '');
      setUvPcaLotInput(asg?.uvPcaLotNumber || '');
      setUvAcceptanceCriteria(asg?.uvAcceptanceCriteria || '');

      // Active tab common assignment row
      if (tab === 'temp_rh') {
        setFrequencyInput(asg?.tempRhFrequency || '');
        setEquipmentInput(
          formatEquipmentInputValue(
            equipment,
            asg?.tempRhEquipmentId,
            asg?.tempRhEquipmentCode,
            asg?.tempRhEquipmentName
          )
        );
        setPerformerInput(
          asg?.tempRhPerformerName ||
            personnel.find((p) => p.id === asg?.tempRhPerformerId)?.fullName ||
            asg?.performerName ||
            ''
        );
        setApproverInput(
          asg?.tempRhApproverName ||
            personnel.find((p) => p.id === asg?.tempRhApproverId)?.fullName ||
            asg?.approverName ||
            ''
        );
      } else if (tab === 'surface_micro') {
        setFrequencyInput(asg?.surfaceFrequency || '');
        setEquipmentInput(
          formatEquipmentInputValue(
            equipment,
            asg?.surfaceEquipmentId,
            asg?.surfaceEquipmentCode,
            asg?.surfaceEquipmentName
          )
        );
        setPerformerInput(
          asg?.surfacePerformerName ||
            personnel.find((p) => p.id === asg?.surfacePerformerId)?.fullName ||
            asg?.performerName ||
            ''
        );
        setApproverInput(
          asg?.surfaceApproverName ||
            personnel.find((p) => p.id === asg?.surfaceApproverId)?.fullName ||
            asg?.approverName ||
            ''
        );
      } else if (tab === 'air_micro') {
        setFrequencyInput(asg?.airFrequency || '');
        setEquipmentInput(
          formatEquipmentInputValue(
            equipment,
            asg?.airEquipmentId,
            asg?.airEquipmentCode,
            asg?.airEquipmentName
          )
        );
        setPerformerInput(
          asg?.airPerformerName ||
            personnel.find((p) => p.id === asg?.airPerformerId)?.fullName ||
            asg?.performerName ||
            ''
        );
        setApproverInput(
          asg?.airApproverName ||
            personnel.find((p) => p.id === asg?.airApproverId)?.fullName ||
            asg?.approverName ||
            ''
        );
      } else {
        setFrequencyInput(asg?.uvFrequency || '');
        setEquipmentInput(
          formatEquipmentInputValue(
            equipment,
            asg?.uvEquipmentId,
            asg?.uvEquipmentCode,
            asg?.uvEquipmentName
          )
        );
        setPerformerInput(
          asg?.uvPerformerName ||
            personnel.find((p) => p.id === asg?.uvPerformerId)?.fullName ||
            asg?.performerName ||
            ''
        );
        setApproverInput(
          asg?.uvApproverName ||
            personnel.find((p) => p.id === asg?.uvApproverId)?.fullName ||
            asg?.approverName ||
            ''
        );
      }
    },
    // Intentionally keep stable across equipment/personnel ticks unless area or tab switches
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [equipment.length, personnel.length]
  );

  // Re-hydrate strictly when the selected area ID or active category tab changes
  const hydrationKey = `${activeArea?.id || ''}::${activeTab}`;
  useEffect(() => {
    hydrateFromArea(activeArea, activeTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrationKey]);

  const markDirty = () => setIsDirty(true);

  const parsedTempRhLimits = useMemo<CustomTempRhLimits | null>(() => {
    const fallback = getDefaultTempRhLimits(areaTempZone);
    const minTempC = areaMonitorTemp ? parseOptNum(tempMinInput) : fallback.minTempC ?? null;
    const maxTempC = areaMonitorTemp ? parseReqNum(tempMaxInput) : fallback.maxTempC;
    const minRhPct = areaMonitorRh ? parseOptNum(rhMinInput) : fallback.minRhPct ?? null;
    const maxRhPct = areaMonitorRh ? parseReqNum(rhMaxInput) : fallback.maxRhPct;
    if (
      Number.isNaN(maxTempC) ||
      Number.isNaN(maxRhPct) ||
      (minTempC !== null && Number.isNaN(minTempC)) ||
      (minRhPct !== null && Number.isNaN(minRhPct))
    ) {
      return null;
    }
    return {
      minTempC,
      maxTempC,
      minRhPct,
      maxRhPct,
      maxRhStrict: areaMonitorRh ? rhMaxStrict : Boolean(fallback.maxRhStrict),
    };
  }, [
    areaTempZone,
    areaMonitorTemp,
    areaMonitorRh,
    tempMinInput,
    tempMaxInput,
    rhMinInput,
    rhMaxInput,
    rhMaxStrict,
  ]);

  const buildSectionAssignments = useCallback(
    (section: ControlItemSectionKey): Partial<AreaPersonnelAssignments> => {
      const resolvedEq = resolveEquipmentInput(equipmentInput, equipment);
      const resolvedPerf = resolvePersonnelInput(performerInput, personnel);
      const resolvedAppr = resolvePersonnelInput(approverInput, personnel);

      if (section === 'temp_rh') {
        return {
          ...(frequencyInput.trim() ? { tempRhFrequency: frequencyInput.trim() } : {}),
          ...(resolvedEq
            ? {
                ...(resolvedEq.id ? { tempRhEquipmentId: resolvedEq.id } : {}),
                ...(resolvedEq.code ? { tempRhEquipmentCode: resolvedEq.code } : {}),
                ...(resolvedEq.name ? { tempRhEquipmentName: resolvedEq.name } : {}),
              }
            : {}),
          ...(resolvedPerf
            ? {
                ...(resolvedPerf.id ? { tempRhPerformerId: resolvedPerf.id } : {}),
                tempRhPerformerName: resolvedPerf.name,
              }
            : {}),
          ...(resolvedAppr
            ? {
                ...(resolvedAppr.id ? { tempRhApproverId: resolvedAppr.id } : {}),
                tempRhApproverName: resolvedAppr.name,
              }
            : {}),
          ...(tempRhExceedanceAction.trim()
            ? { tempRhExceedanceAction: tempRhExceedanceAction.trim() }
            : {}),
        };
      }

      if (section === 'surface_micro') {
        const cleanConfigs = surfaceLocationConfigs.filter((c) => c.code.trim().length > 0);
        const otherCfgs = cleanConfigs.filter((c) => c.kind !== 'bsc');
        const bscCfgs = cleanConfigs.filter((c) => c.kind === 'bsc');
        const derivedLocs =
          cleanConfigs.length > 0
            ? otherCfgs.map((c) => formatSamplingLocationLabel(c))
            : formatLocationArray(surfaceLocations);
        const derivedBscs =
          cleanConfigs.length > 0
            ? bscCfgs.map((c) => c.code.trim()).filter(Boolean)
            : surfaceBscCodes.map((c) => c.trim()).filter(Boolean);
        const derivedLocMethodMap: Record<string, string> = {};
        const derivedBscMethodMap: Record<string, string> = {};
        if (cleanConfigs.length > 0) {
          otherCfgs.forEach((c) => {
            const m = (c.samplingMethod || '').trim();
            if (m) derivedLocMethodMap[c.code.trim()] = m;
          });
          bscCfgs.forEach((c) => {
            const m = (c.samplingMethod || '').trim();
            if (m) derivedBscMethodMap[c.code.trim()] = m;
          });
        } else {
          surfaceBscCodes.forEach((codeVal, idx) => {
            const cleanCode = codeVal.trim();
            const val = (surfaceBscSamplingMethods[idx] || '').trim();
            if (cleanCode && val) derivedBscMethodMap[cleanCode] = val;
          });
        }
        const surfLocMethod = surfaceLocationSamplingMethod.trim() || Object.values(derivedLocMethodMap)[0] || '';
        const surfPtsPerLoc = normalizePointsPerLocation(surfacePointsPerLocationInput);
        const firstSurfMethod = surfLocMethod || Object.values(derivedBscMethodMap)[0] || '';
        return {
          ...(firstSurfMethod ? { surfaceSamplingMethod: firstSurfMethod } : {}),
          ...(surfLocMethod ? { surfaceLocationSamplingMethod: surfLocMethod } : {}),
          ...(surfPtsPerLoc !== undefined ? { surfacePointsPerLocation: surfPtsPerLoc } : {}),
          ...(Object.keys(derivedLocMethodMap).length > 0
            ? { surfaceLocationSamplingMethods: derivedLocMethodMap }
            : {}),
          ...(Object.keys(derivedBscMethodMap).length > 0
            ? { surfaceBscSamplingMethods: derivedBscMethodMap }
            : {}),
          ...(cleanConfigs.length > 0 ? { surfaceLocationConfigs: cleanConfigs } : {}),
          ...(surfaceSelectedParams.length > 0
            ? {
                surfaceParameters: surfaceSelectedParams,
                surfaceCultureMedia: surfaceSelectedParams.reduce<Record<string, string>>(
                  (acc, p) => {
                    if (isMicrobiologicalParameter(p)) {
                      const medium = (
                        surfaceCultureMedia[p] ||
                        getManagedDefaultCultureMedium(loadManagedCultureMediaCatalog(), p)
                      ).trim();
                      if (medium) acc[p] = medium;
                    }
                    return acc;
                  },
                  {}
                ),
                surfaceParameterThresholds: surfaceSelectedParams.reduce<Record<string, string>>(
                  (acc, p) => {
                    if (p !== 'TPC' && p !== 'Men-Mốc') {
                      const val = (surfaceParameterThresholds[p] || '').trim();
                      if (val) acc[p] = val;
                    }
                    return acc;
                  },
                  {}
                ),
              }
            : {}),
          ...(surfaceCustomParam.trim()
            ? { surfaceCustomParameter: surfaceCustomParam.trim() }
            : {}),
          ...(derivedLocs.length > 0 ? { surfaceLocations: derivedLocs } : {}),
          ...(derivedBscs.length > 0 ? { surfaceBscCodes: derivedBscs } : {}),
          ...(frequencyInput.trim() ? { surfaceFrequency: frequencyInput.trim() } : {}),
          ...(resolvedEq
            ? {
                ...(resolvedEq.id ? { surfaceEquipmentId: resolvedEq.id } : {}),
                ...(resolvedEq.code ? { surfaceEquipmentCode: resolvedEq.code } : {}),
                ...(resolvedEq.name ? { surfaceEquipmentName: resolvedEq.name } : {}),
              }
            : {}),
          ...(resolvedPerf
            ? {
                ...(resolvedPerf.id ? { surfacePerformerId: resolvedPerf.id } : {}),
                surfacePerformerName: resolvedPerf.name,
              }
            : {}),
          ...(resolvedAppr
            ? {
                ...(resolvedAppr.id ? { surfaceApproverId: resolvedAppr.id } : {}),
                surfaceApproverName: resolvedAppr.name,
              }
            : {}),
          ...(areaSurfacePresetId.trim() ? { surfacePresetId: areaSurfacePresetId.trim() } : {}),
          ...(surfaceAcceptanceCriteria.trim()
            ? { surfaceAcceptanceCriteria: surfaceAcceptanceCriteria.trim() }
            : {}),
          ...(surfaceExceedanceAction.trim()
            ? { surfaceExceedanceAction: surfaceExceedanceAction.trim() }
            : {}),
        };
      }

      if (section === 'air_micro') {
        const cleanConfigs = airLocationConfigs.filter((c) => c.code.trim().length > 0);
        const otherCfgs = cleanConfigs.filter((c) => c.kind !== 'bsc');
        const bscCfgs = cleanConfigs.filter((c) => c.kind === 'bsc');
        const derivedLocs =
          cleanConfigs.length > 0
            ? otherCfgs.map((c) => formatSamplingLocationLabel(c))
            : formatLocationArray(airLocations);
        const derivedBscs =
          cleanConfigs.length > 0
            ? bscCfgs.map((c) => c.code.trim()).filter(Boolean)
            : airBscCodes.map((c) => c.trim()).filter(Boolean);
        const derivedLocMethodMap: Record<string, string> = {};
        const derivedBscMethodMap: Record<string, string> = {};
        if (cleanConfigs.length > 0) {
          otherCfgs.forEach((c) => {
            const m = (c.samplingMethod || '').trim();
            if (m) derivedLocMethodMap[c.code.trim()] = m;
          });
          bscCfgs.forEach((c) => {
            const m = (c.samplingMethod || '').trim();
            if (m) derivedBscMethodMap[c.code.trim()] = m;
          });
        } else {
          airBscCodes.forEach((codeVal, idx) => {
            const cleanCode = codeVal.trim();
            const val = (airBscSamplingMethods[idx] || '').trim();
            if (cleanCode && val) derivedBscMethodMap[cleanCode] = val;
          });
        }
        const airLocMethod = airLocationSamplingMethod.trim() || Object.values(derivedLocMethodMap)[0] || '';
        const airPtsPerLoc = normalizePointsPerLocation(airPointsPerLocationInput);
        const firstAirMethod = airLocMethod || Object.values(derivedBscMethodMap)[0] || '';
        return {
          ...(firstAirMethod ? { airSamplingMethod: firstAirMethod } : {}),
          ...(airLocMethod ? { airLocationSamplingMethod: airLocMethod } : {}),
          ...(airPtsPerLoc !== undefined ? { airPointsPerLocation: airPtsPerLoc } : {}),
          ...(Object.keys(derivedLocMethodMap).length > 0
            ? { airLocationSamplingMethods: derivedLocMethodMap }
            : {}),
          ...(Object.keys(derivedBscMethodMap).length > 0
            ? { airBscSamplingMethods: derivedBscMethodMap }
            : {}),
          ...(cleanConfigs.length > 0 ? { airLocationConfigs: cleanConfigs } : {}),
          ...(airSelectedParams.length > 0
            ? {
                airParameters: airSelectedParams,
                airCultureMedia: airSelectedParams.reduce<Record<string, string>>((acc, p) => {
                  if (isMicrobiologicalParameter(p)) {
                    const medium = (
                      airCultureMedia[p] ||
                      getManagedDefaultCultureMedium(loadManagedCultureMediaCatalog(), p)
                    ).trim();
                    if (medium) acc[p] = medium;
                  }
                  return acc;
                }, {}),
                airParameterThresholds: airSelectedParams.reduce<Record<string, string>>(
                  (acc, p) => {
                    if (p !== 'TPC' && p !== 'Men-Mốc') {
                      const val = (airParameterThresholds[p] || '').trim();
                      if (val) acc[p] = val;
                    }
                    return acc;
                  },
                  {}
                ),
              }
            : {}),
          ...(airCustomParam.trim() ? { airCustomParameter: airCustomParam.trim() } : {}),
          ...(derivedLocs.length > 0 ? { airLocations: derivedLocs } : {}),
          ...(derivedBscs.length > 0 ? { airBscCodes: derivedBscs } : {}),
          ...(frequencyInput.trim() ? { airFrequency: frequencyInput.trim() } : {}),
          ...(resolvedEq
            ? {
                ...(resolvedEq.id ? { airEquipmentId: resolvedEq.id } : {}),
                ...(resolvedEq.code ? { airEquipmentCode: resolvedEq.code } : {}),
                ...(resolvedEq.name ? { airEquipmentName: resolvedEq.name } : {}),
              }
            : {}),
          ...(resolvedPerf
            ? {
                ...(resolvedPerf.id ? { airPerformerId: resolvedPerf.id } : {}),
                airPerformerName: resolvedPerf.name,
              }
            : {}),
          ...(resolvedAppr
            ? {
                ...(resolvedAppr.id ? { airApproverId: resolvedAppr.id } : {}),
                airApproverName: resolvedAppr.name,
              }
            : {}),
          ...(airAcceptanceCriteria.trim()
            ? { airAcceptanceCriteria: airAcceptanceCriteria.trim() }
            : {}),
          ...(airExceedanceAction.trim()
            ? { airExceedanceAction: airExceedanceAction.trim() }
            : {}),
        };
      }

      const formattedLocs = formatLocationArray(uvLocations);
      const cleanBscs = uvBscCodes.map((c) => c.trim()).filter(Boolean);
      return {
        ...(formattedLocs.length > 0 ? { uvLocations: formattedLocs } : {}),
        ...(cleanBscs.length > 0 ? { uvBscCodes: cleanBscs } : {}),
        ...(uvStrainAtccInput.trim() ? { uvStrainAtccCode: uvStrainAtccInput.trim() } : {}),
        ...(uvStrainLabCodeInput.trim() ? { uvStrainLabCode: uvStrainLabCodeInput.trim() } : {}),
        ...(uvPcaLotInput.trim() ? { uvPcaLotNumber: uvPcaLotInput.trim() } : {}),
        ...(frequencyInput.trim() ? { uvFrequency: frequencyInput.trim() } : {}),
        ...(resolvedEq
          ? {
              ...(resolvedEq.id ? { uvEquipmentId: resolvedEq.id } : {}),
              ...(resolvedEq.code ? { uvEquipmentCode: resolvedEq.code } : {}),
              ...(resolvedEq.name ? { uvEquipmentName: resolvedEq.name } : {}),
            }
          : {}),
        ...(resolvedPerf
          ? {
              ...(resolvedPerf.id ? { uvPerformerId: resolvedPerf.id } : {}),
              uvPerformerName: resolvedPerf.name,
            }
          : {}),
        ...(resolvedAppr
          ? {
              ...(resolvedAppr.id ? { uvApproverId: resolvedAppr.id } : {}),
              uvApproverName: resolvedAppr.name,
            }
          : {}),
        ...(uvAcceptanceCriteria.trim()
          ? { uvAcceptanceCriteria: uvAcceptanceCriteria.trim() }
          : {}),
      };
    },
    [
      equipmentInput,
      equipment,
      performerInput,
      personnel,
      approverInput,
      frequencyInput,
      tempRhExceedanceAction,
      surfaceLocationSamplingMethod,
      surfacePointsPerLocationInput,
      surfaceBscCodes,
      surfaceBscSamplingMethods,
      surfaceLocations,
      surfaceLocationConfigs,
      surfaceSelectedParams,
      surfaceCultureMedia,
      surfaceParameterThresholds,
      surfaceCustomParam,
      areaSurfacePresetId,
      surfaceAcceptanceCriteria,
      surfaceExceedanceAction,
      airLocationSamplingMethod,
      airPointsPerLocationInput,
      airBscCodes,
      airBscSamplingMethods,
      airLocations,
      airLocationConfigs,
      airSelectedParams,
      airCultureMedia,
      airParameterThresholds,
      airCustomParam,
      airAcceptanceCriteria,
      airExceedanceAction,
      uvLocations,
      uvBscCodes,
      uvStrainAtccInput,
      uvStrainLabCodeInput,
      uvPcaLotInput,
      uvAcceptanceCriteria,
    ]
  );

  // Live merged LabAreaConfig reflecting every edit in the unified form immediately
  const liveAreaConfig = useMemo<LabAreaConfig | undefined>(() => {
    if (!activeArea) return undefined;
    const sectionAssignments = buildSectionAssignments(activeTab);
    const mergedAssignments: AreaPersonnelAssignments = {
      ...(activeArea.assignments || {}),
      ...sectionAssignments,
    };
    const nextCategories: MonitoringCategory[] = isCategoryEnabled
      ? Array.from(new Set<MonitoringCategory>([...activeArea.categories, activeTab]))
      : activeArea.categories;

    return {
      ...activeArea,
      laboCode: areaLabo,
      labType: areaLabType,
      categories: nextCategories,
      monitorTemperature: activeTab === 'temp_rh' ? areaMonitorTemp : activeArea.monitorTemperature,
      monitorHumidity: activeTab === 'temp_rh' ? areaMonitorRh : activeArea.monitorHumidity,
      tempRhZone: activeTab === 'temp_rh' ? areaTempZone : activeArea.tempRhZone,
      customTempRh:
        activeTab === 'temp_rh' ? parsedTempRhLimits || activeArea.customTempRh : activeArea.customTempRh,
      surfaceZone: activeTab === 'surface_micro' ? areaSurfaceZone : activeArea.surfaceZone,
      customSurface:
        activeTab === 'surface_micro'
          ? customSurfaceLimits || undefined
          : activeArea.customSurface,
      airZone: activeTab === 'air_micro' ? areaAirZone : activeArea.airZone,
      customAir: activeTab === 'air_micro' ? customAirLimits || undefined : activeArea.customAir,
      uvZone: activeTab === 'uv_efficacy' ? areaUvZone : activeArea.uvZone,
      customUv: activeTab === 'uv_efficacy' ? customUvLimits || undefined : activeArea.customUv,
      assignments: mergedAssignments,
    };
  }, [
    activeArea,
    activeTab,
    buildSectionAssignments,
    isCategoryEnabled,
    areaLabo,
    areaLabType,
    areaMonitorTemp,
    areaMonitorRh,
    areaTempZone,
    parsedTempRhLimits,
    areaSurfaceZone,
    customSurfaceLimits,
    areaAirZone,
    customAirLimits,
    areaUvZone,
    customUvLimits,
  ]);

  const savedSuggestions = useMemo(() => {
    const eqs: Array<string | undefined> = [];
    const perfs: Array<string | undefined> = [];
    const apprs: Array<string | undefined> = [];
    const freqs: Array<string | undefined> = [];
    const atccs: Array<string | undefined> = [];
    const labs: Array<string | undefined> = [];
    const pcaLots: Array<string | undefined> = [];
    for (const a of allAreas) {
      const asg = a.assignments;
      if (!asg) continue;
      eqs.push(
        formatEquipmentDisplayLabel(asg.tempRhEquipmentCode, asg.tempRhEquipmentName),
        formatEquipmentDisplayLabel(asg.surfaceEquipmentCode, asg.surfaceEquipmentName),
        formatEquipmentDisplayLabel(asg.airEquipmentCode, asg.airEquipmentName),
        formatEquipmentDisplayLabel(asg.uvEquipmentCode, asg.uvEquipmentName)
      );
      perfs.push(
        asg.performerName,
        asg.tempRhPerformerName,
        asg.surfacePerformerName,
        asg.airPerformerName,
        asg.uvPerformerName
      );
      apprs.push(
        asg.approverName,
        asg.tempRhApproverName,
        asg.surfaceApproverName,
        asg.airApproverName,
        asg.uvApproverName
      );
      freqs.push(asg.tempRhFrequency, asg.surfaceFrequency, asg.airFrequency, asg.uvFrequency);
      atccs.push(asg.uvStrainAtccCode);
      labs.push(asg.uvStrainLabCode);
      pcaLots.push(asg.uvPcaLotNumber);
    }
    const uniq = (arr: Array<string | undefined>) =>
      Array.from(new Set(arr.map((v) => (v || '').trim()).filter(Boolean)));
    return {
      equipment: uniq(eqs),
      performers: uniq(perfs),
      approvers: uniq(apprs),
      frequencies: uniq(freqs),
      uvStrainAtccs: uniq(atccs),
      uvStrainLabs: uniq(labs),
      uvPcaLots: uniq(pcaLots),
    };
  }, [allAreas]);

  const normalizedCodeInput = areaCodeInput.trim().toUpperCase();
  const matchedAreaByCode = useMemo(
    () =>
      normalizedCodeInput
        ? allAreas.find((a) => a.code.trim().toUpperCase() === normalizedCodeInput)
        : undefined,
    [allAreas, normalizedCodeInput]
  );
  const isNewAreaDraft = Boolean(normalizedCodeInput) && !matchedAreaByCode;

  const saveConfig = useCallback(async () => {
    if (!onUpsertArea) {
      setConfigFeedback({
        type: 'error',
        message: 'Chưa sẵn sàng lưu cấu hình khu vực.',
      });
      return false;
    }
    const resolvedCode = areaCodeInput.trim();
    const resolvedName = areaNameInput.trim();
    if (!resolvedCode || !resolvedName) {
      setConfigFeedback({
        type: 'error',
        message: 'Vui lòng nhập đầy đủ Mã khu vực và Khu vực trước khi lưu cấu hình.',
      });
      return false;
    }
    setConfigFeedback(null);
    const existingByCode = allAreas.find(
      (a) => a.code.trim().toUpperCase() === resolvedCode.toUpperCase()
    );
    const result = mergeSingleControlItemIntoArea(
      {
        section: activeTab,
        editingAreaId: existingByCode ? existingByCode.id : undefined,
        code: resolvedCode,
        name: resolvedName,
        labType: areaLabType,
        laboCode: areaLabo,
        monitorTemperature: areaMonitorTemp,
        monitorHumidity: areaMonitorRh,
        tempRhZone: areaTempZone,
        customTempRh: parsedTempRhLimits || undefined,
        surfaceZone: areaSurfaceZone,
        customSurface: customSurfaceLimits || undefined,
        airZone: areaAirZone,
        customAir: customAirLimits || undefined,
        uvZone: areaUvZone,
        customUv: customUvLimits || undefined,
        sectionAssignments: buildSectionAssignments(activeTab),
      },
      allAreas
    );
    if (!result.ok) {
      setConfigFeedback({ type: 'error', message: result.error });
      return false;
    }
    setSavingConfig(true);
    try {
      await onUpsertArea(result.area);
      justSavedAreaIdRef.current = result.area.id;
      onAreaSaved?.(result.area);
      setIsDirty(false);
      setIsCategoryEnabled(true);
      const timeStr = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      setConfigFeedback({
        type: 'success',
        message: result.isUpdate
          ? `Đã lưu & nhớ cấu hình ${CONTROL_ITEM_SECTION_LABELS[activeTab]} cho ${result.area.code} lúc ${timeStr}.`
          : `Đã tạo khu vực mới ${result.area.code} & nhớ cấu hình ${CONTROL_ITEM_SECTION_LABELS[activeTab]} lúc ${timeStr}.`,
      });
      return true;
    } catch (err) {
      setConfigFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể lưu cấu hình khu vực.',
      });
      return false;
    } finally {
      setSavingConfig(false);
    }
  }, [
    onUpsertArea,
    onAreaSaved,
    areaCodeInput,
    areaNameInput,
    activeTab,
    areaLabType,
    areaLabo,
    areaMonitorTemp,
    areaMonitorRh,
    areaTempZone,
    parsedTempRhLimits,
    areaSurfaceZone,
    customSurfaceLimits,
    areaAirZone,
    customAirLimits,
    areaUvZone,
    customUvLimits,
    buildSectionAssignments,
    allAreas,
  ]);

  // Location / BSC helpers
  const updateLocNote = (
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    index: number,
    note: string
  ) => {
    markDirty();
    setter((prev) =>
      prev.map((entry, idx) => {
        if (idx !== index) return entry;
        const { code } = parseSurfaceLocationEntry(entry, idx, true);
        return formatSurfaceLocationEntry(code, note, true);
      })
    );
  };
  const addLoc = (
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    markDirty();
    setter([...list, `${getNextSurfaceLocationCode(list)}: `]);
  };
  const removeLoc = (
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    index: number
  ) => {
    markDirty();
    setter(list.filter((_, idx) => idx !== index));
  };

  const removeSamplingPoint = (section: 'surface_micro' | 'air_micro', label: string) => {
    const target = label.trim();
    if (!target) return;
    if (section === 'surface_micro') {
      const cfgIdx = surfaceLocationConfigs.findIndex(
        (c) => formatSamplingLocationLabel(c) === target || c.code.trim() === target
      );
      if (cfgIdx !== -1) {
        markDirty();
        setSurfaceLocationConfigs((prev) => prev.filter((_, i) => i !== cfgIdx));
      }
      const locIdx = surfaceLocations.findIndex((entry, idx) => {
        const trimmed = entry.trim();
        if (!trimmed) return false;
        const parsed = parseSurfaceLocationEntry(trimmed, idx);
        const formatted = parsed.note ? `${parsed.code}: ${parsed.note}` : parsed.code;
        return formatted === target || trimmed === target;
      });
      if (locIdx !== -1) {
        removeLoc(surfaceLocations, setSurfaceLocations, locIdx);
        return;
      }
      const bscIdx = surfaceBscCodes.findIndex((c) => c.trim() === target);
      if (bscIdx !== -1) {
        markDirty();
        setSurfaceBscCodes((prev) => (prev.length <= 1 ? [''] : prev.filter((_, i) => i !== bscIdx)));
        setSurfaceBscSamplingMethods((prev) =>
          prev.length <= 1 ? [''] : prev.filter((_, i) => i !== bscIdx)
        );
      }
      return;
    }
    const cfgIdx = airLocationConfigs.findIndex(
      (c) => formatSamplingLocationLabel(c) === target || c.code.trim() === target
    );
    if (cfgIdx !== -1) {
      markDirty();
      setAirLocationConfigs((prev) => prev.filter((_, i) => i !== cfgIdx));
    }
    const locIdx = airLocations.findIndex((entry, idx) => {
      const trimmed = entry.trim();
      if (!trimmed) return false;
      const parsed = parseSurfaceLocationEntry(trimmed, idx);
      const formatted = parsed.note ? `${parsed.code}: ${parsed.note}` : parsed.code;
      return formatted === target || trimmed === target;
    });
    if (locIdx !== -1) {
      removeLoc(airLocations, setAirLocations, locIdx);
      return;
    }
    const bscIdx = airBscCodes.findIndex((c) => c.trim() === target);
    if (bscIdx !== -1) {
      markDirty();
      setAirBscCodes((prev) => (prev.length <= 1 ? [''] : prev.filter((_, i) => i !== bscIdx)));
      setAirBscSamplingMethods((prev) =>
        prev.length <= 1 ? [''] : prev.filter((_, i) => i !== bscIdx)
      );
    }
  };

  const areaCategoriesForPanel = useMemo<MonitoringCategory[]>(
    () => (isCategoryEnabled ? [activeTab] : []),
    [isCategoryEnabled, activeTab]
  );

  const panelProps = {
    onlySection: activeTab,
    hideAssignmentRow: true,
    hideSaveFooter: true,
    hideHeaderSummary: true,
    hideUvStrainSection: true,
    hideCategoryCheckbox: true,
    hidePerIndicatorThresholds: true,
    areaLabo,
    areaLabType,
    areaCategories: areaCategoriesForPanel,
    areaMonitorTemp: activeTab === 'temp_rh' ? areaMonitorTemp : false,
    areaMonitorRh: activeTab === 'temp_rh' ? areaMonitorRh : false,
    tempMinInput,
    tempMaxInput,
    rhMinInput,
    rhMaxInput,
    rhMaxStrict,
    areaSurfaceZone,
    areaSurfacePresetId,
    areaAirZone,
    areaUvZone,
    customSurfaceLimits,
    editingSurfaceLimits,
    customAirLimits,
    editingAirLimits,
    customUvLimits,
    editingUvLimits,
    equipment,
    personnel,
    customEquipmentSuggestions: savedSuggestions.equipment,
    customPerformerSuggestions: savedSuggestions.performers,
    customApproverSuggestions: savedSuggestions.approvers,
    customFrequencySuggestions: savedSuggestions.frequencies,
    customUvStrainAtccSuggestions: savedSuggestions.uvStrainAtccs,
    customUvStrainLabSuggestions: savedSuggestions.uvStrainLabs,
    customUvPcaLotSuggestions: savedSuggestions.uvPcaLots,
    tempRhFrequencyInput: activeTab === 'temp_rh' ? frequencyInput : '',
    tempRhEquipmentInput: activeTab === 'temp_rh' ? equipmentInput : '',
    tempRhPerformerInput: activeTab === 'temp_rh' ? performerInput : '',
    tempRhApproverInput: activeTab === 'temp_rh' ? approverInput : '',
    tempRhExceedanceAction,
    surfaceLocationSamplingMethod,
    surfacePointsPerLocationInput,
    surfaceBscSamplingMethods,
    surfaceSelectedParams,
    surfaceCustomParam,
    surfaceCultureMedia,
    surfaceParameterThresholds,
    surfaceLocations,
    surfaceBscCodes,
    surfaceFrequencyInput: activeTab === 'surface_micro' ? frequencyInput : '',
    surfaceEquipmentInput: activeTab === 'surface_micro' ? equipmentInput : '',
    surfacePerformerInput: activeTab === 'surface_micro' ? performerInput : '',
    surfaceApproverInput: activeTab === 'surface_micro' ? approverInput : '',
    surfaceAcceptanceCriteria,
    surfaceExceedanceAction,
    airLocationSamplingMethod,
    airPointsPerLocationInput,
    airBscSamplingMethods,
    airSelectedParams,
    airCustomParam,
    airCultureMedia,
    airParameterThresholds,
    airLocations,
    airBscCodes,
    airFrequencyInput: activeTab === 'air_micro' ? frequencyInput : '',
    airEquipmentInput: activeTab === 'air_micro' ? equipmentInput : '',
    airPerformerInput: activeTab === 'air_micro' ? performerInput : '',
    airApproverInput: activeTab === 'air_micro' ? approverInput : '',
    airAcceptanceCriteria,
    airExceedanceAction,
    uvLocations,
    uvBscCodes,
    uvStrainAtccInput,
    uvStrainLabCodeInput,
    uvPcaLotInput,
    uvFrequencyInput: activeTab === 'uv_efficacy' ? frequencyInput : '',
    uvEquipmentInput: activeTab === 'uv_efficacy' ? equipmentInput : '',
    uvPerformerInput: activeTab === 'uv_efficacy' ? performerInput : '',
    uvApproverInput: activeTab === 'uv_efficacy' ? approverInput : '',
    uvAcceptanceCriteria,
    thresholdPresets,
    onChangeThresholdPresets: handleChangeThresholdPresets,
    surfaceLocationConfigs,
    onChangeSurfaceLocationConfigs: (next: SamplingLocationConfig[]) => {
      markDirty();
      setSurfaceLocationConfigs(next);
    },
    airLocationConfigs,
    onChangeAirLocationConfigs: (next: SamplingLocationConfig[]) => {
      markDirty();
      setAirLocationConfigs(next);
    },
    onToggleTempRh: () => {
      markDirty();
      if (isCategoryEnabled && (areaMonitorTemp || areaMonitorRh)) {
        setIsCategoryEnabled(false);
        setAreaMonitorTemp(false);
        setAreaMonitorRh(false);
      } else {
        setIsCategoryEnabled(true);
        setAreaMonitorTemp(true);
        setAreaMonitorRh(true);
      }
    },
    onToggleTemp: () => {
      markDirty();
      setAreaMonitorTemp((prev) => {
        const next = !prev;
        if (!next && !areaMonitorRh) setIsCategoryEnabled(false);
        else setIsCategoryEnabled(true);
        return next;
      });
    },
    onToggleRh: () => {
      markDirty();
      setAreaMonitorRh((prev) => {
        const next = !prev;
        if (!next && !areaMonitorTemp) setIsCategoryEnabled(false);
        else setIsCategoryEnabled(true);
        return next;
      });
    },
    onToggleCategory: () => {
      markDirty();
      setIsCategoryEnabled((prev) => !prev);
    },
    onChangeTempMin: (v: string) => {
      markDirty();
      setTempMinInput(v);
    },
    onChangeTempMax: (v: string) => {
      markDirty();
      setTempMaxInput(v);
    },
    onApplyTempPreset: (minT: number | null, maxT: number) => {
      markDirty();
      setTempMinInput(minT === null ? '' : String(minT));
      setTempMaxInput(String(maxT));
    },
    onChangeRhMin: (v: string) => {
      markDirty();
      setRhMinInput(v);
    },
    onChangeRhMax: (v: string) => {
      markDirty();
      setRhMaxInput(v);
    },
    onChangeRhStrict: (v: boolean) => {
      markDirty();
      setRhMaxStrict(v);
    },
    onApplyRhPreset: (minR: number | null, maxR: number, strict: boolean) => {
      markDirty();
      setRhMinInput(minR === null ? '' : String(minR));
      setRhMaxInput(String(maxR));
      setRhMaxStrict(strict);
    },
    onChangeSurfaceZone: (z: SurfaceZoneType) => {
      markDirty();
      setAreaSurfaceZone(z);
    },
    onToggleEditSurface: () => setEditingSurfaceLimits((prev) => !prev),
    onChangeCustomSurface: (l: CustomSurfaceLimits | null) => {
      markDirty();
      setCustomSurfaceLimits(l);
    },
    onResetCustomSurface: () => {
      markDirty();
      setCustomSurfaceLimits(null);
      setEditingSurfaceLimits(false);
    },
    onChangeSurfaceLocationSamplingMethod: (m: string) => {
      markDirty();
      setSurfaceLocationSamplingMethod(m);
    },
    onChangeSurfacePointsPerLocationInput: (v: string) => {
      markDirty();
      setSurfacePointsPerLocationInput(v);
    },
    onUpdateSurfaceBscSamplingMethod: (idx: number, m: string) => {
      markDirty();
      setSurfaceBscSamplingMethods((prev) => prev.map((v, i) => (i === idx ? m : v)));
    },
    onRenameSurfaceSamplingMethod: (oldVal: string, newVal: string) => {
      markDirty();
      setSurfaceLocationSamplingMethod((prev) => (prev === oldVal ? newVal : prev));
      setSurfaceBscSamplingMethods((prev) => prev.map((v) => (v === oldVal ? newVal : v)));
    },
    onDeleteSurfaceSamplingMethod: (delVal: string) => {
      markDirty();
      setSurfaceLocationSamplingMethod((prev) => (prev === delVal ? '' : prev));
      setSurfaceBscSamplingMethods((prev) => prev.map((v) => (v === delVal ? '' : v)));
    },
    onToggleSurfaceParam: (param: string) => {
      markDirty();
      setSurfaceSelectedParams((prev) => {
        if (prev.includes(param)) return prev.filter((p) => p !== param);
        if (isMicrobiologicalParameter(param) && !surfaceCultureMedia[param]) {
          const def = getManagedDefaultCultureMedium(loadManagedCultureMediaCatalog(), param);
          if (def) setSurfaceCultureMedia((m) => ({ ...m, [param]: def }));
        }
        if (param !== 'TPC' && param !== 'Men-Mốc' && !surfaceParameterThresholds[param]) {
          setSurfaceParameterThresholds((t) => ({
            ...t,
            [param]: getDefaultParameterThreshold(param, 'surface'),
          }));
        }
        return [...prev, param];
      });
    },
    onSelectAllSurfaceParams: () => {
      markDirty();
      setSurfaceSelectedParams([...PRESET_MICRO_PARAMETERS]);
    },
    onClearSurfaceParams: () => {
      markDirty();
      setSurfaceSelectedParams([]);
    },
    onChangeSurfaceCustomParam: (v: string) => {
      markDirty();
      setSurfaceCustomParam(v);
    },
    onChangeSurfaceCultureMedium: (param: string, medium: string) => {
      markDirty();
      setSurfaceCultureMedia((prev) => ({ ...prev, [param]: medium }));
    },
    onChangeSurfaceParameterThreshold: (param: string, val: string) => {
      markDirty();
      setSurfaceParameterThresholds((prev) => ({ ...prev, [param]: val }));
    },
    onAddSurfaceLocation: () => addLoc(surfaceLocations, setSurfaceLocations),
    onUpdateSurfaceLocationNote: (idx: number, note: string) =>
      updateLocNote(surfaceLocations, setSurfaceLocations, idx, note),
    onRemoveSurfaceLocation: (idx: number) => removeLoc(surfaceLocations, setSurfaceLocations, idx),
    onAddSurfaceBscCode: () => {
      markDirty();
      setSurfaceBscCodes((prev) => [...prev, '']);
      setSurfaceBscSamplingMethods((prev) => [...prev, '']);
    },
    onUpdateSurfaceBscCode: (idx: number, code: string) => {
      markDirty();
      setSurfaceBscCodes((prev) => prev.map((v, i) => (i === idx ? code : v)));
    },
    onRemoveSurfaceBscCode: (idx: number) => {
      markDirty();
      setSurfaceBscCodes((prev) => (prev.length <= 1 ? [''] : prev.filter((_, i) => i !== idx)));
      setSurfaceBscSamplingMethods((prev) =>
        prev.length <= 1 ? [''] : prev.filter((_, i) => i !== idx)
      );
    },
    onChangeSurfaceFrequencyInput: (v: string) => {
      markDirty();
      setFrequencyInput(v);
    },
    onChangeSurfaceEquipmentInput: (v: string) => {
      markDirty();
      setEquipmentInput(v);
    },
    onChangeSurfacePerformerInput: (v: string) => {
      markDirty();
      setPerformerInput(v);
    },
    onChangeSurfaceApproverInput: (v: string) => {
      markDirty();
      setApproverInput(v);
    },
    onChangeSurfaceAcceptanceCriteria: (v: string) => {
      markDirty();
      setSurfaceAcceptanceCriteria(v);
    },
    onChangeSurfaceExceedanceAction: (v: string) => {
      markDirty();
      setSurfaceExceedanceAction(v);
    },
    onChangeSurfacePresetId: (id: string) => {
      markDirty();
      setAreaSurfacePresetId(id);
    },
    onApplySurfacePreset: (
      zone: SurfaceZoneType,
      limits: CustomSurfaceLimits | null,
      parameterLimits?: Record<string, string>,
      presetId?: string
    ) => {
      markDirty();
      setAreaSurfaceZone(zone);
      setCustomSurfaceLimits(limits ? { ...limits } : null);
      if (presetId !== undefined) setAreaSurfacePresetId(presetId);
      if (parameterLimits) {
        setSurfaceParameterThresholds((prev) => ({ ...prev, ...parameterLimits }));
      }
    },
    onChangeAirZone: (z: AirZoneType) => {
      markDirty();
      setAreaAirZone(z);
    },
    onToggleEditAir: () => setEditingAirLimits((prev) => !prev),
    onChangeCustomAir: (l: CustomAirLimits | null) => {
      markDirty();
      setCustomAirLimits(l);
    },
    onResetCustomAir: () => {
      markDirty();
      setCustomAirLimits(null);
      setEditingAirLimits(false);
    },
    onChangeAirLocationSamplingMethod: (m: string) => {
      markDirty();
      setAirLocationSamplingMethod(m);
    },
    onChangeAirPointsPerLocationInput: (v: string) => {
      markDirty();
      setAirPointsPerLocationInput(v);
    },
    onUpdateAirBscSamplingMethod: (idx: number, m: string) => {
      markDirty();
      setAirBscSamplingMethods((prev) => prev.map((v, i) => (i === idx ? m : v)));
    },
    onRenameAirSamplingMethod: (oldVal: string, newVal: string) => {
      markDirty();
      setAirLocationSamplingMethod((prev) => (prev === oldVal ? newVal : prev));
      setAirBscSamplingMethods((prev) => prev.map((v) => (v === oldVal ? newVal : v)));
    },
    onDeleteAirSamplingMethod: (delVal: string) => {
      markDirty();
      setAirLocationSamplingMethod((prev) => (prev === delVal ? '' : prev));
      setAirBscSamplingMethods((prev) => prev.map((v) => (v === delVal ? '' : v)));
    },
    onToggleAirParam: (param: string) => {
      markDirty();
      setAirSelectedParams((prev) => {
        if (prev.includes(param)) return prev.filter((p) => p !== param);
        if (isMicrobiologicalParameter(param) && !airCultureMedia[param]) {
          const def = getManagedDefaultCultureMedium(loadManagedCultureMediaCatalog(), param);
          if (def) setAirCultureMedia((m) => ({ ...m, [param]: def }));
        }
        if (param !== 'TPC' && param !== 'Men-Mốc' && !airParameterThresholds[param]) {
          setAirParameterThresholds((t) => ({
            ...t,
            [param]: getDefaultParameterThreshold(param, 'air'),
          }));
        }
        return [...prev, param];
      });
    },
    onSelectAllAirParams: () => {
      markDirty();
      setAirSelectedParams([...PRESET_MICRO_PARAMETERS]);
    },
    onClearAirParams: () => {
      markDirty();
      setAirSelectedParams([]);
    },
    onChangeAirCustomParam: (v: string) => {
      markDirty();
      setAirCustomParam(v);
    },
    onChangeAirCultureMedium: (param: string, medium: string) => {
      markDirty();
      setAirCultureMedia((prev) => ({ ...prev, [param]: medium }));
    },
    onChangeAirParameterThreshold: (param: string, val: string) => {
      markDirty();
      setAirParameterThresholds((prev) => ({ ...prev, [param]: val }));
    },
    onAddAirLocation: () => addLoc(airLocations, setAirLocations),
    onUpdateAirLocationNote: (idx: number, note: string) =>
      updateLocNote(airLocations, setAirLocations, idx, note),
    onRemoveAirLocation: (idx: number) => removeLoc(airLocations, setAirLocations, idx),
    onAddAirBscCode: () => {
      markDirty();
      setAirBscCodes((prev) => [...prev, '']);
      setAirBscSamplingMethods((prev) => [...prev, '']);
    },
    onUpdateAirBscCode: (idx: number, code: string) => {
      markDirty();
      setAirBscCodes((prev) => prev.map((v, i) => (i === idx ? code : v)));
    },
    onRemoveAirBscCode: (idx: number) => {
      markDirty();
      setAirBscCodes((prev) => (prev.length <= 1 ? [''] : prev.filter((_, i) => i !== idx)));
      setAirBscSamplingMethods((prev) =>
        prev.length <= 1 ? [''] : prev.filter((_, i) => i !== idx)
      );
    },
    onChangeAirFrequencyInput: (v: string) => {
      markDirty();
      setFrequencyInput(v);
    },
    onChangeAirEquipmentInput: (v: string) => {
      markDirty();
      setEquipmentInput(v);
    },
    onChangeAirPerformerInput: (v: string) => {
      markDirty();
      setPerformerInput(v);
    },
    onChangeAirApproverInput: (v: string) => {
      markDirty();
      setApproverInput(v);
    },
    onChangeAirAcceptanceCriteria: (v: string) => {
      markDirty();
      setAirAcceptanceCriteria(v);
    },
    onChangeAirExceedanceAction: (v: string) => {
      markDirty();
      setAirExceedanceAction(v);
    },
    onApplyAirPreset: (
      zone: AirZoneType,
      limits: CustomAirLimits | null,
      parameterLimits?: Record<string, string>
    ) => {
      markDirty();
      setAreaAirZone(zone);
      setCustomAirLimits(limits ? { ...limits } : null);
      if (parameterLimits) {
        setAirParameterThresholds((prev) => ({ ...prev, ...parameterLimits }));
      }
    },
    onChangeUvZone: (z: UvZoneType) => {
      markDirty();
      setAreaUvZone(z);
    },
    onToggleEditUv: () => setEditingUvLimits((prev) => !prev),
    onChangeCustomUv: (l: CustomUvLimits | null) => {
      markDirty();
      setCustomUvLimits(l);
    },
    onResetCustomUv: () => {
      markDirty();
      setCustomUvLimits(null);
      setEditingUvLimits(false);
    },
    onAddUvLocation: () => addLoc(uvLocations, setUvLocations),
    onUpdateUvLocationNote: (idx: number, note: string) =>
      updateLocNote(uvLocations, setUvLocations, idx, note),
    onRemoveUvLocation: (idx: number) => removeLoc(uvLocations, setUvLocations, idx),
    onAddUvBscCode: () => {
      markDirty();
      setUvBscCodes((prev) => [...prev, '']);
    },
    onUpdateUvBscCode: (idx: number, code: string) => {
      markDirty();
      setUvBscCodes((prev) => prev.map((v, i) => (i === idx ? code : v)));
    },
    onRemoveUvBscCode: (idx: number) => {
      markDirty();
      setUvBscCodes((prev) => (prev.length <= 1 ? [''] : prev.filter((_, i) => i !== idx)));
    },
    onChangeUvStrainAtccInput: (v: string) => {
      markDirty();
      setUvStrainAtccInput(v);
    },
    onChangeUvStrainLabCodeInput: (v: string) => {
      markDirty();
      setUvStrainLabCodeInput(v);
    },
    onChangeUvPcaLotInput: (v: string) => {
      markDirty();
      setUvPcaLotInput(v);
    },
    onChangeUvFrequencyInput: (v: string) => {
      markDirty();
      setFrequencyInput(v);
    },
    onChangeUvEquipmentInput: (v: string) => {
      markDirty();
      setEquipmentInput(v);
    },
    onChangeUvPerformerInput: (v: string) => {
      markDirty();
      setPerformerInput(v);
    },
    onChangeUvApproverInput: (v: string) => {
      markDirty();
      setApproverInput(v);
    },
    onChangeUvAcceptanceCriteria: (v: string) => {
      markDirty();
      setUvAcceptanceCriteria(v);
    },
    onApplyUvPreset: (zone: UvZoneType, limits: CustomUvLimits | null) => {
      markDirty();
      setAreaUvZone(zone);
      setCustomUvLimits(limits ? { ...limits } : null);
    },
    onChangeTempRhFrequencyInput: (v: string) => {
      markDirty();
      setFrequencyInput(v);
    },
    onChangeTempRhEquipmentInput: (v: string) => {
      markDirty();
      setEquipmentInput(v);
    },
    onChangeTempRhPerformerInput: (v: string) => {
      markDirty();
      setPerformerInput(v);
    },
    onChangeTempRhApproverInput: (v: string) => {
      markDirty();
      setApproverInput(v);
    },
    onChangeTempRhExceedanceAction: (v: string) => {
      markDirty();
      setTempRhExceedanceAction(v);
    },
  };

  return {
    areaCodeInput,
    setAreaCodeInput: (v: string) => {
      markDirty();
      setAreaCodeInput(v);
    },
    areaNameInput,
    setAreaNameInput: (v: string) => {
      markDirty();
      setAreaNameInput(v);
    },
    isNewAreaDraft,
    areaLabo,
    setLabo: (nextLabo: LaboCode) => {
      markDirty();
      const nextLab: LabType = nextLabo === 'VSCĐ' || nextLabo === 'SHPT' ? 'micro' : 'chem';
      setAreaLabo(nextLabo);
      setAreaLabType(nextLab);
      setAreaTempZone(nextLab === 'micro' ? 'micro_testing' : 'chem_testing');
    },
    frequencyInput,
    setFrequencyInput: (v: string) => {
      markDirty();
      setFrequencyInput(v);
    },
    equipmentInput,
    setEquipmentInput: (v: string) => {
      markDirty();
      setEquipmentInput(v);
    },
    performerInput,
    setPerformerInput: (v: string) => {
      markDirty();
      setPerformerInput(v);
    },
    approverInput,
    setApproverInput: (v: string) => {
      markDirty();
      setApproverInput(v);
    },
    uvStrainAtccInput,
    setUvStrainAtccInput: (v: string) => {
      markDirty();
      setUvStrainAtccInput(v);
    },
    uvStrainLabCodeInput,
    setUvStrainLabCodeInput: (v: string) => {
      markDirty();
      setUvStrainLabCodeInput(v);
    },
    uvPcaLotInput,
    setUvPcaLotInput: (v: string) => {
      markDirty();
      setUvPcaLotInput(v);
    },
    isCategoryEnabled,
    liveAreaConfig,
    savedSuggestions,
    savingConfig,
    configFeedback,
    setConfigFeedback,
    isDirty,
    thresholdPresets,
    removeSamplingPoint,
    saveConfig,
    panelProps,
  };
}

export const UnifiedAreaConfigPanel: React.FC<{
  panelProps: ReturnType<typeof useUnifiedAreaConfig>['panelProps'];
}> = ({ panelProps }) => {
  return <AreaControlItemsPanel {...panelProps} />;
};
