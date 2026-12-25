import React, { useMemo, useState } from 'react';
import { Check, Edit3, Plus, RotateCcw, Save, SlidersHorizontal, X } from 'lucide-react';
import {
  AirZoneType,
  CustomAirLimits,
  CustomSurfaceLimits,
  CustomUvLimits,
  LabEquipmentItem,
  LaboCode,
  LabPersonnelItem,
  LabType,
  MonitoringCategory,
  SamplingLocationConfig,
  SurfaceZoneType,
  UvZoneType,
} from '../domain/types';
import { SamplingLocationConfigsEditor } from './SamplingLocationConfigsEditor';
import {
  formatAirLimitsShort,
  formatSurfaceLimitsShort,
  formatUvLimitsShort,
  getDefaultAirLimits,
  getDefaultSurfaceLimits,
  getDefaultUvLimits,
} from '../domain/isoRules';
import {
  collectUniqueAssignmentNames,
  formatEquipmentDisplayLabel,
  formatHumidityLimitShort,
  formatTemperatureLimitShort,
  groupEquipmentForTempRhSelect,
  groupPersonnelForRoleSelect,
  isMicrobiologicalParameter,
  MICRO_CULTURE_MEDIA_PRESETS,
  normalizePointsPerLocation,
  parseSurfaceLocationEntry,
  PRESET_CONTROL_ITEM_FREQUENCIES,
  PRESET_MICRO_PARAMETERS,
  PRESET_UV_STRAIN_ATCC_CODES,
} from '../domain/catalogData';
import {
  AirThresholdPreset,
  airPresetToCustomLimits,
  AllowableThresholdCatalog,
  findMatchingAirPresetLabel,
  findMatchingSurfacePresetLabel,
  formatAirPresetOptionLabel,
  formatAirPresetParams,
  formatAirThresholdSummary,
  formatHumidityPresetOptionLabel,
  formatSurfacePresetOptionLabel,
  formatSurfacePresetParams,
  formatSurfaceThresholdSummary,
  formatTempPresetOptionLabel,
  formatUvPresetOptionLabel,
  getActiveMicroParamModes,
  getDefaultParameterThreshold,
  getParameterThresholdSuggestions,
  HumidityThresholdPreset,
  matchAirPresetId,
  matchHumidityPresetId,
  matchSurfacePresetId,
  matchTempPresetId,
  matchUvPresetId,
  SurfaceThresholdPreset,
  surfacePresetToCustomLimits,
  TemperatureThresholdPreset,
  ThresholdPresetCategory,
  UvThresholdPreset,
  uvPresetToCustomLimits,
} from '../domain/thresholdPresets';
import {
  applyAllAcceptanceSuggestions,
  applyAllExceedanceSuggestions,
  buildAcceptanceCriteriaSuggestions,
  getSopExceedanceSuggestionsForCategories,
  hasAcceptanceSuggestion,
  hasExceedanceSuggestion,
  parseMultiSelectTokens,
  toggleAcceptanceSuggestion,
  toggleExceedanceSuggestion,
  toggleMultiSelectToken,
} from '../domain/sopData';
import { ThresholdPresetManager } from './ThresholdPresetManager';
import { TempRhEquipmentManager } from './TempRhEquipmentManager';
import { ManagedFieldOptionsManager } from './ManagedFieldOptionsManager';
import { CultureMediaCatalogManager } from './CultureMediaCatalogManager';
import {
  loadTempRhEquipmentList,
  saveTempRhEquipmentList,
} from '../domain/tempRhEquipmentPresets';
import {
  DEFAULT_AIR_SAMPLING_METHOD_OPTIONS,
  DEFAULT_FREQUENCY_OPTIONS,
  DEFAULT_SURFACE_SAMPLING_METHOD_OPTIONS,
  loadManagedFieldOptions,
  saveManagedFieldOptions,
} from '../domain/managedFieldOptions';
import {
  ManagedCultureMediaCatalog,
  addCultureMediumOption,
  getManagedCultureMediaOptions,
  getManagedDefaultCultureMedium,
  loadManagedCultureMediaCatalog,
  saveManagedCultureMediaCatalog,
} from '../domain/cultureMediaPresets';
import { ControlItemSectionKey } from '../domain/controlItemSave';

export interface AreaControlItemsPanelProps {
  areaLabo: LaboCode;
  areaLabType: LabType;
  areaCategories: MonitoringCategory[];
  areaMonitorTemp: boolean;
  areaMonitorRh: boolean;
  tempMinInput: string;
  tempMaxInput: string;
  rhMinInput: string;
  rhMaxInput: string;
  rhMaxStrict: boolean;
  areaSurfaceZone: SurfaceZoneType;
  areaSurfacePresetId?: string;
  areaAirZone: AirZoneType;
  areaUvZone: UvZoneType;
  customSurfaceLimits: CustomSurfaceLimits | null;
  editingSurfaceLimits: boolean;
  customAirLimits: CustomAirLimits | null;
  editingAirLimits: boolean;
  customUvLimits: CustomUvLimits | null;
  editingUvLimits: boolean;
  equipment: LabEquipmentItem[];
  customEquipmentSuggestions?: string[];
  customPerformerSuggestions?: string[];
  customApproverSuggestions?: string[];
  customFrequencySuggestions?: string[];
  customUvStrainAtccSuggestions?: string[];
  customUvStrainLabSuggestions?: string[];
  customUvPcaLotSuggestions?: string[];
  tempRhFrequencyInput: string;
  tempRhEquipmentInput: string;
  tempRhPerformerInput: string;
  tempRhApproverInput: string;
  tempRhExceedanceAction: string;
  surfaceLocationSamplingMethod: string;
  surfacePointsPerLocationInput: string;
  surfaceBscSamplingMethods: string[];
  surfaceSelectedParams: string[];
  surfaceCustomParam: string;
  surfaceCultureMedia: Record<string, string>;
  surfaceParameterThresholds: Record<string, string>;
  surfaceLocations: string[];
  surfaceBscCodes: string[];
  surfaceFrequencyInput: string;
  surfaceEquipmentInput: string;
  surfacePerformerInput: string;
  surfaceApproverInput: string;
  surfaceAcceptanceCriteria: string;
  surfaceExceedanceAction: string;
  airLocationSamplingMethod: string;
  airPointsPerLocationInput: string;
  airBscSamplingMethods: string[];
  airSelectedParams: string[];
  airCustomParam: string;
  airCultureMedia: Record<string, string>;
  airParameterThresholds: Record<string, string>;
  airLocations: string[];
  airBscCodes: string[];
  airFrequencyInput: string;
  airEquipmentInput: string;
  airPerformerInput: string;
  airApproverInput: string;
  airAcceptanceCriteria: string;
  airExceedanceAction: string;
  uvLocations: string[];
  uvBscCodes: string[];
  uvStrainAtccInput: string;
  uvStrainLabCodeInput: string;
  uvPcaLotInput: string;
  uvFrequencyInput: string;
  uvEquipmentInput: string;
  uvPerformerInput: string;
  uvApproverInput: string;
  uvAcceptanceCriteria: string;
  personnel: LabPersonnelItem[];
  onToggleTempRh: () => void;
  onToggleTemp: () => void;
  onToggleRh: () => void;
  onToggleCategory: (cat: MonitoringCategory) => void;
  onChangeTempMin: (val: string) => void;
  onChangeTempMax: (val: string) => void;
  onApplyTempPreset: (minTempC: number | null, maxTempC: number) => void;
  onChangeRhMin: (val: string) => void;
  onChangeRhMax: (val: string) => void;
  onChangeRhStrict: (strict: boolean) => void;
  onApplyRhPreset: (minRhPct: number | null, maxRhPct: number, maxRhStrict: boolean) => void;
  onChangeSurfaceZone: (zone: SurfaceZoneType) => void;
  onToggleEditSurface: () => void;
  onChangeCustomSurface: (limits: CustomSurfaceLimits | null) => void;
  onResetCustomSurface: () => void;
  onChangeSurfaceLocationSamplingMethod: (method: string) => void;
  onChangeSurfacePointsPerLocationInput: (val: string) => void;
  onUpdateSurfaceBscSamplingMethod: (index: number, method: string) => void;
  onRenameSurfaceSamplingMethod: (oldVal: string, newVal: string) => void;
  onDeleteSurfaceSamplingMethod: (deletedVal: string) => void;
  onToggleSurfaceParam: (param: string) => void;
  onSelectAllSurfaceParams: () => void;
  onClearSurfaceParams: () => void;
  onChangeSurfaceCustomParam: (val: string) => void;
  onChangeSurfaceCultureMedium: (param: string, medium: string) => void;
  onAddSurfaceLocation: () => void;
  onUpdateSurfaceLocationNote: (index: number, note: string) => void;
  onRemoveSurfaceLocation: (index: number) => void;
  onAddSurfaceBscCode: () => void;
  onUpdateSurfaceBscCode: (index: number, code: string) => void;
  onRemoveSurfaceBscCode: (index: number) => void;
  onChangeSurfaceFrequencyInput: (val: string) => void;
  onChangeSurfaceEquipmentInput: (val: string) => void;
  onChangeSurfacePerformerInput: (val: string) => void;
  onChangeSurfaceApproverInput: (val: string) => void;
  onChangeSurfaceAcceptanceCriteria: (val: string) => void;
  onChangeSurfaceExceedanceAction: (val: string) => void;
  onChangeAirZone: (zone: AirZoneType) => void;
  onToggleEditAir: () => void;
  onChangeCustomAir: (limits: CustomAirLimits | null) => void;
  onResetCustomAir: () => void;
  onChangeAirLocationSamplingMethod: (method: string) => void;
  onChangeAirPointsPerLocationInput: (val: string) => void;
  onUpdateAirBscSamplingMethod: (index: number, method: string) => void;
  onRenameAirSamplingMethod: (oldVal: string, newVal: string) => void;
  onDeleteAirSamplingMethod: (deletedVal: string) => void;
  onToggleAirParam: (param: string) => void;
  onSelectAllAirParams: () => void;
  onClearAirParams: () => void;
  onChangeAirCustomParam: (val: string) => void;
  onChangeAirCultureMedium: (param: string, medium: string) => void;
  onAddAirLocation: () => void;
  onUpdateAirLocationNote: (index: number, note: string) => void;
  onRemoveAirLocation: (index: number) => void;
  onAddAirBscCode: () => void;
  onUpdateAirBscCode: (index: number, code: string) => void;
  onRemoveAirBscCode: (index: number) => void;
  onChangeAirFrequencyInput: (val: string) => void;
  onChangeAirEquipmentInput: (val: string) => void;
  onChangeAirPerformerInput: (val: string) => void;
  onChangeAirApproverInput: (val: string) => void;
  onChangeAirAcceptanceCriteria: (val: string) => void;
  onChangeAirExceedanceAction: (val: string) => void;
  onChangeUvZone: (zone: UvZoneType) => void;
  onToggleEditUv: () => void;
  onChangeCustomUv: (limits: CustomUvLimits | null) => void;
  onResetCustomUv: () => void;
  onAddUvLocation: () => void;
  onUpdateUvLocationNote: (index: number, note: string) => void;
  onRemoveUvLocation: (index: number) => void;
  onAddUvBscCode: () => void;
  onUpdateUvBscCode: (index: number, code: string) => void;
  onRemoveUvBscCode: (index: number) => void;
  onChangeUvStrainAtccInput: (val: string) => void;
  onChangeUvStrainLabCodeInput: (val: string) => void;
  onChangeUvPcaLotInput: (val: string) => void;
  onChangeUvFrequencyInput: (val: string) => void;
  onChangeUvEquipmentInput: (val: string) => void;
  onChangeUvPerformerInput: (val: string) => void;
  onChangeUvApproverInput: (val: string) => void;
  onChangeUvAcceptanceCriteria: (val: string) => void;
  thresholdPresets: AllowableThresholdCatalog;
  onChangeThresholdPresets: (next: AllowableThresholdCatalog) => void;
  surfaceLocationConfigs?: SamplingLocationConfig[];
  onChangeSurfaceLocationConfigs?: (next: SamplingLocationConfig[]) => void;
  airLocationConfigs?: SamplingLocationConfig[];
  onChangeAirLocationConfigs?: (next: SamplingLocationConfig[]) => void;
  onApplySurfacePreset: (
    zone: SurfaceZoneType,
    limits: CustomSurfaceLimits | null,
    parameterLimits?: Record<string, string>,
    presetId?: string
  ) => void;
  onChangeSurfacePresetId?: (presetId: string) => void;
  onApplyAirPreset: (
    zone: AirZoneType,
    limits: CustomAirLimits | null,
    parameterLimits?: Record<string, string>
  ) => void;
  onApplyUvPreset: (zone: UvZoneType, limits: CustomUvLimits | null) => void;
  onChangeSurfaceParameterThreshold: (param: string, value: string) => void;
  onChangeAirParameterThreshold: (param: string, value: string) => void;
  onChangeTempRhFrequencyInput: (val: string) => void;
  onChangeTempRhEquipmentInput: (val: string) => void;
  onChangeTempRhPerformerInput: (val: string) => void;
  onChangeTempRhApproverInput: (val: string) => void;
  onChangeTempRhExceedanceAction: (val: string) => void;
  savingControlItem?: ControlItemSectionKey | null;
  controlItemSaveFeedback?: Partial<
    Record<ControlItemSectionKey, { type: 'success' | 'error'; message: string }>
  >;
  onSaveControlItem?: (section: ControlItemSectionKey) => void;
  onlySection?: ControlItemSectionKey;
  hideAssignmentRow?: boolean;
  hideSaveFooter?: boolean;
  hideHeaderSummary?: boolean;
  hideUvStrainSection?: boolean;
  hideCategoryCheckbox?: boolean;
  hidePerIndicatorThresholds?: boolean;
}

function parseNullableNum(raw: string): number | null {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : Number.NaN;
}

