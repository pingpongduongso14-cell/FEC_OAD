import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Edit3,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  AcceptanceCriteriaGroupId,
  ACTIVE_PERSONNEL_ROLES,
  ACTIVE_PERSONNEL_SCOPES,
  collectUniqueAssignmentNames,
  DEFAULT_SURFACE_LOCATIONS,
  EQUIPMENT_KIND_LABELS,
  evaluateCalibrationStatus,
  filterAreasByLabo,
  findAreaCodeConflict,
  findDuplicateAreaCodes,
  findDuplicateEquipmentCodes,
  findDuplicatePersonnelCodes,
  findEquipmentCodeConflict,
  findPersonnelCodeConflict,
  formatAreaCategoryLabels,
  formatEquipmentDisplayLabel,
  formatEquipmentInputValue,
  formatHumidityLimitShort,
  formatSurfaceCultureMediaSummary,
  formatSurfaceLocationEntry,
  formatTemperatureLimitShort,
  formatUvStrainSummary,
  normalizeAreaCodeKey,
  formatPersonnelResponsibilities,
  formatPersonnelScopeLabel,
  formatStandardAreaSummary,
  formatStandardCategories,
  formatStandardParameters,
  formatStandardZoneScope,
  generateAreasCsv,
  generateEquipmentCsv,
  generatePersonnelCsv,
  generateStandardsCsv,
  getDefaultAcceptanceGroupForCategory,
  getDefaultLaboForLabScope,
  getLabScopeForLabo,
  getNextSurfaceLocationCode,
  hasAcceptanceCriterion,
  inferLaboFromAreaCode,
  isMicrobiologicalParameter,
  ISO_STANDARDS_CATALOG,
  normalizeAirSamplingMethodLabel,
  normalizePersonnelRole,
  normalizePointsPerLocation,
  normalizeSurfaceSamplingMethodLabel,
  parsePersonnelResponsibilities,
  parseStandardParameters,
  parseSurfaceLocationEntry,
  PERSONNEL_RESPONSIBILITY_OPTIONS,
  PERSONNEL_ROLE_LABELS,
  PersonnelResponsibility,
  personnelScopeMatchesLabFilter,
  PRESET_ACCEPTANCE_CRITERIA_GROUPS,
  PRESET_AREA_CODES,
  PRESET_AREA_NAMES,
  PRESET_PERSONNEL_CODES,
  PRESET_STANDARD_LAB_SCOPES,
  PRESET_STANDARD_LABOS,
  PRESET_MICRO_PARAMETERS,
  PRESET_STANDARD_PARAMETERS,
  resolveAreaLaboCode,
  resolveEquipmentInput,
  resolvePersonnelInput,
  resolvePersonnelLabScopes,
  sortAreasByCodeAsc,
  sortPersonnelByCodeAsc,
  toggleAcceptanceCriterion,
  validateAreaDraft,
  validateEquipmentDraft,
  validatePersonnelDraft,
  validateStandardDraft,
} from '../domain/catalogData';
import {
  getManagedDefaultCultureMedium,
  loadManagedCultureMediaCatalog,
} from '../domain/cultureMediaPresets';
import {
  ACTIVE_MONITORING_CATEGORIES,
  CATEGORY_LABELS,
  formatAirLimitsShort,
  formatSurfaceLimitsShort,
  formatUvLimitsShort,
  getDefaultAirLimits,
  getDefaultSurfaceLimits,
  getDefaultTempRhLimits,
  getDefaultUvLimits,
  LAB_TYPE_LABELS,
} from '../domain/isoRules';
import {
  applyAllExceedanceSuggestions,
  getSopExceedanceSuggestionsForCategories,
  hasExceedanceSuggestion,
  toggleExceedanceSuggestion,
} from '../domain/sopData';
import { AreaControlItemsPanel } from './AreaControlItemsPanel';
import {
  CONTROL_ITEM_SECTION_LABELS,
  ControlItemSectionKey,
  mergeSingleControlItemIntoArea,
} from '../domain/controlItemSave';
import {
  AllowableThresholdCatalog,
  formatAirThresholdSummary,
  formatSurfaceThresholdSummary,
  getDefaultParameterThreshold,
  loadThresholdPresetsCatalog,
  saveThresholdPresetsCatalog,
} from '../domain/thresholdPresets';
import { stripVietnameseDiacritics } from '../domain/vietnameseTelex';
import {
  AirZoneType,
  CatalogStandardItem,
  ChemPressureZone,
  CustomAirLimits,
  CustomSurfaceLimits,
  CustomTempRhLimits,
  CustomUvLimits,
  EquipmentKind,
  LabAreaConfig,
  LabEquipmentItem,
  LaboCode,
  LabPersonnelItem,
  LabType,
  MonitoringCategory,
  PersonnelRole,
  SurfaceZoneType,
  TempRhZoneType,
  UvZoneType,
} from '../domain/types';

export type CatalogTab = 'areas' | 'equipment' | 'standards' | 'personnel';

interface DataCatalogViewProps {
  areas: LabAreaConfig[];
  equipment: LabEquipmentItem[];
  personnel: LabPersonnelItem[];
  standards?: CatalogStandardItem[];
  initialSubTab?: CatalogTab;
  focusTarget?: {
    areaId?: string;
    focusField?: 'surface_sampling_method';
    token: number;
  } | null;
  onConsumeFocusTarget?: () => void;
  onUpsertArea: (area: LabAreaConfig) => Promise<void>;
  onDeleteArea: (areaId: string) => Promise<void>;
  onUpsertEquipment: (item: LabEquipmentItem) => Promise<void>;
  onDeleteEquipment: (itemId: string) => Promise<void>;
  onUpsertPersonnel: (person: LabPersonnelItem) => Promise<void>;
  onDeletePersonnel: (personId: string) => Promise<void>;
  onUpsertStandard?: (standard: CatalogStandardItem) => Promise<void>;
  onDeleteStandard?: (standardId: string) => Promise<void>;
  onResetStandards?: () => Promise<void>;
  canManageCatalog?: boolean;
  onQuickMonitorArea?: (category: MonitoringCategory, areaId: string) => void;
  scopedCategory?: ControlItemSectionKey;
  embedded?: boolean;
  selectedAreaId?: string;
  onSelectAreaForMonitoring?: (areaId: string) => void;
}

const ALL_CATEGORIES: MonitoringCategory[] = ACTIVE_MONITORING_CATEGORIES;

const AREA_CATEGORY_CHECKBOX_LABELS: Record<MonitoringCategory, string> = {
  temp_rh: CATEGORY_LABELS.temp_rh,
  surface_micro: 'Vi sinh bề mặt',
  air_micro: 'Vi sinh không khí',
  uv_efficacy: 'Hiệu năng đèn UV',
  chem_comfort: CATEGORY_LABELS.chem_comfort,
};

function downloadCsvFile(content: string, filename: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function DataCatalogView({
  areas,
  equipment,
  personnel,
  standards = ISO_STANDARDS_CATALOG,
  initialSubTab = 'areas',
  focusTarget = null,
  onConsumeFocusTarget,
  onUpsertArea,
  onDeleteArea,
  onUpsertEquipment,
  onDeleteEquipment,
  onUpsertPersonnel,
  onDeletePersonnel,
  onUpsertStandard,
  onDeleteStandard,
  onResetStandards,
  canManageCatalog = true,
  scopedCategory,
  embedded = false,
  selectedAreaId,
  onSelectAreaForMonitoring,
}: DataCatalogViewProps) {
  const normalizeSubTab = (_tab: CatalogTab): 'areas' => 'areas';

  const [activeSubTab, setActiveSubTab] = useState<'areas' | 'equipment' | 'personnel'>(() =>
    normalizeSubTab(initialSubTab)
  );
  const [activeFormType, setActiveFormType] = useState<CatalogTab>('areas');
  const [areaScopeFilter, setAreaScopeFilter] = useState<'category' | 'all'>('category');
  const formDrawerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActiveSubTab(normalizeSubTab(initialSubTab));
  }, [initialSubTab]);

  useEffect(() => {
    if (!scopedCategory) return;
    setAreaScopeFilter('category');
    setEditingAreaId(undefined);
    setAreaCategories([scopedCategory]);
    setAreaMonitorTemp(scopedCategory === 'temp_rh');
    setAreaMonitorRh(scopedCategory === 'temp_rh');
  }, [scopedCategory]);
  const [labFilter, setLabFilter] = useState<'all' | LabType>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>('');
  const [statusNotice, setStatusNotice] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [savingControlItem, setSavingControlItem] = useState<ControlItemSectionKey | null>(null);
  const [controlItemSaveFeedback, setControlItemSaveFeedback] = useState<
    Partial<Record<ControlItemSectionKey, { type: 'success' | 'error'; message: string }>>
  >({});
  const [thresholdPresets, setThresholdPresets] = useState<AllowableThresholdCatalog>(() =>
    loadThresholdPresetsCatalog()
  );
  const handleChangeThresholdPresets = (next: AllowableThresholdCatalog) => {
    setThresholdPresets(next);
    saveThresholdPresetsCatalog(next);
  };

  // Area form state
  const [editingAreaId, setEditingAreaId] = useState<string | undefined>(undefined);
  const [areaCode, setAreaCode] = useState<string>('');
  const [areaName, setAreaName] = useState<string>('');
  const [areaLabo, setAreaLabo] = useState<LaboCode>('VSCĐ');
  const [areaLabType, setAreaLabType] = useState<LabType>('micro');
  const [areaCategories, setAreaCategories] = useState<MonitoringCategory[]>(['temp_rh']);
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
  const [areaAirZone, setAreaAirZone] = useState<AirZoneType>('processing');
  const [areaUvZone, setAreaUvZone] = useState<UvZoneType>('uv_standard');
  const [areaPressureZone, setAreaPressureZone] = useState<ChemPressureZone>('negative_chem_lab');
  const [editingSurfaceLimits, setEditingSurfaceLimits] = useState<boolean>(false);
  const [customSurfaceLimits, setCustomSurfaceLimits] = useState<CustomSurfaceLimits | null>(null);
  const [editingAirLimits, setEditingAirLimits] = useState<boolean>(false);
  const [customAirLimits, setCustomAirLimits] = useState<CustomAirLimits | null>(null);
  const [editingUvLimits, setEditingUvLimits] = useState<boolean>(false);
  const [customUvLimits, setCustomUvLimits] = useState<CustomUvLimits | null>(null);
  const [areaPerformerId, setAreaPerformerId] = useState<string>('');
  const [areaPerformerFallbackName, setAreaPerformerFallbackName] = useState<string>('');
  const [areaSupervisorId, setAreaSupervisorId] = useState<string>('');
  const [areaSupervisorFallbackName, setAreaSupervisorFallbackName] = useState<string>('');
  const [areaApproverId, setAreaApproverId] = useState<string>('');
  const [areaApproverFallbackName, setAreaApproverFallbackName] = useState<string>('');
  const [tempRhFrequencyInput, setTempRhFrequencyInput] = useState<string>('');
  const [tempRhEquipmentInput, setTempRhEquipmentInput] = useState<string>('');
  const [tempRhPerformerInput, setTempRhPerformerInput] = useState<string>('');
  const [tempRhApproverInput, setTempRhApproverInput] = useState<string>('');
  const [tempRhExceedanceAction, setTempRhExceedanceAction] = useState<string>('');
  const [surfaceLocationSamplingMethod, setSurfaceLocationSamplingMethod] = useState<string>('');
  const [surfacePointsPerLocationInput, setSurfacePointsPerLocationInput] = useState<string>('');
  const [surfaceCultureMedia, setSurfaceCultureMedia] = useState<Record<string, string>>({});
  const [surfaceParameterThresholds, setSurfaceParameterThresholds] = useState<Record<string, string>>({});
  const [surfaceLocations, setSurfaceLocations] = useState<string[]>(() => [
    ...DEFAULT_SURFACE_LOCATIONS,
  ]);
  const [surfaceBscCodes, setSurfaceBscCodes] = useState<string[]>(['']);
  const [surfaceBscSamplingMethods, setSurfaceBscSamplingMethods] = useState<string[]>(['']);
  const [surfaceFrequencyInput, setSurfaceFrequencyInput] = useState<string>('');
  const [surfaceEquipmentInput, setSurfaceEquipmentInput] = useState<string>('');
  const [surfacePerformerInput, setSurfacePerformerInput] = useState<string>('');
  const [surfaceApproverInput, setSurfaceApproverInput] = useState<string>('');
  const [surfaceAcceptanceCriteria, setSurfaceAcceptanceCriteria] = useState<string>('');
  const [surfaceExceedanceAction, setSurfaceExceedanceAction] = useState<string>('');
  const [airLocationSamplingMethod, setAirLocationSamplingMethod] = useState<string>('');
  const [airPointsPerLocationInput, setAirPointsPerLocationInput] = useState<string>('');
  const [airSelectedParams, setAirSelectedParams] = useState<string[]>([]);
  const [airCustomParam, setAirCustomParam] = useState<string>('');
  const [airCultureMedia, setAirCultureMedia] = useState<Record<string, string>>({});
  const [airParameterThresholds, setAirParameterThresholds] = useState<Record<string, string>>({});
  const [airLocations, setAirLocations] = useState<string[]>(() => [
    ...DEFAULT_SURFACE_LOCATIONS,
  ]);
  const [airBscCodes, setAirBscCodes] = useState<string[]>(['']);
  const [airBscSamplingMethods, setAirBscSamplingMethods] = useState<string[]>(['']);
  const [airFrequencyInput, setAirFrequencyInput] = useState<string>('');
  const [airEquipmentInput, setAirEquipmentInput] = useState<string>('');
  const [airPerformerInput, setAirPerformerInput] = useState<string>('');
  const [airApproverInput, setAirApproverInput] = useState<string>('');
  const [airAcceptanceCriteria, setAirAcceptanceCriteria] = useState<string>('');
  const [airExceedanceAction, setAirExceedanceAction] = useState<string>('');
  const [uvLocations, setUvLocations] = useState<string[]>(() => [
    ...DEFAULT_SURFACE_LOCATIONS,
  ]);
  const [uvBscCodes, setUvBscCodes] = useState<string[]>(['']);
  const [uvStrainAtccInput, setUvStrainAtccInput] = useState<string>('');
  const [uvStrainLabCodeInput, setUvStrainLabCodeInput] = useState<string>('');
  const [uvPcaLotInput, setUvPcaLotInput] = useState<string>('');
  const [uvFrequencyInput, setUvFrequencyInput] = useState<string>('');
  const [uvEquipmentInput, setUvEquipmentInput] = useState<string>('');
  const [uvPerformerInput, setUvPerformerInput] = useState<string>('');
  const [uvApproverInput, setUvApproverInput] = useState<string>('');
  const [uvAcceptanceCriteria, setUvAcceptanceCriteria] = useState<string>('');

  // Equipment form state
  const [editingEqId, setEditingEqId] = useState<string | undefined>(undefined);
  const [eqCode, setEqCode] = useState<string>('');
  const [eqName, setEqName] = useState<string>('');
  const [eqLabType, setEqLabType] = useState<LabType>('micro');
  const [eqKind, setEqKind] = useState<EquipmentKind>('thermo_hygrometer');
  const [eqAreaId, setEqAreaId] = useState<string>(areas[0]?.id || '');
  const [eqCert, setEqCert] = useState<string>('');
  const [eqDueDate, setEqDueDate] = useState<string>('2027-06-30');
  const [eqNotes, setEqNotes] = useState<string>('');

  // Personnel form state
  const [editingPerId, setEditingPerId] = useState<string | undefined>(undefined);
  const [perCode, setPerCode] = useState<string>('-');
  const [perName, setPerName] = useState<string>('');
  const [perRole, setPerRole] = useState<PersonnelRole>('staff');
  const [perScopes, setPerScopes] = useState<LaboCode[]>(['VSCĐ']);
  const [perResponsibilities, setPerResponsibilities] = useState<PersonnelResponsibility[]>([
    'Kiểm soát FEC',
  ]);
  const [perActive, setPerActive] = useState<boolean>(true);

  // Standard / Threshold form state
  const [editingStdId, setEditingStdId] = useState<string | undefined>(undefined);
  const [stdFormCode, setStdFormCode] = useState<string>('');
  const [stdSopRef, setStdSopRef] = useState<string>('');
  const [stdLabo, setStdLabo] = useState<LaboCode>('VSCĐ');
  const [stdLabType, setStdLabType] = useState<LabType>('micro');
  const [stdCategories, setStdCategories] = useState<MonitoringCategory[]>(['temp_rh']);
  const [stdSelectedParams, setStdSelectedParams] = useState<string[]>([]);
  const [stdCustomParam, setStdCustomParam] = useState<string>('');
  const [stdZoneScope, setStdZoneScope] = useState<string>('Sinh học');
  const [stdLegacyZoneScope, setStdLegacyZoneScope] = useState<string>('');
  const [stdAreaIds, setStdAreaIds] = useState<string[]>([]);
  const [stdAcceptance, setStdAcceptance] = useState<string>('');
  const [stdAcceptanceGroup, setStdAcceptanceGroup] =
    useState<AcceptanceCriteriaGroupId>('temp_rh');
  const [stdFrequency, setStdFrequency] = useState<string>('');
  const [stdAction, setStdAction] = useState<string>('');

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const catalogMetrics = useMemo(() => {
    const microAreas = areas.filter((a) => a.labType === 'micro').length;
    const chemAreas = areas.length - microAreas;
    let validEq = 0;
    let warnEq = 0;
    equipment.forEach((e) => {
      const res = evaluateCalibrationStatus(e.calibrationDueDate, todayIso);
      if (res.status === 'valid') validEq += 1;
      else warnEq += 1;
    });
    const activePersonnel = personnel.filter((p) => p.active).length;
    return { microAreas, chemAreas, validEq, warnEq, activePersonnel };
  }, [areas, equipment, personnel, todayIso]);

  const q = searchTerm.trim().toLocaleLowerCase('vi-VN');
  const qAscii = stripVietnameseDiacritics(q);

  const sortedAreas = useMemo(() => sortAreasByCodeAsc(areas), [areas]);

  const filteredStdAreas = useMemo(
    () => filterAreasByLabo(sortedAreas, stdLabo),
    [sortedAreas, stdLabo]
  );

  const sopActionSuggestions = useMemo(
    () => getSopExceedanceSuggestionsForCategories(stdCategories),
    [stdCategories]
  );

  const parsedTempRhLimits = useMemo<CustomTempRhLimits | null>(() => {
    const parseOpt = (raw: string): number | null | typeof Number.NaN => {
      const trimmed = raw.trim().replace(',', '.');
      if (!trimmed) return null;
      const n = Number(trimmed);
      return Number.isFinite(n) ? n : Number.NaN;
    };
    const parseReq = (raw: string): number => {
      const trimmed = raw.trim().replace(',', '.');
      if (!trimmed) return Number.NaN;
      const n = Number(trimmed);
      return Number.isFinite(n) ? n : Number.NaN;
    };
    const fallback = getDefaultTempRhLimits(areaTempZone);
    const minTempC = areaMonitorTemp ? parseOpt(tempMinInput) : fallback.minTempC ?? null;
    const maxTempC = areaMonitorTemp ? parseReq(tempMaxInput) : fallback.maxTempC;
    const minRhPct = areaMonitorRh ? parseOpt(rhMinInput) : fallback.minRhPct ?? null;
    const maxRhPct = areaMonitorRh ? parseReq(rhMaxInput) : fallback.maxRhPct;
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
  }, [areaTempZone, areaMonitorTemp, areaMonitorRh, tempMinInput, tempMaxInput, rhMinInput, rhMaxInput, rhMaxStrict]);

  const scopedCategoryAreaCount = useMemo(
    () =>
      scopedCategory
        ? areas.filter((a) => a.categories.includes(scopedCategory)).length
        : areas.length,
    [areas, scopedCategory]
  );

  const filteredAreas = useMemo(() => {
    const matched = sortedAreas.filter((a) => {
      if (scopedCategory && areaScopeFilter === 'category' && !a.categories.includes(scopedCategory)) {
        return false;
      }
      if (labFilter !== 'all' && a.labType !== labFilter) return false;
      if (!q) return true;
      const fields = [
        a.code,
        a.name,
        a.assignments?.performerName || '',
        a.assignments?.supervisorName || '',
        a.assignments?.approverName || '',
        a.assignments?.tempRhFrequency || '',
        a.assignments?.tempRhEquipmentCode || '',
        a.assignments?.tempRhEquipmentName || '',
        a.assignments?.tempRhPerformerName || '',
        a.assignments?.tempRhApproverName || '',
        a.assignments?.surfaceFrequency || '',
        a.assignments?.surfaceEquipmentCode || '',
        a.assignments?.surfaceEquipmentName || '',
        a.assignments?.surfacePerformerName || '',
        a.assignments?.surfaceApproverName || '',
        a.assignments?.surfaceExceedanceAction || '',
        a.assignments?.airFrequency || '',
        a.assignments?.airEquipmentCode || '',
        a.assignments?.airEquipmentName || '',
        a.assignments?.airPerformerName || '',
        a.assignments?.airApproverName || '',
        a.assignments?.airExceedanceAction || '',
        ...(a.assignments?.surfaceBscCodes || []),
        ...(a.assignments?.airBscCodes || []),
        ...(a.assignments?.uvLocations || []),
        ...(a.assignments?.uvBscCodes || []),
        a.assignments?.uvStrainAtccCode || '',
        a.assignments?.uvStrainLabCode || '',
        a.assignments?.uvPcaLotNumber || '',
        a.assignments?.uvFrequency || '',
        a.assignments?.uvEquipmentCode || '',
        a.assignments?.uvEquipmentName || '',
        a.assignments?.uvPerformerName || '',
        a.assignments?.uvApproverName || '',
      ];
      return fields.some((val) => {
        const lower = val.toLocaleLowerCase('vi-VN');
        return lower.includes(q) || stripVietnameseDiacritics(lower).includes(qAscii);
      });
    });
    return sortAreasByCodeAsc(matched);
  }, [sortedAreas, scopedCategory, areaScopeFilter, labFilter, q, qAscii]);

  const savedAssignmentSuggestions = useMemo(() => {
    const eqs: Array<string | undefined> = [];
    const performers: Array<string | undefined> = [];
    const approvers: Array<string | undefined> = [];
    const frequencies: Array<string | undefined> = [];
    const uvStrainAtccs: Array<string | undefined> = [];
    const uvStrainLabs: Array<string | undefined> = [];
    const uvPcaLots: Array<string | undefined> = [];
    for (const a of areas) {
      const asg = a.assignments;
      if (!asg) continue;
      eqs.push(
        formatEquipmentDisplayLabel(asg.tempRhEquipmentCode, asg.tempRhEquipmentName),
        formatEquipmentDisplayLabel(asg.surfaceEquipmentCode, asg.surfaceEquipmentName),
        formatEquipmentDisplayLabel(asg.airEquipmentCode, asg.airEquipmentName),
        formatEquipmentDisplayLabel(asg.uvEquipmentCode, asg.uvEquipmentName)
      );
      performers.push(
        asg.performerName,
        asg.tempRhPerformerName,
        asg.surfacePerformerName,
        asg.airPerformerName,
        asg.uvPerformerName
      );
      approvers.push(
        asg.approverName,
        asg.tempRhApproverName,
        asg.surfaceApproverName,
        asg.airApproverName,
        asg.uvApproverName
      );
      frequencies.push(
        asg.tempRhFrequency,
        asg.surfaceFrequency,
        asg.airFrequency,
        asg.uvFrequency
      );
      uvStrainAtccs.push(asg.uvStrainAtccCode);
      uvStrainLabs.push(asg.uvStrainLabCode);
      uvPcaLots.push(asg.uvPcaLotNumber);
    }
    return {
      equipment: collectUniqueAssignmentNames(eqs),
      performers: collectUniqueAssignmentNames(performers),
      approvers: collectUniqueAssignmentNames(approvers),
      frequencies: collectUniqueAssignmentNames(frequencies),
      uvStrainAtccs: collectUniqueAssignmentNames(uvStrainAtccs),
      uvStrainLabs: collectUniqueAssignmentNames(uvStrainLabs),
      uvPcaLots: collectUniqueAssignmentNames(uvPcaLots),
    };
  }, [areas]);

  const filteredEquipment = useMemo(() => {
    return equipment.filter((e) => {
      if (labFilter !== 'all' && e.labType !== labFilter) return false;
      if (!q) return true;
      const fields = [e.code, e.name, e.areaName, e.calibrationCert];
      return fields.some((val) => {
        const lower = val.toLocaleLowerCase('vi-VN');
        return lower.includes(q) || stripVietnameseDiacritics(lower).includes(qAscii);
      });
    });
  }, [equipment, labFilter, q, qAscii]);

  const filteredStandards = useMemo(() => {
    return standards.filter((s) => {
      if (labFilter !== 'all' && s.labType !== labFilter) return false;
      if (!q) return true;
      const fields = [
        s.formCode,
        s.parameterName,
        s.sopRef,
        s.laboCode || '',
        s.zoneScope,
        ...formatStandardAreaSummary(s, areas),
        ...formatStandardCategories(s),
        s.acceptanceCriteria,
        s.exceedanceAction,
      ];
      return fields.some((val) => {
        const lower = val.toLocaleLowerCase('vi-VN');
        return lower.includes(q) || stripVietnameseDiacritics(lower).includes(qAscii);
      });
    });
  }, [standards, areas, labFilter, q, qAscii]);

  const filteredPersonnel = useMemo(() => {
    const matched = personnel.filter((p) => {
      if (!personnelScopeMatchesLabFilter(p, labFilter)) return false;
      if (!q) return true;
      const fields = [
        p.code,
        p.fullName,
        p.qualification,
        PERSONNEL_ROLE_LABELS[p.role] || '',
        formatPersonnelScopeLabel(p),
      ];
      return fields.some((val) => {
        const lower = val.toLocaleLowerCase('vi-VN');
        return lower.includes(q) || stripVietnameseDiacritics(lower).includes(qAscii);
      });
    });
    return sortPersonnelByCodeAsc(matched);
  }, [personnel, labFilter, q, qAscii]);

  const duplicateAreaCodes = useMemo(
    () => findDuplicateAreaCodes(areas),
    [areas]
  );

  const duplicateAreaCodeKeys = useMemo(() => {
    const keys = new Set<string>();
    duplicateAreaCodes.forEach((items) => {
      if (items[0]) keys.add(normalizeAreaCodeKey(items[0].code));
    });
    return keys;
  }, [duplicateAreaCodes]);

  const activeAreaCodeConflict = useMemo(
    () => findAreaCodeConflict(areaCode, areas, editingAreaId),
    [areaCode, areas, editingAreaId]
  );

  const assignedAreasByCode = useMemo(() => {
    const map = new Map<string, LabAreaConfig>();
    for (const a of areas) {
      if (a.id === editingAreaId) continue;
      const key = normalizeAreaCodeKey(a.code);
      if (!key) continue;
      if (!map.has(key)) {
        map.set(key, a);
      }
    }
    return map;
  }, [areas, editingAreaId]);

  const duplicateEquipmentCodes = useMemo(
    () => findDuplicateEquipmentCodes(equipment),
    [equipment]
  );

  const activeEqCodeConflict = useMemo(
    () => findEquipmentCodeConflict(eqCode, equipment, editingEqId),
    [eqCode, equipment, editingEqId]
  );

  const duplicatePersonnelCodes = useMemo(
    () => findDuplicatePersonnelCodes(personnel),
    [personnel]
  );

  const activePerCodeConflict = useMemo(
    () => findPersonnelCodeConflict(perCode, personnel, editingPerId),
    [perCode, personnel, editingPerId]
  );

  const assignedPersonnelByCode = useMemo(() => {
    const map = new Map<string, LabPersonnelItem>();
    for (const p of personnel) {
      if (p.id === editingPerId) continue;
      const code = p.code.trim().toUpperCase();
      if (!code || code === '-') continue;
      if (!map.has(code)) {
        map.set(code, p);
      }
    }
    return map;
  }, [personnel, editingPerId]);

  const resetForms = () => {
    setFormError('');
    setEditingAreaId(undefined);
    setAreaCode('');
    setAreaName('');
    setAreaLabo('VSCĐ');
    setAreaLabType('micro');
    const defaultCat: MonitoringCategory = scopedCategory || 'temp_rh';
    setAreaCategories([defaultCat]);
    setAreaMonitorTemp(defaultCat === 'temp_rh');
    setAreaMonitorRh(defaultCat === 'temp_rh');
    const defaultTempRh = getDefaultTempRhLimits('micro_testing');
    setAreaTempZone('micro_testing');
    setTempMinInput(defaultTempRh.minTempC === null || defaultTempRh.minTempC === undefined ? '' : String(defaultTempRh.minTempC));
    setTempMaxInput(String(defaultTempRh.maxTempC));
    setRhMinInput(defaultTempRh.minRhPct === null || defaultTempRh.minRhPct === undefined ? '' : String(defaultTempRh.minRhPct));
    setRhMaxInput(String(defaultTempRh.maxRhPct));
    setRhMaxStrict(Boolean(defaultTempRh.maxRhStrict));
    setAreaSurfaceZone('processing');
    setAreaSurfacePresetId('');
    setAreaAirZone('processing');
    setAreaUvZone('uv_standard');
    setAreaPressureZone('negative_chem_lab');
    setEditingSurfaceLimits(false);
    setCustomSurfaceLimits(null);
    setEditingAirLimits(false);
    setCustomAirLimits(null);
    setEditingUvLimits(false);
    setCustomUvLimits(null);
    setAreaPerformerId('');
    setAreaPerformerFallbackName('');
    setAreaSupervisorId('');
    setAreaSupervisorFallbackName('');
    setAreaApproverId('');
    setAreaApproverFallbackName('');
    setTempRhFrequencyInput('');
    setTempRhEquipmentInput('');
    setTempRhPerformerInput('');
    setTempRhApproverInput('');
    setTempRhExceedanceAction('');
    setControlItemSaveFeedback({});
    setSurfaceLocationSamplingMethod('');
    setSurfacePointsPerLocationInput('');
    setSurfaceCultureMedia({});
    setSurfaceParameterThresholds({});
    setSurfaceLocations([...DEFAULT_SURFACE_LOCATIONS]);
    setSurfaceBscCodes(['']);
    setSurfaceBscSamplingMethods(['']);
    setSurfaceFrequencyInput('');
    setSurfaceEquipmentInput('');
    setSurfacePerformerInput('');
    setSurfaceApproverInput('');
    setSurfaceAcceptanceCriteria('');
    setSurfaceExceedanceAction('');
    setAirLocationSamplingMethod('');
    setAirPointsPerLocationInput('');
    setAirSelectedParams([]);
    setAirCustomParam('');
    setAirCultureMedia({});
    setAirParameterThresholds({});
    setAirLocations([...DEFAULT_SURFACE_LOCATIONS]);
    setAirBscCodes(['']);
    setAirBscSamplingMethods(['']);
    setAirFrequencyInput('');
    setAirEquipmentInput('');
    setAirPerformerInput('');
    setAirApproverInput('');
    setAirAcceptanceCriteria('');
    setAirExceedanceAction('');
    setUvLocations([...DEFAULT_SURFACE_LOCATIONS]);
    setUvBscCodes(['']);
    setUvStrainAtccInput('');
    setUvStrainLabCodeInput('');
    setUvPcaLotInput('');
    setUvFrequencyInput('');
    setUvEquipmentInput('');
    setUvPerformerInput('');
    setUvApproverInput('');
    setUvAcceptanceCriteria('');

    setEditingEqId(undefined);
    setEqCode('');
    setEqName('');
    setEqLabType('micro');
    setEqKind('thermo_hygrometer');
    setEqAreaId(areas[0]?.id || '');
    setEqCert('');
    setEqDueDate('2027-06-30');
    setEqNotes('');

    setEditingPerId(undefined);
    setPerCode('-');
    setPerName('');
    setPerRole('staff');
    setPerScopes(['VSCĐ']);
    setPerResponsibilities(['Kiểm soát FEC']);
    setPerActive(true);

    setEditingStdId(undefined);
    setStdFormCode('');
    setStdSopRef('');
    setStdLabo('VSCĐ');
    setStdLabType('micro');
    setStdCategories(['temp_rh']);
    setStdSelectedParams([]);
    setStdCustomParam('');
    setStdZoneScope('Sinh học');
    setStdLegacyZoneScope('');
    setStdAreaIds([]);
    setStdAcceptance('');
    setStdAcceptanceGroup('temp_rh');
    setStdFrequency('');
    setStdAction('');
  };

  const scrollToFormDrawer = () => {
    requestAnimationFrame(() => {
      formDrawerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const openAddForm = (targetType?: CatalogTab) => {
    resetForms();
    setStatusNotice('');
    setActiveFormType(targetType || activeSubTab);
    setFormOpen(true);
    scrollToFormDrawer();
  };

  const openEditArea = (area: LabAreaConfig) => {
    resetForms();
    setActiveSubTab('areas');
    setActiveFormType('areas');
    setEditingAreaId(area.id);
    setAreaCode(area.code);
    setAreaName(area.name);
    setAreaLabo(area.laboCode || (area.labType === 'micro' ? 'VSCĐ' : 'HCCĐ'));
    setAreaLabType(area.labType);
    const activeCats = area.categories.filter((c) => c !== 'chem_comfort');
    const nextCats = activeCats.length > 0 ? activeCats : (['temp_rh'] as MonitoringCategory[]);
    setAreaCategories(nextCats);
    const hasTempRh = nextCats.includes('temp_rh');
    setAreaMonitorTemp(hasTempRh && area.monitorTemperature !== false);
    setAreaMonitorRh(hasTempRh && area.monitorHumidity !== false);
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
    setAreaSurfaceZone(area.surfaceZone || 'processing');
    setAreaSurfacePresetId(area.assignments?.surfacePresetId || '');
    setAreaAirZone(area.airZone || 'processing');
    setAreaUvZone(area.uvZone || 'uv_standard');
    setAreaPressureZone(area.chemPressureZone || 'negative_chem_lab');
    setCustomSurfaceLimits(area.customSurface ? { ...area.customSurface } : null);
    setEditingSurfaceLimits(Boolean(area.customSurface));
    setCustomAirLimits(area.customAir ? { ...area.customAir } : null);
    setEditingAirLimits(Boolean(area.customAir));
    setCustomUvLimits(area.customUv ? { ...area.customUv } : null);
    setEditingUvLimits(Boolean(area.customUv));
    setAreaPerformerId(area.assignments?.performerId || '');
    setAreaPerformerFallbackName(area.assignments?.performerName || '');
    setAreaSupervisorId(area.assignments?.supervisorId || '');
    setAreaSupervisorFallbackName(area.assignments?.supervisorName || '');
    setAreaApproverId(area.assignments?.approverId || '');
    setAreaApproverFallbackName(area.assignments?.approverName || '');
    setTempRhFrequencyInput(area.assignments?.tempRhFrequency || '');
    setTempRhEquipmentInput(
      formatEquipmentInputValue(
        equipment,
        area.assignments?.tempRhEquipmentId,
        area.assignments?.tempRhEquipmentCode,
        area.assignments?.tempRhEquipmentName
      )
    );
    setTempRhPerformerInput(
      area.assignments?.tempRhPerformerName ||
        personnel.find((p) => p.id === area.assignments?.tempRhPerformerId)?.fullName ||
        ''
    );
    setTempRhApproverInput(
      area.assignments?.tempRhApproverName ||
        personnel.find((p) => p.id === area.assignments?.tempRhApproverId)?.fullName ||
        ''
    );
    setTempRhExceedanceAction(area.assignments?.tempRhExceedanceAction || '');
    const savedSurfaceParams = Array.isArray(area.assignments?.surfaceParameters)
      ? area.assignments.surfaceParameters.filter((p) => PRESET_MICRO_PARAMETERS.includes(p))
      : [];
    const savedSurfaceMedia: Record<string, string> = {
      ...(area.assignments?.surfaceCultureMedia || {}),
    };
    const savedSurfaceThresholds: Record<string, string> = {
      ...(area.assignments?.surfaceParameterThresholds || {}),
    };
    const managedMediaCatalog = loadManagedCultureMediaCatalog();
    savedSurfaceParams.forEach((p) => {
      if (isMicrobiologicalParameter(p) && !savedSurfaceMedia[p]) {
        savedSurfaceMedia[p] = getManagedDefaultCultureMedium(managedMediaCatalog, p);
      }
      if (p !== 'TPC' && p !== 'Men-Mốc' && !savedSurfaceThresholds[p]) {
        savedSurfaceThresholds[p] = getDefaultParameterThreshold(p, 'surface');
      }
    });
    const nextSurfaceLocations =
      Array.isArray(area.assignments?.surfaceLocations) && area.assignments.surfaceLocations.length > 0
        ? [...area.assignments.surfaceLocations]
        : [...DEFAULT_SURFACE_LOCATIONS];
    const nextSurfaceBscCodes =
      Array.isArray(area.assignments?.surfaceBscCodes) && area.assignments.surfaceBscCodes.length > 0
        ? [...area.assignments.surfaceBscCodes]
        : [''];
    const legacySurfaceMethod = normalizeSurfaceSamplingMethodLabel(
      area.assignments?.surfaceSamplingMethod
    );
    const savedSurfaceSharedLocMethod = normalizeSurfaceSamplingMethodLabel(
      area.assignments?.surfaceLocationSamplingMethod
    );
    const savedSurfaceLocMethodsRaw = area.assignments?.surfaceLocationSamplingMethods || {};
    const firstLegacySurfaceLocMethod = normalizeSurfaceSamplingMethodLabel(
      Object.values(savedSurfaceLocMethodsRaw).find((v) => typeof v === 'string' && v.trim())
    );
    const savedSurfaceBscMethodsRaw = area.assignments?.surfaceBscSamplingMethods || {};
    const hasExplicitSurfaceSplit =
      Boolean(savedSurfaceSharedLocMethod) ||
      Boolean(firstLegacySurfaceLocMethod) ||
      Object.keys(savedSurfaceBscMethodsRaw).length > 0;
    const loadedSurfaceLocMethod =
      savedSurfaceSharedLocMethod ||
      firstLegacySurfaceLocMethod ||
      (!hasExplicitSurfaceSplit ? legacySurfaceMethod : '');
    const loadedSurfaceBscMethods = nextSurfaceBscCodes.map((code) => {
      const trimmed = code.trim();
      if (trimmed && savedSurfaceBscMethodsRaw[trimmed]) {
        return normalizeSurfaceSamplingMethodLabel(savedSurfaceBscMethodsRaw[trimmed]);
      }
      if (!hasExplicitSurfaceSplit && legacySurfaceMethod && trimmed) {
        return legacySurfaceMethod;
      }
      return '';
    });
    setSurfaceLocationSamplingMethod(loadedSurfaceLocMethod);
    setSurfacePointsPerLocationInput(
      area.assignments?.surfacePointsPerLocation !== undefined
        ? String(area.assignments.surfacePointsPerLocation)
        : ''
    );
    setSurfaceCultureMedia(savedSurfaceMedia);
    setSurfaceParameterThresholds(savedSurfaceThresholds);
    setSurfaceLocations(nextSurfaceLocations);
    setSurfaceBscCodes(nextSurfaceBscCodes);
    setSurfaceBscSamplingMethods(loadedSurfaceBscMethods);
    setSurfaceFrequencyInput(area.assignments?.surfaceFrequency || '');
    setSurfaceEquipmentInput(
      formatEquipmentInputValue(
        equipment,
        area.assignments?.surfaceEquipmentId,
        area.assignments?.surfaceEquipmentCode,
        area.assignments?.surfaceEquipmentName
      )
    );
    setSurfacePerformerInput(
      area.assignments?.surfacePerformerName ||
        personnel.find((p) => p.id === area.assignments?.surfacePerformerId)?.fullName ||
        ''
    );
    setSurfaceApproverInput(
      area.assignments?.surfaceApproverName ||
        personnel.find((p) => p.id === area.assignments?.surfaceApproverId)?.fullName ||
        ''
    );
    setSurfaceAcceptanceCriteria(area.assignments?.surfaceAcceptanceCriteria || '');
    setSurfaceExceedanceAction(area.assignments?.surfaceExceedanceAction || '');
    const savedAirParams = Array.isArray(area.assignments?.airParameters)
      ? area.assignments.airParameters.filter((p) => PRESET_MICRO_PARAMETERS.includes(p))
      : [];
    const savedAirMedia: Record<string, string> = {
      ...(area.assignments?.airCultureMedia || {}),
    };
    const savedAirThresholds: Record<string, string> = {
      ...(area.assignments?.airParameterThresholds || {}),
    };
    savedAirParams.forEach((p) => {
      if (isMicrobiologicalParameter(p) && !savedAirMedia[p]) {
        savedAirMedia[p] = getManagedDefaultCultureMedium(managedMediaCatalog, p);
      }
      if (p !== 'TPC' && p !== 'Men-Mốc' && !savedAirThresholds[p]) {
        savedAirThresholds[p] = getDefaultParameterThreshold(p, 'air');
      }
    });
    const nextAirLocations =
      Array.isArray(area.assignments?.airLocations) && area.assignments.airLocations.length > 0
        ? [...area.assignments.airLocations]
        : [...DEFAULT_SURFACE_LOCATIONS];
    const nextAirBscCodes =
      Array.isArray(area.assignments?.airBscCodes) && area.assignments.airBscCodes.length > 0
        ? [...area.assignments.airBscCodes]
        : [''];
    const legacyAirMethod = normalizeAirSamplingMethodLabel(area.assignments?.airSamplingMethod);
    const savedAirSharedLocMethod = normalizeAirSamplingMethodLabel(
      area.assignments?.airLocationSamplingMethod
    );
    const savedAirLocMethodsRaw = area.assignments?.airLocationSamplingMethods || {};
    const firstLegacyAirLocMethod = normalizeAirSamplingMethodLabel(
      Object.values(savedAirLocMethodsRaw).find((v) => typeof v === 'string' && v.trim())
    );
    const savedAirBscMethodsRaw = area.assignments?.airBscSamplingMethods || {};
    const hasExplicitAirSplit =
      Boolean(savedAirSharedLocMethod) ||
      Boolean(firstLegacyAirLocMethod) ||
      Object.keys(savedAirBscMethodsRaw).length > 0;
    const loadedAirLocMethod =
      savedAirSharedLocMethod ||
      firstLegacyAirLocMethod ||
      (!hasExplicitAirSplit ? legacyAirMethod : '');
    const loadedAirBscMethods = nextAirBscCodes.map((code) => {
      const trimmed = code.trim();
      if (trimmed && savedAirBscMethodsRaw[trimmed]) {
        return normalizeAirSamplingMethodLabel(savedAirBscMethodsRaw[trimmed]);
      }
      if (!hasExplicitAirSplit && legacyAirMethod && trimmed) {
        return legacyAirMethod;
      }
      return '';
    });
    setAirLocationSamplingMethod(loadedAirLocMethod);
    setAirPointsPerLocationInput(
      area.assignments?.airPointsPerLocation !== undefined
        ? String(area.assignments.airPointsPerLocation)
        : ''
    );
    setAirSelectedParams(savedAirParams);
    setAirCustomParam(area.assignments?.airCustomParameter || '');
    setAirCultureMedia(savedAirMedia);
    setAirParameterThresholds(savedAirThresholds);
    setAirLocations(nextAirLocations);
    setAirBscCodes(nextAirBscCodes);
    setAirBscSamplingMethods(loadedAirBscMethods);
    setAirFrequencyInput(area.assignments?.airFrequency || '');
    setAirEquipmentInput(
      formatEquipmentInputValue(
        equipment,
        area.assignments?.airEquipmentId,
        area.assignments?.airEquipmentCode,
        area.assignments?.airEquipmentName
      )
    );
    setAirPerformerInput(
      area.assignments?.airPerformerName ||
        personnel.find((p) => p.id === area.assignments?.airPerformerId)?.fullName ||
        ''
    );
    setAirApproverInput(
      area.assignments?.airApproverName ||
        personnel.find((p) => p.id === area.assignments?.airApproverId)?.fullName ||
        ''
    );
    setAirAcceptanceCriteria(area.assignments?.airAcceptanceCriteria || '');
    setAirExceedanceAction(area.assignments?.airExceedanceAction || '');
    setUvLocations(
      Array.isArray(area.assignments?.uvLocations) && area.assignments.uvLocations.length > 0
        ? [...area.assignments.uvLocations]
        : [...DEFAULT_SURFACE_LOCATIONS]
    );
    setUvBscCodes(
      Array.isArray(area.assignments?.uvBscCodes) && area.assignments.uvBscCodes.length > 0
        ? [...area.assignments.uvBscCodes]
        : ['']
    );
    setUvStrainAtccInput(area.assignments?.uvStrainAtccCode || '');
    setUvStrainLabCodeInput(area.assignments?.uvStrainLabCode || '');
    setUvPcaLotInput(area.assignments?.uvPcaLotNumber || '');
    setUvFrequencyInput(area.assignments?.uvFrequency || '');
    setUvEquipmentInput(
      formatEquipmentInputValue(
        equipment,
        area.assignments?.uvEquipmentId,
        area.assignments?.uvEquipmentCode,
        area.assignments?.uvEquipmentName
      )
    );
    setUvPerformerInput(
      area.assignments?.uvPerformerName ||
        personnel.find((p) => p.id === area.assignments?.uvPerformerId)?.fullName ||
        ''
    );
    setUvApproverInput(
      area.assignments?.uvApproverName ||
        personnel.find((p) => p.id === area.assignments?.uvApproverId)?.fullName ||
        ''
    );
    setUvAcceptanceCriteria(area.assignments?.uvAcceptanceCriteria || '');
    const linkedStd = standards.find(
      (s) => Array.isArray(s.areaIds) && s.areaIds.includes(area.id)
    );
    const parsedLinkedParams = linkedStd
      ? parseStandardParameters({
          parameterName: linkedStd.parameterName,
          parameters: linkedStd.parameters,
        })
      : null;
    const parsedLinkedMicroParams = parsedLinkedParams
      ? parsedLinkedParams.selected.filter((p) => PRESET_MICRO_PARAMETERS.includes(p))
      : [];
    if (savedSurfaceParams.length > 0) {
      setStdSelectedParams(savedSurfaceParams);
    } else if (parsedLinkedMicroParams.length > 0) {
      setStdSelectedParams(parsedLinkedMicroParams);
    }
    if (area.assignments?.surfaceCustomParameter) {
      setStdCustomParam(area.assignments.surfaceCustomParameter);
    } else if (parsedLinkedParams && parsedLinkedParams.customLabel) {
      setStdCustomParam(parsedLinkedParams.customLabel);
    }
    setFormOpen(true);
    scrollToFormDrawer();
  };

  useEffect(() => {
    if (!focusTarget || !canManageCatalog) return;
    const targetArea =
      (focusTarget.areaId ? areas.find((a) => a.id === focusTarget.areaId) : undefined) ||
      areas.find((a) => a.categories.includes('surface_micro')) ||
      areas[0];
    if (targetArea) {
      openEditArea(targetArea);
      if (focusTarget.focusField === 'surface_sampling_method') {
        window.setTimeout(() => {
          const boxEl = document.querySelector('[data-testid="surface-location-sampling-method-box"]');
          if (boxEl) {
            boxEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          const targetEl = document.getElementById('cat-surface-location-sampling-method');
          targetEl?.focus({ preventScroll: true });
        }, 90);
      }
    }
    onConsumeFocusTarget?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTarget?.token]);

  const openEditEquipment = (item: LabEquipmentItem) => {
    resetForms();
    setActiveSubTab('equipment');
    setActiveFormType('equipment');
    setEditingEqId(item.id);
    setEqCode(item.code);
    setEqName(item.name);
    setEqLabType(item.labType);
    setEqKind(item.equipmentKind);
    setEqAreaId(item.areaId || areas[0]?.id || '');
    setEqCert(item.calibrationCert);
    setEqDueDate(item.calibrationDueDate);
    setEqNotes(item.notes);
    setFormOpen(true);
  };

  const openEditPersonnel = (person: LabPersonnelItem) => {
    resetForms();
    setActiveSubTab('personnel');
    setActiveFormType('personnel');
    setEditingPerId(person.id);
    setPerCode(person.code);
    setPerName(person.fullName);
    setPerRole(normalizePersonnelRole(person.role));
    setPerScopes(resolvePersonnelLabScopes(person));
    setPerResponsibilities(parsePersonnelResponsibilities(person.qualification));
    setPerActive(person.active);
    setFormOpen(true);
  };

  const openEditStandard = (std: CatalogStandardItem) => {
    resetForms();
    setActiveSubTab('areas');
    setActiveFormType('standards');
    setEditingStdId(std.id);
    setStdFormCode(std.formCode);
    setStdSopRef(std.sopRef);
    const savedAreaIds = Array.isArray(std.areaIds)
      ? std.areaIds.filter((id) => areas.some((a) => a.id === id))
      : [];
    const firstSavedArea =
      savedAreaIds.length > 0 ? areas.find((a) => a.id === savedAreaIds[0]) : undefined;
    const resolvedLabo: LaboCode =
      std.laboCode ||
      (firstSavedArea
        ? resolveAreaLaboCode(firstSavedArea)
        : std.labType === 'chem'
        ? 'HCCĐ'
        : 'VSCĐ');
    const resolvedLabScope = getLabScopeForLabo(resolvedLabo);
    setStdLabo(resolvedLabo);
    setStdLabType(resolvedLabScope === 'Hóa học' ? 'chem' : 'micro');
    const resolvedCategories =
      Array.isArray(std.categories) && std.categories.length > 0
        ? std.categories.filter((c) => ACTIVE_MONITORING_CATEGORIES.includes(c))
        : [];
    const nextCategories: MonitoringCategory[] =
      resolvedCategories.length > 0
        ? resolvedCategories
        : [ACTIVE_MONITORING_CATEGORIES.includes(std.category) ? std.category : 'temp_rh'];
    setStdCategories(nextCategories);
    const parsedParams = parseStandardParameters({
      parameterName: std.parameterName,
      parameters: std.parameters,
    });
    setStdSelectedParams(parsedParams.selected);
    setStdCustomParam(parsedParams.customLabel);
    setStdAreaIds(savedAreaIds);
    setStdZoneScope(resolvedLabScope);
    const trimmedScope = (std.zoneScope || '').trim();
    setStdLegacyZoneScope(
      savedAreaIds.length === 0 && !PRESET_STANDARD_LAB_SCOPES.includes(trimmedScope)
        ? trimmedScope
        : ''
    );
    setStdAcceptance(std.acceptanceCriteria);
    setStdAcceptanceGroup(getDefaultAcceptanceGroupForCategory(nextCategories[0]));
    setStdFrequency(std.frequency);
    setStdAction(std.exceedanceAction);
    setFormOpen(true);
    scrollToFormDrawer();
  };

  const toggleStdCategory = (cat: MonitoringCategory) => {
    setStdCategories((prev) => {
      const next = prev.includes(cat)
        ? prev.filter((c) => c !== cat)
        : ALL_CATEGORIES.filter((c) => c === cat || prev.includes(c));
      if (!prev.includes(cat)) {
        setStdAcceptanceGroup(getDefaultAcceptanceGroupForCategory(cat));
      } else if (next.length > 0) {
        setStdAcceptanceGroup(getDefaultAcceptanceGroupForCategory(next[0]));
      }
      return next;
    });
  };

  const toggleStdParam = (param: string) => {
    setStdSelectedParams((prev) => {
      const exists = prev.includes(param);
      if (!exists && isMicrobiologicalParameter(param)) {
        const defaultMedium = getManagedDefaultCultureMedium(
          loadManagedCultureMediaCatalog(),
          param
        );
        setSurfaceCultureMedia((mediaPrev) =>
          mediaPrev[param] ? mediaPrev : { ...mediaPrev, [param]: defaultMedium }
        );
        if (param !== 'TPC' && param !== 'Men-Mốc') {
          setSurfaceParameterThresholds((threshPrev) =>
            threshPrev[param]
              ? threshPrev
              : { ...threshPrev, [param]: getDefaultParameterThreshold(param, 'surface') }
          );
        }
      }
      return exists
        ? prev.filter((p) => p !== param)
        : PRESET_STANDARD_PARAMETERS.filter((p) => p === param || prev.includes(p));
    });
  };

  const handleSelectAllSurfaceParams = () => {
    const mediaCatalog = loadManagedCultureMediaCatalog();
    setStdSelectedParams([...PRESET_MICRO_PARAMETERS]);
    setSurfaceCultureMedia((prev) => {
      const next = { ...prev };
      for (const p of PRESET_MICRO_PARAMETERS) {
        if (isMicrobiologicalParameter(p) && !next[p]) {
          next[p] = getManagedDefaultCultureMedium(mediaCatalog, p);
        }
      }
      return next;
    });
    setSurfaceParameterThresholds((prev) => {
      const next = { ...prev };
      for (const p of PRESET_MICRO_PARAMETERS) {
        if (p !== 'TPC' && p !== 'Men-Mốc' && !next[p]) {
          next[p] = getDefaultParameterThreshold(p, 'surface');
        }
      }
      return next;
    });
  };

  const handleClearSurfaceParams = () => {
    setStdSelectedParams([]);
    setSurfaceCultureMedia({});
    setSurfaceParameterThresholds({});
  };

  const handleAddSurfaceLocation = () => {
    setSurfaceLocations((prev) => [...prev, getNextSurfaceLocationCode(prev)]);
  };

  const handleUpdateSurfaceLocationNote = (index: number, note: string) => {
    setSurfaceLocations((prev) =>
      prev.map((entry, idx) => {
        if (idx !== index) return entry;
        const { code } = parseSurfaceLocationEntry(entry, idx, true);
        return formatSurfaceLocationEntry(code, note, true);
      })
    );
  };

  const handleRemoveSurfaceLocation = (index: number) => {
    setSurfaceLocations((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleRenameSurfaceSamplingMethod = (oldVal: string, newVal: string) => {
    setSurfaceLocationSamplingMethod((prev) => (prev === oldVal ? newVal : prev));
    setSurfaceBscSamplingMethods((prev) =>
      prev.map((m) => (m === oldVal ? newVal : m))
    );
  };

  const handleDeleteSurfaceSamplingMethod = (deletedVal: string) => {
    setSurfaceLocationSamplingMethod((prev) => (prev === deletedVal ? '' : prev));
    setSurfaceBscSamplingMethods((prev) =>
      prev.map((m) => (m === deletedVal ? '' : m))
    );
  };

  const toggleAirParam = (param: string) => {
    setAirSelectedParams((prev) => {
      const exists = prev.includes(param);
      if (!exists && isMicrobiologicalParameter(param)) {
        const defaultMedium = getManagedDefaultCultureMedium(
          loadManagedCultureMediaCatalog(),
          param
        );
        setAirCultureMedia((mediaPrev) =>
          mediaPrev[param] ? mediaPrev : { ...mediaPrev, [param]: defaultMedium }
        );
        if (param !== 'TPC' && param !== 'Men-Mốc') {
          setAirParameterThresholds((threshPrev) =>
            threshPrev[param]
              ? threshPrev
              : { ...threshPrev, [param]: getDefaultParameterThreshold(param, 'air') }
          );
        }
      }
      return exists
        ? prev.filter((p) => p !== param)
        : PRESET_MICRO_PARAMETERS.filter((p) => p === param || prev.includes(p));
    });
  };

  const handleSelectAllAirParams = () => {
    const mediaCatalog = loadManagedCultureMediaCatalog();
    setAirSelectedParams([...PRESET_MICRO_PARAMETERS]);
    setAirCultureMedia((prev) => {
      const next = { ...prev };
      for (const p of PRESET_MICRO_PARAMETERS) {
        if (isMicrobiologicalParameter(p) && !next[p]) {
          next[p] = getManagedDefaultCultureMedium(mediaCatalog, p);
        }
      }
      return next;
    });
    setAirParameterThresholds((prev) => {
      const next = { ...prev };
      for (const p of PRESET_MICRO_PARAMETERS) {
        if (p !== 'TPC' && p !== 'Men-Mốc' && !next[p]) {
          next[p] = getDefaultParameterThreshold(p, 'air');
        }
      }
      return next;
    });
  };

  const handleClearAirParams = () => {
    setAirSelectedParams([]);
    setAirCultureMedia({});
    setAirParameterThresholds({});
  };

  const handleAddAirLocation = () => {
    setAirLocations((prev) => [...prev, getNextSurfaceLocationCode(prev)]);
  };

  const handleUpdateAirLocationNote = (index: number, note: string) => {
    setAirLocations((prev) =>
      prev.map((entry, idx) => {
        if (idx !== index) return entry;
        const { code } = parseSurfaceLocationEntry(entry, idx, true);
        return formatSurfaceLocationEntry(code, note, true);
      })
    );
  };

  const handleRemoveAirLocation = (index: number) => {
    setAirLocations((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleRenameAirSamplingMethod = (oldVal: string, newVal: string) => {
    setAirLocationSamplingMethod((prev) => (prev === oldVal ? newVal : prev));
    setAirBscSamplingMethods((prev) =>
      prev.map((m) => (m === oldVal ? newVal : m))
    );
  };

  const handleDeleteAirSamplingMethod = (deletedVal: string) => {
    setAirLocationSamplingMethod((prev) => (prev === deletedVal ? '' : prev));
    setAirBscSamplingMethods((prev) =>
      prev.map((m) => (m === deletedVal ? '' : m))
    );
  };

  const handleAddUvLocation = () => {
    setUvLocations((prev) => [...prev, getNextSurfaceLocationCode(prev)]);
  };

  const handleUpdateUvLocationNote = (index: number, note: string) => {
    setUvLocations((prev) =>
      prev.map((entry, idx) => {
        if (idx !== index) return entry;
        const { code } = parseSurfaceLocationEntry(entry, idx, true);
        return formatSurfaceLocationEntry(code, note, true);
      })
    );
  };

  const handleRemoveUvLocation = (index: number) => {
    setUvLocations((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleAddSurfaceBscCode = () => {
    setSurfaceBscCodes((prev) => [...prev, '']);
    setSurfaceBscSamplingMethods((prev) => [...prev, '']);
  };

  const handleUpdateSurfaceBscCode = (index: number, code: string) => {
    setSurfaceBscCodes((prev) => prev.map((entry, idx) => (idx === index ? code : entry)));
  };

  const handleUpdateSurfaceBscSamplingMethod = (index: number, method: string) => {
    setSurfaceBscSamplingMethods((prev) => {
      const next = [...prev];
      while (next.length <= index) next.push('');
      next[index] = method;
      return next;
    });
  };

  const handleRemoveSurfaceBscCode = (index: number) => {
    setSurfaceBscCodes((prev) => prev.filter((_, idx) => idx !== index));
    setSurfaceBscSamplingMethods((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleAddAirBscCode = () => {
    setAirBscCodes((prev) => [...prev, '']);
    setAirBscSamplingMethods((prev) => [...prev, '']);
  };

  const handleUpdateAirBscCode = (index: number, code: string) => {
    setAirBscCodes((prev) => prev.map((entry, idx) => (idx === index ? code : entry)));
  };

  const handleUpdateAirBscSamplingMethod = (index: number, method: string) => {
    setAirBscSamplingMethods((prev) => {
      const next = [...prev];
      while (next.length <= index) next.push('');
      next[index] = method;
      return next;
    });
  };

  const handleRemoveAirBscCode = (index: number) => {
    setAirBscCodes((prev) => prev.filter((_, idx) => idx !== index));
    setAirBscSamplingMethods((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleAddUvBscCode = () => {
    setUvBscCodes((prev) => [...prev, '']);
  };

  const handleUpdateUvBscCode = (index: number, code: string) => {
    setUvBscCodes((prev) => prev.map((entry, idx) => (idx === index ? code : entry)));
  };

  const handleRemoveUvBscCode = (index: number) => {
    setUvBscCodes((prev) => prev.filter((_, idx) => idx !== index));
  };

  const toggleStdArea = (areaId: string) => {
    setStdAreaIds((prev) =>
      prev.includes(areaId) ? prev.filter((id) => id !== areaId) : [...prev, areaId]
    );
  };

  const handleStdLabScopeChange = (nextScope: string) => {
    const normalizedScope = nextScope === 'Hóa học' ? 'Hóa học' : 'Sinh học';
    setStdZoneScope(normalizedScope);
    setStdLabType(normalizedScope === 'Hóa học' ? 'chem' : 'micro');
    setStdLegacyZoneScope('');
    if (getLabScopeForLabo(stdLabo) !== normalizedScope) {
      const nextLabo = getDefaultLaboForLabScope(normalizedScope);
      setStdLabo(nextLabo);
      const allowedIds = new Set(filterAreasByLabo(sortedAreas, nextLabo).map((a) => a.id));
      setStdAreaIds((prev) => prev.filter((id) => allowedIds.has(id)));
    }
  };

  const handleStdLaboChange = (nextLabo: LaboCode) => {
    setStdLabo(nextLabo);
    const nextScope = getLabScopeForLabo(nextLabo);
    setStdZoneScope(nextScope);
    setStdLabType(nextScope === 'Hóa học' ? 'chem' : 'micro');
    setStdLegacyZoneScope('');
    const allowedIds = new Set(filterAreasByLabo(sortedAreas, nextLabo).map((a) => a.id));
    setStdAreaIds((prev) => prev.filter((id) => allowedIds.has(id)));
  };

  const togglePerScope = (code: LaboCode) => {
    setPerScopes((prev) =>
      prev.includes(code)
        ? prev.filter((c) => c !== code)
        : ACTIVE_PERSONNEL_SCOPES.filter((c) => c === code || prev.includes(c))
    );
  };

  const togglePerResponsibility = (resp: PersonnelResponsibility) => {
    setPerResponsibilities((prev) =>
      prev.includes(resp)
        ? prev.filter((r) => r !== resp)
        : PERSONNEL_RESPONSIBILITY_OPTIONS.filter((r) => r === resp || prev.includes(r))
    );
  };

  const toggleAreaCategory = (cat: MonitoringCategory) => {
    setAreaCategories((prev) => {
      const exists = prev.includes(cat);
      if (!exists) {
        if (cat === 'surface_micro') {
          setStdAcceptanceGroup('surface_micro');
        } else if (cat === 'air_micro') {
          setStdAcceptanceGroup('air_micro');
        } else if (cat === 'uv_efficacy') {
          setStdAcceptanceGroup('uv_efficacy');
        }
      }
      return exists ? prev.filter((c) => c !== cat) : [...prev, cat];
    });
  };

  const toggleAreaTempFlag = () => {
    const nextTemp = !areaMonitorTemp;
    setAreaMonitorTemp(nextTemp);
    if (nextTemp) {
      setStdAcceptanceGroup('temp_rh');
    }
    setAreaCategories((prev) => {
      const without = prev.filter((c) => c !== 'temp_rh');
      return nextTemp || areaMonitorRh ? ['temp_rh', ...without] : without;
    });
  };

  const toggleAreaRhFlag = () => {
    const nextRh = !areaMonitorRh;
    setAreaMonitorRh(nextRh);
    if (nextRh) {
      setStdAcceptanceGroup('temp_rh');
    }
    setAreaCategories((prev) => {
      const without = prev.filter((c) => c !== 'temp_rh');
      return areaMonitorTemp || nextRh ? ['temp_rh', ...without] : without;
    });
  };

  const toggleAreaTempRhCombined = () => {
    const nextEnabled = !(areaMonitorTemp || areaMonitorRh);
    setAreaMonitorTemp(nextEnabled);
    setAreaMonitorRh(nextEnabled);
    if (nextEnabled) {
      setStdAcceptanceGroup('temp_rh');
    }
    setAreaCategories((prev) => {
      const without = prev.filter((c) => c !== 'temp_rh');
      return nextEnabled ? ['temp_rh', ...without] : without;
    });
  };

  const handleAreaCodeSelect = (nextCode: string) => {
    setAreaCode(nextCode);
    if (formError) setFormError('');
    const inferredLabo = inferLaboFromAreaCode(nextCode);
    if (inferredLabo) {
      const nextLab: LabType = inferredLabo === 'VSCĐ' || inferredLabo === 'SHPT' ? 'micro' : 'chem';
      setAreaLabo(inferredLabo);
      setAreaLabType(nextLab);
      setAreaTempZone(nextLab === 'micro' ? 'micro_testing' : 'chem_testing');
      setStdLabo(inferredLabo);
      setStdLabType(nextLab);
      setStdZoneScope(getLabScopeForLabo(inferredLabo));
    }
  };

  const handleSaveArea = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const usesTempRh = areaMonitorTemp || areaMonitorRh;
    if (usesTempRh && !parsedTempRhLimits) {
      setFormError('Vui lòng nhập giá trị số hợp lệ cho Ngưỡng Nhiệt độ & Độ ẩm.');
      return;
    }
    const resolvedPerformer = personnel.find((p) => p.id === areaPerformerId);
    const resolvedSupervisor = personnel.find((p) => p.id === areaSupervisorId);
    const resolvedApprover = personnel.find((p) => p.id === areaApproverId);
    const resolvedTempRhEq = resolveEquipmentInput(tempRhEquipmentInput, equipment);
    const resolvedTempRhPerformer = resolvePersonnelInput(tempRhPerformerInput, personnel);
    const resolvedTempRhApprover = resolvePersonnelInput(tempRhApproverInput, personnel);
    const resolvedSurfaceEq = resolveEquipmentInput(surfaceEquipmentInput, equipment);
    const resolvedSurfacePerformer = resolvePersonnelInput(surfacePerformerInput, personnel);
    const resolvedSurfaceApprover = resolvePersonnelInput(surfaceApproverInput, personnel);
    const resolvedAirEq = resolveEquipmentInput(airEquipmentInput, equipment);
    const resolvedAirPerformer = resolvePersonnelInput(airPerformerInput, personnel);
    const resolvedAirApprover = resolvePersonnelInput(airApproverInput, personnel);
    const resolvedUvEq = resolveEquipmentInput(uvEquipmentInput, equipment);
    const resolvedUvPerformer = resolvePersonnelInput(uvPerformerInput, personnel);
    const resolvedUvApprover = resolvePersonnelInput(uvApproverInput, personnel);
    const hasSurfaceCategory = areaCategories.includes('surface_micro');
    const hasAirCategory = areaCategories.includes('air_micro');
    const hasUvCategory = areaCategories.includes('uv_efficacy');
    const areaAssignments = {
      ...(areaPerformerId
        ? {
            performerId: areaPerformerId,
            performerName: resolvedPerformer?.fullName || areaPerformerFallbackName,
          }
        : {}),
      ...(areaSupervisorId
        ? {
            supervisorId: areaSupervisorId,
            supervisorName: resolvedSupervisor?.fullName || areaSupervisorFallbackName,
          }
        : {}),
      ...(areaApproverId
        ? {
            approverId: areaApproverId,
            approverName: resolvedApprover?.fullName || areaApproverFallbackName,
          }
        : {}),
      ...(usesTempRh && tempRhFrequencyInput.trim()
        ? {
            tempRhFrequency: tempRhFrequencyInput.trim(),
          }
        : {}),
      ...(usesTempRh && resolvedTempRhEq
        ? {
            ...(resolvedTempRhEq.id ? { tempRhEquipmentId: resolvedTempRhEq.id } : {}),
            ...(resolvedTempRhEq.code ? { tempRhEquipmentCode: resolvedTempRhEq.code } : {}),
            ...(resolvedTempRhEq.name ? { tempRhEquipmentName: resolvedTempRhEq.name } : {}),
          }
        : {}),
      ...(usesTempRh && resolvedTempRhPerformer
        ? {
            ...(resolvedTempRhPerformer.id ? { tempRhPerformerId: resolvedTempRhPerformer.id } : {}),
            tempRhPerformerName: resolvedTempRhPerformer.name,
          }
        : {}),
      ...(usesTempRh && resolvedTempRhApprover
        ? {
            ...(resolvedTempRhApprover.id ? { tempRhApproverId: resolvedTempRhApprover.id } : {}),
            tempRhApproverName: resolvedTempRhApprover.name,
          }
        : {}),
      ...(usesTempRh && tempRhExceedanceAction.trim()
        ? {
            tempRhExceedanceAction: tempRhExceedanceAction.trim(),
          }
        : {}),
      ...(hasSurfaceCategory && stdSelectedParams.length > 0
        ? {
            surfaceParameters: stdSelectedParams,
            surfaceCultureMedia: stdSelectedParams.reduce<Record<string, string>>((acc, p) => {
              if (isMicrobiologicalParameter(p)) {
                const medium = (
                  surfaceCultureMedia[p] ||
                  getManagedDefaultCultureMedium(loadManagedCultureMediaCatalog(), p)
                ).trim();
                if (medium) acc[p] = medium;
              }
              return acc;
            }, {}),
            surfaceParameterThresholds: stdSelectedParams.reduce<Record<string, string>>(
              (acc, p) => {
                if (p !== 'TPC' && p !== 'Men-Mốc') {
                  const val = (
                    surfaceParameterThresholds[p] || getDefaultParameterThreshold(p, 'surface')
                  ).trim();
                  if (val) acc[p] = val;
                }
                return acc;
              },
              {}
            ),
          }
        : {}),
      ...(hasSurfaceCategory
        ? (() => {
            const locMethod = surfaceLocationSamplingMethod.trim();
            const ptsPerLoc = normalizePointsPerLocation(surfacePointsPerLocationInput);
            const bscMap: Record<string, string> = {};
            surfaceBscCodes.forEach((codeVal, idx) => {
              const cleanCode = codeVal.trim();
              const val = (surfaceBscSamplingMethods[idx] || '').trim();
              if (cleanCode && val) bscMap[cleanCode] = val;
            });
            const firstMethod = locMethod || Object.values(bscMap)[0] || '';
            return {
              ...(firstMethod ? { surfaceSamplingMethod: firstMethod } : {}),
              ...(locMethod ? { surfaceLocationSamplingMethod: locMethod } : {}),
              ...(ptsPerLoc !== undefined ? { surfacePointsPerLocation: ptsPerLoc } : {}),
              ...(Object.keys(bscMap).length > 0 ? { surfaceBscSamplingMethods: bscMap } : {}),
            };
          })()
        : {}),
      ...(hasSurfaceCategory && stdCustomParam.trim()
        ? {
            surfaceCustomParameter: stdCustomParam.trim(),
          }
        : {}),
      ...(hasSurfaceCategory && surfaceLocations.length > 0
        ? {
            surfaceLocations: surfaceLocations
              .map((loc, idx) => {
                const { code, note } = parseSurfaceLocationEntry(loc, idx);
                return formatSurfaceLocationEntry(code, note);
              })
              .filter(Boolean),
          }
        : {}),
      ...(hasSurfaceCategory && surfaceBscCodes.some((c) => c.trim().length > 0)
        ? {
            surfaceBscCodes: surfaceBscCodes.map((c) => c.trim()).filter(Boolean),
          }
        : {}),
      ...(hasSurfaceCategory && surfaceFrequencyInput.trim()
        ? {
            surfaceFrequency: surfaceFrequencyInput.trim(),
          }
        : {}),
      ...(hasSurfaceCategory && resolvedSurfaceEq
        ? {
            ...(resolvedSurfaceEq.id ? { surfaceEquipmentId: resolvedSurfaceEq.id } : {}),
            ...(resolvedSurfaceEq.code ? { surfaceEquipmentCode: resolvedSurfaceEq.code } : {}),
            ...(resolvedSurfaceEq.name ? { surfaceEquipmentName: resolvedSurfaceEq.name } : {}),
          }
        : {}),
      ...(hasSurfaceCategory && resolvedSurfacePerformer
        ? {
            ...(resolvedSurfacePerformer.id
              ? { surfacePerformerId: resolvedSurfacePerformer.id }
              : {}),
            surfacePerformerName: resolvedSurfacePerformer.name,
          }
        : {}),
      ...(hasSurfaceCategory && resolvedSurfaceApprover
        ? {
            ...(resolvedSurfaceApprover.id ? { surfaceApproverId: resolvedSurfaceApprover.id } : {}),
            surfaceApproverName: resolvedSurfaceApprover.name,
          }
        : {}),
      ...(hasSurfaceCategory && areaSurfacePresetId.trim()
        ? {
            surfacePresetId: areaSurfacePresetId.trim(),
          }
        : {}),
      ...(hasSurfaceCategory && surfaceAcceptanceCriteria.trim()
        ? {
            surfaceAcceptanceCriteria: surfaceAcceptanceCriteria.trim(),
          }
        : {}),
      ...(hasSurfaceCategory && surfaceExceedanceAction.trim()
        ? {
            surfaceExceedanceAction: surfaceExceedanceAction.trim(),
          }
        : {}),
      ...(hasAirCategory
        ? (() => {
            const locMethod = airLocationSamplingMethod.trim();
            const ptsPerLoc = normalizePointsPerLocation(airPointsPerLocationInput);
            const bscMap: Record<string, string> = {};
            airBscCodes.forEach((codeVal, idx) => {
              const cleanCode = codeVal.trim();
              const val = (airBscSamplingMethods[idx] || '').trim();
              if (cleanCode && val) bscMap[cleanCode] = val;
            });
            const firstMethod = locMethod || Object.values(bscMap)[0] || '';
            return {
              ...(firstMethod ? { airSamplingMethod: firstMethod } : {}),
              ...(locMethod ? { airLocationSamplingMethod: locMethod } : {}),
              ...(ptsPerLoc !== undefined ? { airPointsPerLocation: ptsPerLoc } : {}),
              ...(Object.keys(bscMap).length > 0 ? { airBscSamplingMethods: bscMap } : {}),
            };
          })()
        : {}),
      ...(hasAirCategory && airSelectedParams.length > 0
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
                  const val = (
                    airParameterThresholds[p] || getDefaultParameterThreshold(p, 'air')
                  ).trim();
                  if (val) acc[p] = val;
                }
                return acc;
              },
              {}
            ),
          }
        : {}),
      ...(hasAirCategory && airCustomParam.trim()
        ? {
            airCustomParameter: airCustomParam.trim(),
          }
        : {}),
      ...(hasAirCategory && airLocations.length > 0
        ? {
            airLocations: airLocations
              .map((loc, idx) => {
                const { code, note } = parseSurfaceLocationEntry(loc, idx);
                return formatSurfaceLocationEntry(code, note);
              })
              .filter(Boolean),
          }
        : {}),
      ...(hasAirCategory && airBscCodes.some((c) => c.trim().length > 0)
        ? {
            airBscCodes: airBscCodes.map((c) => c.trim()).filter(Boolean),
          }
        : {}),
      ...(hasAirCategory && airFrequencyInput.trim()
        ? {
            airFrequency: airFrequencyInput.trim(),
          }
        : {}),
      ...(hasAirCategory && resolvedAirEq
        ? {
            ...(resolvedAirEq.id ? { airEquipmentId: resolvedAirEq.id } : {}),
            ...(resolvedAirEq.code ? { airEquipmentCode: resolvedAirEq.code } : {}),
            ...(resolvedAirEq.name ? { airEquipmentName: resolvedAirEq.name } : {}),
          }
        : {}),
      ...(hasAirCategory && resolvedAirPerformer
        ? {
            ...(resolvedAirPerformer.id ? { airPerformerId: resolvedAirPerformer.id } : {}),
            airPerformerName: resolvedAirPerformer.name,
          }
        : {}),
      ...(hasAirCategory && resolvedAirApprover
        ? {
            ...(resolvedAirApprover.id ? { airApproverId: resolvedAirApprover.id } : {}),
            airApproverName: resolvedAirApprover.name,
          }
        : {}),
      ...(hasAirCategory && airAcceptanceCriteria.trim()
        ? {
            airAcceptanceCriteria: airAcceptanceCriteria.trim(),
          }
        : {}),
      ...(hasAirCategory && airExceedanceAction.trim()
        ? {
            airExceedanceAction: airExceedanceAction.trim(),
          }
        : {}),
      ...(hasUvCategory && uvLocations.length > 0
        ? {
            uvLocations: uvLocations
              .map((loc, idx) => {
                const { code, note } = parseSurfaceLocationEntry(loc, idx);
                return formatSurfaceLocationEntry(code, note);
              })
              .filter(Boolean),
          }
        : {}),
      ...(hasUvCategory && uvBscCodes.some((c) => c.trim().length > 0)
        ? {
            uvBscCodes: uvBscCodes.map((c) => c.trim()).filter(Boolean),
          }
        : {}),
      ...(hasUvCategory && uvStrainAtccInput.trim()
        ? {
            uvStrainAtccCode: uvStrainAtccInput.trim(),
          }
        : {}),
      ...(hasUvCategory && uvStrainLabCodeInput.trim()
        ? {
            uvStrainLabCode: uvStrainLabCodeInput.trim(),
          }
        : {}),
      ...(hasUvCategory && uvPcaLotInput.trim()
        ? {
            uvPcaLotNumber: uvPcaLotInput.trim(),
          }
        : {}),
      ...(hasUvCategory && uvFrequencyInput.trim()
        ? {
            uvFrequency: uvFrequencyInput.trim(),
          }
        : {}),
      ...(hasUvCategory && resolvedUvEq
        ? {
            ...(resolvedUvEq.id ? { uvEquipmentId: resolvedUvEq.id } : {}),
            ...(resolvedUvEq.code ? { uvEquipmentCode: resolvedUvEq.code } : {}),
            ...(resolvedUvEq.name ? { uvEquipmentName: resolvedUvEq.name } : {}),
          }
        : {}),
      ...(hasUvCategory && resolvedUvPerformer
        ? {
            ...(resolvedUvPerformer.id ? { uvPerformerId: resolvedUvPerformer.id } : {}),
            uvPerformerName: resolvedUvPerformer.name,
          }
        : {}),
      ...(hasUvCategory && resolvedUvApprover
        ? {
            ...(resolvedUvApprover.id ? { uvApproverId: resolvedUvApprover.id } : {}),
            uvApproverName: resolvedUvApprover.name,
          }
        : {}),
      ...(hasUvCategory && uvAcceptanceCriteria.trim()
        ? {
            uvAcceptanceCriteria: uvAcceptanceCriteria.trim(),
          }
        : {}),
    };

    const result = validateAreaDraft(
      {
        id: editingAreaId,
        code: areaCode,
        name: areaName,
        labType: areaLabType,
        laboCode: areaLabo,
        categories: areaCategories,
        monitorTemperature: areaMonitorTemp,
        monitorHumidity: areaMonitorRh,
        tempRhZone: areaTempZone,
        surfaceZone: areaSurfaceZone,
        airZone: areaAirZone,
        uvZone: areaUvZone,
        chemPressureZone: areaPressureZone,
        ...(usesTempRh && parsedTempRhLimits ? { customTempRh: parsedTempRhLimits } : {}),
        ...(customSurfaceLimits ? { customSurface: customSurfaceLimits } : {}),
        ...(customAirLimits ? { customAir: customAirLimits } : {}),
        ...(customUvLimits ? { customUv: customUvLimits } : {}),
        ...(Object.keys(areaAssignments).length > 0 ? { assignments: areaAssignments } : {}),
      },
      areas
    );
    if (!result.ok) {
      setFormError(result.error);
      return;
    }

    setSaving(true);
    try {
      await onUpsertArea(result.area);
      setFormOpen(false);
      setStatusNotice(
        editingAreaId
          ? `Đã cập nhật khu vực ${result.area.code} — ${result.area.name}.`
          : `Đã thêm khu vực ${result.area.code} (${result.area.name}) vào danh mục và đồng bộ tới biểu mẫu đo.`
      );
      resetForms();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu khu vực.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveControlItem = async (section: ControlItemSectionKey) => {
    setFormError('');
    setControlItemSaveFeedback((prev) => {
      const next = { ...prev };
      delete next[section];
      return next;
    });

    const resolvedTempRhEq = resolveEquipmentInput(tempRhEquipmentInput, equipment);
    const resolvedTempRhPerformer = resolvePersonnelInput(tempRhPerformerInput, personnel);
    const resolvedTempRhApprover = resolvePersonnelInput(tempRhApproverInput, personnel);
    const resolvedSurfaceEq = resolveEquipmentInput(surfaceEquipmentInput, equipment);
    const resolvedSurfacePerformer = resolvePersonnelInput(surfacePerformerInput, personnel);
    const resolvedSurfaceApprover = resolvePersonnelInput(surfaceApproverInput, personnel);
    const resolvedAirEq = resolveEquipmentInput(airEquipmentInput, equipment);
    const resolvedAirPerformer = resolvePersonnelInput(airPerformerInput, personnel);
    const resolvedAirApprover = resolvePersonnelInput(airApproverInput, personnel);
    const resolvedUvEq = resolveEquipmentInput(uvEquipmentInput, equipment);
    const resolvedUvPerformer = resolvePersonnelInput(uvPerformerInput, personnel);
    const resolvedUvApprover = resolvePersonnelInput(uvApproverInput, personnel);

    let sectionAssignments: Record<string, unknown> = {};
    if (section === 'temp_rh') {
      sectionAssignments = {
        ...(tempRhFrequencyInput.trim() ? { tempRhFrequency: tempRhFrequencyInput.trim() } : {}),
        ...(resolvedTempRhEq
          ? {
              ...(resolvedTempRhEq.id ? { tempRhEquipmentId: resolvedTempRhEq.id } : {}),
              ...(resolvedTempRhEq.code ? { tempRhEquipmentCode: resolvedTempRhEq.code } : {}),
              ...(resolvedTempRhEq.name ? { tempRhEquipmentName: resolvedTempRhEq.name } : {}),
            }
          : {}),
        ...(resolvedTempRhPerformer
          ? {
              ...(resolvedTempRhPerformer.id ? { tempRhPerformerId: resolvedTempRhPerformer.id } : {}),
              tempRhPerformerName: resolvedTempRhPerformer.name,
            }
          : {}),
        ...(resolvedTempRhApprover
          ? {
              ...(resolvedTempRhApprover.id ? { tempRhApproverId: resolvedTempRhApprover.id } : {}),
              tempRhApproverName: resolvedTempRhApprover.name,
            }
          : {}),
        ...(tempRhExceedanceAction.trim()
          ? { tempRhExceedanceAction: tempRhExceedanceAction.trim() }
          : {}),
      };
    } else if (section === 'surface_micro') {
      const surfaceLocMethod = surfaceLocationSamplingMethod.trim();
      const surfacePtsPerLoc = normalizePointsPerLocation(surfacePointsPerLocationInput);
      const surfaceBscMethodMap: Record<string, string> = {};
      surfaceBscCodes.forEach((codeVal, idx) => {
        const cleanCode = codeVal.trim();
        const val = (surfaceBscSamplingMethods[idx] || '').trim();
        if (cleanCode && val) surfaceBscMethodMap[cleanCode] = val;
      });
      const firstSurfaceMethod =
        surfaceLocMethod || Object.values(surfaceBscMethodMap)[0] || '';
      sectionAssignments = {
        ...(firstSurfaceMethod ? { surfaceSamplingMethod: firstSurfaceMethod } : {}),
        ...(surfaceLocMethod ? { surfaceLocationSamplingMethod: surfaceLocMethod } : {}),
        ...(surfacePtsPerLoc !== undefined ? { surfacePointsPerLocation: surfacePtsPerLoc } : {}),
        ...(Object.keys(surfaceBscMethodMap).length > 0
          ? { surfaceBscSamplingMethods: surfaceBscMethodMap }
          : {}),
        ...(stdSelectedParams.length > 0
          ? {
              surfaceParameters: stdSelectedParams,
              surfaceCultureMedia: stdSelectedParams.reduce<Record<string, string>>((acc, p) => {
                if (isMicrobiologicalParameter(p)) {
                  const medium = (
                    surfaceCultureMedia[p] ||
                    getManagedDefaultCultureMedium(loadManagedCultureMediaCatalog(), p)
                  ).trim();
                  if (medium) acc[p] = medium;
                }
                return acc;
              }, {}),
              surfaceParameterThresholds: stdSelectedParams.reduce<Record<string, string>>(
                (acc, p) => {
                  if (p !== 'TPC' && p !== 'Men-Mốc') {
                    const val = (
                      surfaceParameterThresholds[p] || getDefaultParameterThreshold(p, 'surface')
                    ).trim();
                    if (val) acc[p] = val;
                  }
                  return acc;
                },
                {}
              ),
            }
          : {}),
        ...(stdCustomParam.trim() ? { surfaceCustomParameter: stdCustomParam.trim() } : {}),
        ...(surfaceLocations.length > 0
          ? {
              surfaceLocations: surfaceLocations
                .map((loc, idx) => {
                  const { code, note } = parseSurfaceLocationEntry(loc, idx);
                  return formatSurfaceLocationEntry(code, note);
                })
                .filter(Boolean),
            }
          : {}),
        ...(surfaceBscCodes.some((c) => c.trim().length > 0)
          ? { surfaceBscCodes: surfaceBscCodes.map((c) => c.trim()).filter(Boolean) }
          : {}),
        ...(surfaceFrequencyInput.trim() ? { surfaceFrequency: surfaceFrequencyInput.trim() } : {}),
        ...(resolvedSurfaceEq
          ? {
              ...(resolvedSurfaceEq.id ? { surfaceEquipmentId: resolvedSurfaceEq.id } : {}),
              ...(resolvedSurfaceEq.code ? { surfaceEquipmentCode: resolvedSurfaceEq.code } : {}),
              ...(resolvedSurfaceEq.name ? { surfaceEquipmentName: resolvedSurfaceEq.name } : {}),
            }
          : {}),
        ...(resolvedSurfacePerformer
          ? {
              ...(resolvedSurfacePerformer.id
                ? { surfacePerformerId: resolvedSurfacePerformer.id }
                : {}),
              surfacePerformerName: resolvedSurfacePerformer.name,
            }
          : {}),
        ...(resolvedSurfaceApprover
          ? {
              ...(resolvedSurfaceApprover.id
                ? { surfaceApproverId: resolvedSurfaceApprover.id }
                : {}),
              surfaceApproverName: resolvedSurfaceApprover.name,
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
    } else if (section === 'air_micro') {
      const airLocMethod = airLocationSamplingMethod.trim();
      const airPtsPerLoc = normalizePointsPerLocation(airPointsPerLocationInput);
      const airBscMethodMap: Record<string, string> = {};
      airBscCodes.forEach((codeVal, idx) => {
        const cleanCode = codeVal.trim();
        const val = (airBscSamplingMethods[idx] || '').trim();
        if (cleanCode && val) airBscMethodMap[cleanCode] = val;
      });
      const firstAirMethod = airLocMethod || Object.values(airBscMethodMap)[0] || '';
      sectionAssignments = {
        ...(firstAirMethod ? { airSamplingMethod: firstAirMethod } : {}),
        ...(airLocMethod ? { airLocationSamplingMethod: airLocMethod } : {}),
        ...(airPtsPerLoc !== undefined ? { airPointsPerLocation: airPtsPerLoc } : {}),
        ...(Object.keys(airBscMethodMap).length > 0
          ? { airBscSamplingMethods: airBscMethodMap }
          : {}),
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
              airParameterThresholds: airSelectedParams.reduce<Record<string, string>>((acc, p) => {
                if (p !== 'TPC' && p !== 'Men-Mốc') {
                  const val = (
                    airParameterThresholds[p] || getDefaultParameterThreshold(p, 'air')
                  ).trim();
                  if (val) acc[p] = val;
                }
                return acc;
              }, {}),
            }
          : {}),
        ...(airCustomParam.trim() ? { airCustomParameter: airCustomParam.trim() } : {}),
        ...(airLocations.length > 0
          ? {
              airLocations: airLocations
                .map((loc, idx) => {
                  const { code, note } = parseSurfaceLocationEntry(loc, idx);
                  return formatSurfaceLocationEntry(code, note);
                })
                .filter(Boolean),
            }
          : {}),
        ...(airBscCodes.some((c) => c.trim().length > 0)
          ? { airBscCodes: airBscCodes.map((c) => c.trim()).filter(Boolean) }
          : {}),
        ...(airFrequencyInput.trim() ? { airFrequency: airFrequencyInput.trim() } : {}),
        ...(resolvedAirEq
          ? {
              ...(resolvedAirEq.id ? { airEquipmentId: resolvedAirEq.id } : {}),
              ...(resolvedAirEq.code ? { airEquipmentCode: resolvedAirEq.code } : {}),
              ...(resolvedAirEq.name ? { airEquipmentName: resolvedAirEq.name } : {}),
            }
          : {}),
        ...(resolvedAirPerformer
          ? {
              ...(resolvedAirPerformer.id ? { airPerformerId: resolvedAirPerformer.id } : {}),
              airPerformerName: resolvedAirPerformer.name,
            }
          : {}),
        ...(resolvedAirApprover
          ? {
              ...(resolvedAirApprover.id ? { airApproverId: resolvedAirApprover.id } : {}),
              airApproverName: resolvedAirApprover.name,
            }
          : {}),
        ...(airAcceptanceCriteria.trim()
          ? { airAcceptanceCriteria: airAcceptanceCriteria.trim() }
          : {}),
        ...(airExceedanceAction.trim()
          ? { airExceedanceAction: airExceedanceAction.trim() }
          : {}),
      };
    } else if (section === 'uv_efficacy') {
      sectionAssignments = {
        ...(uvLocations.length > 0
          ? {
              uvLocations: uvLocations
                .map((loc, idx) => {
                  const { code, note } = parseSurfaceLocationEntry(loc, idx);
                  return formatSurfaceLocationEntry(code, note);
                })
                .filter(Boolean),
            }
          : {}),
        ...(uvBscCodes.some((c) => c.trim().length > 0)
          ? { uvBscCodes: uvBscCodes.map((c) => c.trim()).filter(Boolean) }
          : {}),
        ...(uvStrainAtccInput.trim() ? { uvStrainAtccCode: uvStrainAtccInput.trim() } : {}),
        ...(uvStrainLabCodeInput.trim() ? { uvStrainLabCode: uvStrainLabCodeInput.trim() } : {}),
        ...(uvPcaLotInput.trim() ? { uvPcaLotNumber: uvPcaLotInput.trim() } : {}),
        ...(uvFrequencyInput.trim() ? { uvFrequency: uvFrequencyInput.trim() } : {}),
        ...(resolvedUvEq
          ? {
              ...(resolvedUvEq.id ? { uvEquipmentId: resolvedUvEq.id } : {}),
              ...(resolvedUvEq.code ? { uvEquipmentCode: resolvedUvEq.code } : {}),
              ...(resolvedUvEq.name ? { uvEquipmentName: resolvedUvEq.name } : {}),
            }
          : {}),
        ...(resolvedUvPerformer
          ? {
              ...(resolvedUvPerformer.id ? { uvPerformerId: resolvedUvPerformer.id } : {}),
              uvPerformerName: resolvedUvPerformer.name,
            }
          : {}),
        ...(resolvedUvApprover
          ? {
              ...(resolvedUvApprover.id ? { uvApproverId: resolvedUvApprover.id } : {}),
              uvApproverName: resolvedUvApprover.name,
            }
          : {}),
        ...(uvAcceptanceCriteria.trim()
          ? { uvAcceptanceCriteria: uvAcceptanceCriteria.trim() }
          : {}),
      };
    }

    const result = mergeSingleControlItemIntoArea(
      {
        section,
        editingAreaId,
        code: areaCode,
        name: areaName,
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
        sectionAssignments,
      },
      areas
    );

    if (!result.ok) {
      setControlItemSaveFeedback((prev) => ({
        ...prev,
        [section]: { type: 'error', message: result.error },
      }));
      return;
    }

    setSavingControlItem(section);
    try {
      await onUpsertArea(result.area);
      setEditingAreaId(result.area.id);
      const timeStr = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const label = CONTROL_ITEM_SECTION_LABELS[section];
      setControlItemSaveFeedback((prev) => ({
        ...prev,
        [section]: {
          type: 'success',
          message: `Đã lưu ${label} cho ${result.area.code} lúc ${timeStr}.`,
        },
      }));
      setStatusNotice(`Đã lưu riêng hạng mục ${label} cho khu vực ${result.area.code} (${result.area.name}).`);
    } catch (err) {
      setControlItemSaveFeedback((prev) => ({
        ...prev,
        [section]: {
          type: 'error',
          message: err instanceof Error ? err.message : 'Không thể lưu hạng mục kiểm soát.',
        },
      }));
    } finally {
      setSavingControlItem(null);
    }
  };

  const handleSaveEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const matchedArea = areas.find((a) => a.id === eqAreaId);
    const result = validateEquipmentDraft(
      {
        id: editingEqId,
        code: eqCode,
        name: eqName,
        labType: eqLabType,
        equipmentKind: eqKind,
        areaId: eqAreaId,
        areaName: matchedArea?.name || 'Phòng Thử nghiệm chung',
        calibrationCert: eqCert,
        calibrationDueDate: eqDueDate,
        notes: eqNotes,
      },
      equipment
    );
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setSaving(true);
    try {
      await onUpsertEquipment(result.item);
      setFormOpen(false);
      setStatusNotice(
        editingEqId
          ? `Đã cập nhật thiết bị ${result.item.code}.`
          : `Đã thêm thiết bị đo ${result.item.code} — ${result.item.name} vào danh mục hiệu chuẩn.`
      );
      resetForms();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu thiết bị.');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePersonnel = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (perResponsibilities.length === 0) {
      setFormError('Vui lòng chọn ít nhất một trách nhiệm.');
      return;
    }
    const result = validatePersonnelDraft(
      {
        id: editingPerId,
        code: perCode,
        fullName: perName,
        role: perRole,
        labScopes: perScopes,
        qualification: formatPersonnelResponsibilities(perResponsibilities),
        active: perActive,
      },
      personnel
    );
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setSaving(true);
    try {
      await onUpsertPersonnel(result.person);
      setFormOpen(false);
      setStatusNotice(
        editingPerId
          ? `Đã cập nhật hồ sơ nhân sự ${result.person.fullName}.`
          : result.person.code === '-'
            ? `Đã thêm nhân sự ${result.person.fullName} vào danh mục phòng thử nghiệm.`
            : `Đã thêm nhân sự ${result.person.fullName} (${result.person.code}) vào danh mục phòng thử nghiệm.`
      );
      resetForms();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu nhân sự.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStandard = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!onUpsertStandard) return;
    const formattedParamName = formatStandardParameters(stdSelectedParams, stdCustomParam);
    const formattedZoneScope =
      stdAreaIds.length > 0
        ? formatStandardZoneScope(stdZoneScope, stdAreaIds, sortedAreas)
        : stdLegacyZoneScope || `${stdZoneScope} · ${stdLabo}`;
    const result = validateStandardDraft(
      {
        id: editingStdId,
        labType: stdLabType,
        laboCode: stdLabo,
        category: stdCategories[0] || 'temp_rh',
        categories: stdCategories,
        formCode: stdFormCode,
        sopRef: stdSopRef,
        parameterName: formattedParamName,
        parameters: stdSelectedParams,
        zoneScope: formattedZoneScope,
        areaIds: stdAreaIds,
        acceptanceCriteria: stdAcceptance,
        frequency: stdFrequency,
        exceedanceAction: stdAction,
      },
      standards
    );
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setSaving(true);
    try {
      await onUpsertStandard(result.item);
      setFormOpen(false);
      setActiveFormType('areas');
      setStatusNotice(
        editingStdId
          ? `Đã cập nhật ngưỡng chuẩn ${result.item.formCode} — ${result.item.parameterName}.`
          : `Đã thêm ngưỡng chuẩn ${result.item.formCode} (${result.item.parameterName}) vào danh mục.`
      );
      resetForms();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu ngưỡng chuẩn.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetStandards = async () => {
    if (!onResetStandards) return;
    setSaving(true);
    try {
      await onResetStandards();
      setFormOpen(false);
      setActiveFormType('areas');
      resetForms();
      setStatusNotice('Đã khôi phục bộ Ngưỡng chuẩn & Biểu mẫu về giá trị mặc định ISO/HDVS.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể khôi phục ngưỡng mặc định.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportAreasCsv = () => {
    downloadCsvFile(generateAreasCsv(filteredAreas), `FEC-danh-muc-khu-vuc-${todayIso}.csv`);
    setStatusNotice('Đã xuất danh mục Khu vực & Phòng thử nghiệm ra tệp CSV.');
  };

  const handleExportStandardsCsv = () => {
    downloadCsvFile(
      generateStandardsCsv(filteredStandards),
      `FEC-nguong-chuan-bieu-mau-${todayIso}.csv`
    );
    setStatusNotice('Đã xuất danh mục Ngưỡng chuẩn & Biểu mẫu ra tệp CSV.');
  };

  const handleExportCurrentCsv = () => {
    if (activeSubTab === 'areas') {
      handleExportAreasCsv();
    } else if (activeSubTab === 'equipment') {
      downloadCsvFile(
        generateEquipmentCsv(filteredEquipment),
        `FEC-danh-muc-thiet-bi-${todayIso}.csv`
      );
      setStatusNotice('Đã xuất danh mục Thiết bị đo & Hiệu chuẩn ra tệp CSV.');
    } else if (activeSubTab === 'personnel') {
      downloadCsvFile(
        generatePersonnelCsv(filteredPersonnel),
        `FEC-danh-muc-nhan-su-${todayIso}.csv`
      );
      setStatusNotice('Đã xuất danh mục Nhân sự phòng thử nghiệm ra tệp CSV.');
    }
  };



  return (
    <div className={embedded ? 'space-y-4' : 'space-y-6'}>
      {/* Compact 4-Column Master Data Summary Strip */}
      <section
        aria-label="Tổng quan danh mục dữ liệu"
        className={`grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 ${embedded ? 'gap-3' : 'gap-4'}`}
      >
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Khu vực</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono font-semibold text-slate-900 tabular-nums" data-testid="catalog-areas-count">
              {areas.length}
            </span>
            <span className="text-xs font-mono text-slate-400">KHU VỰC</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Sinh học: <span className="font-mono tabular-nums text-slate-700">{catalogMetrics.microAreas}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            Hóa học: <span className="font-mono tabular-nums text-slate-700">{catalogMetrics.chemAreas}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Thiết bị đo &amp; Hiệu chuẩn</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono font-semibold text-slate-900 tabular-nums" data-testid="catalog-equipment-count">
              {equipment.length}
            </span>
            <span className="text-xs font-mono text-slate-400">THIẾT BỊ</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Còn hạn: <span className="font-mono tabular-nums text-emerald-700">{catalogMetrics.validEq}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            Sắp/Quá hạn: <span className="font-mono tabular-nums text-amber-700">{catalogMetrics.warnEq}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Tham chiếu</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono font-semibold text-teal-800 tabular-nums" data-testid="catalog-standards-count">
              {standards.length}
            </span>
            <span className="text-xs font-mono text-slate-400">QUY CHUẨN</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            QTCL &amp; HDCV
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Người thực hiện</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono font-semibold text-slate-900 tabular-nums" data-testid="catalog-personnel-count">
              {personnel.length}
            </span>
            <span className="text-xs font-mono text-slate-400 uppercase">Nhân sự</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Đang công tác: <span className="font-mono tabular-nums text-emerald-700">{catalogMetrics.activePersonnel}</span>
          </div>
        </div>
      </section>

      {statusNotice && (
        <div
          role="status"
          className="px-4 py-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-md flex items-center justify-between gap-4"
        >
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice('')}
            aria-label="Đóng thông báo danh mục"
            className="text-emerald-700 hover:text-emerald-950 whitespace-nowrap shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Toolbar */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200">
          {/* Search & Lab Scope Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm mã, tên, số chứng nhận, biểu mẫu..."
                aria-label="Tìm kiếm trong danh mục dữ liệu"
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start">
              {scopedCategory && (
                <div
                  data-testid="catalog-category-scope-toggle"
                  className="flex items-center gap-1 p-1 bg-slate-100 rounded-md"
                >
                  <button
                    type="button"
                    onClick={() => setAreaScopeFilter('category')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      areaScopeFilter === 'category'
                        ? 'bg-white text-teal-800 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {CONTROL_ITEM_SECTION_LABELS[scopedCategory]} ({scopedCategoryAreaCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAreaScopeFilter('all')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      areaScopeFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Tất cả khu vực ({areas.length})
                  </button>
                </div>
              )}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
                {(
                  [
                    ['all', 'Tất cả lĩnh vực'],
                    ['micro', 'Sinh học'],
                    ['chem', 'Hóa học'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setLabFilter(val)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      labFilter === val ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Collapsible Add / Edit Form Drawer */}
        <div ref={formDrawerRef} />
        {canManageCatalog && activeSubTab === 'areas' && activeFormType === 'areas' && (
          <form
            onSubmit={handleSaveArea}
            noValidate
            className="p-5 bg-slate-50 border-b border-slate-200 space-y-4"
          >

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
              <div>
                <div className="min-h-[24px] flex items-center mb-1.5">
                  <label htmlFor="cat-area-code" className="block text-xs font-medium text-slate-700">
                    Mã khu vực
                  </label>
                </div>
                <select
                  id="cat-area-code"
                  value={areaCode}
                  aria-invalid={Boolean(activeAreaCodeConflict)}
                  onChange={(e) => handleAreaCodeSelect(e.target.value)}
                  className={`w-full px-3 py-2 text-sm font-mono bg-white border rounded-md focus:outline-none focus:ring-2 ${
                    activeAreaCodeConflict
                      ? 'border-rose-500 text-rose-800 focus:ring-rose-500/20 focus:border-rose-600'
                      : 'border-slate-300 focus:ring-teal-600/30 focus:border-teal-700'
                  }`}
                >
                  <option value="">— Chọn mã khu vực/Thiết bị —</option>
                  {areaCode && !PRESET_AREA_CODES.includes(areaCode) && (
                    <option value={areaCode}>
                      {assignedAreasByCode.has(normalizeAreaCodeKey(areaCode))
                        ? `${areaCode} (Đã dùng: ${assignedAreasByCode.get(normalizeAreaCodeKey(areaCode))?.name})`
                        : areaCode}
                    </option>
                  )}
                  {PRESET_AREA_CODES.map((code) => {
                    const owner = assignedAreasByCode.get(normalizeAreaCodeKey(code));
                    return (
                      <option key={code} value={code}>
                        {owner ? `${code} (Đã dùng: ${owner.name})` : code}
                      </option>
                    );
                  })}
                </select>
                {activeAreaCodeConflict && (
                  <p
                    role="alert"
                    data-testid="area-code-duplicate-error"
                    className="mt-1.5 text-[11px] font-medium text-rose-700 flex items-start gap-1"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      Mã Khu vực/Thiết bị &ldquo;{areaCode.trim()}&rdquo; đã bị trùng lắp với{' '}
                      <strong>{activeAreaCodeConflict.name}</strong>. Vui lòng chọn mã khác.
                    </span>
                  </p>
                )}
              </div>
              <div>
                <div className="min-h-[24px] flex items-center mb-1.5">
                  <label htmlFor="cat-area-name" className="block text-xs font-medium text-slate-700">
                    Khu vực
                  </label>
                </div>
                <select
                  id="cat-area-name"
                  value={areaName}
                  onChange={(e) => setAreaName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                >
                  <option value="">— Chọn khu vực/Thiết bị —</option>
                  {areaName && !PRESET_AREA_NAMES.includes(areaName) && (
                    <option value={areaName}>{areaName}</option>
                  )}
                  {PRESET_AREA_NAMES.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="min-h-[24px] flex items-center mb-1.5">
                  <label htmlFor="cat-area-lab" className="block text-xs font-medium text-slate-700">
                    Labo
                  </label>
                </div>
                <select
                  id="cat-area-lab"
                  value={areaLabo}
                  onChange={(e) => {
                    const nextLabo = e.target.value as LaboCode;
                    const nextLab: LabType = nextLabo === 'VSCĐ' || nextLabo === 'SHPT' ? 'micro' : 'chem';
                    setAreaLabo(nextLabo);
                    setAreaLabType(nextLab);
                    const nextZone: TempRhZoneType = nextLab === 'micro' ? 'micro_testing' : 'chem_testing';
                    setAreaTempZone(nextZone);
                    setStdLabo(nextLabo);
                    setStdLabType(nextLab);
                    setStdZoneScope(getLabScopeForLabo(nextLabo));
                  }}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  <option value="VSCĐ">VSCĐ</option>
                  <option value="SHPT">SHPT</option>
                  <option value="HCCĐ">HCCĐ</option>
                  <option value="PTTP">PTTP</option>
                </select>
              </div>
            </div>

            <AreaControlItemsPanel
              onlySection={scopedCategory}
              areaLabo={areaLabo}
              areaLabType={areaLabType}
              areaCategories={areaCategories}
              areaMonitorTemp={areaMonitorTemp}
              areaMonitorRh={areaMonitorRh}
              tempMinInput={tempMinInput}
              tempMaxInput={tempMaxInput}
              rhMinInput={rhMinInput}
              rhMaxInput={rhMaxInput}
              rhMaxStrict={rhMaxStrict}
              areaSurfaceZone={areaSurfaceZone}
              areaSurfacePresetId={areaSurfacePresetId}
              areaAirZone={areaAirZone}
              areaUvZone={areaUvZone}
              customSurfaceLimits={customSurfaceLimits}
              editingSurfaceLimits={editingSurfaceLimits}
              customAirLimits={customAirLimits}
              editingAirLimits={editingAirLimits}
              customUvLimits={customUvLimits}
              editingUvLimits={editingUvLimits}
              equipment={equipment}
              customEquipmentSuggestions={savedAssignmentSuggestions.equipment}
              customPerformerSuggestions={savedAssignmentSuggestions.performers}
              customApproverSuggestions={savedAssignmentSuggestions.approvers}
              customFrequencySuggestions={savedAssignmentSuggestions.frequencies}
              customUvStrainAtccSuggestions={savedAssignmentSuggestions.uvStrainAtccs}
              customUvStrainLabSuggestions={savedAssignmentSuggestions.uvStrainLabs}
              customUvPcaLotSuggestions={savedAssignmentSuggestions.uvPcaLots}
              tempRhFrequencyInput={tempRhFrequencyInput}
              tempRhEquipmentInput={tempRhEquipmentInput}
              tempRhPerformerInput={tempRhPerformerInput}
              tempRhApproverInput={tempRhApproverInput}
              tempRhExceedanceAction={tempRhExceedanceAction}
              surfaceLocationSamplingMethod={surfaceLocationSamplingMethod}
              surfacePointsPerLocationInput={surfacePointsPerLocationInput}
              surfaceBscSamplingMethods={surfaceBscSamplingMethods}
              surfaceSelectedParams={stdSelectedParams}
              surfaceCustomParam={stdCustomParam}
              surfaceCultureMedia={surfaceCultureMedia}
              surfaceParameterThresholds={surfaceParameterThresholds}
              surfaceLocations={surfaceLocations}
              surfaceBscCodes={surfaceBscCodes}
              surfaceFrequencyInput={surfaceFrequencyInput}
              surfaceEquipmentInput={surfaceEquipmentInput}
              surfacePerformerInput={surfacePerformerInput}
              surfaceApproverInput={surfaceApproverInput}
              surfaceAcceptanceCriteria={surfaceAcceptanceCriteria}
              surfaceExceedanceAction={surfaceExceedanceAction}
              airLocationSamplingMethod={airLocationSamplingMethod}
              airPointsPerLocationInput={airPointsPerLocationInput}
              airBscSamplingMethods={airBscSamplingMethods}
              airSelectedParams={airSelectedParams}
              airCustomParam={airCustomParam}
              airCultureMedia={airCultureMedia}
              airParameterThresholds={airParameterThresholds}
              airLocations={airLocations}
              airBscCodes={airBscCodes}
              airFrequencyInput={airFrequencyInput}
              airEquipmentInput={airEquipmentInput}
              airPerformerInput={airPerformerInput}
              airApproverInput={airApproverInput}
              airAcceptanceCriteria={airAcceptanceCriteria}
              airExceedanceAction={airExceedanceAction}
              uvLocations={uvLocations}
              uvBscCodes={uvBscCodes}
              uvStrainAtccInput={uvStrainAtccInput}
              uvStrainLabCodeInput={uvStrainLabCodeInput}
              uvPcaLotInput={uvPcaLotInput}
              uvFrequencyInput={uvFrequencyInput}
              uvEquipmentInput={uvEquipmentInput}
              uvPerformerInput={uvPerformerInput}
              uvApproverInput={uvApproverInput}
              uvAcceptanceCriteria={uvAcceptanceCriteria}
              personnel={personnel}
              onToggleTempRh={toggleAreaTempRhCombined}
              onToggleTemp={toggleAreaTempFlag}
              onToggleRh={toggleAreaRhFlag}
              onToggleCategory={toggleAreaCategory}
              onChangeTempMin={(val) => {
                setTempMinInput(val);
                if (!areaMonitorTemp) {
                  setAreaMonitorTemp(true);
                  setAreaCategories((prev) =>
                    prev.includes('temp_rh') ? prev : ['temp_rh', ...prev]
                  );
                }
              }}
              onChangeTempMax={(val) => {
                setTempMaxInput(val);
                if (!areaMonitorTemp) {
                  setAreaMonitorTemp(true);
                  setAreaCategories((prev) =>
                    prev.includes('temp_rh') ? prev : ['temp_rh', ...prev]
                  );
                }
              }}
              onApplyTempPreset={(minTempC, maxTempC) => {
                setTempMinInput(minTempC === null ? '' : String(minTempC));
                setTempMaxInput(String(maxTempC));
                if (!areaMonitorTemp) {
                  setAreaMonitorTemp(true);
                  setAreaCategories((prev) =>
                    prev.includes('temp_rh') ? prev : ['temp_rh', ...prev]
                  );
                }
              }}
              onChangeRhMin={(val) => {
                setRhMinInput(val);
                if (!areaMonitorRh) {
                  setAreaMonitorRh(true);
                  setAreaCategories((prev) =>
                    prev.includes('temp_rh') ? prev : ['temp_rh', ...prev]
                  );
                }
              }}
              onChangeRhMax={(val) => {
                setRhMaxInput(val);
                if (!areaMonitorRh) {
                  setAreaMonitorRh(true);
                  setAreaCategories((prev) =>
                    prev.includes('temp_rh') ? prev : ['temp_rh', ...prev]
                  );
                }
              }}
              onChangeRhStrict={(strict) => {
                setRhMaxStrict(strict);
                if (!areaMonitorRh) {
                  setAreaMonitorRh(true);
                  setAreaCategories((prev) =>
                    prev.includes('temp_rh') ? prev : ['temp_rh', ...prev]
                  );
                }
              }}
              onApplyRhPreset={(minRhPct, maxRhPct, maxRhStrict) => {
                setRhMinInput(minRhPct === null ? '' : String(minRhPct));
                setRhMaxInput(String(maxRhPct));
                setRhMaxStrict(maxRhStrict);
                if (!areaMonitorRh) {
                  setAreaMonitorRh(true);
                  setAreaCategories((prev) =>
                    prev.includes('temp_rh') ? prev : ['temp_rh', ...prev]
                  );
                }
              }}
              thresholdPresets={thresholdPresets}
              onChangeThresholdPresets={handleChangeThresholdPresets}
              onApplySurfacePreset={(nextZone, limits, parameterLimits, presetId) => {
                setAreaSurfaceZone(nextZone);
                setAreaSurfacePresetId(presetId || '');
                if (!areaCategories.includes('surface_micro')) {
                  setAreaCategories((prev) =>
                    prev.includes('surface_micro') ? prev : [...prev, 'surface_micro']
                  );
                }
                setCustomSurfaceLimits(
                  limits ?? (editingSurfaceLimits ? getDefaultSurfaceLimits(nextZone) : null)
                );
                if (parameterLimits) {
                  setSurfaceParameterThresholds((prev) => ({ ...prev, ...parameterLimits }));
                }
              }}
              onChangeSurfacePresetId={setAreaSurfacePresetId}
              onApplyAirPreset={(nextZone, limits, parameterLimits) => {
                setAreaAirZone(nextZone);
                if (!areaCategories.includes('air_micro')) {
                  setAreaCategories((prev) =>
                    prev.includes('air_micro') ? prev : [...prev, 'air_micro']
                  );
                }
                setCustomAirLimits(
                  limits ?? (editingAirLimits ? getDefaultAirLimits(nextZone) : null)
                );
                if (parameterLimits) {
                  setAirParameterThresholds((prev) => ({ ...prev, ...parameterLimits }));
                }
              }}
              onApplyUvPreset={(nextZone, limits) => {
                setAreaUvZone(nextZone);
                if (!areaCategories.includes('uv_efficacy')) {
                  setAreaCategories((prev) =>
                    prev.includes('uv_efficacy') ? prev : [...prev, 'uv_efficacy']
                  );
                }
                setCustomUvLimits(
                  limits ?? (editingUvLimits ? getDefaultUvLimits(nextZone) : null)
                );
              }}
              onChangeSurfaceParameterThreshold={(param, value) =>
                setSurfaceParameterThresholds((prev) => ({ ...prev, [param]: value }))
              }
              onChangeAirParameterThreshold={(param, value) =>
                setAirParameterThresholds((prev) => ({ ...prev, [param]: value }))
              }
              onChangeSurfaceZone={(nextZone) => {
                setAreaSurfaceZone(nextZone);
                if (!areaCategories.includes('surface_micro')) {
                  setAreaCategories((prev) =>
                    prev.includes('surface_micro') ? prev : [...prev, 'surface_micro']
                  );
                }
                if (customSurfaceLimits) {
                  setCustomSurfaceLimits(getDefaultSurfaceLimits(nextZone));
                }
              }}
              onToggleEditSurface={() => {
                if (!editingSurfaceLimits && !customSurfaceLimits) {
                  setCustomSurfaceLimits(getDefaultSurfaceLimits(areaSurfaceZone));
                }
                if (!areaCategories.includes('surface_micro')) {
                  setAreaCategories((prev) =>
                    prev.includes('surface_micro') ? prev : [...prev, 'surface_micro']
                  );
                }
                setEditingSurfaceLimits((prev) => !prev);
              }}
              onChangeCustomSurface={(limits) => setCustomSurfaceLimits(limits)}
              onResetCustomSurface={() => {
                setCustomSurfaceLimits(null);
                setAreaSurfacePresetId('');
                setEditingSurfaceLimits(false);
              }}
              onChangeSurfaceLocationSamplingMethod={setSurfaceLocationSamplingMethod}
              onChangeSurfacePointsPerLocationInput={setSurfacePointsPerLocationInput}
              onUpdateSurfaceBscSamplingMethod={handleUpdateSurfaceBscSamplingMethod}
              onRenameSurfaceSamplingMethod={handleRenameSurfaceSamplingMethod}
              onDeleteSurfaceSamplingMethod={handleDeleteSurfaceSamplingMethod}
              onChangeAirLocationSamplingMethod={setAirLocationSamplingMethod}
              onChangeAirPointsPerLocationInput={setAirPointsPerLocationInput}
              onUpdateAirBscSamplingMethod={handleUpdateAirBscSamplingMethod}
              onRenameAirSamplingMethod={handleRenameAirSamplingMethod}
              onDeleteAirSamplingMethod={handleDeleteAirSamplingMethod}
              onChangeAirZone={(nextZone) => {
                setAreaAirZone(nextZone);
                if (!areaCategories.includes('air_micro')) {
                  setAreaCategories((prev) =>
                    prev.includes('air_micro') ? prev : [...prev, 'air_micro']
                  );
                }
                if (customAirLimits) {
                  setCustomAirLimits(getDefaultAirLimits(nextZone));
                }
              }}
              onToggleEditAir={() => {
                if (!editingAirLimits && !customAirLimits) {
                  setCustomAirLimits(getDefaultAirLimits(areaAirZone));
                }
                if (!areaCategories.includes('air_micro')) {
                  setAreaCategories((prev) =>
                    prev.includes('air_micro') ? prev : [...prev, 'air_micro']
                  );
                }
                setEditingAirLimits((prev) => !prev);
              }}
              onChangeCustomAir={(limits) => setCustomAirLimits(limits)}
              onResetCustomAir={() => {
                setCustomAirLimits(null);
                setEditingAirLimits(false);
              }}
              onChangeUvZone={(nextZone) => {
                setAreaUvZone(nextZone);
                if (!areaCategories.includes('uv_efficacy')) {
                  setAreaCategories((prev) =>
                    prev.includes('uv_efficacy') ? prev : [...prev, 'uv_efficacy']
                  );
                }
                if (customUvLimits) {
                  setCustomUvLimits(getDefaultUvLimits(nextZone));
                }
              }}
              onToggleEditUv={() => {
                if (!editingUvLimits && !customUvLimits) {
                  setCustomUvLimits(getDefaultUvLimits(areaUvZone));
                }
                if (!areaCategories.includes('uv_efficacy')) {
                  setAreaCategories((prev) =>
                    prev.includes('uv_efficacy') ? prev : [...prev, 'uv_efficacy']
                  );
                }
                setEditingUvLimits((prev) => !prev);
              }}
              onChangeCustomUv={(limits) => setCustomUvLimits(limits)}
              onResetCustomUv={() => {
                setCustomUvLimits(null);
                setEditingUvLimits(false);
              }}
              onAddUvLocation={handleAddUvLocation}
              onUpdateUvLocationNote={handleUpdateUvLocationNote}
              onRemoveUvLocation={handleRemoveUvLocation}
              onAddUvBscCode={handleAddUvBscCode}
              onUpdateUvBscCode={handleUpdateUvBscCode}
              onRemoveUvBscCode={handleRemoveUvBscCode}
              onChangeUvStrainAtccInput={setUvStrainAtccInput}
              onChangeUvStrainLabCodeInput={setUvStrainLabCodeInput}
              onChangeUvPcaLotInput={setUvPcaLotInput}
              onChangeUvFrequencyInput={setUvFrequencyInput}
              onChangeUvEquipmentInput={setUvEquipmentInput}
              onChangeUvPerformerInput={setUvPerformerInput}
              onChangeUvApproverInput={setUvApproverInput}
              onChangeUvAcceptanceCriteria={setUvAcceptanceCriteria}
              onChangeTempRhFrequencyInput={setTempRhFrequencyInput}
              onChangeTempRhEquipmentInput={setTempRhEquipmentInput}
              onChangeTempRhPerformerInput={setTempRhPerformerInput}
              onChangeTempRhApproverInput={setTempRhApproverInput}
              onChangeTempRhExceedanceAction={setTempRhExceedanceAction}
              onToggleSurfaceParam={toggleStdParam}
              onSelectAllSurfaceParams={handleSelectAllSurfaceParams}
              onClearSurfaceParams={handleClearSurfaceParams}
              onChangeSurfaceCustomParam={setStdCustomParam}
              onChangeSurfaceCultureMedium={(param, medium) =>
                setSurfaceCultureMedia((prev) => ({ ...prev, [param]: medium }))
              }
              onAddSurfaceLocation={handleAddSurfaceLocation}
              onUpdateSurfaceLocationNote={handleUpdateSurfaceLocationNote}
              onRemoveSurfaceLocation={handleRemoveSurfaceLocation}
              onAddSurfaceBscCode={handleAddSurfaceBscCode}
              onUpdateSurfaceBscCode={handleUpdateSurfaceBscCode}
              onRemoveSurfaceBscCode={handleRemoveSurfaceBscCode}
              onChangeSurfaceFrequencyInput={setSurfaceFrequencyInput}
              onChangeSurfaceEquipmentInput={setSurfaceEquipmentInput}
              onChangeSurfacePerformerInput={setSurfacePerformerInput}
              onChangeSurfaceApproverInput={setSurfaceApproverInput}
              onChangeSurfaceAcceptanceCriteria={setSurfaceAcceptanceCriteria}
              onChangeSurfaceExceedanceAction={setSurfaceExceedanceAction}
              onToggleAirParam={toggleAirParam}
              onSelectAllAirParams={handleSelectAllAirParams}
              onClearAirParams={handleClearAirParams}
              onChangeAirCustomParam={setAirCustomParam}
              onChangeAirCultureMedium={(param, medium) =>
                setAirCultureMedia((prev) => ({ ...prev, [param]: medium }))
              }
              onAddAirLocation={handleAddAirLocation}
              onUpdateAirLocationNote={handleUpdateAirLocationNote}
              onRemoveAirLocation={handleRemoveAirLocation}
              onAddAirBscCode={handleAddAirBscCode}
              onUpdateAirBscCode={handleUpdateAirBscCode}
              onRemoveAirBscCode={handleRemoveAirBscCode}
              onChangeAirFrequencyInput={setAirFrequencyInput}
              onChangeAirEquipmentInput={setAirEquipmentInput}
              onChangeAirPerformerInput={setAirPerformerInput}
              onChangeAirApproverInput={setAirApproverInput}
              onChangeAirAcceptanceCriteria={setAirAcceptanceCriteria}
              onChangeAirExceedanceAction={setAirExceedanceAction}
              savingControlItem={savingControlItem}
              controlItemSaveFeedback={controlItemSaveFeedback}
              onSaveControlItem={handleSaveControlItem}
            />

            {formError && (
              <div role="alert" className="text-xs font-medium text-rose-700">
                {formError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  resetForms();
                  setFormError('');
                }}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
              >
                {editingAreaId ? 'Hủy chỉnh sửa' : 'Làm mới'}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md"
              >
                {saving
                  ? 'Đang lưu...'
                  : editingAreaId
                  ? 'Cập nhật khu vực'
                  : 'Lưu khu vực vào danh mục'}
              </button>
            </div>
          </form>
        )}

        {formOpen && activeSubTab === 'equipment' && (
          <form
            onSubmit={handleSaveEquipment}
            noValidate
            className="p-5 bg-slate-50 border-b border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingEqId ? 'Chỉnh sửa thiết bị đo / hiệu chuẩn' : 'Thêm thiết bị đo & hiệu chuẩn mới'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setFormError('');
                }}
                aria-label="Đóng biểu mẫu thiết bị"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="cat-eq-code" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Mã thiết bị (ví dụ: TH-LAB-05)
                </label>
                <input
                  id="cat-eq-code"
                  type="text"
                  value={eqCode}
                  aria-invalid={Boolean(activeEqCodeConflict)}
                  onChange={(e) => {
                    setEqCode(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="TH-LAB-05"
                  className={`w-full px-3 py-2 text-sm font-mono bg-white border rounded-md ${
                    activeEqCodeConflict
                      ? 'border-rose-500 text-rose-800 focus:outline-none focus:border-rose-600'
                      : 'border-slate-300'
                  }`}
                />
                {activeEqCodeConflict && (
                  <p
                    role="alert"
                    data-testid="eq-code-duplicate-error"
                    className="mt-1.5 text-[11px] font-medium text-rose-700 flex items-start gap-1"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      Mã thiết bị &ldquo;{eqCode.trim().toUpperCase()}&rdquo; đã bị trùng lắp với{' '}
                      <strong>{activeEqCodeConflict.name}</strong>. Vui lòng chọn mã khác.
                    </span>
                  </p>
                )}
              </div>
              <div className="md:col-span-2">
                <label htmlFor="cat-eq-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Tên thiết bị / Model
                </label>
                <input
                  id="cat-eq-name"
                  type="text"
                  value={eqName}
                  onChange={(e) => setEqName(e.target.value)}
                  placeholder="Nhiệt ẩm kế điện tử Testo 608-H1"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="cat-eq-lab" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Lĩnh vực
                </label>
                <select
                  id="cat-eq-lab"
                  value={eqLabType}
                  onChange={(e) => setEqLabType(e.target.value as LabType)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  <option value="micro">Vi sinh - SHPT</option>
                  <option value="chem">Hóa học - Phân tích</option>
                </select>
              </div>
              <div>
                <label htmlFor="cat-eq-kind" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Phân loại thiết bị
                </label>
                <select
                  id="cat-eq-kind"
                  value={eqKind}
                  onChange={(e) => setEqKind(e.target.value as EquipmentKind)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  {(Object.keys(EQUIPMENT_KIND_LABELS) as EquipmentKind[]).map((k) => (
                    <option key={k} value={k}>
                      {EQUIPMENT_KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cat-eq-area" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Khu vực lắp đặt
                </label>
                <select
                  id="cat-eq-area"
                  value={eqAreaId}
                  onChange={(e) => setEqAreaId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  {sortedAreas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cat-eq-due" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Ngày hết hạn hiệu chuẩn
                </label>
                <input
                  id="cat-eq-due"
                  type="date"
                  value={eqDueDate}
                  onChange={(e) => setEqDueDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cat-eq-cert" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Số giấy chứng nhận hiệu chuẩn / Đơn vị
                </label>
                <input
                  id="cat-eq-cert"
                  type="text"
                  value={eqCert}
                  onChange={(e) => setEqCert(e.target.value)}
                  placeholder="HC-2026-0812 (QUATEST 3)"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="cat-eq-notes" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Ghi chú sai số / Vị trí đặt
                </label>
                <input
                  id="cat-eq-notes"
                  type="text"
                  value={eqNotes}
                  onChange={(e) => setEqNotes(e.target.value)}
                  placeholder="Sai số ±0,5 °C, đặt cách sàn 1,5 m"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>

            {formError && (
              <div role="alert" className="text-xs font-medium text-rose-700">
                {formError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setFormError('');
                }}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md"
              >
                {saving ? 'Đang lưu...' : editingEqId ? 'Cập nhật thiết bị' : 'Lưu thiết bị vào danh mục'}
              </button>
            </div>
          </form>
        )}

        {formOpen && activeSubTab === 'personnel' && (
          <form
            onSubmit={handleSavePersonnel}
            noValidate
            className="p-5 bg-slate-50 border-b border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingPerId ? 'Chỉnh sửa hồ sơ nhân sự' : 'Thêm cán bộ phòng thử nghiệm mới'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setFormError('');
                }}
                aria-label="Đóng biểu mẫu nhân sự"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label htmlFor="cat-per-code" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Mã nhân sự
                </label>
                <select
                  id="cat-per-code"
                  value={perCode}
                  aria-invalid={Boolean(activePerCodeConflict)}
                  onChange={(e) => {
                    setPerCode(e.target.value);
                    if (formError) setFormError('');
                  }}
                  className={`w-full px-3 py-2 text-sm font-mono bg-white border rounded-md ${
                    activePerCodeConflict
                      ? 'border-rose-500 text-rose-800 focus:outline-none focus:border-rose-600'
                      : 'border-slate-300'
                  }`}
                >
                  <option value="-">— Chưa gán —</option>
                  {perCode &&
                    perCode !== '-' &&
                    !PRESET_PERSONNEL_CODES.includes(perCode) && (
                      <option value={perCode}>
                        {assignedPersonnelByCode.has(perCode.trim().toUpperCase())
                          ? `${perCode} (Đã dùng: ${assignedPersonnelByCode.get(perCode.trim().toUpperCase())?.fullName})`
                          : perCode}
                      </option>
                    )}
                  {PRESET_PERSONNEL_CODES.map((code) => {
                    const owner = assignedPersonnelByCode.get(code.toUpperCase());
                    return (
                      <option key={code} value={code}>
                        {owner ? `${code} (Đã dùng: ${owner.fullName})` : code}
                      </option>
                    );
                  })}
                </select>
                {activePerCodeConflict && (
                  <p
                    role="alert"
                    data-testid="per-code-duplicate-error"
                    className="mt-1.5 text-[11px] font-medium text-rose-700 flex items-start gap-1"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      Mã nhân sự &ldquo;{perCode.trim().toUpperCase()}&rdquo; đã bị trùng lắp với{' '}
                      <strong>{activePerCodeConflict.fullName}</strong>.
                    </span>
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="cat-per-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Họ và tên (kèm chức danh)
                </label>
                <input
                  id="cat-per-name"
                  type="text"
                  value={perName}
                  onChange={(e) => setPerName(e.target.value)}
                  placeholder="KTV. Vũ Thành Nam"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="cat-per-role" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Vai trò
                </label>
                <select
                  id="cat-per-role"
                  value={perRole}
                  onChange={(e) => setPerRole(e.target.value as PersonnelRole)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  {ACTIVE_PERSONNEL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {PERSONNEL_ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span
                    id="cat-per-scope-label"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Phạm vi
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPerScopes(
                        perScopes.length === ACTIVE_PERSONNEL_SCOPES.length
                          ? ['VSCĐ']
                          : [...ACTIVE_PERSONNEL_SCOPES]
                      )
                    }
                    className="text-[11px] font-medium text-teal-700 hover:text-teal-900"
                  >
                    {perScopes.length === ACTIVE_PERSONNEL_SCOPES.length ? 'Chỉ 1 Labo' : 'Chọn tất cả'}
                  </button>
                </div>
                <div
                  id="cat-per-scope"
                  role="group"
                  aria-labelledby="cat-per-scope-label"
                  className="grid grid-cols-2 sm:grid-cols-4 gap-1.5"
                >
                  {ACTIVE_PERSONNEL_SCOPES.map((code) => {
                    const checked = perScopes.includes(code);
                    return (
                      <label
                        key={code}
                        className={`inline-flex items-center justify-center gap-1.5 px-2 py-2 text-xs font-mono font-medium rounded-md border cursor-pointer transition-colors select-none ${
                          checked
                            ? 'bg-teal-50 border-teal-600 text-teal-800'
                            : 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePerScope(code)}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700 accent-teal-700"
                        />
                        <span>{code}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
              <div className="md:col-span-2">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span
                    id="cat-per-qual-label"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Trách nhiệm
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPerResponsibilities(
                        perResponsibilities.length === PERSONNEL_RESPONSIBILITY_OPTIONS.length
                          ? ['Kiểm soát FEC']
                          : [...PERSONNEL_RESPONSIBILITY_OPTIONS]
                      )
                    }
                    className="text-[11px] font-medium text-teal-700 hover:text-teal-900"
                  >
                    {perResponsibilities.length === PERSONNEL_RESPONSIBILITY_OPTIONS.length
                      ? 'Chỉ 1 mục'
                      : 'Chọn tất cả'}
                  </button>
                </div>
                <div
                  id="cat-per-qual"
                  role="group"
                  aria-labelledby="cat-per-qual-label"
                  className="flex flex-wrap gap-2"
                >
                  {PERSONNEL_RESPONSIBILITY_OPTIONS.map((resp) => {
                    const checked = perResponsibilities.includes(resp);
                    return (
                      <label
                        key={resp}
                        className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-md border cursor-pointer transition-colors select-none ${
                          checked
                            ? 'bg-teal-50 border-teal-600 text-teal-800'
                            : 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePerResponsibility(resp)}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700 accent-teal-700"
                        />
                        <span>{resp}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="pt-4">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={perActive}
                    onChange={(e) => setPerActive(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-teal-700"
                  />
                  Đang công tác &amp; được ủy quyền đo kiểm
                </label>
              </div>
            </div>

            {formError && (
              <div role="alert" className="text-xs font-medium text-rose-700">
                {formError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setFormError('');
                }}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md"
              >
                {saving ? 'Đang lưu...' : editingPerId ? 'Cập nhật nhân sự' : 'Lưu nhân sự vào danh mục'}
              </button>
            </div>
          </form>
        )}

        {formOpen && activeSubTab === 'areas' && activeFormType === 'standards' && (
          <form
            onSubmit={handleSaveStandard}
            noValidate
            className="p-5 bg-slate-50 border-b border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingStdId ? 'Điều chỉnh & Cập nhật Ngưỡng chuẩn' : 'Thêm Ngưỡng chuẩn & Biểu mẫu mới'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setActiveFormType('areas');
                  resetForms();
                  setFormError('');
                }}
                aria-label="Đóng biểu mẫu ngưỡng chuẩn"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="cat-std-code" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Mã biểu mẫu
                </label>
                <input
                  id="cat-std-code"
                  type="text"
                  value={stdFormCode}
                  onChange={(e) => setStdFormCode(e.target.value)}
                  placeholder="BM-VS-001/0"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="cat-std-sop" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Tài liệu / SOP tham chiếu
                </label>
                <input
                  id="cat-std-sop"
                  type="text"
                  value={stdSopRef}
                  onChange={(e) => setStdSopRef(e.target.value)}
                  placeholder="HDVS 001 - LBH: 08 (§4.1)"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="cat-std-lab" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Lab
                </label>
                <select
                  id="cat-std-lab"
                  value={stdZoneScope}
                  onChange={(e) => handleStdLabScopeChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  {PRESET_STANDARD_LAB_SCOPES.map((scope) => (
                    <option key={scope} value={scope}>
                      {scope}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span id="cat-std-category-label" className="block text-xs font-medium text-slate-700">
                    Hạng mục kiểm soát{' '}
                    <span className="font-normal text-slate-500">
                      (chọn nhiều mục · đã chọn {stdCategories.length}/{ALL_CATEGORIES.length})
                    </span>
                  </span>
                  <div className="inline-flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setStdCategories([...ALL_CATEGORIES]);
                        if (ALL_CATEGORIES.length > 0) {
                          setStdAcceptanceGroup(getDefaultAcceptanceGroupForCategory(ALL_CATEGORIES[0]));
                        }
                      }}
                      className="font-medium text-teal-700 hover:text-teal-900"
                    >
                      Chọn tất cả
                    </button>
                    {stdCategories.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setStdCategories([])}
                        className="text-slate-500 hover:text-slate-800"
                      >
                        Bỏ chọn
                      </button>
                    )}
                  </div>
                </div>
                <div
                  id="cat-std-category"
                  role="group"
                  aria-labelledby="cat-std-category-label"
                  data-testid="std-categories-multiselect"
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5 p-2.5 bg-white border border-slate-300 rounded-md"
                >
                  {ALL_CATEGORIES.map((cat) => {
                    const checked = stdCategories.includes(cat);
                    return (
                      <label
                        key={cat}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded border text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'bg-teal-50 border-teal-400 text-teal-900 font-medium'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleStdCategory(cat)}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700 shrink-0"
                        />
                        <span className="truncate">{AREA_CATEGORY_CHECKBOX_LABELS[cat]}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span id="cat-std-param-label" className="block text-xs font-medium text-slate-700">
                    Chỉ tiêu kiểm soát{' '}
                    <span className="font-normal text-slate-500">
                      (chọn nhiều mục · đã chọn {stdSelectedParams.length})
                    </span>
                  </span>
                  <div className="inline-flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setStdSelectedParams([...PRESET_STANDARD_PARAMETERS])}
                      className="font-medium text-teal-700 hover:text-teal-900"
                    >
                      Chọn tất cả
                    </button>
                    {stdSelectedParams.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setStdSelectedParams([])}
                        className="text-slate-500 hover:text-slate-800"
                      >
                        Bỏ chọn
                      </button>
                    )}
                  </div>
                </div>
                <div
                  id="cat-std-param"
                  role="group"
                  aria-labelledby="cat-std-param-label"
                  data-testid="std-params-multiselect"
                  className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-2.5 bg-white border border-slate-300 rounded-md"
                >
                  {PRESET_STANDARD_PARAMETERS.map((param) => {
                    const checked = stdSelectedParams.includes(param);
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
                          onChange={() => toggleStdParam(param)}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700 shrink-0"
                        />
                        <span className="truncate">{param}</span>
                      </label>
                    );
                  })}
                </div>
                {stdCustomParam && (
                  <div className="flex items-center gap-2">
                    <input
                      id="cat-std-param-custom"
                      type="text"
                      value={stdCustomParam}
                      onChange={(e) => setStdCustomParam(e.target.value)}
                      aria-label="Tên chỉ tiêu bổ sung"
                      className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                    />
                    <button
                      type="button"
                      onClick={() => setStdCustomParam('')}
                      className="text-[11px] text-slate-500 hover:text-rose-700 whitespace-nowrap"
                    >
                      Xóa nhãn cũ
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="cat-std-scope" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Labo
                  </label>
                  <select
                    id="cat-std-scope"
                    value={stdLabo}
                    onChange={(e) => handleStdLaboChange(e.target.value as LaboCode)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md"
                  >
                    {PRESET_STANDARD_LABOS.map((labo) => (
                      <option key={labo} value={labo}>
                        {labo}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span id="cat-std-areas-label" className="block text-xs font-medium text-slate-700">
                      Khu vực/Thiết bị{' '}
                      <span className="font-normal text-slate-500">
                        (Labo {stdLabo} · đã chọn {stdAreaIds.length}/{filteredStdAreas.length})
                      </span>
                    </span>
                    <div className="inline-flex items-center gap-2 text-[11px]">
                      {filteredStdAreas.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setStdAreaIds(filteredStdAreas.map((a) => a.id))}
                          className="font-medium text-teal-700 hover:text-teal-900"
                        >
                          Chọn tất cả
                        </button>
                      )}
                      {stdAreaIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setStdAreaIds([])}
                          className="text-slate-500 hover:text-slate-800"
                        >
                          Bỏ chọn
                        </button>
                      )}
                    </div>
                  </div>
                  <div
                    role="group"
                    aria-labelledby="cat-std-areas-label"
                    data-testid="std-areas-multiselect"
                    className="max-h-40 overflow-y-auto p-2 bg-white border border-slate-300 rounded-md space-y-1"
                  >
                    {filteredStdAreas.length === 0 ? (
                      <p className="text-xs text-slate-500 px-1 py-2">
                        Chưa có Khu vực/Thiết bị nào thuộc Labo {stdLabo}.
                      </p>
                    ) : (
                      filteredStdAreas.map((area) => {
                        const checked = stdAreaIds.includes(area.id);
                        return (
                          <label
                            key={area.id}
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded border text-xs cursor-pointer transition-colors ${
                              checked
                                ? 'bg-teal-50 border-teal-400 text-teal-900 font-medium'
                                : 'bg-white border-transparent hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleStdArea(area.id)}
                              className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700 shrink-0"
                            />
                            <span className="font-mono text-[11px] font-semibold text-teal-800 shrink-0">
                              {area.code}
                            </span>
                            <span className="truncate">{area.name}</span>
                            <span className="ml-auto font-mono text-[10px] text-slate-500 shrink-0">
                              {resolveAreaLaboCode(area)}
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
              <div className="md:col-span-2 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="cat-std-criteria" className="block text-xs font-medium text-slate-700">
                    Ngưỡng chấp nhận{' '}
                    <span className="font-normal text-slate-500">
                      (chọn nhanh theo nhóm chỉ tiêu hoặc nhập trực tiếp)
                    </span>
                  </label>
                  {stdAcceptance.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => setStdAcceptance('')}
                      className="text-[11px] text-slate-500 hover:text-rose-700"
                    >
                      Xóa ngưỡng
                    </button>
                  )}
                </div>

                <div
                  data-testid="std-acceptance-presets"
                  className="bg-white border border-slate-300 rounded-md overflow-hidden"
                >
                  <div
                    role="tablist"
                    aria-label="Nhóm ngưỡng chấp nhận tham chiếu"
                    className="flex flex-wrap border-b border-slate-200 bg-slate-50"
                  >
                    {PRESET_ACCEPTANCE_CRITERIA_GROUPS.map((group) => {
                      const isActive = stdAcceptanceGroup === group.id;
                      const selectedInGroup = group.options.filter((opt) =>
                        hasAcceptanceCriterion(stdAcceptance, opt.value)
                      ).length;
                      return (
                        <button
                          key={group.id}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          onClick={() => setStdAcceptanceGroup(group.id)}
                          className={`px-2.5 py-1.5 text-[11px] font-medium border-b-2 transition-colors whitespace-nowrap ${
                            isActive
                              ? 'border-teal-700 bg-white text-teal-800'
                              : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                          }`}
                        >
                          {group.label}
                          {selectedInGroup > 0 && (
                            <span className="ml-1 font-mono text-[10px] text-teal-700">
                              ({selectedInGroup})
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div
                    role="tabpanel"
                    data-testid={`std-acceptance-panel-${stdAcceptanceGroup}`}
                    className="p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto"
                  >
                    {(
                      PRESET_ACCEPTANCE_CRITERIA_GROUPS.find((g) => g.id === stdAcceptanceGroup)
                        ?.options || []
                    ).map((opt) => {
                      const checked = hasAcceptanceCriterion(stdAcceptance, opt.value);
                      return (
                        <label
                          key={opt.id}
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
                              setStdAcceptance((prev) => toggleAcceptanceCriterion(prev, opt.value))
                            }
                            className="w-3.5 h-3.5 mt-0.5 rounded border-slate-300 text-teal-700 shrink-0"
                          />
                          <span className="leading-snug">{opt.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <input
                  id="cat-std-criteria"
                  type="text"
                  value={stdAcceptance}
                  onChange={(e) => setStdAcceptance(e.target.value)}
                  placeholder="18,0–27,0 °C · Độ ẩm ≤ 70,0 %RH"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="cat-std-freq" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Tần suất giám sát
                </label>
                <input
                  id="cat-std-freq"
                  type="text"
                  value={stdFrequency}
                  onChange={(e) => setStdFrequency(e.target.value)}
                  placeholder="Hàng ngày (2 lần/ngày: 08:00 & 14:00)"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="cat-std-action" className="block text-xs font-medium text-slate-700">
                  Biện pháp xử lý khi vượt ngưỡng{' '}
                  <span className="font-normal text-slate-500">
                    (gợi ý liên kết từ Quy trình theo Hạng mục kiểm soát)
                  </span>
                </label>
                <div className="inline-flex items-center gap-2 text-[11px]">
                  {sopActionSuggestions.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setStdAction((prev) =>
                          applyAllExceedanceSuggestions(prev, sopActionSuggestions)
                        )
                      }
                      className="font-medium text-teal-700 hover:text-teal-900"
                    >
                      Chọn tất cả gợi ý
                    </button>
                  )}
                  {stdAction.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => setStdAction('')}
                      className="text-slate-500 hover:text-rose-700"
                    >
                      Xóa nội dung
                    </button>
                  )}
                </div>
              </div>

              <div
                data-testid="std-sop-action-suggestions"
                className="bg-white border border-slate-300 rounded-md overflow-hidden"
              >
                <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                  <span>
                    Quy trình liên kết:{' '}
                    <span className="font-medium text-teal-800">
                      {(stdCategories.length > 0 ? stdCategories : (['temp_rh'] as MonitoringCategory[]))
                        .map((c) => AREA_CATEGORY_CHECKBOX_LABELS[c])
                        .join(' · ')}
                    </span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {sopActionSuggestions.length} gợi ý khắc phục
                  </span>
                </div>
                <div className="p-2 space-y-1.5 max-h-44 overflow-y-auto">
                  {sopActionSuggestions.map((suggestion) => {
                    const checked = hasExceedanceSuggestion(stdAction, suggestion.value);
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
                            setStdAction((prev) =>
                              toggleExceedanceSuggestion(prev, suggestion.value)
                            )
                          }
                          className="w-3.5 h-3.5 mt-0.5 rounded border-slate-300 text-teal-700 shrink-0"
                        />
                        <span className="leading-snug flex-1">
                          {stdCategories.length > 1 && (
                            <span className="font-mono text-[10px] text-teal-700 mr-1.5">
                              [{suggestion.categoryLabel}]
                            </span>
                          )}
                          {suggestion.label}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <textarea
                id="cat-std-action"
                rows={3}
                value={stdAction}
                onChange={(e) => setStdAction(e.target.value)}
                placeholder="Chọn gợi ý từ Quy trình ở trên hoặc nhập biện pháp khắc phục cụ thể..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
              />
            </div>

            {formError && (
              <div role="alert" className="text-xs font-medium text-rose-700">
                {formError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setActiveFormType('areas');
                  resetForms();
                  setFormError('');
                }}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md"
              >
                {saving
                  ? 'Đang lưu...'
                  : editingStdId
                  ? 'Cập nhật ngưỡng chuẩn'
                  : 'Lưu ngưỡng chuẩn vào danh mục'}
              </button>
            </div>
          </form>
        )}

        {/* TAB 1: THIẾT LẬP DỮ LIỆU (Khu vực/Thiết bị + Ngưỡng tham chiếu) */}
        {activeSubTab === 'areas' && (
          <div>
            {duplicateAreaCodes.size > 0 && (
              <div
                role="alert"
                data-testid="area-duplicate-banner"
                className="px-4 py-3 bg-rose-50 border-b border-rose-200 text-xs text-rose-800 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">
                    Phát hiện {duplicateAreaCodes.size} mã Khu vực/Thiết bị bị trùng lắp:
                  </span>{' '}
                  {Array.from(duplicateAreaCodes.entries())
                    .map(([code, items]) => `${code} (${items.map((a) => a.name).join(', ')})`)
                    .join(' · ')}
                  . Vui lòng chỉnh sửa để mỗi Khu vực/Thiết bị có một mã duy nhất.
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse" data-testid="catalog-areas-table">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4 whitespace-nowrap">Mã</th>
                    <th className="py-3 px-4">Khu vực</th>
                    <th className="py-3 px-4 whitespace-nowrap">Labo</th>
                    <th className="py-3 px-4 whitespace-nowrap">Hạng mục kiểm soát</th>
                    <th className="py-3 px-4">Ngưỡng cho phép</th>
                    <th className="py-3 px-4">Phụ trách kiểm soát</th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredAreas.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                        Không tìm thấy khu vực nào phù hợp với bộ lọc.
                      </td>
                    </tr>
                  ) : (
                    filteredAreas.map((area) => {
                      const isDuplicateCode = duplicateAreaCodeKeys.has(
                        normalizeAreaCodeKey(area.code)
                      );
                      const showOnlyScoped = Boolean(scopedCategory && areaScopeFilter === 'category');
                      const showTempRhRow = !showOnlyScoped || scopedCategory === 'temp_rh';
                      const showSurfaceRow = !showOnlyScoped || scopedCategory === 'surface_micro';
                      const showAirRow = !showOnlyScoped || scopedCategory === 'air_micro';
                      const showUvRow = !showOnlyScoped || scopedCategory === 'uv_efficacy';
                      const hasTempRh = showTempRhRow && area.categories.includes('temp_rh');
                      const showTemp = hasTempRh && area.monitorTemperature !== false;
                      const showRh = hasTempRh && area.monitorHumidity !== false;
                      const tempRhLimits =
                        area.customTempRh ||
                        getDefaultTempRhLimits(
                          area.tempRhZone || (area.labType === 'chem' ? 'chem_testing' : 'micro_testing')
                        );
                      const controlItems: Array<{
                        label: string;
                        formCode?: string;
                        frequency?: string;
                      }> = [];
                      const thresholdLines: string[] = [];
                      if (showTemp || showRh) {
                        controlItems.push({
                          label:
                            showTemp && showRh
                              ? 'Nhiệt độ & Độ ẩm'
                              : showTemp
                              ? 'Nhiệt độ'
                              : 'Độ ẩm',
                          formCode: 'BMCL 05/23',
                          frequency: area.assignments?.tempRhFrequency,
                        });
                      }
                      if (showTemp) {
                        thresholdLines.push(
                          `Nhiệt độ: ${formatTemperatureLimitShort(tempRhLimits.minTempC, tempRhLimits.maxTempC)}`
                        );
                      }
                      if (showRh) {
                        thresholdLines.push(
                          `Độ ẩm: ${formatHumidityLimitShort(tempRhLimits.minRhPct, tempRhLimits.maxRhPct, tempRhLimits.maxRhStrict)}`
                        );
                      }
                      if (showTemp || showRh) {
                        const eqLabel =
                          area.assignments?.tempRhEquipmentCode ||
                          area.assignments?.tempRhEquipmentName;
                        if (eqLabel) {
                          thresholdLines.push(`Thiết bị đo: ${eqLabel}`);
                        }
                        if (area.assignments?.tempRhExceedanceAction) {
                          thresholdLines.push(
                            `Xử lý vượt ngưỡng: ${area.assignments.tempRhExceedanceAction}`
                          );
                        }
                      }
                      if (showSurfaceRow && area.categories.includes('surface_micro')) {
                        controlItems.push({
                          label: 'Vi sinh bề mặt',
                          formCode: 'BHVS 001/1',
                          frequency: area.assignments?.surfaceFrequency,
                        });
                        const sLim = area.customSurface || getDefaultSurfaceLimits(area.surfaceZone || 'processing');
                        thresholdLines.push(
                          `Bề mặt: ${formatSurfaceThresholdSummary(
                            sLim,
                            area.assignments?.surfaceParameters,
                            area.assignments?.surfaceParameterThresholds,
                            area.assignments?.surfaceCustomParameter
                          )}`
                        );
                        const mediaSummary = formatSurfaceCultureMediaSummary(
                          area.assignments?.surfaceParameters,
                          area.assignments?.surfaceCultureMedia,
                          area.assignments?.surfaceCustomParameter
                        );
                        if (mediaSummary) {
                          thresholdLines.push(`Chỉ tiêu & MT: ${mediaSummary}`);
                        }
                        if (
                          Array.isArray(area.assignments?.surfaceLocations) &&
                          area.assignments.surfaceLocations.length > 0
                        ) {
                          const sharedSurfLocMethod =
                            area.assignments?.surfaceLocationSamplingMethod || '';
                          const surfPtsPerLoc = normalizePointsPerLocation(
                            area.assignments?.surfacePointsPerLocation
                          );
                          const surfLocText = area.assignments.surfaceLocations.join(', ');
                          const surfSuffixParts = [
                            sharedSurfLocMethod ? `KT: ${sharedSurfLocMethod}` : '',
                            surfPtsPerLoc !== undefined ? `${surfPtsPerLoc} điểm/vị trí` : '',
                          ].filter(Boolean);
                          thresholdLines.push(
                            surfSuffixParts.length > 0
                              ? `Vị trí thực hiện: ${surfLocText} · ${surfSuffixParts.join(' · ')}`
                              : `Vị trí thực hiện: ${surfLocText}`
                          );
                        }
                        if (
                          Array.isArray(area.assignments?.surfaceBscCodes) &&
                          area.assignments.surfaceBscCodes.length > 0
                        ) {
                          const surfBscMethods = area.assignments?.surfaceBscSamplingMethods || {};
                          const formattedBscs = area.assignments.surfaceBscCodes.map((code) => {
                            const m = surfBscMethods[code];
                            return m ? `${code} (${m})` : code;
                          });
                          thresholdLines.push(`Tủ ATSH (BM): ${formattedBscs.join(', ')}`);
                        }
                        const surfEqLabel = formatEquipmentDisplayLabel(
                          area.assignments?.surfaceEquipmentCode,
                          area.assignments?.surfaceEquipmentName
                        );
                        if (surfEqLabel) {
                          thresholdLines.push(`Thiết bị đo (BM): ${surfEqLabel}`);
                        }
                        if (area.assignments?.surfaceAcceptanceCriteria) {
                          thresholdLines.push(
                            `Mức chấp nhận BM: ${area.assignments.surfaceAcceptanceCriteria}`
                          );
                        }
                        if (area.assignments?.surfaceExceedanceAction) {
                          thresholdLines.push(
                            `Xử lý vượt ngưỡng BM: ${area.assignments.surfaceExceedanceAction}`
                          );
                        }
                      }
                      if (showAirRow && area.categories.includes('air_micro')) {
                        controlItems.push({
                          label: 'Vi sinh không khí',
                          formCode: 'BHVS 001/2',
                          frequency: area.assignments?.airFrequency,
                        });
                        const aLim = area.customAir || getDefaultAirLimits(area.airZone || 'processing');
                        thresholdLines.push(
                          `Không khí: ${formatAirThresholdSummary(
                            aLim,
                            area.assignments?.airParameters,
                            area.assignments?.airParameterThresholds,
                            area.assignments?.airCustomParameter
                          )}`
                        );
                        const airMediaSummary = formatSurfaceCultureMediaSummary(
                          area.assignments?.airParameters,
                          area.assignments?.airCultureMedia,
                          area.assignments?.airCustomParameter
                        );
                        if (airMediaSummary) {
                          thresholdLines.push(`Chỉ tiêu & MT KK: ${airMediaSummary}`);
                        }
                        if (
                          Array.isArray(area.assignments?.airLocations) &&
                          area.assignments.airLocations.length > 0
                        ) {
                          const sharedAirLocMethod =
                            area.assignments?.airLocationSamplingMethod || '';
                          const airPtsPerLoc = normalizePointsPerLocation(
                            area.assignments?.airPointsPerLocation
                          );
                          const airLocText = area.assignments.airLocations.join(', ');
                          const airSuffixParts = [
                            sharedAirLocMethod ? `KT: ${sharedAirLocMethod}` : '',
                            airPtsPerLoc !== undefined ? `${airPtsPerLoc} điểm/vị trí` : '',
                          ].filter(Boolean);
                          thresholdLines.push(
                            airSuffixParts.length > 0
                              ? `Vị trí thực hiện KK: ${airLocText} · ${airSuffixParts.join(' · ')}`
                              : `Vị trí thực hiện KK: ${airLocText}`
                          );
                        }
                        if (
                          Array.isArray(area.assignments?.airBscCodes) &&
                          area.assignments.airBscCodes.length > 0
                        ) {
                          const airBscMethods = area.assignments?.airBscSamplingMethods || {};
                          const formattedBscs = area.assignments.airBscCodes.map((code) => {
                            const m = airBscMethods[code];
                            return m ? `${code} (${m})` : code;
                          });
                          thresholdLines.push(`Tủ ATSH (KK): ${formattedBscs.join(', ')}`);
                        }
                        const airEqLabel = formatEquipmentDisplayLabel(
                          area.assignments?.airEquipmentCode,
                          area.assignments?.airEquipmentName
                        );
                        if (airEqLabel) {
                          thresholdLines.push(`Thiết bị đo (KK): ${airEqLabel}`);
                        }
                        if (area.assignments?.airAcceptanceCriteria) {
                          thresholdLines.push(
                            `Mức chấp nhận KK: ${area.assignments.airAcceptanceCriteria}`
                          );
                        }
                        if (area.assignments?.airExceedanceAction) {
                          thresholdLines.push(
                            `Xử lý vượt ngưỡng KK: ${area.assignments.airExceedanceAction}`
                          );
                        }
                      }
                      if (showUvRow && area.categories.includes('uv_efficacy')) {
                        controlItems.push({
                          label: 'Hiệu năng đèn UV',
                          formCode: 'BHVS 001/3',
                          frequency: area.assignments?.uvFrequency,
                        });
                        const uLim = area.customUv || getDefaultUvLimits(area.uvZone || 'uv_standard');
                        thresholdLines.push(`Đèn UV: ${formatUvLimitsShort(uLim)}`);
                        if (area.assignments?.uvAcceptanceCriteria) {
                          thresholdLines.push(
                            `Mức chấp nhận UV: ${area.assignments.uvAcceptanceCriteria}`
                          );
                        }
                        if (
                          Array.isArray(area.assignments?.uvLocations) &&
                          area.assignments.uvLocations.length > 0
                        ) {
                          thresholdLines.push(
                            `Vị trí thực hiện UV: ${area.assignments.uvLocations.join(', ')}`
                          );
                        }
                        if (
                          Array.isArray(area.assignments?.uvBscCodes) &&
                          area.assignments.uvBscCodes.length > 0
                        ) {
                          thresholdLines.push(
                            `Tủ ATSH (UV): ${area.assignments.uvBscCodes.join(', ')}`
                          );
                        }
                        const uvStrainSummary = formatUvStrainSummary(
                          area.assignments?.uvStrainAtccCode,
                          area.assignments?.uvStrainLabCode
                        );
                        if (uvStrainSummary) {
                          thresholdLines.push(`Chủng chuẩn (UV): ${uvStrainSummary}`);
                        }
                        if (area.assignments?.uvPcaLotNumber) {
                          thresholdLines.push(
                            `Môi trường PCA (UV): Số lô ${area.assignments.uvPcaLotNumber}`
                          );
                        }
                        const uvEqLabel = formatEquipmentDisplayLabel(
                          area.assignments?.uvEquipmentCode,
                          area.assignments?.uvEquipmentName
                        );
                        if (uvEqLabel) {
                          thresholdLines.push(`Thiết bị đo (UV): ${uvEqLabel}`);
                        }
                      }
                      const effectivePerformer = collectUniqueAssignmentNames(
                        showOnlyScoped
                          ? [
                              area.assignments?.performerName,
                              scopedCategory === 'temp_rh'
                                ? area.assignments?.tempRhPerformerName
                                : scopedCategory === 'surface_micro'
                                ? area.assignments?.surfacePerformerName
                                : scopedCategory === 'air_micro'
                                ? area.assignments?.airPerformerName
                                : area.assignments?.uvPerformerName,
                            ]
                          : [
                              area.assignments?.performerName,
                              area.assignments?.tempRhPerformerName,
                              area.assignments?.surfacePerformerName,
                              area.assignments?.airPerformerName,
                              area.assignments?.uvPerformerName,
                            ]
                      ).join(', ');
                      const effectiveSupervisor = area.assignments?.supervisorName;
                      const effectiveApprover = collectUniqueAssignmentNames(
                        showOnlyScoped
                          ? [
                              area.assignments?.approverName,
                              scopedCategory === 'temp_rh'
                                ? area.assignments?.tempRhApproverName
                                : scopedCategory === 'surface_micro'
                                ? area.assignments?.surfaceApproverName
                                : scopedCategory === 'air_micro'
                                ? area.assignments?.airApproverName
                                : area.assignments?.uvApproverName,
                            ]
                          : [
                              area.assignments?.approverName,
                              area.assignments?.tempRhApproverName,
                              area.assignments?.surfaceApproverName,
                              area.assignments?.airApproverName,
                              area.assignments?.uvApproverName,
                            ]
                      ).join(', ');
                      const hasAssignments = Boolean(
                        effectivePerformer || effectiveSupervisor || effectiveApprover
                      );
                      const isSelectedForMonitoring = Boolean(selectedAreaId && area.id === selectedAreaId);
                      return (
                        <tr
                          key={area.id}
                          className={
                            isDuplicateCode
                              ? 'bg-rose-50/70 hover:bg-rose-50 transition-colors align-top'
                              : isSelectedForMonitoring
                              ? 'bg-teal-50/40 hover:bg-teal-50/60 transition-colors align-top'
                              : 'hover:bg-slate-50/70 transition-colors align-top'
                          }
                        >
                          <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              <span className={isDuplicateCode ? 'text-rose-700' : ''}>
                                {area.code}
                              </span>
                              {isDuplicateCode && (
                                <span
                                  data-testid="area-duplicate-tag"
                                  className="font-sans text-[10px] font-semibold text-rose-700"
                                >
                                  · Trùng mã
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900">{area.name}</td>
                          <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                            {area.laboCode || LAB_TYPE_LABELS[area.labType]}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">
                            {controlItems.length > 0 ? (
                              <div className="space-y-1.5">
                                {controlItems.map((item, i) => (
                                  <div key={i} className="leading-snug">
                                    <div className="flex flex-wrap items-baseline gap-x-1.5">
                                      <span className="font-medium text-slate-800 whitespace-nowrap">
                                        {item.label}
                                      </span>
                                      {item.formCode && (
                                        <span className="font-mono text-[10px] text-slate-400 whitespace-nowrap">
                                          {item.formCode}
                                        </span>
                                      )}
                                    </div>
                                    {item.frequency && (
                                      <div className="text-[11px] text-slate-500">
                                        Tần suất: {item.frequency}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <span className="text-slate-600">
                                {formatAreaCategoryLabels(area).join(' · ')}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {thresholdLines.length > 0 ? (
                              <div className="space-y-0.5 font-mono text-[11px] tabular-nums text-slate-700">
                                {thresholdLines.map((line, i) => (
                                  <div key={i}>{line}</div>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {hasAssignments ? (
                              <div className="space-y-0.5 text-[11px] leading-snug">
                                {effectivePerformer && (
                                  <div>
                                    <span className="text-slate-400">Thực hiện:</span>{' '}
                                    <span className="text-slate-800">{effectivePerformer}</span>
                                  </div>
                                )}
                                {effectiveSupervisor && (
                                  <div>
                                    <span className="text-slate-400">Kiểm soát:</span>{' '}
                                    <span className="text-slate-800">{effectiveSupervisor}</span>
                                  </div>
                                )}
                                {effectiveApprover && (
                                  <div>
                                    <span className="text-slate-400">Phê duyệt:</span>{' '}
                                    <span className="text-slate-800">{effectiveApprover}</span>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">Chưa phân công</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              {onSelectAreaForMonitoring && (
                                <button
                                  type="button"
                                  data-testid={`area-select-monitor-${area.code}`}
                                  onClick={() => onSelectAreaForMonitoring(area.id)}
                                  className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                                    isSelectedForMonitoring
                                      ? 'bg-teal-700 border-teal-700 text-white'
                                      : 'bg-white border-slate-200 text-teal-800 hover:border-teal-600 hover:bg-teal-50'
                                  }`}
                                >
                                  {isSelectedForMonitoring ? 'Đang chọn' : 'Chọn đo'}
                                </button>
                              )}
                              {canManageCatalog && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditArea(area)}
                                    aria-label={`Chỉnh sửa khu vực ${area.code}`}
                                    className="p-1 text-slate-400 hover:text-slate-800 transition-colors"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteArea(area.id)}
                                    disabled={areas.length <= 1}
                                    aria-label={`Xóa khu vực ${area.code}`}
                                    className="p-1 text-slate-400 hover:text-rose-700 disabled:opacity-30 transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: EQUIPMENT & CALIBRATION */}
        {activeSubTab === 'equipment' && (
          <div>
            {duplicateEquipmentCodes.size > 0 && (
              <div
                role="alert"
                data-testid="equipment-duplicate-banner"
                className="px-4 py-3 bg-rose-50 border-b border-rose-200 text-xs text-rose-800 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">
                    Phát hiện {duplicateEquipmentCodes.size} mã thiết bị đo bị trùng lắp:
                  </span>{' '}
                  {Array.from(duplicateEquipmentCodes.entries())
                    .map(([code, items]) => `${code} (${items.map((e) => e.name).join(', ')})`)
                    .join(' · ')}
                  . Vui lòng chỉnh sửa để mỗi thiết bị có một mã duy nhất.
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse" data-testid="catalog-equipment-table">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4 whitespace-nowrap">Mã thiết bị</th>
                    <th className="py-3 px-4">Tên thiết bị &amp; Phân loại</th>
                    <th className="py-3 px-4">Khu vực lắp đặt</th>
                    <th className="py-3 px-4 whitespace-nowrap">Số GCN hiệu chuẩn</th>
                    <th className="py-3 px-4 whitespace-nowrap">Hạn hiệu chuẩn</th>
                    <th className="py-3 px-4 whitespace-nowrap">Tình trạng</th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredEquipment.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                        Không có thiết bị đo nào khớp với bộ lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    filteredEquipment.map((item) => {
                      const cal = evaluateCalibrationStatus(item.calibrationDueDate, todayIso);
                      const isDuplicateEqCode = duplicateEquipmentCodes.has(
                        item.code.trim().toUpperCase()
                      );
                      return (
                        <tr
                          key={item.id}
                          className={
                            isDuplicateEqCode
                              ? 'bg-rose-50/70 hover:bg-rose-50 transition-colors'
                              : 'hover:bg-slate-50/70 transition-colors'
                          }
                        >
                          <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              <span className={isDuplicateEqCode ? 'text-rose-700' : ''}>
                                {item.code}
                              </span>
                              {isDuplicateEqCode && (
                                <span
                                  data-testid="equipment-duplicate-tag"
                                  className="font-sans text-[10px] font-semibold text-rose-700"
                                >
                                  · Trùng mã
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900">{item.name}</div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {EQUIPMENT_KIND_LABELS[item.equipmentKind]} · {LAB_TYPE_LABELS[item.labType]}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">{item.areaName}</td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                            {item.calibrationCert}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                            {item.calibrationDueDate}
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                            {cal.status === 'valid' && (
                              <span className="text-emerald-700">● Còn hạn</span>
                            )}
                            {cal.status === 'due_soon' && (
                              <span className="text-amber-700">▲ Còn {cal.daysRemaining} ngày</span>
                            )}
                            {cal.status === 'expired' && (
                              <span className="text-rose-700">✖ Quá hạn</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {canManageCatalog ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openEditEquipment(item)}
                                  aria-label={`Chỉnh sửa thiết bị ${item.code}`}
                                  className="p-1 text-slate-400 hover:text-slate-800 transition-colors"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteEquipment(item.id)}
                                  aria-label={`Xóa thiết bị ${item.code}`}
                                  className="p-1 text-slate-400 hover:text-rose-700 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">Chỉ xem</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}



        {/* TAB 4: LAB PERSONNEL */}
        {activeSubTab === 'personnel' && (
          <div>
            {duplicatePersonnelCodes.size > 0 && (
              <div
                role="alert"
                data-testid="personnel-duplicate-banner"
                className="px-4 py-3 bg-rose-50 border-b border-rose-200 text-xs text-rose-800 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">
                    Phát hiện {duplicatePersonnelCodes.size} mã nhân sự bị trùng lắp:
                  </span>{' '}
                  {Array.from(duplicatePersonnelCodes.entries())
                    .map(
                      ([code, members]) =>
                        `${code} (${members.map((m) => m.fullName).join(', ')})`
                    )
                    .join(' · ')}
                  . Vui lòng chỉnh sửa để mỗi cán bộ có một mã nhân sự duy nhất.
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse" data-testid="catalog-personnel-table">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th aria-sort="ascending" className="py-3 px-4 whitespace-nowrap">
                    Mã nhân sự <span className="text-teal-700 ml-0.5" aria-hidden="true">↑</span>
                  </th>
                  <th className="py-3 px-4">Họ và tên</th>
                  <th className="py-3 px-4 whitespace-nowrap">Vai trò</th>
                  <th className="py-3 px-4 whitespace-nowrap">Phạm vi</th>
                  <th className="py-3 px-4">Trách nhiệm</th>
                  <th className="py-3 px-4 whitespace-nowrap">Trạng thái</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredPersonnel.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                      Không tìm thấy nhân sự nào phù hợp.
                    </td>
                  </tr>
                ) : (
                  filteredPersonnel.map((person) => {
                    const normalizedCode = person.code.trim().toUpperCase();
                    const isDuplicateCode =
                      normalizedCode !== '' &&
                      normalizedCode !== '-' &&
                      duplicatePersonnelCodes.has(normalizedCode);
                    return (
                    <tr
                      key={person.id}
                      className={
                        isDuplicateCode
                          ? 'bg-rose-50/70 hover:bg-rose-50 transition-colors'
                          : 'hover:bg-slate-50/70 transition-colors'
                      }
                    >
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {person.code === '-' ? (
                          <span className="text-slate-400 font-normal">—</span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5">
                            <span className={isDuplicateCode ? 'text-rose-700' : ''}>
                              {person.code}
                            </span>
                            {isDuplicateCode && (
                              <span
                                data-testid="personnel-duplicate-tag"
                                className="font-sans text-[10px] font-semibold text-rose-700"
                              >
                                · Trùng mã
                              </span>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {person.fullName}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {PERSONNEL_ROLE_LABELS[person.role] || person.role}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-700 whitespace-nowrap">
                        {formatPersonnelScopeLabel(person)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{person.qualification}</td>
                      <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                        {person.active ? (
                          <span className="text-emerald-700">● Đang công tác</span>
                        ) : (
                          <span className="text-slate-400">— Tạm ngưng</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {canManageCatalog ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditPersonnel(person)}
                              aria-label={`Chỉnh sửa nhân sự ${person.code}`}
                              className="p-1 text-slate-400 hover:text-slate-800 transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeletePersonnel(person.id)}
                              aria-label={`Xóa nhân sự ${person.code}`}
                              className="p-1 text-slate-400 hover:text-rose-700 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Chỉ xem</span>
                        )}
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