export const AreaControlItemsPanel: React.FC<AreaControlItemsPanelProps> = ({
  areaLabo,
  areaLabType,
  areaCategories,
  areaMonitorTemp,
  areaMonitorRh,
  tempMinInput,
  tempMaxInput,
  rhMinInput,
  rhMaxInput,
  rhMaxStrict,
  areaSurfaceZone,
  areaSurfacePresetId = '',
  areaAirZone,
  areaUvZone,
  customSurfaceLimits,
  editingSurfaceLimits,
  customAirLimits,
  editingAirLimits,
  customUvLimits,
  editingUvLimits,
  equipment,
  customEquipmentSuggestions = [],
  customPerformerSuggestions = [],
  customApproverSuggestions = [],
  customFrequencySuggestions = [],
  customUvStrainAtccSuggestions = [],
  customUvStrainLabSuggestions = [],
  customUvPcaLotSuggestions = [],
  tempRhFrequencyInput,
  tempRhEquipmentInput,
  tempRhPerformerInput,
  tempRhApproverInput,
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
  surfaceFrequencyInput,
  surfaceEquipmentInput,
  surfacePerformerInput,
  surfaceApproverInput,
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
  airFrequencyInput,
  airEquipmentInput,
  airPerformerInput,
  airApproverInput,
  airAcceptanceCriteria,
  airExceedanceAction,
  uvLocations,
  uvBscCodes,
  uvStrainAtccInput,
  uvStrainLabCodeInput,
  uvPcaLotInput,
  uvFrequencyInput,
  uvEquipmentInput,
  uvPerformerInput,
  uvApproverInput,
  uvAcceptanceCriteria,
  personnel,
  onToggleTempRh,
  onToggleTemp,
  onToggleRh,
  onToggleCategory,
  onChangeTempMin,
  onChangeTempMax,
  onApplyTempPreset,
  onChangeRhMin,
  onChangeRhMax,
  onChangeRhStrict,
  onApplyRhPreset,
  onChangeSurfaceZone,
  onToggleEditSurface,
  onChangeCustomSurface,
  onResetCustomSurface,
  onChangeSurfaceLocationSamplingMethod,
  onChangeSurfacePointsPerLocationInput,
  onUpdateSurfaceBscSamplingMethod,
  onRenameSurfaceSamplingMethod,
  onDeleteSurfaceSamplingMethod,
  onToggleSurfaceParam,
  onSelectAllSurfaceParams,
  onClearSurfaceParams,
  onChangeSurfaceCustomParam,
  onChangeSurfaceCultureMedium,
  onAddSurfaceLocation,
  onUpdateSurfaceLocationNote,
  onRemoveSurfaceLocation,
  onAddSurfaceBscCode,
  onUpdateSurfaceBscCode,
  onRemoveSurfaceBscCode,
  onChangeSurfaceFrequencyInput,
  onChangeSurfaceEquipmentInput,
  onChangeSurfacePerformerInput,
  onChangeSurfaceApproverInput,
  onChangeSurfaceAcceptanceCriteria,
  onChangeSurfaceExceedanceAction,
  onChangeAirZone,
  onToggleEditAir,
  onChangeCustomAir,
  onResetCustomAir,
  onChangeAirLocationSamplingMethod,
  onChangeAirPointsPerLocationInput,
  onUpdateAirBscSamplingMethod,
  onRenameAirSamplingMethod,
  onDeleteAirSamplingMethod,
  onToggleAirParam,
  onSelectAllAirParams,
  onClearAirParams,
  onChangeAirCustomParam,
  onChangeAirCultureMedium,
  onAddAirLocation,
  onUpdateAirLocationNote,
  onRemoveAirLocation,
  onAddAirBscCode,
  onUpdateAirBscCode,
  onRemoveAirBscCode,
  onChangeAirFrequencyInput,
  onChangeAirEquipmentInput,
  onChangeAirPerformerInput,
  onChangeAirApproverInput,
  onChangeAirAcceptanceCriteria,
  onChangeAirExceedanceAction,
  onChangeUvZone,
  onToggleEditUv,
  onChangeCustomUv,
  onResetCustomUv,
  onAddUvLocation,
  onUpdateUvLocationNote,
  onRemoveUvLocation,
  onAddUvBscCode,
  onUpdateUvBscCode,
  onRemoveUvBscCode,
  onChangeUvStrainAtccInput,
  onChangeUvStrainLabCodeInput,
  onChangeUvPcaLotInput,
  onChangeUvFrequencyInput,
  onChangeUvEquipmentInput,
  onChangeUvPerformerInput,
  onChangeUvApproverInput,
  onChangeUvAcceptanceCriteria,
  thresholdPresets,
  onChangeThresholdPresets,
  surfaceLocationConfigs,
  onChangeSurfaceLocationConfigs,
  airLocationConfigs,
  onChangeAirLocationConfigs,
  onApplySurfacePreset,
  onChangeSurfacePresetId,
  onApplyAirPreset,
  onApplyUvPreset,
  onChangeSurfaceParameterThreshold,
  onChangeAirParameterThreshold,
  onChangeTempRhFrequencyInput,
  onChangeTempRhEquipmentInput,
  onChangeTempRhPerformerInput,
  onChangeTempRhApproverInput,
  onChangeTempRhExceedanceAction,
  savingControlItem = null,
  controlItemSaveFeedback = {},
  onSaveControlItem,
  onlySection,
  hideAssignmentRow = false,
  hideSaveFooter = false,
  hideHeaderSummary = false,
  hideUvStrainSection = false,
  hideCategoryCheckbox = false,
  hidePerIndicatorThresholds = false,
}) => {
  const [customMediumModes, setCustomMediumModes] = useState<Record<string, boolean>>({});
  const [airCustomMediumModes, setAirCustomMediumModes] = useState<Record<string, boolean>>({});
  const [openThresholdManager, setOpenThresholdManager] =
    useState<ThresholdPresetCategory | null>(null);
  const [surfaceMgrLaunch, setSurfaceMgrLaunch] = useState<{
    mode?: 'add' | 'edit';
    editId?: string | null;
    key: number;
  }>({ key: 0 });
  const toggleThresholdManager = (cat: ThresholdPresetCategory) => {
    if (cat === 'surface') {
      setSurfaceMgrLaunch({ mode: undefined, editId: null, key: Date.now() });
    }
    setOpenThresholdManager((prev) => (prev === cat ? null : cat));
  };
  const [tempRhEquipmentOptions, setTempRhEquipmentOptions] = useState<string[]>(() =>
    loadTempRhEquipmentList()
  );
  type ControlRowManagerKey =
    | 'temprh-frequency'
    | 'temprh-equipment'
    | 'temprh-performer'
    | 'temprh-approver'
    | 'surface-sampling-method'
    | 'surface-culture-media'
    | 'surface-frequency'
    | 'surface-performer'
    | 'surface-approver'
    | 'air-sampling-method'
    | 'air-culture-media'
    | 'air-frequency'
    | 'air-performer'
    | 'air-approver'
    | 'uv-frequency'
    | 'uv-performer'
    | 'uv-approver'
    | null;
  const [openRowManager, setOpenRowManager] = useState<ControlRowManagerKey>(null);
  const toggleRowManager = (key: Exclude<ControlRowManagerKey, null>) => {
    setOpenRowManager((prev) => (prev === key ? null : key));
  };
  const [cultureMediaCatalog, setCultureMediaCatalog] = useState<ManagedCultureMediaCatalog>(() =>
    loadManagedCultureMediaCatalog()
  );
  const [activeCultureMediaParam, setActiveCultureMediaParam] = useState<string>('TPC');
  const handleChangeCultureMediaCatalog = (next: ManagedCultureMediaCatalog) => {
    setCultureMediaCatalog(next);
    saveManagedCultureMediaCatalog(next);
  };
  const openCultureMediaManagerFor = (section: 'surface' | 'air', param?: string) => {
    const key: Exclude<ControlRowManagerKey, null> =
      section === 'surface' ? 'surface-culture-media' : 'air-culture-media';
    if (param) {
      if (openRowManager === key && activeCultureMediaParam === param) {
        setOpenRowManager(null);
      } else {
        setActiveCultureMediaParam(param);
        setOpenRowManager(key);
      }
      return;
    }
    if (openRowManager === key) {
      setOpenRowManager(null);
      return;
    }
    const sectionParams = section === 'surface' ? selectedMicroParams : selectedAirMicroParams;
    if (sectionParams.length > 0 && !sectionParams.includes(activeCultureMediaParam)) {
      setActiveCultureMediaParam(sectionParams[0]);
    }
    setOpenRowManager(key);
  };
  const handleRenameCultureMediumAcrossItems = (
    param: string,
    oldMedium: string,
    newMedium: string
  ) => {
    const prevSurfaceVal =
      surfaceCultureMedia[param] ?? getManagedDefaultCultureMedium(cultureMediaCatalog, param);
    if (surfaceSelectedParams.includes(param) && prevSurfaceVal === oldMedium) {
      onChangeSurfaceCultureMedium(param, newMedium);
    }
    const prevAirVal =
      airCultureMedia[param] ?? getManagedDefaultCultureMedium(cultureMediaCatalog, param);
    if (airSelectedParams.includes(param) && prevAirVal === oldMedium) {
      onChangeAirCultureMedium(param, newMedium);
    }
  };
  const handleDeleteCultureMediumAcrossItems = (
    param: string,
    deletedMedium: string,
    fallbackMedium: string
  ) => {
    if (surfaceCultureMedia[param] === deletedMedium) {
      onChangeSurfaceCultureMedium(param, fallbackMedium);
      if (fallbackMedium) {
        setCustomMediumModes((prev) => ({ ...prev, [param]: false }));
      }
    }
    if (airCultureMedia[param] === deletedMedium) {
      onChangeAirCultureMedium(param, fallbackMedium);
      if (fallbackMedium) {
        setAirCustomMediumModes((prev) => ({ ...prev, [param]: false }));
      }
    }
  };
  const handleQuickSaveCustomMedium = (
    section: 'surface' | 'air',
    param: string,
    rawMedium: string
  ) => {
    const result = addCultureMediumOption(cultureMediaCatalog, param, rawMedium);
    if (!result.ok || !result.item) return;
    handleChangeCultureMediaCatalog(result.catalog);
    if (section === 'surface') {
      onChangeSurfaceCultureMedium(param, result.item);
      setCustomMediumModes((prev) => ({ ...prev, [param]: false }));
    } else {
      onChangeAirCultureMedium(param, result.item);
      setAirCustomMediumModes((prev) => ({ ...prev, [param]: false }));
    }
  };
  const handleChangeTempRhEquipmentOptions = (next: string[]) => {
    setTempRhEquipmentOptions(next);
    saveTempRhEquipmentList(next);
  };
  const hasTempRh = areaMonitorTemp || areaMonitorRh;
  const hasSurface = areaCategories.includes('surface_micro');
  const selectedMicroParams = useMemo(
    () => surfaceSelectedParams.filter(isMicrobiologicalParameter),
    [surfaceSelectedParams]
  );
  const hasAir = areaCategories.includes('air_micro');
  const selectedAirMicroParams = useMemo(
    () => airSelectedParams.filter(isMicrobiologicalParameter),
    [airSelectedParams]
  );
  const hasUv = areaCategories.includes('uv_efficacy');

  const enabledCount =
    (hasTempRh ? 1 : 0) +
    (hasSurface ? 1 : 0) +
    (hasAir ? 1 : 0) +
    (hasUv ? 1 : 0);

  const parsedTempMin = parseNullableNum(tempMinInput);
  const parsedTempMax = parseNullableNum(tempMaxInput);
  const parsedRhMin = parseNullableNum(rhMinInput);
  const parsedRhMax = parseNullableNum(rhMaxInput);

  const activeTempPresetId = useMemo(
    () =>
      matchTempPresetId(
        thresholdPresets.temperature,
        parsedTempMin !== null && Number.isNaN(parsedTempMin) ? undefined : parsedTempMin,
        parsedTempMax !== null && Number.isNaN(parsedTempMax) ? undefined : parsedTempMax
      ),
    [thresholdPresets.temperature, parsedTempMin, parsedTempMax]
  );

  const activeRhPresetId = useMemo(
    () =>
      matchHumidityPresetId(
        thresholdPresets.humidity,
        parsedRhMin !== null && Number.isNaN(parsedRhMin) ? undefined : parsedRhMin,
        parsedRhMax !== null && Number.isNaN(parsedRhMax) ? undefined : parsedRhMax,
        rhMaxStrict
      ),
    [thresholdPresets.humidity, parsedRhMin, parsedRhMax, rhMaxStrict]
  );

  const tempSummary =
    parsedTempMax !== null && !Number.isNaN(parsedTempMax)
      ? formatTemperatureLimitShort(
          parsedTempMin !== null && !Number.isNaN(parsedTempMin) ? parsedTempMin : null,
          parsedTempMax
        )
      : 'Chưa nhập ngưỡng';

  const rhSummary =
    parsedRhMax !== null && !Number.isNaN(parsedRhMax)
      ? formatHumidityLimitShort(
          parsedRhMin !== null && !Number.isNaN(parsedRhMin) ? parsedRhMin : null,
          parsedRhMax,
          rhMaxStrict
        )
      : 'Chưa nhập ngưỡng';

  const surfaceEffectiveLimits = customSurfaceLimits || getDefaultSurfaceLimits(areaSurfaceZone);
  const airEffectiveLimits = customAirLimits || getDefaultAirLimits(areaAirZone);
  const uvEffectiveLimits = customUvLimits || getDefaultUvLimits(areaUvZone);

  const surfaceModes = useMemo(
    () => getActiveMicroParamModes(surfaceSelectedParams, surfaceCustomParam),
    [surfaceSelectedParams, surfaceCustomParam]
  );
  const airModes = useMemo(
    () => getActiveMicroParamModes(airSelectedParams, airCustomParam),
    [airSelectedParams, airCustomParam]
  );

  const surfaceSummaryText = useMemo(
    () =>
      formatSurfaceThresholdSummary(
        surfaceEffectiveLimits,
        surfaceSelectedParams,
        surfaceParameterThresholds,
        surfaceCustomParam
      ),
    [surfaceEffectiveLimits, surfaceSelectedParams, surfaceParameterThresholds, surfaceCustomParam]
  );

  const airSummaryText = useMemo(
    () =>
      formatAirThresholdSummary(
        airEffectiveLimits,
        airSelectedParams,
        airParameterThresholds,
        airCustomParam
      ),
    [airEffectiveLimits, airSelectedParams, airParameterThresholds, airCustomParam]
  );

  const activeSurfacePresetId = useMemo(
    () =>
      matchSurfacePresetId(
        thresholdPresets.surface,
        surfaceEffectiveLimits,
        areaSurfaceZone,
        surfaceSelectedParams,
        surfaceParameterThresholds,
        surfaceCustomParam,
        areaSurfacePresetId || undefined
      ),
    [
      thresholdPresets.surface,
      surfaceEffectiveLimits,
      areaSurfaceZone,
      surfaceSelectedParams,
      surfaceParameterThresholds,
      surfaceCustomParam,
      areaSurfacePresetId,
    ]
  );

  const activeAirPresetId = useMemo(
    () =>
      matchAirPresetId(
        thresholdPresets.air,
        airEffectiveLimits,
        areaAirZone,
        airSelectedParams,
        airParameterThresholds,
        airCustomParam
      ),
    [
      thresholdPresets.air,
      airEffectiveLimits,
      areaAirZone,
      airSelectedParams,
      airParameterThresholds,
      airCustomParam,
    ]
  );

  const activeUvPresetId = useMemo(
    () => matchUvPresetId(thresholdPresets.uv, uvEffectiveLimits, areaUvZone),
    [thresholdPresets.uv, uvEffectiveLimits, areaUvZone]
  );

  const tempRhEquipmentGroups = useMemo(
    () => groupEquipmentForTempRhSelect(equipment, areaLabType),
    [equipment, areaLabType]
  );
  const tempRhSopSuggestions = useMemo(
    () => getSopExceedanceSuggestionsForCategories(['temp_rh']),
    []
  );
  const surfaceSopSuggestions = useMemo(
    () => getSopExceedanceSuggestionsForCategories(['surface_micro']),
    []
  );
  const airSopSuggestions = useMemo(
    () => getSopExceedanceSuggestionsForCategories(['air_micro']),
    []
  );
  const surfaceAcceptanceSuggestions = useMemo(
    () =>
      buildAcceptanceCriteriaSuggestions(
        'surface_micro',
        thresholdPresets.surface.map((preset) => ({
          id: preset.id,
          label: formatSurfacePresetOptionLabel(preset, surfaceSelectedParams, surfaceCustomParam),
        }))
      ),
    [thresholdPresets.surface, surfaceSelectedParams, surfaceCustomParam]
  );
  const selectedSurfacePresets = useMemo(
    () =>
      thresholdPresets.surface.filter((p) =>
        Boolean(
          findMatchingSurfacePresetLabel(
            surfaceAcceptanceCriteria,
            p,
            surfaceSelectedParams,
            surfaceCustomParam
          )
        )
      ),
    [thresholdPresets.surface, surfaceAcceptanceCriteria, surfaceSelectedParams, surfaceCustomParam]
  );
  const airAcceptanceSuggestions = useMemo(
    () =>
      buildAcceptanceCriteriaSuggestions(
        'air_micro',
        thresholdPresets.air.map((preset) => ({
          id: preset.id,
          label: formatAirPresetOptionLabel(preset, airSelectedParams, airCustomParam),
        }))
      ),
    [thresholdPresets.air, airSelectedParams, airCustomParam]
  );
  const selectedAirPresets = useMemo(
    () =>
      thresholdPresets.air.filter((p) =>
        Boolean(
          findMatchingAirPresetLabel(
            airAcceptanceCriteria,
            p,
            airSelectedParams,
            airCustomParam
          )
        )
      ),
    [thresholdPresets.air, airAcceptanceCriteria, airSelectedParams, airCustomParam]
  );
  const uvAcceptanceSuggestions = useMemo(
    () =>
      buildAcceptanceCriteriaSuggestions(
        'uv_efficacy',
        thresholdPresets.uv.map((preset) => ({
          id: preset.id,
          label: formatUvPresetOptionLabel(preset),
        }))
      ),
    [thresholdPresets.uv]
  );
  const performerGroups = useMemo(
    () => groupPersonnelForRoleSelect(personnel, 'staff', areaLabo),
    [personnel, areaLabo]
  );
  const approverGroups = useMemo(
    () => groupPersonnelForRoleSelect(personnel, 'head_of_dept', areaLabo),
    [personnel, areaLabo]
  );

  const bscCabinetSuggestions = useMemo(
    () => equipment.filter((eq) => eq.equipmentKind === 'bsc_cabinet'),
    [equipment]
  );

  const equipmentSuggestionOptions = useMemo(
    () =>
      collectUniqueAssignmentNames([
        ...tempRhEquipmentGroups.preferred.map((eq) =>
          formatEquipmentDisplayLabel(eq.code, eq.name)
        ),
        ...tempRhEquipmentGroups.others.map((eq) =>
          formatEquipmentDisplayLabel(eq.code, eq.name)
        ),
        ...customEquipmentSuggestions,
      ]),
    [tempRhEquipmentGroups, customEquipmentSuggestions]
  );

  const performerSuggestionOptions = useMemo(
    () =>
      collectUniqueAssignmentNames([
        ...performerGroups.preferred.map((p) => p.fullName),
        ...performerGroups.others.map((p) => p.fullName),
        ...customPerformerSuggestions,
      ]),
    [performerGroups, customPerformerSuggestions]
  );

  const approverSuggestionOptions = useMemo(
    () =>
      collectUniqueAssignmentNames([
        ...approverGroups.preferred.map((p) => p.fullName),
        ...approverGroups.others.map((p) => p.fullName),
        ...customApproverSuggestions,
      ]),
    [approverGroups, customApproverSuggestions]
  );

  const uvStrainAtccSuggestionOptions = useMemo(
    () =>
      collectUniqueAssignmentNames([
        ...PRESET_UV_STRAIN_ATCC_CODES,
        ...customUvStrainAtccSuggestions,
      ]),
    [customUvStrainAtccSuggestions]
  );

  const uvStrainLabSuggestionOptions = useMemo(
    () => collectUniqueAssignmentNames(customUvStrainLabSuggestions),
    [customUvStrainLabSuggestions]
  );

  const uvPcaLotSuggestionOptions = useMemo(
    () => collectUniqueAssignmentNames(customUvPcaLotSuggestions),
    [customUvPcaLotSuggestions]
  );

  const [frequencyOptions, setFrequencyOptions] = useState<string[]>(() =>
    loadManagedFieldOptions('frequency', DEFAULT_FREQUENCY_OPTIONS)
  );
  const [performerOptions, setPerformerOptions] = useState<string[]>(() =>
    loadManagedFieldOptions('performer', performerSuggestionOptions)
  );
  const [approverOptions, setApproverOptions] = useState<string[]>(() =>
    loadManagedFieldOptions('approver', approverSuggestionOptions)
  );
  const [surfaceSamplingMethodOptions, setSurfaceSamplingMethodOptions] = useState<string[]>(() =>
    loadManagedFieldOptions('surface_sampling_method', DEFAULT_SURFACE_SAMPLING_METHOD_OPTIONS)
  );
  const [airSamplingMethodOptions, setAirSamplingMethodOptions] = useState<string[]>(() =>
    loadManagedFieldOptions('air_sampling_method', DEFAULT_AIR_SAMPLING_METHOD_OPTIONS)
  );

  const handleChangeFrequencyOptions = (next: string[]) => {
    setFrequencyOptions(next);
    saveManagedFieldOptions('frequency', next);
  };
  const handleChangePerformerOptions = (next: string[]) => {
    setPerformerOptions(next);
    saveManagedFieldOptions('performer', next);
  };
  const handleChangeApproverOptions = (next: string[]) => {
    setApproverOptions(next);
    saveManagedFieldOptions('approver', next);
  };
  const handleChangeSurfaceSamplingMethodOptions = (next: string[]) => {
    setSurfaceSamplingMethodOptions(next);
    saveManagedFieldOptions('surface_sampling_method', next);
  };
  const handleChangeAirSamplingMethodOptions = (next: string[]) => {
    setAirSamplingMethodOptions(next);
    saveManagedFieldOptions('air_sampling_method', next);
  };

  const renameFrequencyAcrossItems = (oldVal: string, newVal: string) => {
    if (tempRhFrequencyInput === oldVal) onChangeTempRhFrequencyInput(newVal);
    if (surfaceFrequencyInput === oldVal) onChangeSurfaceFrequencyInput(newVal);
    if (airFrequencyInput === oldVal) onChangeAirFrequencyInput(newVal);
    if (uvFrequencyInput === oldVal) onChangeUvFrequencyInput(newVal);
  };
  const deleteFrequencyAcrossItems = (deletedVal: string) => {
    if (tempRhFrequencyInput === deletedVal) onChangeTempRhFrequencyInput('');
    if (surfaceFrequencyInput === deletedVal) onChangeSurfaceFrequencyInput('');
    if (airFrequencyInput === deletedVal) onChangeAirFrequencyInput('');
    if (uvFrequencyInput === deletedVal) onChangeUvFrequencyInput('');
  };

  const renamePerformerAcrossItems = (oldVal: string, newVal: string) => {
    if (tempRhPerformerInput === oldVal) onChangeTempRhPerformerInput(newVal);
    if (surfacePerformerInput === oldVal) onChangeSurfacePerformerInput(newVal);
    if (airPerformerInput === oldVal) onChangeAirPerformerInput(newVal);
    if (uvPerformerInput === oldVal) onChangeUvPerformerInput(newVal);
  };
  const deletePerformerAcrossItems = (deletedVal: string) => {
    if (tempRhPerformerInput === deletedVal) onChangeTempRhPerformerInput('');
    if (surfacePerformerInput === deletedVal) onChangeSurfacePerformerInput('');
    if (airPerformerInput === deletedVal) onChangeAirPerformerInput('');
    if (uvPerformerInput === deletedVal) onChangeUvPerformerInput('');
  };

  const renameApproverAcrossItems = (oldVal: string, newVal: string) => {
    if (tempRhApproverInput === oldVal) onChangeTempRhApproverInput(newVal);
    if (surfaceApproverInput === oldVal) onChangeSurfaceApproverInput(newVal);
    if (airApproverInput === oldVal) onChangeAirApproverInput(newVal);
    if (uvApproverInput === oldVal) onChangeUvApproverInput(newVal);
  };
  const deleteApproverAcrossItems = (deletedVal: string) => {
    if (tempRhApproverInput === deletedVal) onChangeTempRhApproverInput('');
    if (surfaceApproverInput === deletedVal) onChangeSurfaceApproverInput('');
    if (airApproverInput === deletedVal) onChangeAirApproverInput('');
    if (uvApproverInput === deletedVal) onChangeUvApproverInput('');
  };

  const renderManagedDroplistField = (params: {
    id: string;
    label: string;
    emptyOptionLabel: string;
    managerKey: Exclude<ControlRowManagerKey, null>;
    value: string;
    options: string[];
    onChange: (next: string) => void;
    toggleTestId?: string;
  }) => {
    const isOpen = openRowManager === params.managerKey;
    return (
      <div>
        <div className="flex items-center justify-between gap-1 mb-1">
          <label
            htmlFor={params.id}
            className="block text-[11px] font-medium text-slate-600 truncate"
          >
            {params.label}
          </label>
          <button
            type="button"
            data-testid={params.toggleTestId || `toggle-mgr-${params.managerKey}`}
            aria-expanded={isOpen}
            onClick={() => toggleRowManager(params.managerKey)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
            <span>{isOpen ? 'Đóng' : 'Quản lý'}</span>
          </button>
        </div>
        <select
          id={params.id}
          value={params.value}
          onChange={(e) => params.onChange(e.target.value)}
          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
        >
          <option value="">{params.emptyOptionLabel}</option>
          {params.value && !params.options.includes(params.value) && (
            <option value={params.value}>{params.value}</option>
          )}
          {params.options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      </div>
    );
  };

  const renderControlRowManager = (itemKey: 'temprh' | 'surface' | 'air' | 'uv') => {
    const freqValueMap = {
      temprh: tempRhFrequencyInput,
      surface: surfaceFrequencyInput,
      air: airFrequencyInput,
      uv: uvFrequencyInput,
    };
    const freqChangeMap = {
      temprh: onChangeTempRhFrequencyInput,
      surface: onChangeSurfaceFrequencyInput,
      air: onChangeAirFrequencyInput,
      uv: onChangeUvFrequencyInput,
    };
    const perfValueMap = {
      temprh: tempRhPerformerInput,
      surface: surfacePerformerInput,
      air: airPerformerInput,
      uv: uvPerformerInput,
    };
    const perfChangeMap = {
      temprh: onChangeTempRhPerformerInput,
      surface: onChangeSurfacePerformerInput,
      air: onChangeAirPerformerInput,
      uv: onChangeUvPerformerInput,
    };
    const apprValueMap = {
      temprh: tempRhApproverInput,
      surface: surfaceApproverInput,
      air: airApproverInput,
      uv: uvApproverInput,
    };
    const apprChangeMap = {
      temprh: onChangeTempRhApproverInput,
      surface: onChangeSurfaceApproverInput,
      air: onChangeAirApproverInput,
      uv: onChangeUvApproverInput,
    };

    if (itemKey === 'temprh' && openRowManager === 'temprh-equipment') {
      return (
        <div className="col-span-full">
          <TempRhEquipmentManager
            options={tempRhEquipmentOptions}
            selectedValue={tempRhEquipmentInput}
            onChangeOptions={handleChangeTempRhEquipmentOptions}
            onSelectValue={onChangeTempRhEquipmentInput}
            onClose={() => setOpenRowManager(null)}
          />
        </div>
      );
    }

    if (openRowManager === `${itemKey}-frequency`) {
      return (
        <div className="col-span-full">
          <ManagedFieldOptionsManager
            fieldKind="frequency"
            title="Quản lý danh sách Tần suất thực hiện"
            fieldLabel="Tần suất thực hiện"
            addPlaceholder="Thêm tần suất mới (VD: 2 lần/tuần, Mỗi sáng Thứ 2...)"
            options={frequencyOptions}
            defaultOptions={DEFAULT_FREQUENCY_OPTIONS}
            selectedValue={freqValueMap[itemKey]}
            testIdPrefix={`${itemKey}-frequency`}
            onChangeOptions={handleChangeFrequencyOptions}
            onSelectValue={freqChangeMap[itemKey]}
            onRenameValueAcrossItems={renameFrequencyAcrossItems}
            onDeleteValueAcrossItems={deleteFrequencyAcrossItems}
            onClose={() => setOpenRowManager(null)}
          />
        </div>
      );
    }

    if (openRowManager === `${itemKey}-performer`) {
      return (
        <div className="col-span-full">
          <ManagedFieldOptionsManager
            fieldKind="performer"
            title="Quản lý danh sách Người thực hiện"
            fieldLabel="Người thực hiện"
            addPlaceholder="Thêm họ tên người thực hiện mới..."
            options={performerOptions}
            defaultOptions={performerSuggestionOptions}
            selectedValue={perfValueMap[itemKey]}
            testIdPrefix={`${itemKey}-performer`}
            onChangeOptions={handleChangePerformerOptions}
            onSelectValue={perfChangeMap[itemKey]}
            onRenameValueAcrossItems={renamePerformerAcrossItems}
            onDeleteValueAcrossItems={deletePerformerAcrossItems}
            onClose={() => setOpenRowManager(null)}
          />
        </div>
      );
    }

    if (openRowManager === `${itemKey}-approver`) {
      return (
        <div className="col-span-full">
          <ManagedFieldOptionsManager
            fieldKind="approver"
            title="Quản lý danh sách Người phê duyệt"
            fieldLabel="Người phê duyệt"
            addPlaceholder="Thêm họ tên người phê duyệt mới..."
            options={approverOptions}
            defaultOptions={approverSuggestionOptions}
            selectedValue={apprValueMap[itemKey]}
            testIdPrefix={`${itemKey}-approver`}
            onChangeOptions={handleChangeApproverOptions}
            onSelectValue={apprChangeMap[itemKey]}
            onRenameValueAcrossItems={renameApproverAcrossItems}
            onDeleteValueAcrossItems={deleteApproverAcrossItems}
            onClose={() => setOpenRowManager(null)}
          />
        </div>
      );
    }

    return null;
  };

  const renderControlItemSaveFooter = (
    section: ControlItemSectionKey,
    sectionTitle: string,
    extraClassName = ''
  ) => {
    if (!onSaveControlItem || hideSaveFooter) return null;
    const isSavingThis = savingControlItem === section;
    const feedback = controlItemSaveFeedback[section];
    return (
      <div
        data-testid={`control-item-save-footer-${section}`}
        className={`${extraClassName} pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2`.trim()}
      >
        <div
          data-testid={`control-item-feedback-${section}`}
          className="text-[11px] min-w-0 flex-1"
        >
          {feedback ? (
            feedback.type === 'success' ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded px-2 py-1">
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{feedback.message}</span>
              </span>
            ) : (
              <span
                role="alert"
                className="inline-flex items-center gap-1.5 font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded px-2 py-1"
              >
                <span>{feedback.message}</span>
              </span>
            )
          ) : (
            <span className="text-slate-500">
              Lưu riêng cấu hình hạng mục {sectionTitle} vào khu vực đang chọn.
            </span>
          )}
        </div>
        <button
          type="button"
          data-testid={`save-control-item-${section}`}
          disabled={isSavingThis}
          onClick={() => onSaveControlItem(section)}
          aria-label={`Lưu dữ liệu ${sectionTitle}`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <Save className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isSavingThis ? 'Đang lưu...' : 'Lưu dữ liệu'}</span>
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <datalist id="bsc-cabinet-codes-datalist">
        {bscCabinetSuggestions.map((eq) => (
          <option key={eq.id} value={eq.code}>
            {eq.name}
          </option>
        ))}
      </datalist>
      <datalist id="catalog-equipment-datalist">
        {equipmentSuggestionOptions.map((label) => (
          <option key={label} value={label} />
        ))}
      </datalist>
      <datalist id="uv-strain-atcc-datalist">
        {uvStrainAtccSuggestionOptions.map((code) => (
          <option key={code} value={code} />
        ))}
      </datalist>
      <datalist id="uv-strain-lab-datalist">
        {uvStrainLabSuggestionOptions.map((code) => (
          <option key={code} value={code} />
        ))}
      </datalist>
      <datalist id="uv-pca-lot-datalist">
        {uvPcaLotSuggestionOptions.map((lot) => (
          <option key={lot} value={lot} />
        ))}
      </datalist>
      {/* Section A: Dedicated per-category control items & tailored allowable thresholds */}
      <div data-testid="area-control-items-panel" className="space-y-2.5">
        {!hideHeaderSummary && (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <span className="text-xs font-semibold text-slate-800">
              {onlySection
                ? 'Cấu hình hạng mục & Ngưỡng cho phép'
                : 'Hạng mục kiểm soát & Ngưỡng cho phép tương ứng'}
            </span>
            <span className="ml-2 text-[11px] text-slate-500">
              {onlySection
                ? 'Bật áp dụng và thiết lập ngưỡng, thiết bị, nhân sự riêng cho hạng mục đang chọn'
                : 'Bật từng hạng mục cần kiểm soát và chọn ngưỡng cho phép phù hợp'}
            </span>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-slate-500">
            {onlySection
              ? (onlySection === 'temp_rh'
                  ? hasTempRh
                  : onlySection === 'surface_micro'
                  ? hasSurface
                  : onlySection === 'air_micro'
                  ? hasAir
                  : hasUv)
                ? 'Đang áp dụng'
                : 'Chưa áp dụng'
              : `Đã bật ${enabledCount}/4 hạng mục`}
          </span>
        </div>
        )}

        {/* Row 1: Unified Temperature & Humidity card */}
        {(!onlySection || onlySection === 'temp_rh') && (
        <div
          data-testid="control-item-card-temp-rh"
          className={`rounded-md border transition-colors ${
            hasTempRh
              ? 'bg-white border-teal-300'
              : 'bg-white/70 border-slate-200'
          }`}
        >
          <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            {hideCategoryCheckbox ? (
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 min-w-0">
                <span className="truncate">Nhiệt độ &amp; Độ ẩm (°C / %RH)</span>
                <span className="font-mono text-[10px] font-normal text-slate-400 shrink-0">
                  BMCL 05/23
                </span>
              </div>
            ) : (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer min-w-0">
                <input
                  type="checkbox"
                  checked={hasTempRh}
                  onChange={onToggleTempRh}
                  className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700 shrink-0"
                />
                <span className="truncate">Nhiệt độ &amp; Độ ẩm (°C / %RH)</span>
                <span className="font-mono text-[10px] font-normal text-slate-400 shrink-0">
                  BMCL 05/23
                </span>
              </label>
            )}
            <span
              className={`text-[11px] font-mono tabular-nums shrink-0 ${
                hasTempRh ? 'text-teal-800 font-medium' : 'text-slate-400'
              }`}
            >
              {hasTempRh
                ? [areaMonitorTemp ? tempSummary : null, areaMonitorRh ? rhSummary : null]
                    .filter(Boolean)
                    .join(' · ')
                : 'Chưa áp dụng'}
            </span>
          </div>

          {(hideCategoryCheckbox || hasTempRh) && (
            <div className="px-3.5 pb-3.5 pt-3 border-t border-slate-100 grid grid-cols-2 gap-3 sm:gap-4">
              {/* Sub-column 1: Nhiệt độ (°C) */}
              <div className="min-w-0 space-y-2.5 pr-3 sm:pr-4 border-r border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-800 cursor-pointer">
                    <input
                      id="cat-enable-temp"
                      type="checkbox"
                      checked={areaMonitorTemp}
                      onChange={onToggleTemp}
                      className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700"
                    />
                    <span>Nhiệt độ (°C)</span>
                  </label>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {areaMonitorTemp ? tempSummary : 'Tắt'}
                  </span>
                </div>

                {areaMonitorTemp && (
                  <>
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label
                          htmlFor="cat-temp-preset"
                          className="block text-[11px] font-medium text-slate-600"
                        >
                          Ngưỡng nhiệt độ cho phép
                        </label>
                        <button
                          type="button"
                          data-testid="toggle-threshold-mgr-temperature"
                          aria-expanded={openThresholdManager === 'temperature'}
                          onClick={() => toggleThresholdManager('temperature')}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                        >
                          <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                          <span>
                            {openThresholdManager === 'temperature' ? 'Đóng quản lý' : 'Quản lý ngưỡng'}
                          </span>
                        </button>
                      </div>
                      <select
                        id="cat-temp-preset"
                        value={activeTempPresetId}
                        onChange={(e) => {
                          const preset = thresholdPresets.temperature.find(
                            (p) => p.id === e.target.value
                          );
                          if (preset) {
                            onApplyTempPreset(preset.minTempC, preset.maxTempC);
                          }
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                      >
                        {thresholdPresets.temperature.map((preset) => (
                          <option key={preset.id} value={preset.id}>
                            {formatTempPresetOptionLabel(preset)}
                          </option>
                        ))}
                        <option value="custom">Tùy chỉnh giá trị min / max...</option>
                      </select>
                      {openThresholdManager === 'temperature' && (
                        <ThresholdPresetManager
                          category="temperature"
                          catalog={thresholdPresets}
                          activePresetId={activeTempPresetId}
                          onChangeCatalog={onChangeThresholdPresets}
                          onSelectPreset={(preset) => {
                            const p = preset as TemperatureThresholdPreset;
                            onApplyTempPreset(p.minTempC, p.maxTempC);
                          }}
                          onClose={() => setOpenThresholdManager(null)}
                        />
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="cat-temp-min"
                          className="block text-[11px] text-slate-600 mb-1"
                        >
                          Nhiệt độ min (°C)
                        </label>
                        <input
                          id="cat-temp-min"
                          type="number"
                          step="0.5"
                          value={tempMinInput}
                          onChange={(e) => onChangeTempMin(e.target.value)}
                          placeholder="Không giới hạn"
                          className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="cat-temp-max"
                          className="block text-[11px] text-slate-600 mb-1"
                        >
                          Nhiệt độ max (°C)
                        </label>
                        <input
                          id="cat-temp-max"
                          type="number"
                          step="0.5"
                          value={tempMaxInput}
                          onChange={(e) => onChangeTempMax(e.target.value)}
                          placeholder="VD: 27"
                          className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Sub-column 2: Độ ẩm (%RH) */}
              <div className="min-w-0 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-800 cursor-pointer">
                    <input
                      id="cat-enable-rh"
                      type="checkbox"
                      checked={areaMonitorRh}
                      onChange={onToggleRh}
                      className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700"
                    />
                    <span>Độ ẩm (%RH)</span>
                  </label>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {areaMonitorRh ? rhSummary : 'Tắt'}
                  </span>
                </div>

                {areaMonitorRh && (
                  <>
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label
                          htmlFor="cat-rh-preset"
                          className="block text-[11px] font-medium text-slate-600"
                        >
                          Ngưỡng độ ẩm cho phép
                        </label>
                        <button
                          type="button"
                          data-testid="toggle-threshold-mgr-humidity"
                          aria-expanded={openThresholdManager === 'humidity'}
                          onClick={() => toggleThresholdManager('humidity')}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                        >
                          <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                          <span>
                            {openThresholdManager === 'humidity' ? 'Đóng quản lý' : 'Quản lý ngưỡng'}
                          </span>
                        </button>
                      </div>
                      <select
                        id="cat-rh-preset"
                        value={activeRhPresetId}
                        onChange={(e) => {
                          const preset = thresholdPresets.humidity.find(
                            (p) => p.id === e.target.value
                          );
                          if (preset) {
                            onApplyRhPreset(preset.minRhPct, preset.maxRhPct, preset.maxRhStrict);
                          }
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                      >
                        {thresholdPresets.humidity.map((preset) => (
                          <option key={preset.id} value={preset.id}>
                            {formatHumidityPresetOptionLabel(preset)}
                          </option>
                        ))}
                        <option value="custom">Tùy chỉnh giá trị min / max...</option>
                      </select>
                      {openThresholdManager === 'humidity' && (
                        <ThresholdPresetManager
                          category="humidity"
                          catalog={thresholdPresets}
                          activePresetId={activeRhPresetId}
                          onChangeCatalog={onChangeThresholdPresets}
                          onSelectPreset={(preset) => {
                            const p = preset as HumidityThresholdPreset;
                            onApplyRhPreset(p.minRhPct, p.maxRhPct, p.maxRhStrict);
                          }}
                          onClose={() => setOpenThresholdManager(null)}
                        />
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="cat-rh-min"
                          className="block text-[11px] text-slate-600 mb-1"
                        >
                          Độ ẩm min (%RH)
                        </label>
                        <input
                          id="cat-rh-min"
                          type="number"
                          step="1"
                          value={rhMinInput}
                          onChange={(e) => onChangeRhMin(e.target.value)}
                          placeholder="Không giới hạn"
                          className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="cat-rh-max"
                          className="block text-[11px] text-slate-600 mb-1"
                        >
                          Độ ẩm max (%RH)
                        </label>
                        <input
                          id="cat-rh-max"
                          type="number"
                          step="1"
                          value={rhMaxInput}
                          onChange={(e) => onChangeRhMax(e.target.value)}
                          placeholder="VD: 70"
                          className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                      <input
                        id="cat-rh-strict"
                        type="checkbox"
                        checked={rhMaxStrict}
                        onChange={(e) => onChangeRhStrict(e.target.checked)}
                        className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700"
                      />
                      <span>Nghiêm ngặt (&lt; RH max)</span>
                    </label>
                  </>
                )}
              </div>

              {/* Temp/RH item-level Frequency, Equipment, Performer & Approver (Direct Input + Autocomplete) */}
              {!hideAssignmentRow && (
              <div
                data-testid="temprh-equipment-personnel-row"
                className="col-span-2 pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
              >
                {renderManagedDroplistField({
                  id: 'cat-temprh-frequency',
                  label: 'Tần suất thực hiện',
                  emptyOptionLabel: '— Chọn tần suất —',
                  managerKey: 'temprh-frequency',
                  value: tempRhFrequencyInput,
                  options: frequencyOptions,
                  onChange: onChangeTempRhFrequencyInput,
                })}

                {renderManagedDroplistField({
                  id: 'cat-temprh-equipment',
                  label: 'Thiết bị đo',
                  emptyOptionLabel: '— Chọn thiết bị đo —',
                  managerKey: 'temprh-equipment',
                  value: tempRhEquipmentInput,
                  options: tempRhEquipmentOptions,
                  onChange: onChangeTempRhEquipmentInput,
                  toggleTestId: 'toggle-temprh-eq-mgr',
                })}

                {renderManagedDroplistField({
                  id: 'cat-temprh-performer',
                  label: 'Người thực hiện',
                  emptyOptionLabel: '— Chọn người thực hiện —',
                  managerKey: 'temprh-performer',
                  value: tempRhPerformerInput,
                  options: performerOptions,
                  onChange: onChangeTempRhPerformerInput,
                })}

                {renderManagedDroplistField({
                  id: 'cat-temprh-approver',
                  label: 'Người phê duyệt',
                  emptyOptionLabel: '— Chọn người phê duyệt —',
                  managerKey: 'temprh-approver',
                  value: tempRhApproverInput,
                  options: approverOptions,
                  onChange: onChangeTempRhApproverInput,
                })}

                {renderControlRowManager('temprh')}
              </div>
              )}

              {/* Temp/RH SOP-linked Exceedance Action */}
              <div
                data-testid="temprh-exceedance-action-section"
                className="col-span-2 pt-3 border-t border-slate-100 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="cat-temprh-exceedance-action"
                    className="block text-[11px] font-medium text-slate-700"
                  >
                    Biện pháp xử lý khi vượt ngưỡng{' '}
                    <span className="font-normal text-slate-500">
                      (gợi ý liên kết từ Quy trình theo Hạng mục kiểm soát Nhiệt độ &amp; Độ ẩm)
                    </span>
                  </label>
                  <div className="inline-flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeTempRhExceedanceAction(
                          applyAllExceedanceSuggestions(
                            tempRhExceedanceAction,
                            tempRhSopSuggestions
                          )
                        )
                      }
                      className="font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                    >
                      Chọn tất cả gợi ý
                    </button>
                    {tempRhExceedanceAction.trim().length > 0 && (
                      <button
                        type="button"
                        onClick={() => onChangeTempRhExceedanceAction('')}
                        className="text-slate-500 hover:text-rose-700 whitespace-nowrap"
                      >
                        Xóa
                      </button>
                    )}
                  </div>
                </div>

                <div
                  data-testid="temprh-sop-action-suggestions"
                  className="bg-slate-50/70 border border-slate-200 rounded-md overflow-hidden"
                >
                  <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                    <span>
                      Quy trình liên kết:{' '}
                      <span className="font-medium text-teal-800">
                        Nhiệt độ &amp; Độ ẩm (BMCL 05/23)
                      </span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {tempRhSopSuggestions.length} gợi ý khắc phục
                    </span>
                  </div>
                  <div className="p-2 space-y-1.5">
                    {tempRhSopSuggestions.map((suggestion) => {
                      const checked = hasExceedanceSuggestion(
                        tempRhExceedanceAction,
                        suggestion.value
                      );
                      return (
                        <label
                          key={suggestion.id}
                          className={`flex items-start gap-2 px-2.5 py-1.5 rounded border text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'bg-teal-50 border-teal-400 text-teal-900 font-medium'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              onChangeTempRhExceedanceAction(
                                toggleExceedanceSuggestion(
                                  tempRhExceedanceAction,
                                  suggestion.value
                                )
                              )
                            }
                            className="w-3.5 h-3.5 mt-0.5 rounded border-slate-300 text-teal-700 shrink-0"
                          />
                          <span className="leading-snug flex-1">{suggestion.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <textarea
                  id="cat-temprh-exceedance-action"
                  rows={2}
                  value={tempRhExceedanceAction}
                  onChange={(e) => onChangeTempRhExceedanceAction(e.target.value)}
                  placeholder="Chọn gợi ý từ Quy trình Nhiệt độ & Độ ẩm ở trên hoặc nhập biện pháp xử lý khi vượt ngưỡng..."
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                />
              </div>
              {renderControlItemSaveFooter('temp_rh', 'Nhiệt độ & Độ ẩm', 'col-span-2')}
            </div>
          )}
        </div>
        )}

        {/* Row 2: Surface Micro, Air Micro, UV Efficacy (stacked full-width cards in order) */}
        {(!onlySection || onlySection !== 'temp_rh') && (
        <div className="grid grid-cols-1 gap-2.5">
          {/* Card 3: Vi sinh bề mặt */}
          {(!onlySection || onlySection === 'surface_micro') && (
          <div
            data-testid="control-item-card-surface"
            className={`rounded-md border transition-colors ${
              hasSurface
                ? 'bg-white border-teal-300'
                : 'bg-white/70 border-slate-200'
            }`}
          >
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              {hideCategoryCheckbox ? (
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 min-w-0">
                  <span className="truncate">Vi sinh bề mặt</span>
                  <span className="font-mono text-[10px] font-normal text-slate-400 shrink-0">
                    BHVS 001/1
                  </span>
                </div>
              ) : (
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer min-w-0">
                  <input
                    type="checkbox"
                    checked={hasSurface}
                    onChange={() => onToggleCategory('surface_micro')}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700 shrink-0"
                  />
                  <span className="truncate">Vi sinh bề mặt</span>
                  <span className="font-mono text-[10px] font-normal text-slate-400 shrink-0">
                    BHVS 001/1
                  </span>
                </label>
              )}
              <span
                className={`text-[11px] font-mono tabular-nums truncate max-w-[60%] text-right ${
                  hasSurface ? 'text-teal-800 font-medium' : 'text-slate-400'
                }`}
                title={hasSurface ? surfaceSummaryText : 'Chưa áp dụng'}
              >
                {hasSurface ? surfaceSummaryText : 'Chưa áp dụng'}
              </span>
            </div>

            {(hideCategoryCheckbox || hasSurface) && (
              <div className="px-3.5 pb-3.5 pt-3 border-t border-slate-100 space-y-3.5">
                {/* 1. Chỉ tiêu kiểm soát (moved from Ngưỡng tham chiếu & Biểu mẫu above Ngưỡng bề mặt cho phép) */}
                <div data-testid="surface-control-params-section" className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      id="cat-area-std-param-label"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Chỉ tiêu kiểm soát{' '}
                      <span className="font-normal text-slate-500">
                        (chọn nhiều mục · đã chọn {surfaceSelectedParams.length})
                      </span>
                    </span>
                    <div className="inline-flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={onSelectAllSurfaceParams}
                        className="font-medium text-teal-700 hover:text-teal-900"
                      >
                        Chọn tất cả
                      </button>
                      {surfaceSelectedParams.length > 0 && (
                        <button
                          type="button"
                          onClick={onClearSurfaceParams}
                          className="text-slate-500 hover:text-slate-800"
                        >
                          Bỏ chọn
                        </button>
                      )}
                    </div>
                  </div>
                  <div
                    id="cat-area-std-param"
                    role="group"
                    aria-labelledby="cat-area-std-param-label"
                    data-testid="area-std-params-multiselect"
                    className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5 p-2.5 bg-slate-50/50 border border-slate-200 rounded-md"
                  >
                    {PRESET_MICRO_PARAMETERS.map((param) => {
                      const checked = surfaceSelectedParams.includes(param);
                      return (
                        <label
                          key={param}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded border text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'bg-teal-50 border-teal-400 text-teal-900 font-medium'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => onToggleSurfaceParam(param)}
                            className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700 shrink-0"
                          />
                          <span className="truncate">{param}</span>
                        </label>
                      );
                    })}
                  </div>
                  {surfaceCustomParam && (
                    <div className="flex items-center gap-2">
                      <input
                        id="cat-area-std-param-custom"
                        type="text"
                        value={surfaceCustomParam}
                        onChange={(e) => onChangeSurfaceCustomParam(e.target.value)}
                        aria-label="Tên chỉ tiêu bổ sung"
                        className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                      />
                      <button
                        type="button"
                        onClick={() => onChangeSurfaceCustomParam('')}
                        className="text-[11px] text-slate-500 hover:text-rose-700 whitespace-nowrap"
                      >
                        Xóa nhãn cũ
                      </button>
                    </div>
                  )}
                </div>

                {/* 2. Môi trường nuôi cấy đặc trưng cho Chỉ tiêu vi sinh */}
                <div
                  data-testid="surface-culture-media-section"
                  className="pt-3 border-t border-slate-100 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="block text-[11px] font-semibold text-slate-700">
                        Môi trường nuôi cấy đặc trưng cho Chỉ tiêu vi sinh
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {selectedMicroParams.length > 0
                          ? `(${selectedMicroParams.length} chỉ tiêu)`
                          : '(ISO / HDVS 001)'}
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="toggle-mgr-surface-culture-media"
                      aria-expanded={openRowManager === 'surface-culture-media'}
                      onClick={() => openCultureMediaManagerFor('surface')}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
                    >
                      <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                      <span>
                        {openRowManager === 'surface-culture-media'
                          ? 'Đóng quản lý'
                          : 'Quản lý môi trường'}
                      </span>
                    </button>
                  </div>

                  {openRowManager === 'surface-culture-media' && (
                    <CultureMediaCatalogManager
                      catalog={cultureMediaCatalog}
                      activeParam={activeCultureMediaParam}
                      onSelectActiveParam={setActiveCultureMediaParam}
                      selectedParamsInSection={selectedMicroParams}
                      currentMediaMap={surfaceCultureMedia}
                      testIdPrefix="surface"
                      onChangeCatalog={handleChangeCultureMediaCatalog}
                      onSelectMediumForParam={(param, medium) => {
                        setCustomMediumModes((prev) => ({ ...prev, [param]: false }));
                        onChangeSurfaceCultureMedium(param, medium);
                      }}
                      onRenameMediumAcrossItems={handleRenameCultureMediumAcrossItems}
                      onDeleteMediumAcrossItems={handleDeleteCultureMediumAcrossItems}
                      onClose={() => setOpenRowManager(null)}
                    />
                  )}

                  {selectedMicroParams.length === 0 ? (
                    <div className="px-3 py-2 text-[11px] text-slate-500 bg-slate-50/70 border border-dashed border-slate-200 rounded-md">
                      Chọn chỉ tiêu vi sinh ở trên (TPC, Men-Mốc, E. coli, B. cereus, Staphylococci, P. aeruginosa, Salmonella spp., Listeria spp., Vibrio spp., DNA ngoại nhiễm) để tự động gán môi trường nuôi cấy đặc trưng (PCA, YGC/DRBC/DG18, TBX, MYP, Baird-Parker, Cetrimide, XLD/HE, ALOA/PALCAM, TCBS, BPW).
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {selectedMicroParams.map((param) => {
                        const presetMeta = MICRO_CULTURE_MEDIA_PRESETS[param];
                        const options = getManagedCultureMediaOptions(cultureMediaCatalog, param);
                        const defaultMedium = getManagedDefaultCultureMedium(
                          cultureMediaCatalog,
                          param
                        );
                        const currentVal = surfaceCultureMedia[param] ?? defaultMedium;
                        const isPresetValue = options.includes(currentVal);
                        const isCustomMode =
                          Boolean(customMediumModes[param]) ||
                          (currentVal.length > 0 && !isPresetValue);
                        const canQuickSaveCustom =
                          isCustomMode &&
                          currentVal.trim().length > 0 &&
                          !options.some(
                            (opt) => opt.trim().toLowerCase() === currentVal.trim().toLowerCase()
                          );
                        const selectId = `cat-surface-medium-${param.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

                        return (
                          <div
                            key={param}
                            data-testid={`surface-medium-row-${param}`}
                            className="p-2.5 bg-slate-50/60 border border-slate-200 rounded-md space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <label
                                htmlFor={selectId}
                                className="text-xs font-semibold text-slate-800 truncate"
                              >
                                {param}
                              </label>
                              <div className="flex items-center gap-2 shrink-0">
                                {presetMeta?.isoRef && (
                                  <span className="font-mono text-[10px] text-slate-400">
                                    {presetMeta.isoRef}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  data-testid={`quick-mgr-surface-medium-${param}`}
                                  aria-label={`Quản lý môi trường cho ${param}`}
                                  onClick={() => openCultureMediaManagerFor('surface', param)}
                                  className="inline-flex items-center gap-0.5 text-[10px] font-medium text-teal-700 hover:text-teal-900"
                                  title={`Điều chỉnh danh sách môi trường cho ${param}`}
                                >
                                  <Edit3 className="w-2.5 h-2.5" aria-hidden="true" />
                                  <span>Sửa DS</span>
                                </button>
                              </div>
                            </div>
                            <select
                              id={selectId}
                              aria-label={`Môi trường nuôi cấy cho ${param}`}
                              value={isCustomMode ? '__custom__' : currentVal || defaultMedium || ''}
                              onChange={(e) => {
                                if (e.target.value === '__custom__') {
                                  setCustomMediumModes((prev) => ({ ...prev, [param]: true }));
                                } else {
                                  setCustomMediumModes((prev) => ({ ...prev, [param]: false }));
                                  onChangeSurfaceCultureMedium(param, e.target.value);
                                }
                              }}
                              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                            >
                              {options.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                              <option value="__custom__">Tùy chỉnh môi trường khác...</option>
                            </select>
                            {isCustomMode && (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  aria-label={`Nhập môi trường tùy chỉnh cho ${param}`}
                                  value={currentVal}
                                  onChange={(e) => onChangeSurfaceCultureMedium(param, e.target.value)}
                                  placeholder="Nhập tên môi trường nuôi cấy đặc trưng..."
                                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-teal-300 rounded-md focus:outline-none focus:border-teal-600"
                                />
                                {canQuickSaveCustom && (
                                  <button
                                    type="button"
                                    data-testid={`quick-save-surface-medium-${param}`}
                                    onClick={() =>
                                      handleQuickSaveCustomMedium('surface', param, currentVal)
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-300 rounded-md whitespace-nowrap shrink-0 transition-colors"
                                    title={`Lưu "${currentVal.trim()}" vào danh sách môi trường của ${param}`}
                                  >
                                    <Plus className="w-3 h-3" aria-hidden="true" />
                                    <span>Lưu vào DS</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 3. Vị trí thực hiện: Tủ ATSH & Vị trí khác — cấu hình riêng từng vị trí */}
                {onChangeSurfaceLocationConfigs ? (
                  <div className="space-y-2">
                    <SamplingLocationConfigsEditor
                      section="surface_micro"
                      configs={surfaceLocationConfigs || []}
                      samplingMethodOptions={surfaceSamplingMethodOptions}
                      surfacePresets={thresholdPresets.surface}
                      thresholdCatalog={thresholdPresets}
                      selectedParameters={surfaceSelectedParams}
                      customParameter={surfaceCustomParam}
                      onChangeThresholdCatalog={onChangeThresholdPresets}
                      onChangeConfigs={onChangeSurfaceLocationConfigs}
                      managerOpen={openRowManager === 'surface-sampling-method'}
                      onOpenSamplingMethodManager={() => toggleRowManager('surface-sampling-method')}
                    />
                    {openRowManager === 'surface-sampling-method' && (
                      <ManagedFieldOptionsManager
                        fieldKind="surface_sampling_method"
                        title="Quản lý danh sách Kỹ thuật lấy mẫu (HDVS 001)"
                        fieldLabel="Kỹ thuật lấy mẫu"
                        addPlaceholder="Thêm kỹ thuật lấy mẫu mới (VD: Đĩa tiếp xúc 25 cm², Tăm bông 100 cm²...)"
                        options={surfaceSamplingMethodOptions}
                        defaultOptions={DEFAULT_SURFACE_SAMPLING_METHOD_OPTIONS}
                        selectedValue={surfaceLocationSamplingMethod}
                        testIdPrefix="surface-sampling-method"
                        scopeBadgeText="Áp dụng cho Vị trí thực hiện & Tủ ATSH (Vi sinh bề mặt)"
                        onChangeOptions={handleChangeSurfaceSamplingMethodOptions}
                        onSelectValue={onChangeSurfaceLocationSamplingMethod}
                        onRenameValueAcrossItems={onRenameSurfaceSamplingMethod}
                        onDeleteValueAcrossItems={onDeleteSurfaceSamplingMethod}
                        onClose={() => setOpenRowManager(null)}
                      />
                    )}
                  </div>
                ) : (
                <div
                  data-testid="surface-locations-section"
                  className="pt-3 border-t border-slate-100 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="block text-[11px] font-semibold text-slate-700">
                      Vị trí thực hiện{' '}
                      <span className="font-normal text-slate-500">
                        (VT 1, VT 2, VT 3... · {surfaceLocations.length} vị trí)
                      </span>
                    </span>
                    <button
                      type="button"
                      data-testid="add-surface-location-btn"
                      onClick={onAddSurfaceLocation}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded transition-colors"
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                      <span>Thêm vị trí</span>
                    </button>
                  </div>

                  {surfaceLocations.length === 0 ? (
                    <div className="px-3 py-2 text-[11px] text-slate-500 bg-slate-50/70 border border-dashed border-slate-200 rounded-md">
                      Chưa có vị trí thực hiện. Nhấn &ldquo;Thêm vị trí&rdquo; để tạo VT 1, VT 2, VT 3...
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {surfaceLocations.map((entry, idx) => {
                        const { code, note } = parseSurfaceLocationEntry(entry, idx, true);
                        return (
                          <div
                            key={`${code}-${idx}`}
                            data-testid={`surface-location-item-${idx}`}
                            className="flex items-center gap-1.5 p-1.5 bg-slate-50/70 border border-slate-200 rounded-md"
                          >
                            <span className="px-2 py-1 text-[11px] font-mono font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded shrink-0">
                              {code}
                            </span>
                            <input
                              type="text"
                              value={note}
                              onChange={(e) => onUpdateSurfaceLocationNote(idx, e.target.value)}
                              aria-label={`Mô tả vị trí ${code}`}
                              placeholder="Mô tả vị trí (tùy chọn)..."
                              className="flex-1 min-w-0 px-2 py-1 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                            />
                            <button
                              type="button"
                              onClick={() => onRemoveSurfaceLocation(idx)}
                              aria-label={`Xóa vị trí ${code}`}
                              className="p-1 text-slate-400 hover:text-rose-700 rounded transition-colors shrink-0"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Kỹ thuật lấy mẫu dùng chung cho tất cả Vị trí thực hiện */}
                  <div
                    data-testid="surface-location-sampling-method-box"
                    className="pt-1 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 max-w-md">
                      <label
                        htmlFor="cat-surface-location-sampling-method"
                        className="block text-[11px] font-medium text-slate-700"
                      >
                        Kỹ thuật lấy mẫu — Vị trí thực hiện{' '}
                        <span className="font-normal text-slate-500">(dùng chung cho VT 1, VT 2, VT 3...)</span>
                      </label>
                      <button
                        type="button"
                        data-testid="toggle-mgr-surface-sampling-method"
                        aria-expanded={openRowManager === 'surface-sampling-method'}
                        onClick={() => toggleRowManager('surface-sampling-method')}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
                      >
                        <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                        <span>
                          {openRowManager === 'surface-sampling-method' ? 'Đóng' : 'Quản lý'}
                        </span>
                      </button>
                    </div>
                    <div
                      id="cat-surface-location-sampling-method"
                      data-testid="surface-location-sampling-method"
                      role="group"
                      tabIndex={-1}
                      aria-label="Kỹ thuật lấy mẫu dùng chung cho tất cả Vị trí thực hiện"
                      className="bg-slate-50/70 border border-slate-200 rounded-md overflow-hidden focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                    >
                      {(() => {
                        const selectedTokens = parseMultiSelectTokens(surfaceLocationSamplingMethod);
                        const selectedSet = new Set(selectedTokens);
                        const allOptions = [
                          ...surfaceSamplingMethodOptions,
                          ...selectedTokens.filter((t) => !surfaceSamplingMethodOptions.includes(t)),
                        ];
                        const selectedCount = allOptions.filter((opt) => selectedSet.has(opt)).length;
                        return (
                          <>
                            <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                              <span>
                                Chọn nhiều kỹ thuật lấy mẫu ·{' '}
                                <span
                                  data-testid="surface-sampling-method-selected-count"
                                  className={`tabular-nums ${
                                    selectedCount > 0 ? 'font-medium text-teal-700' : 'text-slate-500'
                                  }`}
                                >
                                  Đã chọn {selectedCount}/{allOptions.length}
                                </span>
                              </span>
                              <div className="inline-flex items-center gap-1.5">
                                {allOptions.length > 0 && selectedCount < allOptions.length && (
                                  <button
                                    type="button"
                                    data-testid="surface-sampling-method-select-all"
                                    onClick={() =>
                                      onChangeSurfaceLocationSamplingMethod(
                                        allOptions.join(' · ').slice(0, 400)
                                      )
                                    }
                                    className="px-1.5 py-0.5 text-[10px] font-medium text-teal-700 hover:text-teal-900 bg-white hover:bg-teal-50 border border-teal-200 rounded transition-colors whitespace-nowrap"
                                  >
                                    Chọn tất cả
                                  </button>
                                )}
                                {selectedCount > 0 && (
                                  <button
                                    type="button"
                                    data-testid="surface-sampling-method-clear-all"
                                    onClick={() => onChangeSurfaceLocationSamplingMethod('')}
                                    className="px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:text-rose-700 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded transition-colors whitespace-nowrap"
                                  >
                                    Bỏ chọn
                                  </button>
                                )}
                              </div>
                            </div>
                            <div className="p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {allOptions.map((opt) => {
                                const checked = selectedSet.has(opt);
                                return (
                                  <label
                                    key={opt}
                                    className={`flex items-start gap-2 px-2.5 py-1.5 rounded border text-xs cursor-pointer transition-colors ${
                                      checked
                                        ? 'bg-teal-50 border-teal-400 text-teal-900 font-medium'
                                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() =>
                                        onChangeSurfaceLocationSamplingMethod(
                                          toggleMultiSelectToken(
                                            surfaceLocationSamplingMethod,
                                            opt,
                                            400
                                          )
                                        )
                                      }
                                      className="w-3.5 h-3.5 mt-0.5 rounded border-slate-300 text-teal-700 shrink-0"
                                    />
                                    <span className="leading-snug flex-1">{opt}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </>
                        );
                      })()}
                    </div>
                    {openRowManager === 'surface-sampling-method' && (
                      <ManagedFieldOptionsManager
                        fieldKind="surface_sampling_method"
                        title="Quản lý danh sách Kỹ thuật lấy mẫu (HDVS 001)"
                        fieldLabel="Kỹ thuật lấy mẫu"
                        addPlaceholder="Thêm kỹ thuật lấy mẫu mới (VD: Đĩa tiếp xúc 25 cm², Tăm bông 100 cm²...)"
                        options={surfaceSamplingMethodOptions}
                        defaultOptions={DEFAULT_SURFACE_SAMPLING_METHOD_OPTIONS}
                        selectedValue={surfaceLocationSamplingMethod}
                        testIdPrefix="surface-sampling-method"
                        scopeBadgeText="Áp dụng cho Vị trí thực hiện & Tủ ATSH (Vi sinh bề mặt)"
                        onChangeOptions={handleChangeSurfaceSamplingMethodOptions}
                        onSelectValue={onChangeSurfaceLocationSamplingMethod}
                        onRenameValueAcrossItems={onRenameSurfaceSamplingMethod}
                        onDeleteValueAcrossItems={onDeleteSurfaceSamplingMethod}
                        onClose={() => setOpenRowManager(null)}
                      />
                    )}
                  </div>

                  {/* Số điểm lấy mẫu/vị trí (Vi sinh bề mặt) */}
                  <div
                    data-testid="surface-points-per-location-box"
                    className="pt-1 space-y-1.5"
                  >
                    <label
                      htmlFor="cat-surface-points-per-location"
                      className="block text-[11px] font-medium text-slate-700"
                    >
                      Số điểm lấy mẫu/vị trí
                    </label>
                    <input
                      id="cat-surface-points-per-location"
                      data-testid="surface-points-per-location"
                      type="number"
                      min={2}
                      max={5}
                      step={1}
                      inputMode="numeric"
                      value={surfacePointsPerLocationInput}
                      onChange={(e) => onChangeSurfacePointsPerLocationInput(e.target.value)}
                      placeholder="VD: 2, 3, 4, 5"
                      className="w-full max-w-md px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                    />
                    {(() => {
                      const pts = normalizePointsPerLocation(surfacePointsPerLocationInput);
                      if (pts !== undefined && surfaceLocations.length > 0) {
                        return (
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            Tổng: {surfaceLocations.length * pts} điểm ({surfaceLocations.length} vị trí × {pts} điểm/vị trí)
                          </p>
                        );
                      }
                      if (surfacePointsPerLocationInput.trim() !== '' && pts === undefined) {
                        return (
                          <p className="text-[11px] text-rose-700">
                            Vui lòng nhập số nguyên từ 2 đến 5.
                          </p>
                        );
                      }
                      return (
                        <p className="text-[11px] text-slate-500">
                          Số điểm lấy mẫu áp dụng cho mỗi vị trí thực hiện (2–5).
                        </p>
                      );
                    })()}
                  </div>
                </div>
                )}

                {/* 4. Mức chấp nhận (Vi sinh bề mặt) — chỉ hiển thị ở chế độ cũ khi không cấu hình theo từng vị trí */}
                {!onChangeSurfaceLocationConfigs && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="cat-area-surfzone"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Mức chấp nhận
                    </label>
                    <div className="inline-flex flex-wrap items-center gap-2.5 text-[11px]">
                      <button
                        type="button"
                        data-testid="select-all-acceptance-surface"
                        onClick={() =>
                          onChangeSurfaceAcceptanceCriteria(
                            applyAllAcceptanceSuggestions(
                              surfaceAcceptanceCriteria,
                              surfaceAcceptanceSuggestions
                            )
                          )
                        }
                        className="font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                      >
                        Chọn tất cả gợi ý
                      </button>
                      {surfaceAcceptanceCriteria.trim().length > 0 && (
                        <button
                          type="button"
                          data-testid="clear-acceptance-surface"
                          onClick={() => onChangeSurfaceAcceptanceCriteria('')}
                          className="text-slate-500 hover:text-rose-700 whitespace-nowrap"
                        >
                          Xóa
                        </button>
                      )}
                      <span className="text-slate-300" aria-hidden="true">|</span>
                      <button
                        type="button"
                        data-testid="toggle-threshold-mgr-surface"
                        aria-expanded={openThresholdManager === 'surface'}
                        onClick={() => toggleThresholdManager('surface')}
                        className="inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                      >
                        <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                        <span>
                          {openThresholdManager === 'surface' ? 'Đóng quản lý' : 'Quản lý ngưỡng'}
                        </span>
                      </button>
                      <span className="text-slate-300" aria-hidden="true">|</span>
                      <button
                        type="button"
                        aria-expanded={editingSurfaceLimits}
                        aria-label="Tùy chỉnh ngưỡng vi sinh bề mặt"
                        onClick={onToggleEditSurface}
                        className="inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                      >
                        <Edit3 className="w-3 h-3" aria-hidden="true" />
                        <span>{editingSurfaceLimits ? 'Thu gọn' : 'Tùy chỉnh'}</span>
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div
                      id="cat-area-surfzone"
                      data-testid="surface-threshold-checkboxes"
                      role="group"
                      aria-label="Mức chấp nhận vi sinh bề mặt (chọn nhiều)"
                      className="bg-slate-50/70 border border-slate-200 rounded-md overflow-hidden"
                    >
                      <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                        <span>
                          Chọn nhiều ngưỡng áp dụng ·{' '}
                          <span
                            data-testid="surface-threshold-selected-count"
                            className={`tabular-nums ${
                              selectedSurfacePresets.length > 0
                                ? 'font-medium text-teal-700'
                                : 'text-slate-500'
                            }`}
                          >
                            Đã chọn {selectedSurfacePresets.length}/{thresholdPresets.surface.length}
                          </span>
                        </span>
                        <div className="inline-flex items-center gap-1.5">
                          {thresholdPresets.surface.length > 0 &&
                            selectedSurfacePresets.length < thresholdPresets.surface.length && (
                              <button
                                type="button"
                                data-testid="surface-threshold-select-all"
                                onClick={() => {
                                  let next = surfaceAcceptanceCriteria;
                                  for (const p of thresholdPresets.surface) {
                                    const matched = findMatchingSurfacePresetLabel(
                                      next,
                                      p,
                                      surfaceSelectedParams,
                                      surfaceCustomParam
                                    );
                                    if (!matched) {
                                      const label = formatSurfacePresetOptionLabel(
                                        p,
                                        surfaceSelectedParams,
                                        surfaceCustomParam
                                      );
                                      next = toggleAcceptanceSuggestion(next, label);
                                    }
                                  }
                                  onChangeSurfaceAcceptanceCriteria(next);
                                  if (selectedSurfacePresets.length === 0 && thresholdPresets.surface.length > 0) {
                                    const first = thresholdPresets.surface[0];
                                    onApplySurfacePreset(
                                      first.baseZone,
                                      surfacePresetToCustomLimits(first),
                                      first.parameterLimits,
                                      first.id
                                    );
                                  }
                                }}
                                className="px-1.5 py-0.5 text-[10px] font-medium text-teal-700 hover:text-teal-900 bg-white hover:bg-teal-50 border border-teal-200 rounded transition-colors whitespace-nowrap"
                              >
                                Chọn tất cả
                              </button>
                            )}
                          {selectedSurfacePresets.length > 0 && (
                            <button
                              type="button"
                              data-testid="surface-threshold-clear-all"
                              onClick={() => {
                                let next = surfaceAcceptanceCriteria;
                                for (const p of thresholdPresets.surface) {
                                  const matched = findMatchingSurfacePresetLabel(
                                    next,
                                    p,
                                    surfaceSelectedParams,
                                    surfaceCustomParam
                                  );
                                  if (matched) {
                                    next = toggleAcceptanceSuggestion(next, matched);
                                  }
                                }
                                onChangeSurfaceAcceptanceCriteria(next);
                              }}
                              className="px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:text-rose-700 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded transition-colors whitespace-nowrap"
                            >
                              Bỏ chọn
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {thresholdPresets.surface.map((preset) => {
                          const matchedLabel = findMatchingSurfacePresetLabel(
                            surfaceAcceptanceCriteria,
                            preset,
                            surfaceSelectedParams,
                            surfaceCustomParam
                          );
                          const checked = Boolean(matchedLabel);
                          return (
                            <label
                              key={preset.id}
                              className={`flex items-start gap-2 px-2.5 py-1.5 rounded border text-xs cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-teal-50 border-teal-400 text-teal-900 font-medium'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  if (matchedLabel) {
                                    onChangeSurfaceAcceptanceCriteria(
                                      toggleAcceptanceSuggestion(
                                        surfaceAcceptanceCriteria,
                                        matchedLabel
                                      )
                                    );
                                    const remaining = selectedSurfacePresets.filter(
                                      (p) => p.id !== preset.id
                                    );
                                    if (remaining.length > 0) {
                                      const nextActive =
                                        remaining.find((p) => p.id === activeSurfacePresetId) ||
                                        remaining[0];
                                      onApplySurfacePreset(
                                        nextActive.baseZone,
                                        surfacePresetToCustomLimits(nextActive),
                                        nextActive.parameterLimits,
                                        nextActive.id
                                      );
                                    }
                                    return;
                                  }
                                  const label = formatSurfacePresetOptionLabel(
                                    preset,
                                    surfaceSelectedParams,
                                    surfaceCustomParam
                                  );
                                  onChangeSurfaceAcceptanceCriteria(
                                    toggleAcceptanceSuggestion(surfaceAcceptanceCriteria, label)
                                  );
                                  onApplySurfacePreset(
                                    preset.baseZone,
                                    surfacePresetToCustomLimits(preset),
                                    preset.parameterLimits,
                                    preset.id
                                  );
                                }}
                                className="w-3.5 h-3.5 mt-0.5 rounded border-slate-300 text-teal-700 shrink-0"
                              />
                              <span className="min-w-0 flex-1 leading-snug">
                                <span className="block truncate" title={preset.areaLabel}>
                                  {preset.areaLabel}
                                </span>
                                <span
                                  className="block text-[10px] font-mono tabular-nums font-normal text-slate-500 truncate"
                                  title={formatSurfacePresetParams(
                                    preset,
                                    surfaceSelectedParams,
                                    surfaceCustomParam
                                  )}
                                >
                                  {formatSurfacePresetParams(
                                    preset,
                                    surfaceSelectedParams,
                                    surfaceCustomParam
                                  )}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                    <div className="inline-flex flex-wrap items-center gap-1 shrink-0">
                      <button
                        type="button"
                        data-testid="surfzone-edit-btn"
                        aria-label="Điều chỉnh mức chấp nhận đang chọn"
                        onClick={() => {
                          setSurfaceMgrLaunch({
                            mode: activeSurfacePresetId === 'custom' ? 'add' : 'edit',
                            editId:
                              activeSurfacePresetId === 'custom' ? null : activeSurfacePresetId,
                            key: Date.now(),
                          });
                          setOpenThresholdManager('surface');
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-700 bg-white hover:bg-teal-50 hover:text-teal-800 hover:border-teal-300 border border-slate-300 rounded-md transition-colors whitespace-nowrap"
                      >
                        <Edit3 className="w-3 h-3" aria-hidden="true" />
                        <span>Điều chỉnh</span>
                      </button>
                      <button
                        type="button"
                        data-testid="surfzone-add-btn"
                        aria-label="Bổ sung mức chấp nhận mới"
                        onClick={() => {
                          setSurfaceMgrLaunch({
                            mode: 'add',
                            editId: null,
                            key: Date.now(),
                          });
                          setOpenThresholdManager('surface');
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3" aria-hidden="true" />
                        <span>Bổ sung</span>
                      </button>
                      {onSaveControlItem && (
                        <button
                          type="button"
                          data-testid="surfzone-save-btn"
                          disabled={savingControlItem === 'surface_micro'}
                          aria-label="Lưu dữ liệu mức chấp nhận vi sinh bề mặt"
                          onClick={() => onSaveControlItem('surface_micro')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
                        >
                          <Save className="w-3 h-3" aria-hidden="true" />
                          <span>
                            {savingControlItem === 'surface_micro' ? 'Đang lưu...' : 'Lưu dữ liệu'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                  {controlItemSaveFeedback.surface_micro && (
                    <div data-testid="surfzone-save-feedback" className="text-[11px]">
                      {controlItemSaveFeedback.surface_micro.type === 'success' ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded px-2 py-1">
                          <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>{controlItemSaveFeedback.surface_micro.message}</span>
                        </span>
                      ) : (
                        <span
                          role="alert"
                          className="inline-flex items-center gap-1.5 font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded px-2 py-1"
                        >
                          <span>{controlItemSaveFeedback.surface_micro.message}</span>
                        </span>
                      )}
                    </div>
                  )}
                  {openThresholdManager === 'surface' && (
                    <ThresholdPresetManager
                      category="surface"
                      catalog={thresholdPresets}
                      activePresetId={activeSurfacePresetId}
                      selectedParameters={surfaceSelectedParams}
                      customParameter={surfaceCustomParam}
                      initialMode={surfaceMgrLaunch.mode}
                      initialEditPresetId={surfaceMgrLaunch.editId}
                      requestKey={surfaceMgrLaunch.key}
                      multiSelect
                      selectedPresetIds={selectedSurfacePresets.map((p) => p.id)}
                      onTogglePreset={(preset) => {
                        const p = preset as SurfaceThresholdPreset;
                        const matchedLabel = findMatchingSurfacePresetLabel(
                          surfaceAcceptanceCriteria,
                          p,
                          surfaceSelectedParams,
                          surfaceCustomParam
                        );
                        if (matchedLabel) {
                          const next = toggleAcceptanceSuggestion(surfaceAcceptanceCriteria, matchedLabel);
                          onChangeSurfaceAcceptanceCriteria(next);
                          const remaining = selectedSurfacePresets.filter((item) => item.id !== p.id);
                          if (remaining.length > 0) {
                            const nextActive =
                              remaining.find((item) => item.id === activeSurfacePresetId) ||
                              remaining[0];
                            onApplySurfacePreset(
                              nextActive.baseZone,
                              surfacePresetToCustomLimits(nextActive),
                              nextActive.parameterLimits,
                              nextActive.id
                            );
                          }
                          return;
                        }
                        const label = formatSurfacePresetOptionLabel(
                          p,
                          surfaceSelectedParams,
                          surfaceCustomParam
                        );
                        onChangeSurfaceAcceptanceCriteria(
                          toggleAcceptanceSuggestion(surfaceAcceptanceCriteria, label)
                        );
                        onApplySurfacePreset(
                          p.baseZone,
                          surfacePresetToCustomLimits(p),
                          p.parameterLimits,
                          p.id
                        );
                      }}
                      onSelectAllPresets={(presets) => {
                        let next = surfaceAcceptanceCriteria;
                        for (const preset of presets) {
                          const p = preset as SurfaceThresholdPreset;
                          const matched = findMatchingSurfacePresetLabel(
                            next,
                            p,
                            surfaceSelectedParams,
                            surfaceCustomParam
                          );
                          if (!matched) {
                            const label = formatSurfacePresetOptionLabel(
                              p,
                              surfaceSelectedParams,
                              surfaceCustomParam
                            );
                            next = toggleAcceptanceSuggestion(next, label);
                          }
                        }
                        onChangeSurfaceAcceptanceCriteria(next);
                      }}
                      onClearAllPresets={() => {
                        let next = surfaceAcceptanceCriteria;
                        for (const p of thresholdPresets.surface) {
                          const matched = findMatchingSurfacePresetLabel(
                            next,
                            p,
                            surfaceSelectedParams,
                            surfaceCustomParam
                          );
                          if (matched) {
                            next = toggleAcceptanceSuggestion(next, matched);
                          }
                        }
                        onChangeSurfaceAcceptanceCriteria(next);
                      }}
                      onChangeCatalog={onChangeThresholdPresets}
                      onSelectPreset={(preset) => {
                        const p = preset as SurfaceThresholdPreset;
                        onApplySurfacePreset(
                          p.baseZone,
                          surfacePresetToCustomLimits(p),
                          p.parameterLimits,
                          p.id
                        );
                      }}
                      onDeletedPreset={(deletedId) => {
                        const deletedPreset = thresholdPresets.surface.find(
                          (p) => p.id === deletedId
                        );
                        if (deletedPreset) {
                          const matched = findMatchingSurfacePresetLabel(
                            surfaceAcceptanceCriteria,
                            deletedPreset,
                            surfaceSelectedParams,
                            surfaceCustomParam
                          );
                          if (matched) {
                            onChangeSurfaceAcceptanceCriteria(
                              toggleAcceptanceSuggestion(surfaceAcceptanceCriteria, matched)
                            );
                          }
                        }
                        if (areaSurfacePresetId === deletedId) {
                          onChangeSurfacePresetId?.('');
                        }
                      }}
                      onClose={() => setOpenThresholdManager(null)}
                    />
                  )}
                  {!hidePerIndicatorThresholds && surfaceModes.otherParams.length > 0 && (
                    <div
                      data-testid="surface-per-indicator-thresholds"
                      className="mt-2 p-2.5 bg-slate-50/80 border border-slate-200 rounded-md space-y-2"
                    >
                      <div className="text-[10px] font-semibold text-slate-600">
                        Ngưỡng chi tiết theo chỉ tiêu đã chọn ({surfaceModes.otherParams.length})
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {surfaceModes.otherParams.map((param, idx) => {
                          const listId = `cat-surf-param-thresh-list-${idx}`;
                          const suggestions = getParameterThresholdSuggestions(param, 'surface');
                          const val =
                            surfaceParameterThresholds[param] ??
                            getDefaultParameterThreshold(param, 'surface');
                          return (
                            <div key={param}>
                              <label
                                htmlFor={`cat-surf-param-thresh-${idx}`}
                                className="block text-[10px] font-medium text-slate-600 mb-0.5 truncate"
                              >
                                {param}
                              </label>
                              <input
                                id={`cat-surf-param-thresh-${idx}`}
                                data-param={param}
                                type="text"
                                list={listId}
                                value={val}
                                onChange={(e) =>
                                  onChangeSurfaceParameterThreshold(param, e.target.value)
                                }
                                placeholder={getDefaultParameterThreshold(param, 'surface')}
                                className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                              />
                              <datalist id={listId}>
                                {suggestions.map((s) => (
                                  <option key={s} value={s} />
                                ))}
                              </datalist>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
                )}
                {onChangeSurfaceLocationConfigs && !hidePerIndicatorThresholds && surfaceModes.otherParams.length > 0 && (
                  <div
                    data-testid="surface-per-indicator-thresholds"
                    className="mt-2 p-2.5 bg-slate-50/80 border border-slate-200 rounded-md space-y-2"
                  >
                    <div className="text-[10px] font-semibold text-slate-600">
                      Ngưỡng chi tiết theo chỉ tiêu đã chọn ({surfaceModes.otherParams.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {surfaceModes.otherParams.map((param, idx) => {
                        const listId = `cat-surf-param-thresh-list-${idx}`;
                        const suggestions = getParameterThresholdSuggestions(param, 'surface');
                        const val =
                          surfaceParameterThresholds[param] ??
                          getDefaultParameterThreshold(param, 'surface');
                        return (
                          <div key={param}>
                            <label
                              htmlFor={`cat-surf-param-thresh-${idx}`}
                              className="block text-[10px] font-medium text-slate-600 mb-0.5 truncate"
                            >
                              {param}
                            </label>
                            <input
                              id={`cat-surf-param-thresh-${idx}`}
                              data-param={param}
                              type="text"
                              list={listId}
                              value={val}
                              onChange={(e) =>
                                onChangeSurfaceParameterThreshold(param, e.target.value)
                              }
                              placeholder={getDefaultParameterThreshold(param, 'surface')}
                              className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                            />
                            <datalist id={listId}>
                              {suggestions.map((s) => (
                                <option key={s} value={s} />
                              ))}
                            </datalist>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {editingSurfaceLimits && customSurfaceLimits && (surfaceModes.hasTpc || surfaceModes.hasMold) && (
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                    <div
                      className={`grid gap-2 ${
                        surfaceModes.hasTpc && surfaceModes.hasMold ? 'grid-cols-2' : 'grid-cols-1'
                      }`}
                    >
                      {surfaceModes.hasTpc && (
                        <div>
                          <label htmlFor="cat-surf-tpc" className="block text-[11px] text-slate-600 mb-1">
                            TPC max (CFU/cm²)
                          </label>
                          <input
                            id="cat-surf-tpc"
                            type="number"
                            min="0"
                            step="1"
                            value={customSurfaceLimits.maxTpcCfu}
                            onChange={(e) =>
                              onChangeCustomSurface({
                                ...customSurfaceLimits,
                                maxTpcCfu: Number(e.target.value),
                              })
                            }
                            className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded"
                          />
                        </div>
                      )}
                      {surfaceModes.hasMold && (
                        <div>
                          <label htmlFor="cat-surf-mold" className="block text-[11px] text-slate-600 mb-1">
                            Men-Mốc max (CFU/cm²)
                          </label>
                          <input
                            id="cat-surf-mold"
                            type="number"
                            min="0"
                            step="1"
                            value={customSurfaceLimits.maxMoldCfu}
                            onChange={(e) =>
                              onChangeCustomSurface({
                                ...customSurfaceLimits,
                                maxMoldCfu: Number(e.target.value),
                              })
                            }
                            className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded"
                          />
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(customSurfaceLimits.strictLess)}
                          onChange={(e) =>
                            onChangeCustomSurface({
                              ...customSurfaceLimits,
                              strictLess: e.target.checked,
                            })
                          }
                          className="w-3 h-3 rounded border-slate-300 text-teal-700"
                        />
                        <span>Nghiêm ngặt (&lt;)</span>
                      </label>
                      <button
                        type="button"
                        onClick={onResetCustomSurface}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800"
                      >
                        <RotateCcw className="w-3 h-3" aria-hidden="true" />
                        <span>Mặc định</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 5. Surface item-level Frequency, Performer & Approver */}
                {!hideAssignmentRow && (
                <div
                  data-testid="surface-personnel-row"
                  className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3"
                >
                  {renderManagedDroplistField({
                    id: 'cat-surface-frequency',
                    label: 'Tần suất thực hiện',
                    emptyOptionLabel: '— Chọn tần suất —',
                    managerKey: 'surface-frequency',
                    value: surfaceFrequencyInput,
                    options: frequencyOptions,
                    onChange: onChangeSurfaceFrequencyInput,
                  })}

                  {renderManagedDroplistField({
                    id: 'cat-surface-performer',
                    label: 'Người thực hiện',
                    emptyOptionLabel: '— Chọn người thực hiện —',
                    managerKey: 'surface-performer',
                    value: surfacePerformerInput,
                    options: performerOptions,
                    onChange: onChangeSurfacePerformerInput,
                  })}

                  {renderManagedDroplistField({
                    id: 'cat-surface-approver',
                    label: 'Người phê duyệt',
                    emptyOptionLabel: '— Chọn người phê duyệt —',
                    managerKey: 'surface-approver',
                    value: surfaceApproverInput,
                    options: approverOptions,
                    onChange: onChangeSurfaceApproverInput,
                  })}

                  {renderControlRowManager('surface')}
                </div>
                )}

                {/* 6. Surface SOP-linked Exceedance Action */}
                <div
                  data-testid="surface-exceedance-action-section"
                  className="pt-3 border-t border-slate-100 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="cat-surface-exceedance-action"
                      className="block text-[11px] font-medium text-slate-700"
                    >
                      Biện pháp xử lý khi vượt ngưỡng{' '}
                      <span className="font-normal text-slate-500">
                        (gợi ý liên kết từ Quy trình theo Hạng mục kiểm soát Vi sinh bề mặt)
                      </span>
                    </label>
                    <div className="inline-flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeSurfaceExceedanceAction(
                            applyAllExceedanceSuggestions(
                              surfaceExceedanceAction,
                              surfaceSopSuggestions
                            )
                          )
                        }
                        className="font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                      >
                        Chọn tất cả gợi ý
                      </button>
                      {surfaceExceedanceAction.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={() => onChangeSurfaceExceedanceAction('')}
                          className="text-slate-500 hover:text-rose-700 whitespace-nowrap"
                        >
                          Xóa
                        </button>
                      )}
                    </div>
                  </div>

                  <div
                    data-testid="surface-sop-action-suggestions"
                    className="bg-slate-50/70 border border-slate-200 rounded-md overflow-hidden"
                  >
                    <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                      <span>
                        Quy trình liên kết:{' '}
                        <span className="font-medium text-teal-800">
                          Vi sinh bề mặt (BHVS 001/1)
                        </span>
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {surfaceSopSuggestions.length} gợi ý khắc phục
                      </span>
                    </div>
                    <div className="p-2 space-y-1.5">
                      {surfaceSopSuggestions.map((suggestion) => {
                        const checked = hasExceedanceSuggestion(
                          surfaceExceedanceAction,
                          suggestion.value
                        );
                        return (
                          <label
                            key={suggestion.id}
                            className={`flex items-start gap-2 px-2.5 py-1.5 rounded border text-xs cursor-pointer transition-colors ${
                              checked
                                ? 'bg-teal-50 border-teal-400 text-teal-900 font-medium'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                onChangeSurfaceExceedanceAction(
                                  toggleExceedanceSuggestion(
                                    surfaceExceedanceAction,
                                    suggestion.value
                                  )
                                )
                              }
                              className="w-3.5 h-3.5 mt-0.5 rounded border-slate-300 text-teal-700 shrink-0"
                            />
                            <span className="leading-snug flex-1">{suggestion.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <textarea
                    id="cat-surface-exceedance-action"
                    rows={2}
                    value={surfaceExceedanceAction}
                    onChange={(e) => onChangeSurfaceExceedanceAction(e.target.value)}
                    placeholder="Chọn gợi ý từ Quy trình Vi sinh bề mặt ở trên hoặc nhập biện pháp xử lý khi vượt ngưỡng..."
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                  />
                </div>
                {renderControlItemSaveFooter('surface_micro', 'Vi sinh bề mặt')}
              </div>
            )}
          </div>
          )}

          {/* Card 4: Vi sinh không khí */}
          {(!onlySection || onlySection === 'air_micro') && (
          <div
            data-testid="control-item-card-air"
            className={`rounded-md border transition-colors ${
              hasAir
                ? 'bg-white border-teal-300'
                : 'bg-white/70 border-slate-200'
            }`}
          >
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              {hideCategoryCheckbox ? (
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 min-w-0">
                  <span className="truncate">Vi sinh không khí</span>
                  <span className="font-mono text-[10px] font-normal text-slate-400 shrink-0">
                    BHVS 001/2
                  </span>
                </div>
              ) : (
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer min-w-0">
                  <input
                    type="checkbox"
                    checked={hasAir}
                    onChange={() => onToggleCategory('air_micro')}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700 shrink-0"
                  />
                  <span className="truncate">Vi sinh không khí</span>
                  <span className="font-mono text-[10px] font-normal text-slate-400 shrink-0">
                    BHVS 001/2
                  </span>
                </label>
              )}
              <span
                className={`text-[11px] font-mono tabular-nums truncate max-w-[60%] text-right ${
                  hasAir ? 'text-teal-800 font-medium' : 'text-slate-400'
                }`}
                title={hasAir ? airSummaryText : 'Chưa áp dụng'}
              >
                {hasAir ? airSummaryText : 'Chưa áp dụng'}
              </span>
            </div>

            {(hideCategoryCheckbox || hasAir) && (
              <div className="px-3.5 pb-3.5 pt-3 border-t border-slate-100 space-y-3.5">
                {/* 1. Chỉ tiêu kiểm soát (Vi sinh không khí) */}
                <div data-testid="air-control-params-section" className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      id="cat-air-param-label"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Chỉ tiêu kiểm soát{' '}
                      <span className="font-normal text-slate-500">
                        (chọn nhiều mục · đã chọn {airSelectedParams.length})
                      </span>
                    </span>
                    <div className="inline-flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={onSelectAllAirParams}
                        className="font-medium text-teal-700 hover:text-teal-900"
                      >
                        Chọn tất cả
                      </button>
                      {airSelectedParams.length > 0 && (
                        <button
                          type="button"
                          onClick={onClearAirParams}
                          className="text-slate-500 hover:text-slate-800"
                        >
                          Bỏ chọn
                        </button>
                      )}
                    </div>
                  </div>
                  <div
                    id="cat-air-param"
                    role="group"
                    aria-labelledby="cat-air-param-label"
                    data-testid="air-params-multiselect"
                    className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5 p-2.5 bg-slate-50/50 border border-slate-200 rounded-md"
                  >
                    {PRESET_MICRO_PARAMETERS.map((param) => {
                      const checked = airSelectedParams.includes(param);
                      return (
                        <label
                          key={param}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded border text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'bg-teal-50 border-teal-400 text-teal-900 font-medium'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => onToggleAirParam(param)}
                            className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700 shrink-0"
                          />
                          <span className="truncate">{param}</span>
                        </label>
                      );
                    })}
                  </div>
                  {airCustomParam && (
                    <div className="flex items-center gap-2">
                      <input
                        id="cat-air-param-custom"
                        type="text"
                        value={airCustomParam}
                        onChange={(e) => onChangeAirCustomParam(e.target.value)}
                        aria-label="Tên chỉ tiêu bổ sung (Vi sinh không khí)"
                        className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                      />
                      <button
                        type="button"
                        onClick={() => onChangeAirCustomParam('')}
                        className="text-[11px] text-slate-500 hover:text-rose-700 whitespace-nowrap"
                      >
                        Xóa nhãn cũ
                      </button>
                    </div>
                  )}
                </div>

                {/* 2. Môi trường nuôi cấy đặc trưng cho Chỉ tiêu vi sinh (Vi sinh không khí) */}
                <div
                  data-testid="air-culture-media-section"
                  className="pt-3 border-t border-slate-100 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="block text-[11px] font-semibold text-slate-700">
                        Môi trường nuôi cấy đặc trưng cho Chỉ tiêu vi sinh
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {selectedAirMicroParams.length > 0
                          ? `(${selectedAirMicroParams.length} chỉ tiêu)`
                          : '(ISO / HDVS 001)'}
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="toggle-mgr-air-culture-media"
                      aria-expanded={openRowManager === 'air-culture-media'}
                      onClick={() => openCultureMediaManagerFor('air')}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
                    >
                      <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                      <span>
                        {openRowManager === 'air-culture-media'
                          ? 'Đóng quản lý'
                          : 'Quản lý môi trường'}
                      </span>
                    </button>
                  </div>

                  {openRowManager === 'air-culture-media' && (
                    <CultureMediaCatalogManager
                      catalog={cultureMediaCatalog}
                      activeParam={activeCultureMediaParam}
                      onSelectActiveParam={setActiveCultureMediaParam}
                      selectedParamsInSection={selectedAirMicroParams}
                      currentMediaMap={airCultureMedia}
                      testIdPrefix="air"
                      onChangeCatalog={handleChangeCultureMediaCatalog}
                      onSelectMediumForParam={(param, medium) => {
                        setAirCustomMediumModes((prev) => ({ ...prev, [param]: false }));
                        onChangeAirCultureMedium(param, medium);
                      }}
                      onRenameMediumAcrossItems={handleRenameCultureMediumAcrossItems}
                      onDeleteMediumAcrossItems={handleDeleteCultureMediumAcrossItems}
                      onClose={() => setOpenRowManager(null)}
                    />
                  )}

                  {selectedAirMicroParams.length === 0 ? (
                    <div className="px-3 py-2 text-[11px] text-slate-500 bg-slate-50/70 border border-dashed border-slate-200 rounded-md">
                      Chọn chỉ tiêu vi sinh ở trên (TPC, Men-Mốc, E. coli, B. cereus, Staphylococci, P. aeruginosa, Salmonella spp., Listeria spp., Vibrio spp., DNA ngoại nhiễm) để tự động gán môi trường nuôi cấy đặc trưng (PCA, YGC/DRBC/DG18, TBX, MYP, Baird-Parker, Cetrimide, XLD/HE, ALOA/PALCAM, TCBS, BPW).
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {selectedAirMicroParams.map((param) => {
                        const presetMeta = MICRO_CULTURE_MEDIA_PRESETS[param];
                        const options = getManagedCultureMediaOptions(cultureMediaCatalog, param);
                        const defaultMedium = getManagedDefaultCultureMedium(
                          cultureMediaCatalog,
                          param
                        );
                        const currentVal = airCultureMedia[param] ?? defaultMedium;
                        const isPresetValue = options.includes(currentVal);
                        const isCustomMode =
                          Boolean(airCustomMediumModes[param]) ||
                          (currentVal.length > 0 && !isPresetValue);
                        const canQuickSaveCustom =
                          isCustomMode &&
                          currentVal.trim().length > 0 &&
                          !options.some(
                            (opt) => opt.trim().toLowerCase() === currentVal.trim().toLowerCase()
                          );
                        const selectId = `cat-air-medium-${param.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

                        return (
                          <div
                            key={param}
                            data-testid={`air-medium-row-${param}`}
                            className="p-2.5 bg-slate-50/60 border border-slate-200 rounded-md space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <label
                                htmlFor={selectId}
                                className="text-xs font-semibold text-slate-800 truncate"
                              >
                                {param}
                              </label>
                              <div className="flex items-center gap-2 shrink-0">
                                {presetMeta?.isoRef && (
                                  <span className="font-mono text-[10px] text-slate-400">
                                    {presetMeta.isoRef}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  data-testid={`quick-mgr-air-medium-${param}`}
                                  aria-label={`Quản lý môi trường vi sinh không khí cho ${param}`}
                                  onClick={() => openCultureMediaManagerFor('air', param)}
                                  className="inline-flex items-center gap-0.5 text-[10px] font-medium text-teal-700 hover:text-teal-900"
                                  title={`Điều chỉnh danh sách môi trường cho ${param}`}
                                >
                                  <Edit3 className="w-2.5 h-2.5" aria-hidden="true" />
                                  <span>Sửa DS</span>
                                </button>
                              </div>
                            </div>
                            <select
                              id={selectId}
                              aria-label={`Môi trường nuôi cấy vi sinh không khí cho ${param}`}
                              value={isCustomMode ? '__custom__' : currentVal || defaultMedium || ''}
                              onChange={(e) => {
                                if (e.target.value === '__custom__') {
                                  setAirCustomMediumModes((prev) => ({ ...prev, [param]: true }));
                                } else {
                                  setAirCustomMediumModes((prev) => ({ ...prev, [param]: false }));
                                  onChangeAirCultureMedium(param, e.target.value);
                                }
                              }}
                              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                            >
                              {options.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                              <option value="__custom__">Tùy chỉnh môi trường khác...</option>
                            </select>
                            {isCustomMode && (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  aria-label={`Nhập môi trường tùy chỉnh vi sinh không khí cho ${param}`}
                                  value={currentVal}
                                  onChange={(e) => onChangeAirCultureMedium(param, e.target.value)}
                                  placeholder="Nhập tên môi trường nuôi cấy đặc trưng..."
                                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-teal-300 rounded-md focus:outline-none focus:border-teal-600"
                                />
                                {canQuickSaveCustom && (
                                  <button
                                    type="button"
                                    data-testid={`quick-save-air-medium-${param}`}
                                    onClick={() =>
                                      handleQuickSaveCustomMedium('air', param, currentVal)
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-300 rounded-md whitespace-nowrap shrink-0 transition-colors"
                                    title={`Lưu "${currentVal.trim()}" vào danh sách môi trường của ${param}`}
                                  >
                                    <Plus className="w-3 h-3" aria-hidden="true" />
                                    <span>Lưu vào DS</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 3. Vị trí thực hiện: Tủ ATSH & Vị trí khác — cấu hình riêng từng vị trí */}
                {onChangeAirLocationConfigs ? (
                  <div className="space-y-2">
                    <SamplingLocationConfigsEditor
                      section="air_micro"
                      configs={airLocationConfigs || []}
                      samplingMethodOptions={airSamplingMethodOptions}
                      airPresets={thresholdPresets.air}
                      thresholdCatalog={thresholdPresets}
                      selectedParameters={airSelectedParams}
                      customParameter={airCustomParam}
                      onChangeThresholdCatalog={onChangeThresholdPresets}
                      onChangeConfigs={onChangeAirLocationConfigs}
                      managerOpen={openRowManager === 'air-sampling-method'}
                      onOpenSamplingMethodManager={() => toggleRowManager('air-sampling-method')}
                    />
                    {openRowManager === 'air-sampling-method' && (
                      <ManagedFieldOptionsManager
                        fieldKind="air_sampling_method"
                        title="Quản lý danh sách Kỹ thuật lấy mẫu không khí (HDVS 001)"
                        fieldLabel="Kỹ thuật lấy mẫu"
                        addPlaceholder="Thêm kỹ thuật lấy mẫu không khí mới (VD: Lắng bụi, Hút bụi máy lấy mẫu...)"
                        options={airSamplingMethodOptions}
                        defaultOptions={DEFAULT_AIR_SAMPLING_METHOD_OPTIONS}
                        selectedValue={airLocationSamplingMethod}
                        testIdPrefix="air-sampling-method"
                        scopeBadgeText="Áp dụng cho Vị trí thực hiện & Tủ ATSH (Vi sinh không khí)"
                        onChangeOptions={handleChangeAirSamplingMethodOptions}
                        onSelectValue={onChangeAirLocationSamplingMethod}
                        onRenameValueAcrossItems={onRenameAirSamplingMethod}
                        onDeleteValueAcrossItems={onDeleteAirSamplingMethod}
                        onClose={() => setOpenRowManager(null)}
                      />
                    )}
                  </div>
                ) : (
                <div
                  data-testid="air-locations-section"
                  className="pt-3 border-t border-slate-100 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="block text-[11px] font-semibold text-slate-700">
                      Vị trí thực hiện{' '}
                      <span className="font-normal text-slate-500">
                        (VT 1, VT 2, VT 3... · {airLocations.length} vị trí)
                      </span>
                    </span>
                    <button
                      type="button"
                      data-testid="add-air-location-btn"
                      onClick={onAddAirLocation}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded transition-colors"
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                      <span>Thêm vị trí</span>
                    </button>
                  </div>

                  {airLocations.length === 0 ? (
                    <div className="px-3 py-2 text-[11px] text-slate-500 bg-slate-50/70 border border-dashed border-slate-200 rounded-md">
                      Chưa có vị trí thực hiện. Nhấn &ldquo;Thêm vị trí&rdquo; để tạo VT 1, VT 2, VT 3...
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {airLocations.map((entry, idx) => {
                        const { code, note } = parseSurfaceLocationEntry(entry, idx, true);
                        return (
                          <div
                            key={`${code}-${idx}`}
                            data-testid={`air-location-item-${idx}`}
                            className="flex items-center gap-1.5 p-1.5 bg-slate-50/70 border border-slate-200 rounded-md"
                          >
                            <span className="px-2 py-1 text-[11px] font-mono font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded shrink-0">
                              {code}
                            </span>
                            <input
                              type="text"
                              value={note}
                              onChange={(e) => onUpdateAirLocationNote(idx, e.target.value)}
                              aria-label={`Mô tả vị trí không khí ${code}`}
                              placeholder="Mô tả vị trí (tùy chọn)..."
                              className="flex-1 min-w-0 px-2 py-1 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                            />
                            <button
                              type="button"
                              onClick={() => onRemoveAirLocation(idx)}
                              aria-label={`Xóa vị trí không khí ${code}`}
                              className="p-1 text-slate-400 hover:text-rose-700 rounded transition-colors shrink-0"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Kỹ thuật lấy mẫu dùng chung cho tất cả Vị trí thực hiện (Vi sinh không khí) */}
                  <div
                    data-testid="air-location-sampling-method-box"
                    className="pt-1 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 max-w-md">
                      <label
                        htmlFor="cat-air-location-sampling-method"
                        className="block text-[11px] font-medium text-slate-700"
                      >
                        Kỹ thuật lấy mẫu — Vị trí thực hiện{' '}
                        <span className="font-normal text-slate-500">(dùng chung cho VT 1, VT 2, VT 3...)</span>
                      </label>
                      <button
                        type="button"
                        data-testid="toggle-mgr-air-sampling-method"
                        aria-expanded={openRowManager === 'air-sampling-method'}
                        onClick={() => toggleRowManager('air-sampling-method')}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
                      >
                        <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                        <span>
                          {openRowManager === 'air-sampling-method' ? 'Đóng' : 'Quản lý'}
                        </span>
                      </button>
                    </div>
                    <div
                      id="cat-air-location-sampling-method"
                      data-testid="air-location-sampling-method"
                      role="group"
                      tabIndex={-1}
                      aria-label="Kỹ thuật lấy mẫu không khí dùng chung cho tất cả Vị trí thực hiện"
                      className="bg-slate-50/70 border border-slate-200 rounded-md overflow-hidden focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                    >
                      {(() => {
                        const selectedTokens = parseMultiSelectTokens(airLocationSamplingMethod);
                        const selectedSet = new Set(selectedTokens);
                        const allOptions = [
                          ...airSamplingMethodOptions,
                          ...selectedTokens.filter((t) => !airSamplingMethodOptions.includes(t)),
                        ];
                        const selectedCount = allOptions.filter((opt) => selectedSet.has(opt)).length;
                        return (
                          <>
                            <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                              <span>
                                Chọn nhiều kỹ thuật lấy mẫu ·{' '}
                                <span
                                  data-testid="air-sampling-method-selected-count"
                                  className={`tabular-nums ${
                                    selectedCount > 0 ? 'font-medium text-teal-700' : 'text-slate-500'
                                  }`}
                                >
                                  Đã chọn {selectedCount}/{allOptions.length}
                                </span>
                              </span>
                              <div className="inline-flex items-center gap-1.5">
                                {allOptions.length > 0 && selectedCount < allOptions.length && (
                                  <button
                                    type="button"
                                    data-testid="air-sampling-method-select-all"
                                    onClick={() =>
                                      onChangeAirLocationSamplingMethod(
                                        allOptions.join(' · ').slice(0, 400)
                                      )
                                    }
                                    className="px-1.5 py-0.5 text-[10px] font-medium text-teal-700 hover:text-teal-900 bg-white hover:bg-teal-50 border border-teal-200 rounded transition-colors whitespace-nowrap"
                                  >
                                    Chọn tất cả
                                  </button>
                                )}
                                {selectedCount > 0 && (
                                  <button
                                    type="button"
                                    data-testid="air-sampling-method-clear-all"
                                    onClick={() => onChangeAirLocationSamplingMethod('')}
                                    className="px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:text-rose-700 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded transition-colors whitespace-nowrap"
                                  >
                                    Bỏ chọn
                                  </button>
                                )}
                              </div>
                            </div>
                            <div className="p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {allOptions.map((opt) => {
                                const checked = selectedSet.has(opt);
                                return (
                                  <label
                                    key={opt}
                                    className={`flex items-start gap-2 px-2.5 py-1.5 rounded border text-xs cursor-pointer transition-colors ${
                                      checked
                                        ? 'bg-teal-50 border-teal-400 text-teal-900 font-medium'
                                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() =>
                                        onChangeAirLocationSamplingMethod(
                                          toggleMultiSelectToken(
                                            airLocationSamplingMethod,
                                            opt,
                                            400
                                          )
                                        )
                                      }
                                      className="w-3.5 h-3.5 mt-0.5 rounded border-slate-300 text-teal-700 shrink-0"
                                    />
                                    <span className="leading-snug flex-1">{opt}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </>
                        );
                      })()}
                    </div>
                    {openRowManager === 'air-sampling-method' && (
                      <ManagedFieldOptionsManager
                        fieldKind="air_sampling_method"
                        title="Quản lý danh sách Kỹ thuật lấy mẫu không khí (HDVS 001)"
                        fieldLabel="Kỹ thuật lấy mẫu"
                        addPlaceholder="Thêm kỹ thuật lấy mẫu không khí mới (VD: Lắng bụi, Hút bụi máy lấy mẫu...)"
                        options={airSamplingMethodOptions}
                        defaultOptions={DEFAULT_AIR_SAMPLING_METHOD_OPTIONS}
                        selectedValue={airLocationSamplingMethod}
                        testIdPrefix="air-sampling-method"
                        scopeBadgeText="Áp dụng cho Vị trí thực hiện & Tủ ATSH (Vi sinh không khí)"
                        onChangeOptions={handleChangeAirSamplingMethodOptions}
                        onSelectValue={onChangeAirLocationSamplingMethod}
                        onRenameValueAcrossItems={onRenameAirSamplingMethod}
                        onDeleteValueAcrossItems={onDeleteAirSamplingMethod}
                        onClose={() => setOpenRowManager(null)}
                      />
                    )}
                  </div>

                  {/* Số điểm lấy mẫu/vị trí (Vi sinh không khí) */}
                  <div
                    data-testid="air-points-per-location-box"
                    className="pt-1 space-y-1.5"
                  >
                    <label
                      htmlFor="cat-air-points-per-location"
                      className="block text-[11px] font-medium text-slate-700"
                    >
                      Số điểm lấy mẫu/vị trí
                    </label>
                    <input
                      id="cat-air-points-per-location"
                      data-testid="air-points-per-location"
                      type="number"
                      min={2}
                      max={5}
                      step={1}
                      inputMode="numeric"
                      value={airPointsPerLocationInput}
                      onChange={(e) => onChangeAirPointsPerLocationInput(e.target.value)}
                      placeholder="VD: 2, 3, 4, 5"
                      className="w-full max-w-md px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                    />
                    {(() => {
                      const pts = normalizePointsPerLocation(airPointsPerLocationInput);
                      if (pts !== undefined && airLocations.length > 0) {
                        return (
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            Tổng: {airLocations.length * pts} điểm ({airLocations.length} vị trí × {pts} điểm/vị trí)
                          </p>
                        );
                      }
                      if (airPointsPerLocationInput.trim() !== '' && pts === undefined) {
                        return (
                          <p className="text-[11px] text-rose-700">
                            Vui lòng nhập số nguyên từ 2 đến 5.
                          </p>
                        );
                      }
                      return (
                        <p className="text-[11px] text-slate-500">
                          Số điểm lấy mẫu áp dụng cho mỗi vị trí thực hiện (2–5).
                        </p>
                      );
                    })()}
                  </div>
                </div>
                )}

                {/* 4. Mức chấp nhận (Vi sinh không khí) — chỉ hiển thị ở chế độ cũ khi không cấu hình theo từng vị trí */}
                {!onChangeAirLocationConfigs && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="cat-area-airzone"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Mức chấp nhận
                    </label>
                    <div className="inline-flex flex-wrap items-center gap-2.5 text-[11px]">
                      <button
                        type="button"
                        data-testid="select-all-acceptance-air"
                        onClick={() =>
                          onChangeAirAcceptanceCriteria(
                            applyAllAcceptanceSuggestions(
                              airAcceptanceCriteria,
                              airAcceptanceSuggestions
                            )
                          )
                        }
                        className="font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                      >
                        Chọn tất cả gợi ý
                      </button>
                      {airAcceptanceCriteria.trim().length > 0 && (
                        <button
                          type="button"
                          data-testid="clear-acceptance-air"
                          onClick={() => onChangeAirAcceptanceCriteria('')}
                          className="text-slate-500 hover:text-rose-700 whitespace-nowrap"
                        >
                          Xóa
                        </button>
                      )}
                      <span className="text-slate-300" aria-hidden="true">|</span>
                      <button
                        type="button"
                        data-testid="toggle-threshold-mgr-air"
                        aria-expanded={openThresholdManager === 'air'}
                        onClick={() => toggleThresholdManager('air')}
                        className="inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                      >
                        <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                        <span>
                          {openThresholdManager === 'air' ? 'Đóng quản lý' : 'Quản lý ngưỡng'}
                        </span>
                      </button>
                      <span className="text-slate-300" aria-hidden="true">|</span>
                      <button
                        type="button"
                        aria-expanded={editingAirLimits}
                        aria-label="Tùy chỉnh ngưỡng vi sinh không khí"
                        onClick={onToggleEditAir}
                        className="inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                      >
                        <Edit3 className="w-3 h-3" aria-hidden="true" />
                        <span>{editingAirLimits ? 'Thu gọn' : 'Tùy chỉnh'}</span>
                      </button>
                    </div>
                  </div>
                  <div
                    id="cat-area-airzone"
                    data-testid="air-threshold-checkboxes"
                    role="group"
                    aria-label="Mức chấp nhận vi sinh không khí (chọn nhiều)"
                    className="bg-slate-50/70 border border-slate-200 rounded-md overflow-hidden"
                  >
                    <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                      <span>
                        Chọn nhiều ngưỡng áp dụng ·{' '}
                        <span
                          data-testid="air-threshold-selected-count"
                          className={`tabular-nums ${
                            selectedAirPresets.length > 0
                              ? 'font-medium text-teal-700'
                              : 'text-slate-500'
                          }`}
                        >
                          Đã chọn {selectedAirPresets.length}/{thresholdPresets.air.length}
                        </span>
                      </span>
                      <div className="inline-flex items-center gap-1.5">
                        {thresholdPresets.air.length > 0 &&
                          selectedAirPresets.length < thresholdPresets.air.length && (
                            <button
                              type="button"
                              data-testid="air-threshold-select-all"
                              onClick={() => {
                                let next = airAcceptanceCriteria;
                                for (const p of thresholdPresets.air) {
                                  const matched = findMatchingAirPresetLabel(
                                    next,
                                    p,
                                    airSelectedParams,
                                    airCustomParam
                                  );
                                  if (!matched) {
                                    const label = formatAirPresetOptionLabel(
                                      p,
                                      airSelectedParams,
                                      airCustomParam
                                    );
                                    next = toggleAcceptanceSuggestion(next, label);
                                  }
                                }
                                onChangeAirAcceptanceCriteria(next);
                                if (selectedAirPresets.length === 0 && thresholdPresets.air.length > 0) {
                                  const first = thresholdPresets.air[0];
                                  onApplyAirPreset(
                                    first.baseZone,
                                    airPresetToCustomLimits(first),
                                    first.parameterLimits
                                  );
                                }
                              }}
                              className="px-1.5 py-0.5 text-[10px] font-medium text-teal-700 hover:text-teal-900 bg-white hover:bg-teal-50 border border-teal-200 rounded transition-colors whitespace-nowrap"
                            >
                              Chọn tất cả
                            </button>
                          )}
                        {selectedAirPresets.length > 0 && (
                          <button
                            type="button"
                            data-testid="air-threshold-clear-all"
                            onClick={() => {
                              let next = airAcceptanceCriteria;
                              for (const p of thresholdPresets.air) {
                                const matched = findMatchingAirPresetLabel(
                                  next,
                                  p,
                                  airSelectedParams,
                                  airCustomParam
                                );
                                if (matched) {
                                  next = toggleAcceptanceSuggestion(next, matched);
                                }
                              }
                              onChangeAirAcceptanceCriteria(next);
                            }}
                            className="px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:text-rose-700 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded transition-colors whitespace-nowrap"
                          >
                            Bỏ chọn
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {thresholdPresets.air.map((preset) => {
                        const matchedLabel = findMatchingAirPresetLabel(
                          airAcceptanceCriteria,
                          preset,
                          airSelectedParams,
                          airCustomParam
                        );
                        const checked = Boolean(matchedLabel);
                        return (
                          <label
                            key={preset.id}
                            className={`flex items-start gap-2 px-2.5 py-1.5 rounded border text-xs cursor-pointer transition-colors ${
                              checked
                                ? 'bg-teal-50 border-teal-400 text-teal-900 font-medium'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                if (matchedLabel) {
                                  onChangeAirAcceptanceCriteria(
                                    toggleAcceptanceSuggestion(
                                      airAcceptanceCriteria,
                                      matchedLabel
                                    )
                                  );
                                  const remaining = selectedAirPresets.filter(
                                    (p) => p.id !== preset.id
                                  );
                                  if (remaining.length > 0) {
                                    const nextActive =
                                      remaining.find((p) => p.id === activeAirPresetId) ||
                                      remaining[0];
                                    onApplyAirPreset(
                                      nextActive.baseZone,
                                      airPresetToCustomLimits(nextActive),
                                      nextActive.parameterLimits
                                    );
                                  }
                                  return;
                                }
                                const label = formatAirPresetOptionLabel(
                                  preset,
                                  airSelectedParams,
                                  airCustomParam
                                );
                                onChangeAirAcceptanceCriteria(
                                  toggleAcceptanceSuggestion(airAcceptanceCriteria, label)
                                );
                                onApplyAirPreset(
                                  preset.baseZone,
                                  airPresetToCustomLimits(preset),
                                  preset.parameterLimits
                                );
                              }}
                              className="w-3.5 h-3.5 mt-0.5 rounded border-slate-300 text-teal-700 shrink-0"
                            />
                            <span className="min-w-0 flex-1 leading-snug">
                              <span className="block truncate" title={preset.areaLabel}>
                                {preset.areaLabel}
                              </span>
                              <span
                                className="block text-[10px] font-mono tabular-nums font-normal text-slate-500 truncate"
                                title={formatAirPresetParams(
                                  preset,
                                  airSelectedParams,
                                  airCustomParam
                                )}
                              >
                                {formatAirPresetParams(
                                  preset,
                                  airSelectedParams,
                                  airCustomParam
                                )}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                  {openThresholdManager === 'air' && (
                    <ThresholdPresetManager
                      category="air"
                      catalog={thresholdPresets}
                      activePresetId={activeAirPresetId}
                      selectedParameters={airSelectedParams}
                      customParameter={airCustomParam}
                      multiSelect
                      selectedPresetIds={selectedAirPresets.map((p) => p.id)}
                      onTogglePreset={(preset) => {
                        const p = preset as AirThresholdPreset;
                        const matchedLabel = findMatchingAirPresetLabel(
                          airAcceptanceCriteria,
                          p,
                          airSelectedParams,
                          airCustomParam
                        );
                        if (matchedLabel) {
                          const next = toggleAcceptanceSuggestion(airAcceptanceCriteria, matchedLabel);
                          onChangeAirAcceptanceCriteria(next);
                          const remaining = selectedAirPresets.filter((item) => item.id !== p.id);
                          if (remaining.length > 0) {
                            const nextActive =
                              remaining.find((item) => item.id === activeAirPresetId) ||
                              remaining[0];
                            onApplyAirPreset(
                              nextActive.baseZone,
                              airPresetToCustomLimits(nextActive),
                              nextActive.parameterLimits
                            );
                          }
                          return;
                        }
                        const label = formatAirPresetOptionLabel(
                          p,
                          airSelectedParams,
                          airCustomParam
                        );
                        onChangeAirAcceptanceCriteria(
                          toggleAcceptanceSuggestion(airAcceptanceCriteria, label)
                        );
                        onApplyAirPreset(
                          p.baseZone,
                          airPresetToCustomLimits(p),
                          p.parameterLimits
                        );
                      }}
                      onSelectAllPresets={(presets) => {
                        let next = airAcceptanceCriteria;
                        for (const preset of presets) {
                          const p = preset as AirThresholdPreset;
                          const matched = findMatchingAirPresetLabel(
                            next,
                            p,
                            airSelectedParams,
                            airCustomParam
                          );
                          if (!matched) {
                            const label = formatAirPresetOptionLabel(
                              p,
                              airSelectedParams,
                              airCustomParam
                            );
                            next = toggleAcceptanceSuggestion(next, label);
                          }
                        }
                        onChangeAirAcceptanceCriteria(next);
                      }}
                      onClearAllPresets={() => {
                        let next = airAcceptanceCriteria;
                        for (const p of thresholdPresets.air) {
                          const matched = findMatchingAirPresetLabel(
                            next,
                            p,
                            airSelectedParams,
                            airCustomParam
                          );
                          if (matched) {
                            next = toggleAcceptanceSuggestion(next, matched);
                          }
                        }
                        onChangeAirAcceptanceCriteria(next);
                      }}
                      onChangeCatalog={onChangeThresholdPresets}
                      onSelectPreset={(preset) => {
                        const p = preset as AirThresholdPreset;
                        onApplyAirPreset(
                          p.baseZone,
                          airPresetToCustomLimits(p),
                          p.parameterLimits
                        );
                      }}
                      onDeletedPreset={(deletedId) => {
                        const deletedPreset = thresholdPresets.air.find(
                          (p) => p.id === deletedId
                        );
                        if (deletedPreset) {
                          const matched = findMatchingAirPresetLabel(
                            airAcceptanceCriteria,
                            deletedPreset,
                            airSelectedParams,
                            airCustomParam
                          );
                          if (matched) {
                            onChangeAirAcceptanceCriteria(
                              toggleAcceptanceSuggestion(airAcceptanceCriteria, matched)
                            );
                          }
                        }
                      }}
                      onClose={() => setOpenThresholdManager(null)}
                    />
                  )}
                  {!hidePerIndicatorThresholds && airModes.otherParams.length > 0 && (
                    <div
                      data-testid="air-per-indicator-thresholds"
                      className="mt-2 p-2.5 bg-slate-50/80 border border-slate-200 rounded-md space-y-2"
                    >
                      <div className="text-[10px] font-semibold text-slate-600">
                        Ngưỡng chi tiết theo chỉ tiêu đã chọn ({airModes.otherParams.length})
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {airModes.otherParams.map((param, idx) => {
                          const listId = `cat-air-param-thresh-list-${idx}`;
                          const suggestions = getParameterThresholdSuggestions(param, 'air');
                          const val =
                            airParameterThresholds[param] ??
                            getDefaultParameterThreshold(param, 'air');
                          return (
                            <div key={param}>
                              <label
                                htmlFor={`cat-air-param-thresh-${idx}`}
                                className="block text-[10px] font-medium text-slate-600 mb-0.5 truncate"
                              >
                                {param}
                              </label>
                              <input
                                id={`cat-air-param-thresh-${idx}`}
                                data-param={param}
                                type="text"
                                list={listId}
                                value={val}
                                onChange={(e) =>
                                  onChangeAirParameterThreshold(param, e.target.value)
                                }
                                placeholder={getDefaultParameterThreshold(param, 'air')}
                                className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                              />
                              <datalist id={listId}>
                                {suggestions.map((s) => (
                                  <option key={s} value={s} />
                                ))}
                              </datalist>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
                )}
                {onChangeAirLocationConfigs && !hidePerIndicatorThresholds && airModes.otherParams.length > 0 && (
                  <div
                    data-testid="air-per-indicator-thresholds"
                    className="mt-2 p-2.5 bg-slate-50/80 border border-slate-200 rounded-md space-y-2"
                  >
                    <div className="text-[10px] font-semibold text-slate-600">
                      Ngưỡng chi tiết theo chỉ tiêu đã chọn ({airModes.otherParams.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {airModes.otherParams.map((param, idx) => {
                        const listId = `cat-air-param-thresh-list-${idx}`;
                        const suggestions = getParameterThresholdSuggestions(param, 'air');
                        const val =
                          airParameterThresholds[param] ??
                          getDefaultParameterThreshold(param, 'air');
                        return (
                          <div key={param}>
                            <label
                              htmlFor={`cat-air-param-thresh-${idx}`}
                              className="block text-[10px] font-medium text-slate-600 mb-0.5 truncate"
                            >
                              {param}
                            </label>
                            <input
                              id={`cat-air-param-thresh-${idx}`}
                              data-param={param}
                              type="text"
                              list={listId}
                              value={val}
                              onChange={(e) =>
                                onChangeAirParameterThreshold(param, e.target.value)
                              }
                              placeholder={getDefaultParameterThreshold(param, 'air')}
                              className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                            />
                            <datalist id={listId}>
                              {suggestions.map((s) => (
                                <option key={s} value={s} />
                              ))}
                            </datalist>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {editingAirLimits && customAirLimits && (airModes.hasTpc || airModes.hasMold) && (
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                    <div
                      className={`grid gap-1.5 ${
                        airModes.hasTpc && airModes.hasMold
                          ? 'grid-cols-3'
                          : airModes.hasTpc
                          ? 'grid-cols-2'
                          : 'grid-cols-1'
                      }`}
                    >
                      {airModes.hasTpc && (
                        <>
                          <div>
                            <label htmlFor="cat-air-settle" className="block text-[11px] text-slate-600 mb-1">
                              TPC lắng bụi (CFU/đĩa)
                            </label>
                            <input
                              id="cat-air-settle"
                              type="number"
                              min="0"
                              step="1"
                              value={customAirLimits.settleMaxTpc}
                              onChange={(e) =>
                                onChangeCustomAir({
                                  ...customAirLimits,
                                  settleMaxTpc: Number(e.target.value),
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded"
                            />
                          </div>
                          <div>
                            <label htmlFor="cat-air-sampler" className="block text-[11px] text-slate-600 mb-1">
                              TPC hút khí (CFU/m³)
                            </label>
                            <input
                              id="cat-air-sampler"
                              type="number"
                              min="0"
                              step="1"
                              value={customAirLimits.samplerMaxTpc}
                              onChange={(e) =>
                                onChangeCustomAir({
                                  ...customAirLimits,
                                  samplerMaxTpc: Number(e.target.value),
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded"
                            />
                          </div>
                        </>
                      )}
                      {airModes.hasMold && (
                        <div>
                          <label htmlFor="cat-air-mold" className="block text-[11px] text-slate-600 mb-1">
                            Men-Mốc max (CFU)
                          </label>
                          <input
                            id="cat-air-mold"
                            type="number"
                            min="0"
                            step="1"
                            value={customAirLimits.maxMold}
                            onChange={(e) =>
                              onChangeCustomAir({
                                ...customAirLimits,
                                maxMold: Number(e.target.value),
                              })
                            }
                            className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded"
                          />
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(customAirLimits.strictLess)}
                          onChange={(e) =>
                            onChangeCustomAir({
                              ...customAirLimits,
                              strictLess: e.target.checked,
                            })
                          }
                          className="w-3 h-3 rounded border-slate-300 text-teal-700"
                        />
                        <span>Nghiêm ngặt (&lt;)</span>
                      </label>
                      <button
                        type="button"
                        onClick={onResetCustomAir}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800"
                      >
                        <RotateCcw className="w-3 h-3" aria-hidden="true" />
                        <span>Mặc định</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 5. Air item-level Frequency, Performer & Approver */}
                {!hideAssignmentRow && (
                <div
                  data-testid="air-personnel-row"
                  className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3"
                >
                  {renderManagedDroplistField({
                    id: 'cat-air-frequency',
                    label: 'Tần suất thực hiện',
                    emptyOptionLabel: '— Chọn tần suất —',
                    managerKey: 'air-frequency',
                    value: airFrequencyInput,
                    options: frequencyOptions,
                    onChange: onChangeAirFrequencyInput,
                  })}

                  {renderManagedDroplistField({
                    id: 'cat-air-performer',
                    label: 'Người thực hiện',
                    emptyOptionLabel: '— Chọn người thực hiện —',
                    managerKey: 'air-performer',
                    value: airPerformerInput,
                    options: performerOptions,
                    onChange: onChangeAirPerformerInput,
                  })}

                  {renderManagedDroplistField({
                    id: 'cat-air-approver',
                    label: 'Người phê duyệt',
                    emptyOptionLabel: '— Chọn người phê duyệt —',
                    managerKey: 'air-approver',
                    value: airApproverInput,
                    options: approverOptions,
                    onChange: onChangeAirApproverInput,
                  })}

                  {renderControlRowManager('air')}
                </div>
                )}

                {/* 6. Air SOP-linked Exceedance Action */}
                <div
                  data-testid="air-exceedance-action-section"
                  className="pt-3 border-t border-slate-100 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="cat-air-exceedance-action"
                      className="block text-[11px] font-medium text-slate-700"
                    >
                      Biện pháp xử lý khi vượt ngưỡng{' '}
                      <span className="font-normal text-slate-500">
                        (gợi ý liên kết từ Quy trình theo Hạng mục kiểm soát Vi sinh không khí)
                      </span>
                    </label>
                    <div className="inline-flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeAirExceedanceAction(
                            applyAllExceedanceSuggestions(
                              airExceedanceAction,
                              airSopSuggestions
                            )
                          )
                        }
                        className="font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                      >
                        Chọn tất cả gợi ý
                      </button>
                      {airExceedanceAction.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={() => onChangeAirExceedanceAction('')}
                          className="text-slate-500 hover:text-rose-700 whitespace-nowrap"
                        >
                          Xóa
                        </button>
                      )}
                    </div>
                  </div>

                  <div
                    data-testid="air-sop-action-suggestions"
                    className="bg-slate-50/70 border border-slate-200 rounded-md overflow-hidden"
                  >
                    <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                      <span>
                        Quy trình liên kết:{' '}
                        <span className="font-medium text-teal-800">
                          Vi sinh không khí (BHVS 001/2)
                        </span>
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {airSopSuggestions.length} gợi ý khắc phục
                      </span>
                    </div>
                    <div className="p-2 space-y-1.5">
                      {airSopSuggestions.map((suggestion) => {
                        const checked = hasExceedanceSuggestion(
                          airExceedanceAction,
                          suggestion.value
                        );
                        return (
                          <label
                            key={suggestion.id}
                            className={`flex items-start gap-2 px-2.5 py-1.5 rounded border text-xs cursor-pointer transition-colors ${
                              checked
                                ? 'bg-teal-50 border-teal-400 text-teal-900 font-medium'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                onChangeAirExceedanceAction(
                                  toggleExceedanceSuggestion(
                                    airExceedanceAction,
                                    suggestion.value
                                  )
                                )
                              }
                              className="w-3.5 h-3.5 mt-0.5 rounded border-slate-300 text-teal-700 shrink-0"
                            />
                            <span className="leading-snug flex-1">{suggestion.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <textarea
                    id="cat-air-exceedance-action"
                    rows={2}
                    value={airExceedanceAction}
                    onChange={(e) => onChangeAirExceedanceAction(e.target.value)}
                    placeholder="Chọn gợi ý từ Quy trình Vi sinh không khí ở trên hoặc nhập biện pháp xử lý khi vượt ngưỡng..."
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                  />
                </div>
                {renderControlItemSaveFooter('air_micro', 'Vi sinh không khí')}
              </div>
            )}
          </div>
          )}

          {/* Card 5: Hiệu năng đèn UV */}
          {(!onlySection || onlySection === 'uv_efficacy') && (
          <div
            data-testid="control-item-card-uv"
            className={`rounded-md border transition-colors ${
              hasUv
                ? 'bg-white border-teal-300'
                : 'bg-white/70 border-slate-200'
            }`}
          >
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              {hideCategoryCheckbox ? (
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 min-w-0">
                  <span className="truncate">Hiệu năng đèn UV</span>
                  <span className="font-mono text-[10px] font-normal text-slate-400 shrink-0">
                    BHVS 001/3
                  </span>
                </div>
              ) : (
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer min-w-0">
                  <input
                    type="checkbox"
                    checked={hasUv}
                    onChange={() => onToggleCategory('uv_efficacy')}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700 shrink-0"
                  />
                  <span className="truncate">Hiệu năng đèn UV</span>
                  <span className="font-mono text-[10px] font-normal text-slate-400 shrink-0">
                    BHVS 001/3
                  </span>
                </label>
              )}
              <span
                className={`text-[11px] font-mono tabular-nums shrink-0 ${
                  hasUv ? 'text-teal-800 font-medium' : 'text-slate-400'
                }`}
                title={hasUv ? formatUvLimitsShort(uvEffectiveLimits) : 'Chưa áp dụng'}
              >
                {hasUv ? formatUvLimitsShort(uvEffectiveLimits) : 'Chưa áp dụng'}
              </span>
            </div>

            {(hideCategoryCheckbox || hasUv) && (
              <div className="px-3.5 pb-3.5 pt-3 border-t border-slate-100 space-y-3.5">
                {/* 1a. Khu vực kiểm tra (Vị trí thực hiện đèn UV) */}
                <div
                  data-testid="uv-locations-section"
                  className="space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="block text-[11px] font-semibold text-slate-700">
                      Khu vực kiểm tra{' '}
                      <span className="font-normal text-slate-500">
                        (Phòng / khu vực lắp đặt đèn UV
                        {uvLocations.length > 0 ? ` · ${uvLocations.length} khu vực` : ''})
                      </span>
                    </span>
                    <button
                      type="button"
                      data-testid="add-uv-location-btn"
                      onClick={onAddUvLocation}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded transition-colors"
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                      <span>Thêm khu vực</span>
                    </button>
                  </div>

                  {uvLocations.length === 0 ? (
                    <div className="px-3 py-2 text-[11px] text-slate-500 bg-slate-50/70 border border-dashed border-slate-200 rounded-md">
                      Chưa có khu vực kiểm tra. Nhấn &ldquo;Thêm khu vực&rdquo; để tạo VT 1, VT 2, VT 3...
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {uvLocations.map((entry, idx) => {
                        const { code, note } = parseSurfaceLocationEntry(entry, idx, true);
                        return (
                          <div
                            key={`uv-loc-${code}-${idx}`}
                            data-testid={`uv-location-item-${idx}`}
                            className="flex items-start gap-2 p-2 bg-slate-50/70 border border-slate-200 rounded-md"
                          >
                            <span className="px-2 py-1 text-[11px] font-mono font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded shrink-0 mt-0.5">
                              {code}
                            </span>
                            <textarea
                              rows={2}
                              value={note}
                              onChange={(e) => onUpdateUvLocationNote(idx, e.target.value)}
                              aria-label={`Khu vực kiểm tra ${code}`}
                              placeholder="Mô tả chi tiết khu vực (VD: Phòng cấy vô trùng, vị trí đèn UV trần...)"
                              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-normal leading-relaxed text-slate-800 placeholder:text-slate-400 bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600/20 resize-y min-h-[54px]"
                            />
                            <button
                              type="button"
                              onClick={() => onRemoveUvLocation(idx)}
                              aria-label={`Xóa khu vực kiểm tra ${code}`}
                              className="p-1 text-slate-400 hover:text-rose-700 rounded transition-colors shrink-0 mt-0.5"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 1b. Tủ an toàn sinh học (Mã số Tủ an toàn sinh học) */}
                <div
                  data-testid="uv-bsc-section"
                  className="pt-3 border-t border-slate-100 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="block text-[11px] font-semibold text-slate-700">
                      Tủ an toàn sinh học{' '}
                      <span className="font-normal text-slate-500">
                        (Mã số Tủ an toàn sinh học
                        {uvBscCodes.filter((c) => c.trim()).length > 0
                          ? ` · ${uvBscCodes.filter((c) => c.trim()).length} tủ`
                          : ''}
                        )
                      </span>
                    </span>
                    <button
                      type="button"
                      data-testid="add-uv-bsc-btn"
                      onClick={onAddUvBscCode}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded transition-colors"
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                      <span>Thêm tủ</span>
                    </button>
                  </div>

                  {uvBscCodes.length === 0 ? (
                    <div className="px-3 py-2 text-[11px] text-slate-500 bg-slate-50/70 border border-dashed border-slate-200 rounded-md">
                      Chưa nhập mã số Tủ an toàn sinh học. Nhấn &ldquo;Thêm tủ&rdquo; để khai báo mã số Tủ ATSH.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {uvBscCodes.map((codeVal, idx) => (
                        <div
                          key={`uv-bsc-${idx}`}
                          data-testid={`uv-bsc-item-${idx}`}
                          className="flex items-center gap-1.5 p-1.5 bg-slate-50/70 border border-slate-200 rounded-md"
                        >
                          <span className="px-2 py-1 text-[11px] font-mono font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded shrink-0">
                            ATSH {idx + 1}
                          </span>
                          <input
                            type="text"
                            list="bsc-cabinet-codes-datalist"
                            value={codeVal}
                            onChange={(e) => onUpdateUvBscCode(idx, e.target.value)}
                            aria-label={`Mã số Tủ an toàn sinh học đèn UV ${idx + 1}`}
                            placeholder="Mã số Tủ ATSH (VD: BSC-II-01)..."
                            className="flex-1 min-w-0 px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                          />
                          <button
                            type="button"
                            onClick={() => onRemoveUvBscCode(idx)}
                            aria-label={`Xóa mã số Tủ an toàn sinh học đèn UV ${idx + 1}`}
                            className="p-1 text-slate-400 hover:text-rose-700 rounded transition-colors shrink-0"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 1c. Chủng chuẩn (Mã ATCC, Mã PTN) & Môi trường PCA (Số lô) */}
                {!hideUvStrainSection && (
                <div
                  data-testid="uv-strain-media-section"
                  className="pt-3 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-3 gap-3"
                >
                  <div className="lg:col-span-2 p-2.5 bg-slate-50/60 border border-slate-200 rounded-md space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-700">
                        Chủng chuẩn
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        Mã ATCC · Mã PTN
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="cat-uv-strain-atcc"
                          className="block text-[11px] font-medium text-slate-600 mb-1"
                        >
                          Mã ATCC
                        </label>
                        <div className="relative">
                          <input
                            id="cat-uv-strain-atcc"
                            type="text"
                            list="uv-strain-atcc-datalist"
                            value={uvStrainAtccInput}
                            onChange={(e) => onChangeUvStrainAtccInput(e.target.value)}
                            placeholder="VD: K. aerogenes ATCC 13048"
                            className="w-full px-2.5 py-1.5 pr-7 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                          />
                          {uvStrainAtccInput && (
                            <button
                              type="button"
                              onClick={() => onChangeUvStrainAtccInput('')}
                              aria-label="Xóa mã ATCC chủng chuẩn"
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-rose-700 rounded transition-colors"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="cat-uv-strain-lab-code"
                          className="block text-[11px] font-medium text-slate-600 mb-1"
                        >
                          Mã PTN
                        </label>
                        <div className="relative">
                          <input
                            id="cat-uv-strain-lab-code"
                            type="text"
                            list="uv-strain-lab-datalist"
                            value={uvStrainLabCodeInput}
                            onChange={(e) => onChangeUvStrainLabCodeInput(e.target.value)}
                            placeholder="VD: PTN-VSCĐ-01"
                            className="w-full px-2.5 py-1.5 pr-7 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                          />
                          {uvStrainLabCodeInput && (
                            <button
                              type="button"
                              onClick={() => onChangeUvStrainLabCodeInput('')}
                              aria-label="Xóa mã PTN chủng chuẩn"
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-rose-700 rounded transition-colors"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="p-2.5 bg-slate-50/60 border border-slate-200 rounded-md space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-700">
                        Môi trường PCA
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        Plate Count Agar
                      </span>
                    </div>
                    <div>
                      <label
                        htmlFor="cat-uv-pca-lot"
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Số lô
                      </label>
                      <div className="relative">
                        <input
                          id="cat-uv-pca-lot"
                          type="text"
                          list="uv-pca-lot-datalist"
                          value={uvPcaLotInput}
                          onChange={(e) => onChangeUvPcaLotInput(e.target.value)}
                          placeholder="VD: LOT-PCA-2601"
                          className="w-full px-2.5 py-1.5 pr-7 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                        />
                        {uvPcaLotInput && (
                          <button
                            type="button"
                            onClick={() => onChangeUvPcaLotInput('')}
                            aria-label="Xóa số lô môi trường PCA"
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-rose-700 rounded transition-colors"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                )}

                {/* 2. Mức chấp nhận (Hiệu năng đèn UV) */}
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="cat-area-uvzone"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Mức chấp nhận
                    </label>
                    <div className="inline-flex flex-wrap items-center gap-2.5 text-[11px]">
                      <button
                        type="button"
                        data-testid="select-all-acceptance-uv"
                        onClick={() =>
                          onChangeUvAcceptanceCriteria(
                            applyAllAcceptanceSuggestions(
                              uvAcceptanceCriteria,
                              uvAcceptanceSuggestions
                            )
                          )
                        }
                        className="font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                      >
                        Chọn tất cả gợi ý
                      </button>
                      {uvAcceptanceCriteria.trim().length > 0 && (
                        <button
                          type="button"
                          data-testid="clear-acceptance-uv"
                          onClick={() => onChangeUvAcceptanceCriteria('')}
                          className="text-slate-500 hover:text-rose-700 whitespace-nowrap"
                        >
                          Xóa
                        </button>
                      )}
                      <span className="text-slate-300" aria-hidden="true">|</span>
                      <button
                        type="button"
                        data-testid="toggle-threshold-mgr-uv"
                        aria-expanded={openThresholdManager === 'uv'}
                        onClick={() => toggleThresholdManager('uv')}
                        className="inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                      >
                        <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                        <span>
                          {openThresholdManager === 'uv' ? 'Đóng quản lý' : 'Quản lý ngưỡng'}
                        </span>
                      </button>
                      <span className="text-slate-300" aria-hidden="true">|</span>
                      <button
                        type="button"
                        aria-expanded={editingUvLimits}
                        aria-label="Tùy chỉnh ngưỡng hiệu năng đèn UV"
                        onClick={onToggleEditUv}
                        className="inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                      >
                        <Edit3 className="w-3 h-3" aria-hidden="true" />
                        <span>{editingUvLimits ? 'Thu gọn' : 'Tùy chỉnh'}</span>
                      </button>
                    </div>
                  </div>
                  <select
                    id="cat-area-uvzone"
                    value={activeUvPresetId}
                    onChange={(e) => {
                      const preset = thresholdPresets.uv.find(
                        (p) => p.id === e.target.value
                      );
                      if (preset) {
                        onApplyUvPreset(preset.baseZone, uvPresetToCustomLimits(preset));
                      } else if (e.target.value === 'custom') {
                        if (!editingUvLimits) onToggleEditUv();
                      } else {
                        onChangeUvZone(e.target.value as UvZoneType);
                      }
                    }}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                  >
                    {thresholdPresets.uv.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {formatUvPresetOptionLabel(preset)}
                      </option>
                    ))}
                    <option value="custom">Tùy chỉnh hiệu suất / giờ đèn...</option>
                  </select>
                  {openThresholdManager === 'uv' && (
                    <ThresholdPresetManager
                      category="uv"
                      catalog={thresholdPresets}
                      activePresetId={activeUvPresetId}
                      onChangeCatalog={onChangeThresholdPresets}
                      onSelectPreset={(preset) => {
                        const p = preset as UvThresholdPreset;
                        onApplyUvPreset(p.baseZone, uvPresetToCustomLimits(p));
                      }}
                      onClose={() => setOpenThresholdManager(null)}
                    />
                  )}
                  <div
                    data-testid="uv-acceptance-suggestions"
                    className="bg-slate-50/70 border border-slate-200 rounded-md overflow-hidden"
                  >
                    <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                      <span>
                        Gợi ý Mức chấp nhận:{' '}
                        <span className="font-medium text-teal-800">
                          Hiệu năng đèn UV (BHVS 001/3)
                        </span>
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {uvAcceptanceSuggestions.length} gợi ý
                      </span>
                    </div>
                    <div className="p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {uvAcceptanceSuggestions.map((suggestion) => {
                        const checked = hasAcceptanceSuggestion(
                          uvAcceptanceCriteria,
                          suggestion.value
                        );
                        return (
                          <label
                            key={suggestion.id}
                            className={`flex items-start gap-2 px-2.5 py-1.5 rounded border text-xs cursor-pointer transition-colors ${
                              checked
                                ? 'bg-teal-50 border-teal-400 text-teal-900 font-medium'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                onChangeUvAcceptanceCriteria(
                                  toggleAcceptanceSuggestion(
                                    uvAcceptanceCriteria,
                                    suggestion.value
                                  )
                                )
                              }
                              className="w-3.5 h-3.5 mt-0.5 rounded border-slate-300 text-teal-700 shrink-0"
                            />
                            <span className="leading-snug flex-1">{suggestion.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                  <textarea
                    id="cat-uv-acceptance-criteria"
                    data-testid="uv-acceptance-textarea"
                    rows={2}
                    value={uvAcceptanceCriteria}
                    onChange={(e) => onChangeUvAcceptanceCriteria(e.target.value)}
                    placeholder="Chọn gợi ý Mức chấp nhận ở trên hoặc nhập nội dung mức chấp nhận áp dụng..."
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                  />
                </div>

                {editingUvLimits && customUvLimits && (
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="cat-uv-minpct" className="block text-[11px] text-slate-600 mb-1">
                          Diệt khuẩn min (%)
                        </label>
                        <input
                          id="cat-uv-minpct"
                          type="number"
                          min="1"
                          max="100"
                          step="1"
                          value={customUvLimits.minReductionPct}
                          onChange={(e) =>
                            onChangeCustomUv({
                              ...customUvLimits,
                              minReductionPct: Number(e.target.value),
                            })
                          }
                          className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label htmlFor="cat-uv-hours" className="block text-[11px] text-slate-600 mb-1">
                          Giờ đèn max
                        </label>
                        <input
                          id="cat-uv-hours"
                          type="number"
                          min="1"
                          step="100"
                          value={customUvLimits.maxLampHours ?? ''}
                          onChange={(e) =>
                            onChangeCustomUv({
                              ...customUvLimits,
                              maxLampHours:
                                e.target.value === '' ? null : Number(e.target.value),
                            })
                          }
                          placeholder="Không giới hạn"
                          className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end pt-1 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={onResetCustomUv}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800"
                      >
                        <RotateCcw className="w-3 h-3" aria-hidden="true" />
                        <span>Mặc định</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 3. UV item-level Frequency, Performer & Approver */}
                {!hideAssignmentRow && (
                <div
                  data-testid="uv-personnel-row"
                  className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3"
                >
                  {renderManagedDroplistField({
                    id: 'cat-uv-frequency',
                    label: 'Tần suất thực hiện',
                    emptyOptionLabel: '— Chọn tần suất —',
                    managerKey: 'uv-frequency',
                    value: uvFrequencyInput,
                    options: frequencyOptions,
                    onChange: onChangeUvFrequencyInput,
                  })}

                  {renderManagedDroplistField({
                    id: 'cat-uv-performer',
                    label: 'Người thực hiện',
                    emptyOptionLabel: '— Chọn người thực hiện —',
                    managerKey: 'uv-performer',
                    value: uvPerformerInput,
                    options: performerOptions,
                    onChange: onChangeUvPerformerInput,
                  })}

                  {renderManagedDroplistField({
                    id: 'cat-uv-approver',
                    label: 'Người phê duyệt',
                    emptyOptionLabel: '— Chọn người phê duyệt —',
                    managerKey: 'uv-approver',
                    value: uvApproverInput,
                    options: approverOptions,
                    onChange: onChangeUvApproverInput,
                  })}

                  {renderControlRowManager('uv')}
                </div>
                )}
                {renderControlItemSaveFooter('uv_efficacy', 'Hiệu năng đèn UV')}
              </div>
            )}
          </div>
          )}
        </div>
        )}
      </div>
    </div>
  );
};
