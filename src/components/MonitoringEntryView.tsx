import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  Pencil,
  Printer,
  Save,
  Search,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildMonitoringCatalogOptions,
  collectUniqueAssignmentNames,
  PRESET_UV_STRAIN_ATCC_CODES,
  resolveAirMethodKey,
  resolveAreaLaboCode,
  resolveMonitoringTarget,
  resolveSurfaceMethodKey,
} from '../domain/catalogData';
import {
  CATEGORY_LABELS,
  evaluateAirMicro,
  evaluateSurfaceMicro,
  evaluateTempRh,
  evaluateUvEfficacy,
  LAB_AREAS,
  LAB_TYPE_LABELS,
} from '../domain/isoRules';
import {
  canEditAreaCategoryForPermissions,
  canEditLogForPermissions,
  hasRestrictedAssignmentScope,
  isCategoryAssignedForPermissions,
} from '../domain/governanceData';
import {
  AccessPolicy,
  CapaTicket,
  CatalogStandardItem,
  EffectivePermissions,
  EvaluationResult,
  LabAreaConfig,
  LabEquipmentItem,
  LaboCode,
  LabPersonnelItem,
  LabType,
  MonitoringCategory,
  MonitoringLog,
} from '../domain/types';
import {
  extractMonthKey,
  formatMonthLabelVi,
  getDefaultReportMonth,
  listAvailableReportMonths,
} from '../domain/monthlyReport';
import { MonthlyPrintReportModal } from './MonthlyPrintReportModal';
import { RecordPrintFormModal } from './RecordPrintFormModal';
import { VolumeCheckPanel } from './VolumeCheckPanel';
import { DistilledWaterCheckPanel } from './DistilledWaterCheckPanel';
import { MembraneFilterCheckPanel } from './MembraneFilterCheckPanel';
import { AnaerobicCheckPanel } from './AnaerobicCheckPanel';
import {
  loadVolumeCheckRecords,
  saveVolumeCheckRecords,
  VolumeCheckRecord,
} from '../domain/volumeCheck';
import {
  DistilledWaterConductivityRecord,
  DistilledWaterPeriodicRecord,
  DistilledWaterStore,
  loadDistilledWaterStore,
  saveDistilledWaterStore,
} from '../domain/distilledWaterCheck';
import {
  loadMembraneFilterRecords,
  MembraneFilterRecord,
  saveMembraneFilterRecords,
} from '../domain/membraneFilterCheck';
import {
  AnaerobicCheckRecord,
  loadAnaerobicRecords,
  saveAnaerobicRecords,
} from '../domain/anaerobicCheck';
import {
  aggregateLocationNumericValues,
  aggregateUvBatchEvaluation,
  applySyncedEvaluationOverrides,
  computeTotalSamplePoints,
  evaluateUvPointEntry,
  expandSamplingPointsByLocation,
  extractAreaControlItemSyncConfig,
  stripExpandedPointSuffix,
  resolveActiveAirSamplingMethod,
  resolveActiveSurfaceSamplingMethod,
  resolveGroupSamplingMethod,
  splitSamplingPointsByKind,
  UvPointEntry,
  UvPointEvaluation,
} from '../domain/monitoringSync';
import {
  DEFAULT_AIR_SAMPLING_METHOD_OPTIONS,
  DEFAULT_FREQUENCY_OPTIONS,
  loadManagedFieldOptions,
} from '../domain/managedFieldOptions';
import { loadTempRhEquipmentList } from '../domain/tempRhEquipmentPresets';
import { formatEquipmentDisplayLabel } from '../domain/catalogData';
import { MonitoringMicroIndicatorsTable } from './MonitoringMicroIndicatorsTable';
import { MonitoringUvResultsTable } from './MonitoringUvResultsTable';
import { DataCatalogView } from './DataCatalogView';
import {
  UnifiedAreaConfigPanel,
  useUnifiedAreaConfig,
} from './UnifiedAreaConfigEditor';
import {
  loadMonitoringPreferences,
  rememberMonitoringSelection,
  resolveRememberedAreaId,
} from '../domain/monitoringPreferences';

interface MonitoringEntryViewProps {
  logs: MonitoringLog[];
  capas?: CapaTicket[];
  areas?: LabAreaConfig[];
  equipment?: LabEquipmentItem[];
  personnel?: LabPersonnelItem[];
  standards?: CatalogStandardItem[];
  accessPolicies?: AccessPolicy[];
  allowedCategories?: MonitoringCategory[];
  effectivePermissions?: EffectivePermissions;
  initialCategory?: MonitoringCategory;
  initialAreaId?: string;
  onCategoryChange?: (category: MonitoringCategory) => void;
  defaultAnalystName: string;
  onRecordLog: (
    draft: Omit<MonitoringLog, 'id' | 'ownerId' | 'capaId'>,
    evaluation: EvaluationResult
  ) => Promise<{ log: MonitoringLog; capa: { id: string } | null }>;
  onUpdateLog?: (
    logId: string,
    patch: Partial<Pick<MonitoringLog, 'notes' | 'recordedBy' | 'recordedAt'>>
  ) => Promise<void>;
  onDeleteLog: (logId: string) => Promise<void>;
  onDeleteLogsByCategory?: (
    category: MonitoringCategory
  ) => Promise<{ deletedLogs: number; deletedCapas: number }>;
  canRecordLogs?: boolean;
  canDeleteLogs?: boolean;
  onOpenCapa: (capaId: string) => void;
  onOpenCatalog?: (
    subTab?: 'areas' | 'equipment',
    options?: {
      areaId?: string;
      focusField?: 'surface_sampling_method';
    }
  ) => void;
  onUpsertArea?: (area: LabAreaConfig) => Promise<void>;
  onDeleteArea?: (areaId: string) => Promise<void>;
  onUpsertEquipment?: (item: LabEquipmentItem) => Promise<void>;
  onDeleteEquipment?: (itemId: string) => Promise<void>;
  onUpsertPersonnel?: (person: LabPersonnelItem) => Promise<void>;
  onDeletePersonnel?: (personId: string) => Promise<void>;
  onUpsertStandard?: (standard: CatalogStandardItem) => Promise<void>;
  onDeleteStandard?: (standardId: string) => Promise<void>;
  onResetStandards?: () => Promise<void>;
  canManageCatalog?: boolean;
  catalogFocusTarget?: {
    areaId?: string;
    focusField?: 'surface_sampling_method';
    token: number;
  } | null;
  onConsumeCatalogFocusTarget?: () => void;
  defaultOpenCatalogSection?: boolean;
}

function getLocalDatetimeNow(): string {
  const d = new Date();
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
}

export function MonitoringEntryView({
  logs,
  capas = [],
  areas = LAB_AREAS,
  equipment = [],
  personnel = [],
  standards = [],
  accessPolicies = [],
  allowedCategories,
  effectivePermissions,
  initialCategory = 'temp_rh',
  initialAreaId,
  onCategoryChange,
  defaultAnalystName: _defaultAnalystName,
  onRecordLog,
  onUpdateLog,
  onDeleteLog,
  onDeleteLogsByCategory: _onDeleteLogsByCategory,
  canRecordLogs = true,
  canDeleteLogs = true,
  onOpenCapa,
  onOpenCatalog,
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
  catalogFocusTarget = null,
  onConsumeCatalogFocusTarget,
  defaultOpenCatalogSection = true,
}: MonitoringEntryViewProps) {
  type ProtocolTabId = 'temp_rh' | 'surface_micro' | 'air_micro' | 'uv_efficacy';
  const safeInitialCategory: ProtocolTabId =
    initialCategory === 'chem_comfort' ? 'temp_rh' : initialCategory;
  const [activeTab, setActiveTab] = useState<ProtocolTabId>(safeInitialCategory);
  const [activeSpecialTab, setActiveSpecialTab] = useState<
    'volume_check' | 'distilled_water' | 'membrane_filter' | 'anaerobic_check' | null
  >(null);
  const [volumeCheckRecords, setVolumeCheckRecords] = useState<VolumeCheckRecord[]>(() =>
    loadVolumeCheckRecords()
  );
  const [distilledWaterStore, setDistilledWaterStore] = useState<DistilledWaterStore>(() =>
    loadDistilledWaterStore()
  );
  const [membraneFilterRecords, setMembraneFilterRecords] = useState<MembraneFilterRecord[]>(() =>
    loadMembraneFilterRecords()
  );
  const [anaerobicRecords, setAnaerobicRecords] = useState<AnaerobicCheckRecord[]>(() =>
    loadAnaerobicRecords()
  );
  const category: MonitoringCategory = activeTab;
  const [catalogExpanded, setCatalogExpanded] = useState<boolean>(false);
  const [configPanelOpen, setConfigPanelOpen] = useState<boolean>(true);
  const [inlineCatalogFocus, setInlineCatalogFocus] = useState<{
    areaId?: string;
    focusField?: 'surface_sampling_method';
    token: number;
  } | null>(null);
  const recordingFormRef = useRef<HTMLFormElement | null>(null);
  const configSectionRef = useRef<HTMLDivElement | null>(null);
  const catalogSectionRef = useRef<HTMLDivElement | null>(null);
  const hasEmbeddedCatalog = Boolean(
    onUpsertArea && onDeleteArea && onUpsertEquipment && onDeleteEquipment && onUpsertPersonnel && onDeletePersonnel
  );

  useEffect(() => {
    if (!catalogFocusTarget) return;
    if (catalogFocusTarget.focusField === 'surface_sampling_method') {
      setConfigPanelOpen(true);
      window.setTimeout(() => {
        configSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const targetEl = document.getElementById('cat-surface-location-sampling-method');
        targetEl?.focus({ preventScroll: true });
      }, 60);
    } else {
      setCatalogExpanded(true);
      setInlineCatalogFocus(catalogFocusTarget);
      window.setTimeout(() => {
        catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
    onConsumeCatalogFocusTarget?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalogFocusTarget?.token]);

  const jumpToInlineCatalog = (options?: {
    areaId?: string;
    focusField?: 'surface_sampling_method';
  }) => {
    if (options?.focusField === 'surface_sampling_method') {
      setConfigPanelOpen(true);
      window.setTimeout(() => {
        configSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const targetEl = document.getElementById('cat-surface-location-sampling-method');
        targetEl?.focus({ preventScroll: true });
      }, 60);
      return;
    }
    if (hasEmbeddedCatalog) {
      setCatalogExpanded(true);
      if (options?.areaId) {
        setInlineCatalogFocus({
          areaId: options.areaId,
          token: Date.now(),
        });
      }
      window.setTimeout(() => {
        catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return;
    }
    onOpenCatalog?.('areas', options);
  };
  const [recordedAt, setRecordedAt] = useState<string>(getLocalDatetimeNow);
  const [notes, setNotes] = useState<string>('');
  const [formError, setFormError] = useState<string>('');
  const [submitBanner, setSubmitBanner] = useState<{
    type: 'pass' | 'fail';
    text: string;
    capaId?: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Live catalog options (Areas) from Danh mục dữ liệu
  const catalogGroups = useMemo(
    () => buildMonitoringCatalogOptions(areas, equipment, category),
    [areas, equipment, category]
  );

  // Managed droplist options shared with Danh mục dữ liệu
  const activePersonnelNames = useMemo(
    () => personnel.filter((p) => p.active).map((p) => p.fullName),
    [personnel]
  );
  const managedPerformerOptions = useMemo(
    () =>
      collectUniqueAssignmentNames([
        ...loadManagedFieldOptions('performer', activePersonnelNames),
        ...activePersonnelNames,
      ]),
    [activePersonnelNames]
  );
  const managedApproverOptions = useMemo(
    () =>
      collectUniqueAssignmentNames([
        ...loadManagedFieldOptions('approver', activePersonnelNames),
        ...activePersonnelNames,
      ]),
    [activePersonnelNames]
  );

  const [areaId, setAreaId] = useState<string>(() => {
    const remembered = resolveRememberedAreaId(
      loadMonitoringPreferences(),
      safeInitialCategory,
      areas,
      initialAreaId
    );
    if (remembered) return remembered;
    return catalogGroups.matchingAreas[0]?.id || areas[0]?.id || LAB_AREAS[0].id;
  });

  useEffect(() => {
    const requested = (initialCategory === 'chem_comfort' ? 'temp_rh' : initialCategory) as ProtocolTabId;
    setActiveTab(requested);
    setActiveSpecialTab(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCategory]);

  useEffect(() => {
    saveVolumeCheckRecords(volumeCheckRecords);
  }, [volumeCheckRecords]);

  useEffect(() => {
    saveDistilledWaterStore(distilledWaterStore);
  }, [distilledWaterStore]);

  useEffect(() => {
    saveMembraneFilterRecords(membraneFilterRecords);
  }, [membraneFilterRecords]);

  useEffect(() => {
    saveAnaerobicRecords(anaerobicRecords);
  }, [anaerobicRecords]);

  const handleSaveVolumeChecks = (newRecords: VolumeCheckRecord[]) => {
    setVolumeCheckRecords((prev) => [...newRecords, ...prev]);
  };

  const handleDeleteVolumeCheck = (recordId: string) => {
    setVolumeCheckRecords((prev) => prev.filter((r) => r.id !== recordId));
  };

  const handleSaveDistilledWaterPeriodic = (record: DistilledWaterPeriodicRecord) => {
    setDistilledWaterStore((prev) => ({
      ...prev,
      periodic: [record, ...prev.periodic],
    }));
  };

  const handleDeleteDistilledWaterPeriodic = (recordId: string) => {
    setDistilledWaterStore((prev) => ({
      ...prev,
      periodic: prev.periodic.filter((r) => r.id !== recordId),
    }));
  };

  const handleSaveDistilledWaterConductivity = (record: DistilledWaterConductivityRecord) => {
    setDistilledWaterStore((prev) => ({
      ...prev,
      conductivity: [record, ...prev.conductivity],
    }));
  };

  const handleDeleteDistilledWaterConductivity = (recordId: string) => {
    setDistilledWaterStore((prev) => ({
      ...prev,
      conductivity: prev.conductivity.filter((r) => r.id !== recordId),
    }));
  };

  const handleSaveMembraneFilter = (record: MembraneFilterRecord) => {
    setMembraneFilterRecords((prev) => [record, ...prev]);
  };

  const handleDeleteMembraneFilter = (recordId: string) => {
    setMembraneFilterRecords((prev) => prev.filter((r) => r.id !== recordId));
  };

  const handleSaveAnaerobic = (record: AnaerobicCheckRecord) => {
    setAnaerobicRecords((prev) => [record, ...prev]);
  };

  const handleDeleteAnaerobic = (recordId: string) => {
    setAnaerobicRecords((prev) => prev.filter((r) => r.id !== recordId));
  };

  useEffect(() => {
    if (initialAreaId && areas.some((a) => a.id === initialAreaId)) {
      setAreaId(initialAreaId);
    } else if (
      !areaId.startsWith('eq::') &&
      !catalogGroups.matchingAreas.some((a) => a.id === areaId) &&
      !areas.some((a) => a.id === areaId)
    ) {
      const remembered = resolveRememberedAreaId(
        loadMonitoringPreferences(),
        activeTab,
        areas
      );
      setAreaId(
        remembered || catalogGroups.matchingAreas[0]?.id || areas[0]?.id || LAB_AREAS[0].id
      );
    } else if (areaId.startsWith('eq::')) {
      const remembered = resolveRememberedAreaId(
        loadMonitoringPreferences(),
        activeTab,
        areas
      );
      setAreaId(
        remembered || catalogGroups.matchingAreas[0]?.id || areas[0]?.id || LAB_AREAS[0].id
      );
    }
  }, [category, activeTab, catalogGroups.matchingAreas, initialAreaId, areaId, areas]);

  // Persist the active category + area selection so returning or reloading resumes the last setup
  useEffect(() => {
    if (areaId && !areaId.startsWith('eq::') && areas.some((a) => a.id === areaId)) {
      rememberMonitoringSelection(activeTab, areaId);
    } else {
      rememberMonitoringSelection(activeTab);
    }
  }, [activeTab, areaId, areas]);

  const resolvedTarget = useMemo(
    () => resolveMonitoringTarget(areaId, areas, equipment, category),
    [areaId, areas, equipment, category]
  );

  const baseActiveArea = resolvedTarget.area ?? undefined;

  // Live unified configuration draft (mixed directly into the single recording form!)
  const unifiedConfig = useUnifiedAreaConfig({
    activeArea: baseActiveArea,
    activeTab,
    allAreas: areas,
    equipment,
    personnel,
    onUpsertArea,
    onAreaSaved: (savedArea) => {
      setAreaId(savedArea.id);
      rememberMonitoringSelection(activeTab, savedArea.id);
    },
  });

  const getAreaLaboCode = (a: LabAreaConfig): LaboCode =>
    a.laboCode || (a.labType === 'micro' ? 'VSCĐ' : 'HCCĐ');

  const configuredLaboOptions = useMemo<LaboCode[]>(() => {
    const order: LaboCode[] = ['VSCĐ', 'SHPT', 'HCCĐ', 'PTTP'];
    const set = new Set<LaboCode>(areas.map(getAreaLaboCode));
    if (unifiedConfig.areaLabo) set.add(unifiedConfig.areaLabo);
    return order.filter((code) => set.has(code));
  }, [areas, unifiedConfig.areaLabo]);

  const areaCodeGroupsForLabo = useMemo(() => {
    const selectedLabo = unifiedConfig.areaLabo;
    const matchingInLabo = catalogGroups.matchingAreas.filter(
      (a) => getAreaLaboCode(a) === selectedLabo
    );
    const otherInLabo = catalogGroups.otherAreas.filter(
      (a) => getAreaLaboCode(a) === selectedLabo
    );
    const inOtherLabos = areas.filter((a) => getAreaLaboCode(a) !== selectedLabo);
    return { matchingInLabo, otherInLabo, inOtherLabos };
  }, [areas, catalogGroups.matchingAreas, catalogGroups.otherAreas, unifiedConfig.areaLabo]);

  // Every calculation & indicator table reads immediately from the live draft config
  const activeArea = unifiedConfig.liveAreaConfig || baseActiveArea;
  const isCategoryAssigned = (cat: MonitoringCategory) =>
    !effectivePermissions || isCategoryAssignedForPermissions(cat, effectivePermissions);
  const isAreaInScope = (area: LabAreaConfig | null | undefined, cat: MonitoringCategory) =>
    !effectivePermissions || canEditAreaCategoryForPermissions(area, cat, effectivePermissions);
  const canEditCurrentForm = canRecordLogs && isAreaInScope(activeArea, category);
  const isReadOnlyForm = !canEditCurrentForm;
  const isScopeRestricted = Boolean(
    effectivePermissions && hasRestrictedAssignmentScope(effectivePermissions)
  );
  const assignedAreaCount = useMemo(() => {
    if (!effectivePermissions) return areas.length;
    return areas.filter((a) => {
      const labo = a.laboCode || (a.labType === 'micro' ? 'VSCĐ' : 'HCCĐ');
      const laboOk =
        effectivePermissions.allowedLabos.length === 0 ||
        effectivePermissions.allowedLabos.includes(labo);
      const areaOk =
        effectivePermissions.assignedAreaIds.length === 0 ||
        effectivePermissions.assignedAreaIds.includes(a.id);
      return laboOk && areaOk;
    }).length;
  }, [areas, effectivePermissions]);
  const assignedCategoryCount = useMemo(() => {
    if (allowedCategories) return allowedCategories.length;
    const allCats: MonitoringCategory[] = ['temp_rh', 'surface_micro', 'air_micro', 'uv_efficacy'];
    if (!effectivePermissions) return allCats.length;
    return allCats.filter((cat) => isCategoryAssignedForPermissions(cat, effectivePermissions)).length;
  }, [allowedCategories, effectivePermissions]);
  const recordedBy = unifiedConfig.performerInput;
  const approverName = unifiedConfig.approverInput;
  const setRecordedBy = unifiedConfig.setPerformerInput;
  const setApproverName = unifiedConfig.setApproverInput;

  // Temp & RH state
  const [tempStr, setTempStr] = useState<string>('22.5');
  const [rhStr, setRhStr] = useState<string>('56.0');
  const [shift, setShift] = useState<'morning' | 'afternoon'>('morning');

  const [managedRefreshTick, setManagedRefreshTick] = useState(0);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key.includes('fec_managed_field_')) {
        setManagedRefreshTick((t) => t + 1);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const airSamplingOptions = useMemo(
    () => loadManagedFieldOptions('air_sampling_method', DEFAULT_AIR_SAMPLING_METHOD_OPTIONS),
    [areas, activeTab, managedRefreshTick]
  );

  const frequencyOptions = useMemo(
    () =>
      collectUniqueAssignmentNames([
        ...loadManagedFieldOptions('frequency', DEFAULT_FREQUENCY_OPTIONS),
        ...unifiedConfig.savedSuggestions.frequencies,
      ]),
    [unifiedConfig.savedSuggestions.frequencies, managedRefreshTick]
  );

  const tempRhEquipmentOptions = useMemo(
    () =>
      collectUniqueAssignmentNames([
        ...loadTempRhEquipmentList(),
        ...equipment
          .filter((e) => e.equipmentKind === 'thermo_hygrometer')
          .map((e) => formatEquipmentDisplayLabel(e.code, e.name)),
        ...unifiedConfig.savedSuggestions.equipment,
      ]),
    [equipment, unifiedConfig.savedSuggestions.equipment, managedRefreshTick]
  );

  // Protocol 4.2: Surface Micro state
  const [samplePointsStr, setSamplePointsStr] = useState<string>('3');
  const [surfaceBlankCfuStr, setSurfaceBlankCfuStr] = useState<string>('0');
  const [surfaceTpcStr, setSurfaceTpcStr] = useState<string>('0');
  const [surfaceMoldStr, setSurfaceMoldStr] = useState<string>('0');
  const [surfacePathogen, setSurfacePathogen] = useState<boolean>(false);
  const [surfaceQualResults, setSurfaceQualResults] = useState<Record<string, boolean>>({});
  const [surfaceTpcByLoc, setSurfaceTpcByLoc] = useState<Record<string, string>>({});
  const [surfaceMoldByLoc, setSurfaceMoldByLoc] = useState<Record<string, string>>({});
  const [surfaceQualByLoc, setSurfaceQualByLoc] = useState<Record<string, Record<string, boolean>>>({});
  const [surfaceMediaLots, setSurfaceMediaLots] = useState<Record<string, string>>({});
  const [surfaceReadingTimes, setSurfaceReadingTimes] = useState<Record<string, string>>({});
  const [selectedSurfaceLocations, setSelectedSurfaceLocations] = useState<string[]>([]);
  const [selectedSurfaceBscs, setSelectedSurfaceBscs] = useState<string[]>([]);

  // Protocol 4.3: Air Micro state
  const [airMethod, setAirMethod] = useState<string>(
    () => airSamplingOptions[0] || DEFAULT_AIR_SAMPLING_METHOD_OPTIONS[0] || ''
  );
  const [blankCfuStr, setBlankCfuStr] = useState<string>('0');
  const [airTpcStr, setAirTpcStr] = useState<string>('2');
  const [airMoldStr, setAirMoldStr] = useState<string>('0');
  const [airPathogen, setAirPathogen] = useState<boolean>(false);
  const [airExposureStr, setAirExposureStr] = useState<string>('15');
  const [airQualResults, setAirQualResults] = useState<Record<string, boolean>>({});
  const [airTpcByLoc, setAirTpcByLoc] = useState<Record<string, string>>({});
  const [airMoldByLoc, setAirMoldByLoc] = useState<Record<string, string>>({});
  const [airQualByLoc, setAirQualByLoc] = useState<Record<string, Record<string, boolean>>>({});
  const [airMediaLots, setAirMediaLots] = useState<Record<string, string>>({});
  const [airReadingTimes, setAirReadingTimes] = useState<Record<string, string>>({});
  const [selectedAirLocations, setSelectedAirLocations] = useState<string[]>([]);
  const [selectedAirBscs, setSelectedAirBscs] = useState<string[]>([]);

  // Protocol 5: UV Efficacy state (BHVS 001/3) — strain/lot live directly inside unifiedConfig
  const [uvLampCode, setUvLampCode] = useState<string>('UV-CAY-01');
  const uvStrainAtccCode = unifiedConfig.uvStrainAtccInput;
  const setUvStrainAtccCode = unifiedConfig.setUvStrainAtccInput;
  const uvStrainLabCode = unifiedConfig.uvStrainLabCodeInput;
  const setUvStrainLabCode = unifiedConfig.setUvStrainLabCodeInput;
  const uvPcaLotNumber = unifiedConfig.uvPcaLotInput;
  const setUvPcaLotNumber = unifiedConfig.setUvPcaLotInput;
  const [uvA1Str, setUvA1Str] = useState<string>('220');
  const [uvA2Str, setUvA2Str] = useState<string>('230');
  const [uvB1Str, setUvB1Str] = useState<string>('12');
  const [uvB2Str, setUvB2Str] = useState<string>('14');
  const [uvHoursStr, setUvHoursStr] = useState<string>('1450');
  const [selectedUvLocations, setSelectedUvLocations] = useState<string[]>([]);
  const [selectedUvBscs, setSelectedUvBscs] = useState<string[]>([]);
  const [uvEntriesByItem, setUvEntriesByItem] = useState<Record<string, UvPointEntry>>({});

  const [refAcceptancePresetId, setRefAcceptancePresetId] = useState<string>('');

  const resolvedAirMethodKey = useMemo(() => resolveAirMethodKey(airMethod), [airMethod]);

  // Unified Master Data synchronization object for the active Area + Control Item
  const syncConfig = useMemo(
    () =>
      extractAreaControlItemSyncConfig(activeArea ?? null, activeTab, {
        resolvedEquipmentCode: resolvedTarget.recommendedEquipmentCode,
        airMethod: resolvedAirMethodKey,
        standards,
        equipment,
        thresholdPresets: unifiedConfig.thresholdPresets,
        referenceAcceptancePresetId: refAcceptancePresetId || undefined,
      }),
    [
      activeArea,
      activeTab,
      resolvedTarget.recommendedEquipmentCode,
      resolvedAirMethodKey,
      standards,
      equipment,
      unifiedConfig.thresholdPresets,
      refAcceptancePresetId,
    ]
  );

  // Sync common & section-specific Master Data whenever Area or Control Item changes
  const areaSyncSignature = useMemo(
    () =>
      JSON.stringify({
        areaId: activeArea?.id || '',
        tab: activeTab,
        eq: syncConfig.equipmentLabel,
        freq: syncConfig.frequency,
        perf: syncConfig.performerName,
        appr: syncConfig.approverName,
        locs: syncConfig.locations.map((l) => l.label),
        bscs: syncConfig.bscCodes,
        params: syncConfig.parameters.map((p) => p.name),
        uvAtcc: syncConfig.uvStrainAtccCode,
        uvLab: syncConfig.uvStrainLabCode,
        uvPca: syncConfig.uvPcaLotNumber,
        surfMethod: syncConfig.surfaceSamplingMethod || '',
        airMethodSynced: syncConfig.airSamplingMethod || '',
        locMethodShared: syncConfig.locationSamplingMethod || '',
        locMethods: syncConfig.locationSamplingMethods || {},
        bscMethods: syncConfig.bscSamplingMethods || {},
      }),
    [activeArea?.id, activeTab, syncConfig]
  );

  // Effect A: reset measurement inputs ONLY when switching area or category tab
  const activeTargetResetKey = `${baseActiveArea?.id || ''}::${activeTab}`;
  useEffect(() => {
    setRefAcceptancePresetId('');
    if (activeTab === 'surface_micro') {
      const locLabels = syncConfig.locations.map((l) => l.label);
      const bscList = [...syncConfig.bscCodes];
      const allPoints = expandSamplingPointsByLocation(
        locLabels,
        bscList,
        syncConfig.pointsPerLocation,
        syncConfig.locationPointCounts
      );
      setSelectedSurfaceLocations(locLabels);
      setSelectedSurfaceBscs(bscList);
      if (allPoints.length > 0) {
        setSamplePointsStr(String(Math.max(1, allPoints.length)));
      }
      const initSurfTpc: Record<string, string> = {};
      const initSurfMold: Record<string, string> = {};
      for (const pt of allPoints) {
        initSurfTpc[pt] = '0';
        initSurfMold[pt] = '0';
      }
      setSurfaceTpcByLoc(initSurfTpc);
      setSurfaceMoldByLoc(initSurfMold);
      setSurfaceQualByLoc({});
      setSurfaceQualResults({});
      setSurfaceMediaLots({});
      setSurfaceReadingTimes({});
      setSurfacePathogen(false);
      setSurfaceBlankCfuStr('0');
    } else if (activeTab === 'air_micro') {
      setAirMethod(
        syncConfig.airSamplingMethod ||
          airSamplingOptions[0] ||
          DEFAULT_AIR_SAMPLING_METHOD_OPTIONS[0] ||
          ''
      );
      const locLabels = syncConfig.locations.map((l) => l.label);
      const allPoints = expandSamplingPointsByLocation(
        locLabels,
        syncConfig.bscCodes,
        syncConfig.pointsPerLocation,
        syncConfig.locationPointCounts
      );
      setSelectedAirLocations(locLabels);
      setSelectedAirBscs([...syncConfig.bscCodes]);
      setAirExposureStr(
        (syncConfig.activeAirZone || activeArea?.airZone) === 'bsc' ? '30' : '15'
      );
      const initAirTpc: Record<string, string> = {};
      const initAirMold: Record<string, string> = {};
      for (const pt of allPoints) {
        initAirTpc[pt] = '2';
        initAirMold[pt] = '0';
      }
      setAirTpcByLoc(initAirTpc);
      setAirMoldByLoc(initAirMold);
      setAirQualByLoc({});
      setAirQualResults({});
      setAirMediaLots({});
      setAirReadingTimes({});
      setAirPathogen(false);
    } else if (activeTab === 'uv_efficacy') {
      setUvLampCode(syncConfig.equipmentLabel || activeArea?.code || 'UV-CAY-01');
      setSelectedUvLocations(syncConfig.locations.map((l) => l.label));
      setSelectedUvBscs([...syncConfig.bscCodes]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTargetResetKey]);

  // Effect B: when user edits locations/BSCs/points inside Part 2 of the unified form,
  // smoothly keep location selection & sample point count synchronized without wiping typed results.
  const locationConfigKey = useMemo(
    () =>
      JSON.stringify({
        tab: activeTab,
        locs: syncConfig.locations.map((l) => ({
          label: l.label,
          kind: l.kind,
          m: l.samplingMethod || '',
          p: l.pointsPerLocation,
          a: l.acceptancePresetId || '',
        })),
        bscs: syncConfig.bscCodes,
        ppl: syncConfig.pointsPerLocation,
        ptMap: syncConfig.locationPointCounts || {},
        accMap: syncConfig.locationAcceptanceMap || {},
        airM: syncConfig.airSamplingMethod || '',
      }),
    [
      activeTab,
      syncConfig.locations,
      syncConfig.bscCodes,
      syncConfig.pointsPerLocation,
      syncConfig.locationPointCounts,
      syncConfig.locationAcceptanceMap,
      syncConfig.airSamplingMethod,
    ]
  );

  useEffect(() => {
    const locLabels = syncConfig.locations.map((l) => l.label);
    const bscList = [...syncConfig.bscCodes];
    if (activeTab === 'surface_micro') {
      setSelectedSurfaceLocations(locLabels);
      setSelectedSurfaceBscs(bscList);
      const expandedSurfPoints = expandSamplingPointsByLocation(
        locLabels,
        bscList,
        syncConfig.pointsPerLocation,
        syncConfig.locationPointCounts
      );
      if (expandedSurfPoints.length > 0) {
        setSamplePointsStr(String(Math.max(1, expandedSurfPoints.length)));
      }
      setSurfaceTpcByLoc((prev) => {
        const next = { ...prev };
        for (const pt of expandedSurfPoints) {
          if (next[pt] === undefined) {
            const base = stripExpandedPointSuffix(pt);
            next[pt] = prev[base] ?? '0';
          }
        }
        return next;
      });
      setSurfaceMoldByLoc((prev) => {
        const next = { ...prev };
        for (const pt of expandedSurfPoints) {
          if (next[pt] === undefined) {
            const base = stripExpandedPointSuffix(pt);
            next[pt] = prev[base] ?? '0';
          }
        }
        return next;
      });
    } else if (activeTab === 'air_micro') {
      if (syncConfig.airSamplingMethod) {
        setAirMethod(syncConfig.airSamplingMethod);
      }
      setSelectedAirLocations(locLabels);
      setSelectedAirBscs(bscList);
      const expandedAirPoints = expandSamplingPointsByLocation(
        locLabels,
        bscList,
        syncConfig.pointsPerLocation,
        syncConfig.locationPointCounts
      );
      setAirTpcByLoc((prev) => {
        const next = { ...prev };
        for (const pt of expandedAirPoints) {
          if (next[pt] === undefined) {
            const base = stripExpandedPointSuffix(pt);
            next[pt] = prev[base] ?? '2';
          }
        }
        return next;
      });
      setAirMoldByLoc((prev) => {
        const next = { ...prev };
        for (const pt of expandedAirPoints) {
          if (next[pt] === undefined) {
            const base = stripExpandedPointSuffix(pt);
            next[pt] = prev[base] ?? '0';
          }
        }
        return next;
      });
    } else if (activeTab === 'uv_efficacy') {
      setSelectedUvLocations(locLabels);
      setSelectedUvBscs(bscList);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationConfigKey]);

  const syncedSurfaceMethod = useMemo(
    () =>
      activeTab === 'surface_micro'
        ? resolveActiveSurfaceSamplingMethod(
            syncConfig,
            selectedSurfaceLocations,
            selectedSurfaceBscs
          )
        : '',
    [activeTab, syncConfig, selectedSurfaceLocations, selectedSurfaceBscs]
  );

  const syncedAirMethod = useMemo(
    () =>
      activeTab === 'air_micro'
        ? resolveActiveAirSamplingMethod(syncConfig, selectedAirLocations, selectedAirBscs)
        : '',
    [activeTab, syncConfig, selectedAirLocations, selectedAirBscs]
  );

  const activeSurfaceSamplingPoints = useMemo(
    () =>
      expandSamplingPointsByLocation(
        selectedSurfaceLocations,
        selectedSurfaceBscs,
        syncConfig.pointsPerLocation,
        syncConfig.locationPointCounts
      ),
    [
      selectedSurfaceLocations,
      selectedSurfaceBscs,
      syncConfig.pointsPerLocation,
      syncConfig.locationPointCounts,
    ]
  );

  const activeAirSamplingPoints = useMemo(
    () =>
      expandSamplingPointsByLocation(
        selectedAirLocations,
        selectedAirBscs,
        syncConfig.pointsPerLocation,
        syncConfig.locationPointCounts
      ),
    [
      selectedAirLocations,
      selectedAirBscs,
      syncConfig.pointsPerLocation,
      syncConfig.locationPointCounts,
    ]
  );

  const surfacePointGroups = useMemo(
    () =>
      activeTab === 'surface_micro'
        ? splitSamplingPointsByKind(activeSurfaceSamplingPoints, syncConfig)
        : { bscPoints: [], controlAreaPoints: [] },
    [activeTab, activeSurfaceSamplingPoints, syncConfig]
  );

  const airPointGroups = useMemo(
    () =>
      activeTab === 'air_micro'
        ? splitSamplingPointsByKind(activeAirSamplingPoints, syncConfig, resolvedAirMethodKey)
        : { bscPoints: [], controlAreaPoints: [] },
    [activeTab, activeAirSamplingPoints, syncConfig, resolvedAirMethodKey]
  );

  const surfaceBscMethodLabel = useMemo(
    () =>
      activeTab === 'surface_micro'
        ? resolveGroupSamplingMethod(surfacePointGroups.bscPoints, 'bsc', syncConfig)
        : '',
    [activeTab, surfacePointGroups.bscPoints, syncConfig]
  );

  const surfaceControlMethodLabel = useMemo(
    () =>
      activeTab === 'surface_micro'
        ? resolveGroupSamplingMethod(surfacePointGroups.controlAreaPoints, 'other', syncConfig)
        : '',
    [activeTab, surfacePointGroups.controlAreaPoints, syncConfig]
  );

  const airBscMethodLabel = useMemo(
    () =>
      activeTab === 'air_micro'
        ? resolveGroupSamplingMethod(airPointGroups.bscPoints, 'bsc', syncConfig)
        : '',
    [activeTab, airPointGroups.bscPoints, syncConfig]
  );

  const airControlMethodLabel = useMemo(
    () =>
      activeTab === 'air_micro'
        ? resolveGroupSamplingMethod(airPointGroups.controlAreaPoints, 'other', syncConfig)
        : '',
    [activeTab, airPointGroups.controlAreaPoints, syncConfig]
  );

  const uvControlItems = useMemo(
    () =>
      activeTab === 'uv_efficacy'
        ? syncConfig.locations.map((loc) => ({ label: loc.label, kind: 'other' as const }))
        : [],
    [activeTab, syncConfig.locations]
  );

  const uvBscItems = useMemo(
    () =>
      activeTab === 'uv_efficacy'
        ? syncConfig.bscCodes.map((code) => ({ label: code, kind: 'bsc' as const }))
        : [],
    [activeTab, syncConfig.bscCodes]
  );

  const hasUvConfiguredItems = uvControlItems.length > 0 || uvBscItems.length > 0;

  const handleUpdateUvEntry = (label: string, patch: Partial<UvPointEntry>) => {
    setUvEntriesByItem((prev) => {
      const current = prev[label] || { a1: '', a2: '', b1: '', b2: '', hours: '' };
      return { ...prev, [label]: { ...current, ...patch } };
    });
  };

  const toggleItemInList = (
    list: string[],
    item: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    onAfter?: (next: string[]) => void
  ) => {
    const next = list.includes(item) ? list.filter((v) => v !== item) : [...list, item];
    setter(next);
    if (onAfter) onAfter(next);
  };

  // Live UV computed numbers for inline display
  const uvLiveCalc = useMemo(() => {
    const a1 = Number(uvA1Str);
    const a2 = Number(uvA2Str);
    const b1 = Number(uvB1Str);
    const b2 = Number(uvB2Str);
    if (
      [uvA1Str, uvA2Str, uvB1Str, uvB2Str].some((s) => s.trim() === '') ||
      [a1, a2, b1, b2].some((v) => Number.isNaN(v) || v < 0)
    ) {
      return null;
    }
    const meanA = (a1 + a2) / 2;
    const meanB = (b1 + b2) / 2;
    const reductionPct = meanA > 0 ? Math.max(0, ((meanA - meanB) / meanA) * 100) : 0;
    return { meanA, meanB, reductionPct };
  }, [uvA1Str, uvA2Str, uvB1Str, uvB2Str]);

  // Live evaluation preview synced with Master Data rules & indicators
  const liveEval = useMemo<EvaluationResult | null>(() => {
    if (!activeArea) return null;

    if (activeTab === 'temp_rh') {
      const checkTemp = syncConfig.monitorTemperature;
      const checkRh = syncConfig.monitorHumidity;
      const t = Number(tempStr);
      const r = Number(rhStr);
      if (
        (checkTemp && (tempStr.trim() === '' || Number.isNaN(t))) ||
        (checkRh && (rhStr.trim() === '' || Number.isNaN(r)))
      ) {
        return null;
      }
      const base = evaluateTempRh({
        areaId: activeArea.id,
        areaName: activeArea.name,
        labType: activeArea.labType,
        zoneType: activeArea.tempRhZone || 'micro_testing',
        temperatureC: checkTemp ? t : 22,
        humidityPct: checkRh ? r : 50,
        shift,
        equipmentCode: syncConfig.equipmentLabel,
        customLimits: activeArea.customTempRh,
        monitorTemperature: checkTemp,
        monitorHumidity: checkRh,
      });
      return applySyncedEvaluationOverrides(base, syncConfig, {
        frequency: syncConfig.frequency,
        approverName,
      });
    }

    if (category === 'surface_micro') {
      const hasPoints = activeSurfaceSamplingPoints.length > 0;
      const tpcAgg = syncConfig.hasTpcParam
        ? aggregateLocationNumericValues(
            activeSurfaceSamplingPoints,
            surfaceTpcByLoc,
            surfaceTpcStr
          )
        : { valid: true, maxValue: 0, entries: [] };
      const moldAgg = syncConfig.hasMoldParam
        ? aggregateLocationNumericValues(
            activeSurfaceSamplingPoints,
            surfaceMoldByLoc,
            surfaceMoldStr
          )
        : { valid: true, maxValue: 0, entries: [] };
      const surfaceBlank = Number(surfaceBlankCfuStr);
      if (
        surfaceBlankCfuStr.trim() === '' ||
        Number.isNaN(surfaceBlank) ||
        surfaceBlank < 0 ||
        !tpcAgg.valid ||
        !moldAgg.valid
      ) {
        return null;
      }
      const anyQualFail = syncConfig.qualitativeParameters.some((p) => {
        if (hasPoints) {
          const map = surfaceQualByLoc[p.name] || {};
          return activeSurfaceSamplingPoints.some((pt) => Boolean(map[pt]));
        }
        return Boolean(surfaceQualResults[p.name]);
      });
      const pts = Number(samplePointsStr);
      const base = evaluateSurfaceMicro({
        areaId: activeArea.id,
        areaName: activeArea.name,
        zoneType: syncConfig.activeSurfaceZone || activeArea.surfaceZone || 'processing',
        method: resolveSurfaceMethodKey(syncedSurfaceMethod),
        samplePoints: hasPoints
          ? activeSurfaceSamplingPoints.length
          : Number.isNaN(pts)
            ? 3
            : pts,
        tpcCfuPerCm2: tpcAgg.maxValue,
        yeastMoldCfuPerCm2: moldAgg.maxValue,
        pathogenOrDnaDetected:
          syncConfig.qualitativeParameters.length > 0 ? anyQualFail : surfacePathogen,
        disinfectionRef: 'HDVS 002',
        blankCfu: surfaceBlank,
        customLimits: syncConfig.activeAcceptancePresetId
          ? syncConfig.surfaceLimits
          : activeArea.customSurface,
      });
      const activeSurfaceQualByLoc: Record<string, Record<string, boolean>> = {};
      if (hasPoints) {
        const activeSet = new Set(activeSurfaceSamplingPoints);
        for (const [paramName, locMap] of Object.entries(surfaceQualByLoc)) {
          const filtered: Record<string, boolean> = {};
          for (const [locKey, val] of Object.entries(locMap)) {
            if (activeSet.has(locKey)) filtered[locKey] = val;
          }
          activeSurfaceQualByLoc[paramName] = filtered;
        }
      }
      return applySyncedEvaluationOverrides(base, syncConfig, {
        frequency: syncConfig.frequency,
        approverName,
        selectedLocations: selectedSurfaceLocations,
        selectedBscCodes: selectedSurfaceBscs,
        qualitativeResults: surfaceQualResults,
        qualitativeLocationResults: hasPoints ? activeSurfaceQualByLoc : undefined,
        tpcLocationResults: tpcAgg.entries,
        moldLocationResults: moldAgg.entries,
        mediaLots: surfaceMediaLots,
        readingTimes: surfaceReadingTimes,
      });
    }

    if (category === 'air_micro') {
      const blank = Number(blankCfuStr);
      const isDnaOnly = resolvedAirMethodKey === 'dna_check';
      const hasPoints = activeAirSamplingPoints.length > 0;
      const tpcAgg =
        !isDnaOnly && syncConfig.hasTpcParam
          ? aggregateLocationNumericValues(
              activeAirSamplingPoints,
              airTpcByLoc,
              airTpcStr
            )
          : { valid: true, maxValue: 0, entries: [] };
      const moldAgg =
        !isDnaOnly && syncConfig.hasMoldParam
          ? aggregateLocationNumericValues(
              activeAirSamplingPoints,
              airMoldByLoc,
              airMoldStr
            )
          : { valid: true, maxValue: 0, entries: [] };
      const exp = Number(airExposureStr);
      if (
        blankCfuStr.trim() === '' ||
        Number.isNaN(blank) ||
        blank < 0 ||
        !tpcAgg.valid ||
        !moldAgg.valid
      ) {
        return null;
      }
      const anyQualFail = syncConfig.qualitativeParameters.some((p) => {
        if (hasPoints) {
          const map = airQualByLoc[p.name] || {};
          return activeAirSamplingPoints.some((pt) => Boolean(map[pt]));
        }
        return Boolean(airQualResults[p.name]);
      });
      const base = evaluateAirMicro({
        areaId: activeArea.id,
        areaName: activeArea.name,
        zoneType: syncConfig.activeAirZone || activeArea.airZone || 'processing',
        method: resolvedAirMethodKey,
        blankCfu: blank,
        tpcCount: tpcAgg.maxValue,
        yeastMoldCount: moldAgg.maxValue,
        pathogenOrDnaDetected:
          syncConfig.qualitativeParameters.length > 0 ? anyQualFail || airPathogen : airPathogen,
        exposureMinutes: Number.isNaN(exp) ? 15 : exp,
        customLimits: syncConfig.activeAcceptancePresetId
          ? syncConfig.airLimits
          : activeArea.customAir,
      });
      const activeAirQualByLoc: Record<string, Record<string, boolean>> = {};
      if (hasPoints) {
        const activeSet = new Set(activeAirSamplingPoints);
        for (const [paramName, locMap] of Object.entries(airQualByLoc)) {
          const filtered: Record<string, boolean> = {};
          for (const [locKey, val] of Object.entries(locMap)) {
            if (activeSet.has(locKey)) filtered[locKey] = val;
          }
          activeAirQualByLoc[paramName] = filtered;
        }
      }
      return applySyncedEvaluationOverrides(base, syncConfig, {
        frequency: syncConfig.frequency,
        approverName,
        selectedLocations: selectedAirLocations,
        selectedBscCodes: selectedAirBscs,
        qualitativeResults: airQualResults,
        qualitativeLocationResults: hasPoints ? activeAirQualByLoc : undefined,
        tpcLocationResults: tpcAgg.entries,
        moldLocationResults: moldAgg.entries,
        mediaLots: airMediaLots,
        readingTimes: airReadingTimes,
        airMethod: resolvedAirMethodKey,
      });
    }

    if (category === 'uv_efficacy') {
      const composedStrain = [
        uvStrainAtccCode.trim(),
        uvStrainLabCode.trim() ? `PTN: ${uvStrainLabCode.trim()}` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      if (hasUvConfiguredItems) {
        const allUvItems = [...uvControlItems, ...uvBscItems];
        const evaluatedItems = allUvItems.map((item) =>
          evaluateUvPointEntry(item.label, item.kind, uvEntriesByItem[item.label], syncConfig.uvLimits)
        );
        const batch = aggregateUvBatchEvaluation(evaluatedItems, syncConfig.uvLimits);
        if (!batch) {
          return null;
        }
        const primary = batch.primaryItem;
        const base = evaluateUvEfficacy({
          areaId: activeArea.id,
          areaName: activeArea.name,
          lampCode: primary.shortLabel || uvLampCode,
          strainLot: composedStrain || 'K. aerogenes ATCC 13048',
          strainAtccCode: uvStrainAtccCode.trim() || undefined,
          strainLabCode: uvStrainLabCode.trim() || undefined,
          pcaLotNumber: uvPcaLotNumber.trim() || undefined,
          controlPlate1: primary.a1,
          controlPlate2: primary.a2,
          uvPlate1: primary.b1,
          uvPlate2: primary.b2,
          exposureMinutes: 2,
          lampHoursUsed: primary.hours,
          uvZone: activeArea.uvZone,
          customLimits: syncConfig.uvLimits,
        });
        const overridden = applySyncedEvaluationOverrides(base, syncConfig, {
          frequency: syncConfig.frequency,
          approverName,
          selectedLocations: uvControlItems.map((item) => item.label),
          selectedBscCodes: uvBscItems.map((item) => item.label),
        });
        return {
          ...overridden,
          status: batch.status,
          summaryText: batch.summaryText,
          violationDetails: batch.violationDetails || overridden.violationDetails,
        };
      }

      const a1 = Number(uvA1Str);
      const a2 = Number(uvA2Str);
      const b1 = Number(uvB1Str);
      const b2 = Number(uvB2Str);
      const hrs = Number(uvHoursStr);
      if (
        uvA1Str.trim() === '' ||
        uvA2Str.trim() === '' ||
        uvB1Str.trim() === '' ||
        uvB2Str.trim() === '' ||
        [a1, a2, b1, b2].some((v) => Number.isNaN(v) || v < 0)
      ) {
        return null;
      }
      const base = evaluateUvEfficacy({
        areaId: activeArea.id,
        areaName: activeArea.name,
        lampCode: uvLampCode,
        strainLot: composedStrain || 'K. aerogenes ATCC 13048',
        strainAtccCode: uvStrainAtccCode.trim() || undefined,
        strainLabCode: uvStrainLabCode.trim() || undefined,
        pcaLotNumber: uvPcaLotNumber.trim() || undefined,
        controlPlate1: a1,
        controlPlate2: a2,
        uvPlate1: b1,
        uvPlate2: b2,
        exposureMinutes: 2,
        lampHoursUsed: Number.isNaN(hrs) ? 0 : hrs,
        uvZone: activeArea.uvZone,
        customLimits: activeArea.customUv,
      });
      return applySyncedEvaluationOverrides(base, syncConfig, {
        frequency: syncConfig.frequency,
        approverName,
        selectedLocations: selectedUvLocations,
        selectedBscCodes: selectedUvBscs,
      });
    }

    return null;
  }, [
    activeArea,
    activeTab,
    category,
    syncConfig,
    approverName,
    tempStr,
    rhStr,
    shift,
    syncedSurfaceMethod,
    samplePointsStr,
    surfaceBlankCfuStr,
    surfaceTpcStr,
    surfaceMoldStr,
    surfacePathogen,
    surfaceQualResults,
    surfaceTpcByLoc,
    surfaceMoldByLoc,
    surfaceQualByLoc,
    surfaceMediaLots,
    surfaceReadingTimes,
    selectedSurfaceLocations,
    selectedSurfaceBscs,
    activeSurfaceSamplingPoints,
    airMethod,
    resolvedAirMethodKey,
    blankCfuStr,
    airTpcStr,
    airMoldStr,
    airPathogen,
    airExposureStr,
    airQualResults,
    airTpcByLoc,
    airMoldByLoc,
    airQualByLoc,
    airMediaLots,
    airReadingTimes,
    selectedAirLocations,
    selectedAirBscs,
    activeAirSamplingPoints,
    uvLampCode,
    uvStrainAtccCode,
    uvStrainLabCode,
    uvPcaLotNumber,
    uvA1Str,
    uvA2Str,
    uvB1Str,
    uvB2Str,
    uvHoursStr,
    selectedUvLocations,
    selectedUvBscs,
    hasUvConfiguredItems,
    uvControlItems,
    uvBscItems,
    uvEntriesByItem,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitBanner(null);

    if (!canRecordLogs) {
      setFormError('Vai trò hiện tại ở chế độ chỉ xem, không có quyền lưu hồ sơ kiểm soát.');
      return;
    }
    if (!isAreaInScope(activeArea, category)) {
      setFormError(
        'Hạng mục hoặc khu vực này nằm ngoài phạm vi được phân quyền — chỉ được phép xem.'
      );
      return;
    }
    if (!recordedBy.trim()) {
      setFormError('Vui lòng nhập hoặc chọn Người thực hiện đo kiểm.');
      return;
    }
    if (!recordedAt.trim()) {
      setFormError('Vui lòng chọn thời điểm ghi nhận.');
      return;
    }
    if (!activeArea || !liveEval) {
      setFormError('Vui lòng nhập đầy đủ và hợp lệ các thông số đo trước khi lưu.');
      return;
    }

    setSubmitting(true);
    try {
      const { log, capa } = await onRecordLog(
        {
          labType: activeArea.labType,
          category,
          formCode: liveEval.formCode,
          areaId: activeArea.id,
          areaName: activeArea.name,
          recordedAt,
          recordedBy: recordedBy.trim(),
          status: liveEval.status,
          summaryText: liveEval.summaryText,
          thresholdText: liveEval.thresholdText,
          violationDetails: liveEval.violationDetails,
          notes: notes.trim(),
          metrics: liveEval.computedMetrics,
        },
        liveEval
      );

      let savedConfigNote = '';
      if (
        unifiedConfig.isDirty &&
        canManageCatalog &&
        onUpsertArea &&
        (baseActiveArea || unifiedConfig.isNewAreaDraft)
      ) {
        const configSaved = await unifiedConfig.saveConfig();
        if (configSaved) {
          savedConfigNote = ' · Đã lưu & nhớ cấu hình khu vực cho lần kiểm soát sau.';
        }
      } else {
        rememberMonitoringSelection(activeTab, activeArea.id);
      }

      setNotes('');
      if (capa) {
        setSubmitBanner({
          type: 'fail',
          text: `Đã ghi nhận bản ghi ${log.id} (KHÔNG ĐẠT) và tự động tạo phiếu cảnh báo khắc phục ${capa.id}.${savedConfigNote}`,
          capaId: capa.id,
        });
      } else {
        setSubmitBanner({
          type: 'pass',
          text: `Đã lưu hồ sơ ${log.formCode} (${log.id}) - Kết quả ĐẠT${savedConfigNote}`,
        });
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu bản ghi.');
    } finally {
      setSubmitting(false);
    }
  };

  // Logbook filtering
  const [filterLaboCode, setFilterLaboCode] = useState<string>('all');
  const [filterAreaKey, setFilterAreaKey] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<'all' | MonitoringCategory>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'pass' | 'fail'>('all');
  const [filterMonth, setFilterMonth] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [showMonthlyPrintModal, setShowMonthlyPrintModal] = useState(false);
  const [recordPrintTarget, setRecordPrintTarget] = useState<{
    log: MonitoringLog;
    isDraft: boolean;
    uvEvaluatedItems?: UvPointEvaluation[];
    uvLimitsText?: string;
  } | null>(null);
  const [editingLog, setEditingLog] = useState<MonitoringLog | null>(null);
  const [editLogNotes, setEditLogNotes] = useState<string>('');
  const [editLogRecordedBy, setEditLogRecordedBy] = useState<string>('');
  const [editLogRecordedAt, setEditLogRecordedAt] = useState<string>('');
  const [editLogError, setEditLogError] = useState<string>('');
  const [savingLogEdit, setSavingLogEdit] = useState<boolean>(false);

  const openEditLogModal = (log: MonitoringLog) => {
    setEditingLog(log);
    setEditLogNotes(log.notes || '');
    setEditLogRecordedBy(log.recordedBy || '');
    setEditLogRecordedAt(log.recordedAt ? log.recordedAt.slice(0, 16) : '');
    setEditLogError('');
  };

  const handleSaveLogEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLog || !onUpdateLog) return;
    setEditLogError('');
    setSavingLogEdit(true);
    try {
      const isAdmin = effectivePermissions?.role === 'admin';
      const patch: Partial<Pick<MonitoringLog, 'notes' | 'recordedBy' | 'recordedAt'>> = {
        notes: editLogNotes.trim(),
      };
      if (isAdmin) {
        if (!editLogRecordedBy.trim()) {
          setEditLogError('Vui lòng nhập Người thực hiện đo kiểm.');
          setSavingLogEdit(false);
          return;
        }
        patch.recordedBy = editLogRecordedBy.trim();
        if (editLogRecordedAt.trim()) {
          patch.recordedAt = editLogRecordedAt.trim();
        }
      }
      await onUpdateLog(editingLog.id, patch);
      setEditingLog(null);
    } catch (err) {
      setEditLogError(err instanceof Error ? err.message : 'Không thể cập nhật bản ghi.');
    } finally {
      setSavingLogEdit(false);
    }
  };

  const uvEvaluatedItemsForPrint = useMemo(() => {
    if (activeTab !== 'uv_efficacy' || !hasUvConfiguredItems) return [];
    return [...uvControlItems, ...uvBscItems].map((item) =>
      evaluateUvPointEntry(item.label, item.kind, uvEntriesByItem[item.label], syncConfig.uvLimits)
    );
  }, [activeTab, hasUvConfiguredItems, uvControlItems, uvBscItems, uvEntriesByItem, syncConfig.uvLimits]);

  const handleOpenDraftPrint = () => {
    if (!activeArea || !liveEval) return;
    const draftLog: MonitoringLog = {
      id: 'BAN-NHAP',
      ownerId: '',
      labType: activeArea.labType,
      category,
      formCode: liveEval.formCode,
      areaId: activeArea.id,
      areaName: activeArea.name,
      recordedAt: recordedAt || new Date().toISOString().slice(0, 16),
      recordedBy: recordedBy.trim(),
      status: liveEval.status,
      summaryText: liveEval.summaryText,
      thresholdText: liveEval.thresholdText,
      violationDetails: liveEval.violationDetails,
      notes: notes.trim(),
      metrics: liveEval.computedMetrics,
      capaId: '',
    };
    setRecordPrintTarget({
      log: draftLog,
      isDraft: true,
      uvEvaluatedItems: uvEvaluatedItemsForPrint.length > 0 ? uvEvaluatedItemsForPrint : undefined,
      uvLimitsText: liveEval.thresholdText,
    });
  };

  const availableMonths = useMemo(() => listAvailableReportMonths(logs), [logs]);

  const areaById = useMemo(() => {
    const map = new Map<string, LabAreaConfig>();
    for (const a of areas) {
      map.set(a.id, a);
    }
    return map;
  }, [areas]);

  const resolveAreaConfiguredPerformer = (
    area: LabAreaConfig | undefined,
    cat: MonitoringCategory
  ): string => {
    const assignments = area?.assignments;
    if (!assignments) return '';
    if (cat === 'temp_rh') {
      return (assignments.tempRhPerformerName || assignments.performerName || '').trim();
    }
    if (cat === 'surface_micro') {
      return (assignments.surfacePerformerName || assignments.performerName || '').trim();
    }
    if (cat === 'air_micro') {
      return (assignments.airPerformerName || assignments.performerName || '').trim();
    }
    if (cat === 'uv_efficacy') {
      return (assignments.uvPerformerName || assignments.performerName || '').trim();
    }
    return (assignments.performerName || '').trim();
  };

  const logbookLaboOptions = useMemo<LaboCode[]>(() => {
    const order: LaboCode[] = ['VSCĐ', 'SHPT', 'HCCĐ', 'PTTP'];
    const set = new Set<LaboCode>();
    for (const a of areas) {
      set.add(resolveAreaLaboCode(a));
    }
    for (const l of logs) {
      const matched = areaById.get(l.areaId);
      set.add(
        matched
          ? resolveAreaLaboCode(matched)
          : l.labType === 'chem'
            ? 'HCCĐ'
            : 'VSCĐ'
      );
    }
    return order.filter((code) => set.has(code));
  }, [areas, logs, areaById]);

  const logbookAreaOptions = useMemo<{ value: string; label: string }[]>(() => {
    const map = new Map<string, string>();
    for (const l of logs) {
      const matched = areaById.get(l.areaId);
      const labo = matched
        ? resolveAreaLaboCode(matched)
        : l.labType === 'chem'
          ? 'HCCĐ'
          : 'VSCĐ';
      if (filterLaboCode !== 'all' && labo !== filterLaboCode) continue;
      const eqCode =
        typeof l.metrics?.equipmentCode === 'string' ? l.metrics.equipmentCode.trim() : '';
      const key = l.areaId || l.areaName;
      if (key && !map.has(key)) {
        map.set(key, eqCode ? `${l.areaName} (${eqCode})` : l.areaName);
      }
    }
    for (const a of areas) {
      if (filterLaboCode !== 'all' && resolveAreaLaboCode(a) !== filterLaboCode) continue;
      if (!map.has(a.id)) {
        map.set(a.id, a.code ? `${a.code} — ${a.name}` : a.name);
      }
    }
    return Array.from(map.entries())
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'vi'));
  }, [logs, areas, areaById, filterLaboCode]);

  const filteredLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return logs.filter((l) => {
      const matched = areaById.get(l.areaId);
      const labo = matched
        ? resolveAreaLaboCode(matched)
        : l.labType === 'chem'
          ? 'HCCĐ'
          : 'VSCĐ';
      if (filterLaboCode !== 'all' && labo !== filterLaboCode) {
        return false;
      }
      if (
        filterAreaKey !== 'all' &&
        l.areaId !== filterAreaKey &&
        l.areaName !== filterAreaKey
      ) {
        return false;
      }
      if (filterCategory !== 'all' && l.category !== filterCategory) return false;
      if (filterStatus !== 'all' && l.status !== filterStatus) return false;
      if (filterMonth !== 'all' && extractMonthKey(l.recordedAt) !== filterMonth) return false;
      const displayPerformer =
        resolveAreaConfiguredPerformer(matched, l.category) || l.recordedBy;
      if (
        q &&
        !l.areaName.toLowerCase().includes(q) &&
        !labo.toLowerCase().includes(q) &&
        !l.formCode.toLowerCase().includes(q) &&
        !l.summaryText.toLowerCase().includes(q) &&
        !displayPerformer.toLowerCase().includes(q) &&
        !l.recordedBy.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [
    logs,
    areaById,
    filterLaboCode,
    filterAreaKey,
    filterCategory,
    filterStatus,
    filterMonth,
    searchTerm,
  ]);

  const allProtocolTabs: {
    id: ProtocolTabId;
    label: string;
    code: string;
    storageCategory: MonitoringCategory;
    areaCount: number;
  }[] = useMemo(
    () => [
      {
        id: 'temp_rh',
        label: 'Nhiệt độ & Độ ẩm',
        code: 'BMCL 05/23',
        storageCategory: 'temp_rh',
        areaCount: areas.filter((a) => a.categories.includes('temp_rh')).length,
      },
      {
        id: 'surface_micro',
        label: 'Vi sinh bề mặt',
        code: 'BHVS 001/1',
        storageCategory: 'surface_micro',
        areaCount: areas.filter((a) => a.categories.includes('surface_micro')).length,
      },
      {
        id: 'air_micro',
        label: 'Vi sinh không khí',
        code: 'BHVS 001/2',
        storageCategory: 'air_micro',
        areaCount: areas.filter((a) => a.categories.includes('air_micro')).length,
      },
      {
        id: 'uv_efficacy',
        label: 'Hiệu năng đèn UV',
        code: 'BHVS 001/3',
        storageCategory: 'uv_efficacy',
        areaCount: areas.filter((a) => a.categories.includes('uv_efficacy')).length,
      },
    ],
    [areas]
  );

  const protocolTabs = allProtocolTabs;

  const logbookCategoryOptions = useMemo<{ id: MonitoringCategory; label: string; code: string }[]>(
    () => [
      { id: 'temp_rh', label: 'Nhiệt độ & Độ ẩm', code: 'BMCL 05/23' },
      { id: 'surface_micro', label: 'Vi sinh bề mặt', code: 'BHVS 001/1' },
      { id: 'air_micro', label: 'Vi sinh không khí', code: 'BHVS 001/2' },
      { id: 'uv_efficacy', label: 'Hiệu năng đèn UV', code: 'BHVS 001/3' },
    ],
    []
  );

  const activeProtocolTab =
    protocolTabs.find((tab) => tab.id === activeTab) || allProtocolTabs[0];

  const renderLocationAndBscSelector = (
    section: 'surface_micro' | 'air_micro' | 'uv_efficacy',
    selectedLocations: string[],
    setSelectedLocations: React.Dispatch<React.SetStateAction<string[]>>,
    selectedBscs: string[],
    setSelectedBscs: React.Dispatch<React.SetStateAction<string[]>>,
    syncPointsToCount = false
  ) => {
    if (syncConfig.locations.length === 0 && syncConfig.bscCodes.length === 0) {
      return null;
    }
    if (section === 'surface_micro' || section === 'air_micro') {
      return null;
    }
    return (
      <div
        data-testid={`synced-scope-selector-${section}`}
        className="grid grid-cols-1 lg:grid-cols-2 gap-4 p-3.5 rounded-md border border-slate-200 bg-slate-50/50"
      >
        {syncConfig.locations.length > 0 && (
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-semibold text-slate-800">
                Vị trí thực hiện (đồng bộ từ Danh mục)
              </span>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                Đã chọn {selectedLocations.length}/{syncConfig.locations.length}
              </span>
            </div>
            {syncConfig.locationSamplingMethod && (
              <div className="mb-2 text-[11px] text-teal-800 bg-teal-50/70 border border-teal-200/80 rounded px-2 py-1">
                <span className="font-medium">Kỹ thuật lấy mẫu:</span>{' '}
                <span>{syncConfig.locationSamplingMethod}</span>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {syncConfig.locations.map((loc) => {
                const checked = selectedLocations.includes(loc.label);
                const showPerLocMethod =
                  Boolean(loc.samplingMethod) && !syncConfig.locationSamplingMethod;
                return (
                  <label
                    key={loc.label}
                    className={`inline-flex items-start gap-1.5 px-2.5 py-1.5 text-xs rounded-md border cursor-pointer transition-colors ${
                      checked
                        ? 'bg-white border-teal-600 text-slate-900 font-medium'
                        : 'bg-white/60 border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        toggleItemInList(
                          selectedLocations,
                          loc.label,
                          setSelectedLocations,
                          syncPointsToCount
                            ? (next) => {
                                const totalPoints =
                                  computeTotalSamplePoints(
                                    next.length,
                                    syncConfig.pointsPerLocation
                                  ) + selectedBscs.length;
                                setSamplePointsStr(String(Math.max(1, totalPoints)));
                              }
                            : undefined
                        )
                      }
                      className="w-3.5 h-3.5 mt-0.5 rounded border-slate-300 text-teal-700 shrink-0"
                    />
                    <span className="flex flex-col leading-tight">
                      <span>{loc.label}</span>
                      {(showPerLocMethod || loc.pointsPerLocation || loc.acceptanceLabel) && (
                        <span className="text-[10px] font-normal text-slate-600 mt-0.5 flex flex-wrap gap-x-1.5">
                          {showPerLocMethod && (
                            <span className="text-teal-700">KT: {loc.samplingMethod}</span>
                          )}
                          {loc.pointsPerLocation !== undefined && (
                            <span>{loc.pointsPerLocation} điểm</span>
                          )}
                          {loc.acceptanceLabel && (
                            <span className="text-slate-500">Mức: {loc.acceptanceLabel}</span>
                          )}
                        </span>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {syncConfig.bscCodes.length > 0 && (
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-slate-800">
                Tủ an toàn sinh học (ATSH) áp dụng
              </span>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                {selectedBscs.length}/{syncConfig.bscCodes.length} tủ
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {syncConfig.bscCodes.map((code) => {
                const checked = selectedBscs.includes(code);
                const bscMethod = syncConfig.bscSamplingMethods?.[code];
                const bscPts = syncConfig.locationPointCounts?.[code];
                const bscAcc = syncConfig.locationAcceptanceMap?.[code]?.areaLabel;
                return (
                  <label
                    key={code}
                    className={`inline-flex items-start gap-1.5 px-2.5 py-1.5 text-xs rounded-md border cursor-pointer transition-colors ${
                      checked
                        ? 'bg-white border-teal-600 text-teal-900 font-medium'
                        : 'bg-white/60 border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        toggleItemInList(
                          selectedBscs,
                          code,
                          setSelectedBscs,
                          syncPointsToCount
                            ? (next) => {
                                const totalPoints = expandSamplingPointsByLocation(
                                  selectedLocations,
                                  next,
                                  syncConfig.pointsPerLocation,
                                  syncConfig.locationPointCounts
                                ).length;
                                setSamplePointsStr(String(Math.max(1, totalPoints)));
                              }
                            : undefined
                        )
                      }
                      className="w-3.5 h-3.5 mt-0.5 rounded border-slate-300 text-teal-700 shrink-0"
                    />
                    <span className="flex flex-col leading-tight">
                      <span className="font-mono">{code}</span>
                      {(bscMethod || bscPts || bscAcc) && (
                        <span className="text-[10px] font-sans font-normal text-slate-600 mt-0.5 flex flex-wrap gap-x-1.5">
                          {bscMethod && <span className="text-teal-700">KT: {bscMethod}</span>}
                          {bscPts !== undefined && <span>{bscPts} điểm</span>}
                          {bscAcc && <span className="text-slate-500">Mức: {bscAcc}</span>}
                        </span>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-8">
      {/* Shared datalists synced with Danh mục dữ liệu & managed lists */}
      <datalist id="monitoring-performer-list">
        {managedPerformerOptions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <datalist id="monitoring-approver-list">
        {managedApproverOptions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {/* Assigned scope bar for non-admin / restricted testing staff */}
      {effectivePermissions && !canManageCatalog && (
        <div
          data-testid="analyst-assignment-scope-bar"
          className="px-4 py-2.5 bg-teal-50/70 border border-teal-200/80 rounded-lg text-xs text-teal-950 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold">
              Phạm vi phân quyền{effectivePermissions.assignedDisplayName ? ` · ${effectivePermissions.assignedDisplayName}` : ''}
            </span>
            <span className="text-teal-700 font-mono text-[11px]">
              Labo: {effectivePermissions.allowedLabos.join(', ')}
            </span>
            <span className="text-teal-800">
              Thực hiện/điều chỉnh: {assignedAreaCount}/{areas.length} khu vực · {assignedCategoryCount}/{protocolTabs.length} hạng mục
            </span>
          </div>
          <span className="text-[11px] text-teal-800">
            {isScopeRestricted
              ? 'Các hạng mục & khu vực còn lại ở chế độ Chỉ xem'
              : 'Cấu hình ngưỡng chỉ đọc (đồng bộ từ Quản trị hệ thống)'}
          </span>
        </div>
      )}

      {/* Protocol Selector */}
      {areas.length === 0 ? (
        <div
          data-testid="empty-assignment-state"
          className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-2"
        >
          <AlertTriangle className="w-6 h-6 text-amber-600 mx-auto" />
          <h3 className="text-sm font-semibold text-slate-900">
            Chưa có dữ liệu khu vực kiểm soát
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Vui lòng thêm khu vực kiểm soát trong Danh mục dữ liệu hoặc liên hệ Quản trị hệ thống.
          </p>
        </div>
      ) : (
        <>
      <div
        role="tablist"
        aria-label="Hạng mục kiểm soát"
        className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-100 rounded-lg border border-slate-200/80"
      >
        {protocolTabs.map((tab) => {
          const tabAssigned = isCategoryAssigned(tab.id);
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeSpecialTab === null && activeTab === tab.id}
              data-testid={`monitoring-tab-${tab.id}`}
              title={!tabAssigned ? 'Chỉ xem — ngoài phạm vi được phân công' : undefined}
              onClick={() => {
                setActiveSpecialTab(null);
                setActiveTab(tab.id);
                onCategoryChange?.(tab.id);
                const nextGroups = buildMonitoringCatalogOptions(
                  areas,
                  equipment,
                  tab.storageCategory
                );
                const rememberedAreaId = resolveRememberedAreaId(
                  loadMonitoringPreferences(),
                  tab.id,
                  areas
                );
                if (rememberedAreaId) {
                  setAreaId(rememberedAreaId);
                } else {
                  const currentMatches = nextGroups.matchingAreas.some((a) => a.id === areaId);
                  if (!currentMatches && nextGroups.matchingAreas[0]) {
                    setAreaId(nextGroups.matchingAreas[0].id);
                  }
                }
                setFormError('');
                setSubmitBanner(null);
              }}
              className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
                activeSpecialTab === null && activeTab === tab.id
                  ? tabAssigned
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'bg-white text-slate-700 shadow-xs'
                  : tabAssigned
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              {!tabAssigned && (
                <Lock
                  className="w-3 h-3 text-slate-400 shrink-0"
                  aria-label="Chỉ xem"
                />
              )}
              <span>{tab.label}</span>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                {tab.areaCount}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          role="tab"
          aria-selected={activeSpecialTab === 'volume_check'}
          data-testid="monitoring-tab-volume_check"
          onClick={() => {
            setActiveSpecialTab('volume_check');
            setFormError('');
            setSubmitBanner(null);
          }}
          className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
            activeSpecialTab === 'volume_check'
              ? 'bg-white text-teal-800 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Kiểm tra thể tích</span>
          <span className="font-mono text-[11px] tabular-nums text-slate-400">
            {volumeCheckRecords.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSpecialTab === 'distilled_water'}
          data-testid="monitoring-tab-distilled_water"
          onClick={() => {
            setActiveSpecialTab('distilled_water');
            setFormError('');
            setSubmitBanner(null);
          }}
          className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
            activeSpecialTab === 'distilled_water'
              ? 'bg-white text-teal-800 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Kiểm tra nước cất</span>
          <span className="font-mono text-[11px] tabular-nums text-slate-400">
            {distilledWaterStore.periodic.length + distilledWaterStore.conductivity.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSpecialTab === 'membrane_filter'}
          data-testid="monitoring-tab-membrane_filter"
          onClick={() => {
            setActiveSpecialTab('membrane_filter');
            setFormError('');
            setSubmitBanner(null);
          }}
          className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
            activeSpecialTab === 'membrane_filter'
              ? 'bg-white text-teal-800 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Kiểm tra màng lọc</span>
          <span className="font-mono text-[11px] tabular-nums text-slate-400">
            {membraneFilterRecords.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSpecialTab === 'anaerobic_check'}
          data-testid="monitoring-tab-anaerobic_check"
          onClick={() => {
            setActiveSpecialTab('anaerobic_check');
            setFormError('');
            setSubmitBanner(null);
          }}
          className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
            activeSpecialTab === 'anaerobic_check'
              ? 'bg-white text-teal-800 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Ủ kỵ khí</span>
          <span className="font-mono text-[11px] tabular-nums text-slate-400">
            {anaerobicRecords.length}
          </span>
        </button>
      </div>

      {activeSpecialTab === 'volume_check' ? (
        <VolumeCheckPanel
          records={volumeCheckRecords}
          personnel={personnel}
          defaultAnalystName={_defaultAnalystName || ''}
          canRecord={canRecordLogs}
          canDelete={canDeleteLogs}
          onSaveRecords={handleSaveVolumeChecks}
          onDeleteRecord={handleDeleteVolumeCheck}
        />
      ) : activeSpecialTab === 'distilled_water' ? (
        <DistilledWaterCheckPanel
          store={distilledWaterStore}
          personnel={personnel}
          accessPolicies={accessPolicies}
          effectivePermissions={effectivePermissions}
          defaultAnalystName={_defaultAnalystName || ''}
          canRecord={canRecordLogs}
          canDelete={canDeleteLogs}
          onSavePeriodic={handleSaveDistilledWaterPeriodic}
          onDeletePeriodic={handleDeleteDistilledWaterPeriodic}
          onSaveConductivity={handleSaveDistilledWaterConductivity}
          onDeleteConductivity={handleDeleteDistilledWaterConductivity}
        />
      ) : activeSpecialTab === 'membrane_filter' ? (
        <MembraneFilterCheckPanel
          records={membraneFilterRecords}
          personnel={personnel}
          defaultAnalystName={_defaultAnalystName || ''}
          canRecord={canRecordLogs}
          canDelete={canDeleteLogs}
          onSaveRecord={handleSaveMembraneFilter}
          onDeleteRecord={handleDeleteMembraneFilter}
        />
      ) : activeSpecialTab === 'anaerobic_check' ? (
        <AnaerobicCheckPanel
          records={anaerobicRecords}
          personnel={personnel}
          defaultAnalystName={_defaultAnalystName || ''}
          canRecord={canRecordLogs}
          canDelete={canDeleteLogs}
          onSaveRecord={handleSaveAnaerobic}
          onDeleteRecord={handleDeleteAnaerobic}
        />
      ) : (
      <>
      {/* Unified Single Card: Phiếu ghi nhận kiểm soát + Cấu hình Danh mục tích hợp */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <form
          ref={recordingFormRef}
          onSubmit={handleSubmit}
          noValidate
          className="p-5 sm:p-6 space-y-6"
        >
          {/* Unified Card Header */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-slate-200">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Phiếu ghi nhận kiểm soát — {activeProtocolTab.label}
                </h2>
                <span className="font-mono text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded">
                  {liveEval?.formCode || activeProtocolTab.code}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Chọn khu vực, thiết lập ngưỡng/thông số từ Danh mục dữ liệu và nhập kết quả thực đo trên cùng một phiếu.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {hasEmbeddedCatalog && (
                <button
                  type="button"
                  data-testid="toggle-area-directory-btn"
                  aria-expanded={catalogExpanded}
                  onClick={() => setCatalogExpanded((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    catalogExpanded
                      ? 'bg-teal-700 border-teal-700 text-white'
                      : 'bg-slate-50 border-slate-300 text-slate-700 hover:border-teal-600 hover:text-teal-800'
                  }`}
                >
                  <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {catalogExpanded
                      ? 'Đóng danh sách khu vực'
                      : canManageCatalog
                        ? `Danh sách khu vực (${areas.length})`
                        : `Danh mục khu vực (${areas.length}) · Chỉ xem`}
                  </span>
                </button>
              )}
              <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono text-slate-500 tabular-nums pl-2 border-l border-slate-200">
                <span title="Thiết bị">{equipment.length} TB</span>
                <span aria-hidden="true">·</span>
                <span title="Quy chuẩn">{standards.length} QC</span>
                <span aria-hidden="true">·</span>
                <span title="Nhân sự">{personnel.length} NS</span>
              </div>
            </div>
          </div>

          {/* 1. Cấu hình hạng mục, Ngưỡng & Thông số (Danh mục dữ liệu tích hợp trực tiếp) */}
          <div
            ref={configSectionRef}
            data-testid="unified-config-section"
            className="space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center justify-center w-5 h-5 shrink-0 rounded-full bg-teal-700 text-white text-[11px] font-mono font-semibold">
                  1
                </span>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-800">
                  Cấu hình hạng mục, ngưỡng &amp; thông số kiểm soát
                </h3>
                {unifiedConfig.isDirty && (
                  <span className="text-[11px] font-medium text-amber-700">
                    • Chưa lưu vào khu vực
                  </span>
                )}
              </div>
              {canManageCatalog && (
                <button
                  type="button"
                  data-testid="toggle-unified-config-btn"
                  onClick={() => setConfigPanelOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                >
                  {configPanelOpen ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Thu gọn cấu hình</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Mở cấu hình ({liveEval?.thresholdText || 'tùy chỉnh'})</span>
                    </>
                  )}
                </button>
              )}
            </div>
            {!canManageCatalog && (() => {
              const candidateAreas =
                catalogGroups.matchingAreas.length > 0 ? catalogGroups.matchingAreas : areas;
              const assignedAreasList = candidateAreas.filter((a) => isAreaInScope(a, category));
              const readOnlyAreasList = candidateAreas.filter((a) => !isAreaInScope(a, category));
              return (
                <div className="bg-slate-50/70 border border-slate-200/80 rounded-lg p-3 sm:p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-6">
                    <label
                      htmlFor="analyst-assigned-area-select"
                      className="block text-[11px] font-medium text-slate-700 mb-1"
                    >
                      Chọn khu vực kiểm soát
                    </label>
                    <select
                      id="analyst-assigned-area-select"
                      data-testid="analyst-assigned-area-select"
                      value={areaId}
                      onChange={(e) => {
                        setAreaId(e.target.value);
                        setFormError('');
                        setSubmitBanner(null);
                      }}
                      className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                    >
                      {assignedAreasList.length > 0 && (
                        <optgroup label="Được phân công (Thực hiện & điều chỉnh)">
                          {assignedAreasList.map((a) => (
                            <option key={a.id} value={a.id}>
                              [{a.laboCode || (a.labType === 'micro' ? 'VSCĐ' : 'HCCĐ')}] {a.code} — {a.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {readOnlyAreasList.length > 0 && (
                        <optgroup label="Khu vực khác (Chỉ xem)">
                          {readOnlyAreasList.map((a) => (
                            <option key={a.id} value={a.id}>
                              [{a.laboCode || (a.labType === 'micro' ? 'VSCĐ' : 'HCCĐ')}] {a.code} — {a.name} (Chỉ xem)
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                  <div className="md:col-span-6">
                    <span className="block text-[11px] font-medium text-slate-700 mb-1">
                      Ngưỡng &amp; thông số chuẩn
                    </span>
                    <div className="h-9 px-3 text-xs font-mono text-slate-700 bg-white/80 border border-slate-200 rounded-md flex items-center truncate" title={liveEval?.thresholdText || 'Theo cấu hình khu vực'}>
                      {liveEval?.thresholdText || 'Theo cấu hình khu vực'}
                    </div>
                  </div>
                </div>
              );
            })()}
            {canManageCatalog && configPanelOpen && (
              <div className="bg-slate-50/60 border border-slate-200/80 rounded-lg p-3 sm:p-4 space-y-3">
                <div
                  data-testid="config-area-selector-row"
                  className="grid grid-cols-1 md:grid-cols-12 gap-3 pb-3 border-b border-slate-200/80"
                >
                  <datalist id="cfg-area-code-list">
                    {areas.map((a) => (
                      <option key={`code-${a.id}`} value={a.code}>
                        {a.name}
                      </option>
                    ))}
                  </datalist>
                  <datalist id="cfg-area-name-list">
                    {areas.map((a) => (
                      <option key={`name-${a.id}`} value={a.name}>
                        {a.code}
                      </option>
                    ))}
                  </datalist>

                  <div className="md:col-span-2">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="cfg-area-labo"
                        className="block text-[11px] font-medium text-slate-700"
                      >
                        Labo
                      </label>
                    </div>
                    <select
                      id="cfg-area-labo"
                      data-testid="config-area-labo-select"
                      value={unifiedConfig.areaLabo}
                      onChange={(e) => unifiedConfig.setLabo(e.target.value as LaboCode)}
                      className="w-full h-8 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                    >
                      <option value="VSCĐ">VSCĐ</option>
                      <option value="SHPT">SHPT</option>
                      <option value="HCCĐ">HCCĐ</option>
                      <option value="PTTP">PTTP</option>
                    </select>
                  </div>

                  <div className="md:col-span-3">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="cfg-area-code"
                        className="block text-[11px] font-medium text-slate-700"
                      >
                        Mã khu vực
                      </label>
                      {unifiedConfig.isNewAreaDraft && (
                        <span
                          data-testid="config-new-area-badge"
                          className="text-[10px] font-medium text-teal-700"
                        >
                          Mã mới
                        </span>
                      )}
                    </div>
                    <input
                      id="cfg-area-code"
                      data-testid="config-area-code-input"
                      type="text"
                      list="cfg-area-code-list"
                      value={unifiedConfig.areaCodeInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        unifiedConfig.setAreaCodeInput(val);
                        const matched = areas.find(
                          (a) => a.code.trim().toUpperCase() === val.trim().toUpperCase()
                        );
                        if (matched && matched.id !== areaId) {
                          setAreaId(matched.id);
                        }
                      }}
                      placeholder="VD: KHO-MT-01, PTN-VS-02..."
                      className="w-full h-8 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                    />
                  </div>

                  <div className="md:col-span-7">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="cfg-area-name"
                        className="block text-[11px] font-medium text-slate-700"
                      >
                        Khu vực
                      </label>
                      {unifiedConfig.isNewAreaDraft && (
                        <span className="text-[10px] text-slate-500">
                          Sẽ tạo khu vực mới khi bấm Lưu cấu hình
                        </span>
                      )}
                    </div>
                    <input
                      id="cfg-area-name"
                      data-testid="config-area-name-input"
                      type="text"
                      list="cfg-area-name-list"
                      value={unifiedConfig.areaNameInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        unifiedConfig.setAreaNameInput(val);
                        if (!unifiedConfig.isNewAreaDraft || !unifiedConfig.areaCodeInput.trim()) {
                          const matched = areas.find(
                            (a) => a.name.trim().toLowerCase() === val.trim().toLowerCase()
                          );
                          if (matched && matched.id !== areaId) {
                            setAreaId(matched.id);
                          }
                        }
                      }}
                      placeholder="Nhập tên khu vực / thiết bị để cấu hình ban đầu..."
                      className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                    />
                  </div>
                </div>
                <UnifiedAreaConfigPanel panelProps={unifiedConfig.panelProps} />

                {(unifiedConfig.configFeedback || (hasEmbeddedCatalog && canManageCatalog)) && (
                  <div
                    data-testid="unified-config-footer"
                    className="pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      {unifiedConfig.configFeedback ? (
                        <div
                          role={unifiedConfig.configFeedback.type === 'error' ? 'alert' : 'status'}
                          data-testid="unified-config-feedback"
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs ${
                            unifiedConfig.configFeedback.type === 'success'
                              ? 'bg-teal-50 border-teal-200 text-teal-900'
                              : 'bg-rose-50 border-rose-200 text-rose-900'
                          }`}
                        >
                          {unifiedConfig.configFeedback.type === 'success' ? (
                            <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                          ) : (
                            <AlertTriangle
                              className="w-3.5 h-3.5 text-rose-700 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <span>{unifiedConfig.configFeedback.message}</span>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-500">
                          {unifiedConfig.isNewAreaDraft
                            ? 'Nhập đầy đủ Labo, Mã khu vực, Khu vực và bấm lưu để nhớ cấu hình.'
                            : unifiedConfig.isDirty
                              ? 'Có thay đổi chưa lưu — bấm lưu để nhớ cấu hình cho lần kiểm soát sau.'
                              : 'Cấu hình đã được lưu và sẽ tự động nạp lại cho lần kiểm soát sau.'}
                        </span>
                      )}
                    </div>
                    {hasEmbeddedCatalog && canManageCatalog && (
                      <button
                        type="button"
                        data-testid="unified-save-config-btn"
                        disabled={
                          unifiedConfig.savingConfig ||
                          (!baseActiveArea && !unifiedConfig.isNewAreaDraft)
                        }
                        onClick={() => void unifiedConfig.saveConfig()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-300 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                      >
                        <Save className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {unifiedConfig.savingConfig
                            ? 'Đang lưu cấu hình...'
                            : unifiedConfig.isNewAreaDraft
                            ? 'Lưu cấu hình khu vực mới'
                            : 'Lưu cấu hình khu vực'}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {isReadOnlyForm && (
            <div
              data-testid="readonly-scope-banner"
              className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-md border border-amber-200 bg-amber-50/90 text-xs text-amber-950"
            >
              <Lock className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
              <span>
                {!canRecordLogs
                  ? 'Vai trò hiện tại ở chế độ chỉ xem — không thể nhập liệu hoặc lưu hồ sơ kiểm soát.'
                  : !isCategoryAssigned(category)
                    ? `Chế độ chỉ xem — hạng mục "${activeProtocolTab.label}" nằm ngoài phạm vi được phân quyền cho tài khoản này.`
                    : `Chế độ chỉ xem — khu vực "${activeArea?.name || ''}" nằm ngoài phạm vi Labo/khu vực được phân quyền.`}
              </span>
            </div>
          )}

          {/* 2. Thông tin khu vực, Thời gian & Phân công */}
          <div className="pt-5 border-t border-slate-200 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-5 h-5 shrink-0 rounded-full bg-teal-700 text-white text-[11px] font-mono font-semibold">
                  2
                </span>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-800">
                  Khu vực, thời gian &amp; phân công thực hiện
                </h3>
              </div>
              {baseActiveArea && (
                <span
                  className={`text-[11px] font-medium ${
                    baseActiveArea.categories.includes(activeTab)
                      ? 'text-teal-700'
                      : 'text-amber-700'
                  }`}
                >
                  {baseActiveArea.categories.includes(activeTab)
                    ? 'Đã có trong hạng mục này'
                    : 'Chưa gắn vào hạng mục — lưu cấu hình để áp dụng'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-2">
                <label
                  htmlFor="mon-area-labo"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Labo
                </label>
                <select
                  id="mon-area-labo"
                  data-testid="linked-area-labo-select"
                  value={unifiedConfig.areaLabo}
                  onChange={(e) => {
                    const nextLabo = e.target.value as LaboCode;
                    const targetArea =
                      catalogGroups.matchingAreas.find((a) => getAreaLaboCode(a) === nextLabo) ||
                      areas.find((a) => getAreaLaboCode(a) === nextLabo);
                    if (targetArea) {
                      setAreaId(targetArea.id);
                    } else {
                      unifiedConfig.setLabo(nextLabo);
                    }
                  }}
                  className="w-full h-[38px] px-3 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                >
                  {configuredLaboOptions.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="mon-area"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Mã khu vực
                </label>
                <select
                  id="mon-area"
                  data-testid="linked-area-code-select"
                  value={unifiedConfig.isNewAreaDraft ? '__new__' : areaId}
                  onChange={(e) => {
                    if (e.target.value !== '__new__') {
                      setAreaId(e.target.value);
                    }
                  }}
                  className="w-full h-[38px] px-3 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                >
                  {unifiedConfig.isNewAreaDraft && (
                    <option value="__new__">{unifiedConfig.areaCodeInput} (mới)</option>
                  )}
                  {areaCodeGroupsForLabo.matchingInLabo.length > 0 && (
                    <optgroup
                      label={`Đã cấu hình — ${unifiedConfig.areaLabo} (${areaCodeGroupsForLabo.matchingInLabo.length})`}
                    >
                      {areaCodeGroupsForLabo.matchingInLabo.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code || a.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {areaCodeGroupsForLabo.otherInLabo.length > 0 && (
                    <optgroup
                      label={`Khu vực khác — ${unifiedConfig.areaLabo} (${areaCodeGroupsForLabo.otherInLabo.length})`}
                    >
                      {areaCodeGroupsForLabo.otherInLabo.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code || a.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {areaCodeGroupsForLabo.inOtherLabos.length > 0 && (
                    <optgroup
                      label={`Labo khác (${areaCodeGroupsForLabo.inOtherLabos.length})`}
                    >
                      {areaCodeGroupsForLabo.inOtherLabos.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code || a.name} ({getAreaLaboCode(a)})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <div className="md:col-span-7">
                <div className="text-xs font-medium text-slate-700 mb-1.5">
                  Khu vực / Thiết bị
                </div>
                <div
                  id="mon-area-name"
                  data-testid="linked-area-name"
                  aria-label="Khu vực / Thiết bị (liên kết từ cấu hình)"
                  className="w-full h-[38px] px-3 flex items-center text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-md truncate"
                  title={unifiedConfig.areaNameInput || baseActiveArea?.name || undefined}
                >
                  {unifiedConfig.areaNameInput || baseActiveArea?.name || '—'}
                </div>
              </div>

              <div className={activeTab === 'temp_rh' ? 'md:col-span-4' : 'md:col-span-6'}>
                <label htmlFor="mon-time" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Ngày thực hiện
                </label>
                <input
                  id="mon-time"
                  type="datetime-local"
                  disabled={isReadOnlyForm}
                  value={recordedAt}
                  onChange={(e) => setRecordedAt(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>

              <div className={activeTab === 'temp_rh' ? 'md:col-span-4' : 'md:col-span-6'}>
                <label
                  htmlFor="mon-frequency"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Tần suất thực hiện
                </label>
                <select
                  id="mon-frequency"
                  disabled={isReadOnlyForm}
                  value={unifiedConfig.frequencyInput}
                  onChange={(e) => unifiedConfig.setFrequencyInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                >
                  <option value="">— Chọn tần suất thực hiện —</option>
                  {unifiedConfig.frequencyInput &&
                    !frequencyOptions.includes(unifiedConfig.frequencyInput) && (
                      <option value={unifiedConfig.frequencyInput}>
                        {unifiedConfig.frequencyInput}
                      </option>
                    )}
                  {frequencyOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              {activeTab === 'temp_rh' && (
                <div className="md:col-span-4">
                  <label
                    htmlFor="in-equip"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Thiết bị / Dụng cụ đo
                  </label>
                  <select
                    id="in-equip"
                    disabled={isReadOnlyForm}
                    value={unifiedConfig.equipmentInput}
                    onChange={(e) => unifiedConfig.setEquipmentInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                  >
                    <option value="">— Chọn nhiệt ẩm kế —</option>
                    {unifiedConfig.equipmentInput &&
                      !tempRhEquipmentOptions.includes(unifiedConfig.equipmentInput) && (
                        <option value={unifiedConfig.equipmentInput}>
                          {unifiedConfig.equipmentInput}
                        </option>
                      )}
                    {tempRhEquipmentOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="md:col-span-6">
                <label
                  htmlFor="mon-analyst"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Người thực hiện
                </label>
                <input
                  id="mon-analyst"
                  type="text"
                  disabled={isReadOnlyForm}
                  list="monitoring-performer-list"
                  value={recordedBy}
                  onChange={(e) => setRecordedBy(e.target.value)}
                  placeholder="Chọn hoặc nhập tên người thực hiện..."
                  className="w-full px-3 py-2 text-sm bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>

              <div className="md:col-span-6">
                <label
                  htmlFor="mon-approver"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Người phê duyệt
                </label>
                <input
                  id="mon-approver"
                  type="text"
                  disabled={isReadOnlyForm}
                  list="monitoring-approver-list"
                  value={approverName}
                  onChange={(e) => setApproverName(e.target.value)}
                  placeholder="Chọn hoặc nhập người phê duyệt..."
                  className="w-full px-3 py-2 text-sm bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
            </div>
          </div>

          {/* 3. Kết quả thực đo & Đánh giá */}
          <div className="pt-5 border-t border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-5 h-5 shrink-0 rounded-full bg-teal-700 text-white text-[11px] font-mono font-semibold">
                  3
                </span>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-800">
                  Kết quả thực đo &amp; đánh giá
                </h3>
              </div>
              {(activeTab === 'surface_micro' || activeTab === 'air_micro') &&
                syncConfig.acceptancePresetOptions &&
                syncConfig.acceptancePresetOptions.length > 0 && (
                  <div
                    data-testid="ref-acceptance-preset-bar"
                    className="flex items-center gap-2 text-xs min-w-0 max-w-full"
                  >
                    <label
                      htmlFor={
                        syncConfig.acceptancePresetOptions.length > 1
                          ? 'mon-ref-acceptance-preset'
                          : undefined
                      }
                      className="text-[11px] font-medium text-slate-600 whitespace-nowrap shrink-0"
                    >
                      Mức chấp nhận tham chiếu:
                    </label>
                    {syncConfig.acceptancePresetOptions.length === 1 ? (
                      <span
                        data-testid="ref-acceptance-preset-readonly"
                        title={syncConfig.acceptancePresetOptions[0].optionLabel}
                        className="px-2 py-1 text-[11px] font-mono font-medium text-teal-900 bg-teal-50 border border-teal-200 rounded-md truncate max-w-[360px]"
                      >
                        {syncConfig.acceptancePresetOptions[0].areaLabel} (
                        {syncConfig.acceptancePresetOptions[0].summary})
                      </span>
                    ) : (
                      <select
                        id="mon-ref-acceptance-preset"
                        data-testid="ref-acceptance-preset-select"
                        value={syncConfig.activeAcceptancePresetId || ''}
                        onChange={(e) => setRefAcceptancePresetId(e.target.value)}
                        className="px-2.5 py-1 text-[11px] font-medium text-teal-900 bg-teal-50/70 border border-teal-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700 max-w-[360px] truncate"
                      >
                        {syncConfig.acceptancePresetOptions.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.areaLabel} ({opt.summary})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}
            </div>

        {/* Section 3: Protocol-Specific Live-Synced Measurement Inputs */}
        {activeTab === 'temp_rh' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {syncConfig.monitorTemperature && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="in-temp" className="text-xs font-medium text-slate-700">
                      Nhiệt độ thực đo (°C)
                    </label>
                    <span className="text-[11px] font-mono text-teal-800 tabular-nums">
                      {syncConfig.tempLimitLabel}
                    </span>
                  </div>
                  <input
                    id="in-temp"
                    type="number"
                    step="0.1"
                    disabled={isReadOnlyForm}
                    value={tempStr}
                    onChange={(e) => setTempStr(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                  />
                </div>
              )}

              {syncConfig.monitorHumidity && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="in-rh" className="text-xs font-medium text-slate-700">
                      Độ ẩm tương đối (%RH)
                    </label>
                    <span className="text-[11px] font-mono text-teal-800 tabular-nums">
                      {syncConfig.rhLimitLabel}
                    </span>
                  </div>
                  <input
                    id="in-rh"
                    type="number"
                    step="0.1"
                    disabled={isReadOnlyForm}
                    value={rhStr}
                    onChange={(e) => setRhStr(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="in-shift"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Ca theo dõi hàng ngày
                </label>
                <select
                  id="in-shift"
                  disabled={isReadOnlyForm}
                  value={shift}
                  onChange={(e) => setShift(e.target.value as 'morning' | 'afternoon')}
                  className="w-full px-3 py-2 text-sm bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                >
                  <option value="morning">Ca sáng (08:00)</option>
                  <option value="afternoon">Ca chiều (14:00)</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {category === 'surface_micro' && (
          <div className="space-y-4">
            {renderLocationAndBscSelector(
              'surface_micro',
              selectedSurfaceLocations,
              setSelectedSurfaceLocations,
              selectedSurfaceBscs,
              setSelectedSurfaceBscs,
              true
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2">
                <label
                  htmlFor="in-surf-method"
                  className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700 mb-1.5"
                >
                  <span>Kỹ thuật lấy mẫu (HDVS 001 §4.2)</span>
                  {canManageCatalog && !isReadOnlyForm && (
                    <button
                      type="button"
                      data-testid="surf-method-catalog-link"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        jumpToInlineCatalog({
                          areaId: activeArea?.id,
                          focusField: 'surface_sampling_method',
                        });
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900 hover:underline whitespace-nowrap"
                    >
                      <span>Chọn ở mục 2</span>
                      <ChevronDown className="w-3 h-3 rotate-180" aria-hidden="true" />
                    </button>
                  )}
                </label>
                <input
                  id="in-surf-method"
                  type="text"
                  readOnly
                  value={syncedSurfaceMethod}
                  placeholder="Chọn kỹ thuật lấy mẫu ở mục 2 phía trên"
                  className="w-full px-3 py-2 text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-md focus:outline-none"
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <label htmlFor="in-surf-blank" className="text-xs font-medium text-slate-700">
                    Mẫu trắng Blank (CFU)
                  </label>
                  <span className="text-[11px] font-mono text-slate-500">YC: = 0</span>
                </div>
                <input
                  id="in-surf-blank"
                  type="number"
                  min="0"
                  disabled={isReadOnlyForm}
                  value={surfaceBlankCfuStr}
                  onChange={(e) => setSurfaceBlankCfuStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
            </div>

            {activeSurfaceSamplingPoints.length > 0 ? (
              <div className="space-y-4">
                <MonitoringMicroIndicatorsTable
                  section="surface_micro"
                  title="Tủ an toàn sinh học"
                  accent="teal"
                  readOnly={isReadOnlyForm}
                  samplingMethodLabel={surfaceBscMethodLabel}
                  hideGroupTagInHeader
                  testIdSuffix="bsc"
                  idSuffix="bsc"
                  emptyMessage="Chưa cấu hình Tủ an toàn sinh học cho khu vực này — bổ sung ở mục 1."
                  syncConfig={syncConfig}
                  recordedAt={recordedAt}
                  samplingLocations={surfacePointGroups.bscPoints}
                  tpcStr={surfaceTpcStr}
                  moldStr={surfaceMoldStr}
                  qualitativeResults={surfaceQualResults}
                  tpcByLocation={surfaceTpcByLoc}
                  moldByLocation={surfaceMoldByLoc}
                  qualitativeByLocation={surfaceQualByLoc}
                  mediaLots={surfaceMediaLots}
                  readingTimes={surfaceReadingTimes}
                  onChangeTpc={setSurfaceTpcStr}
                  onChangeMold={setSurfaceMoldStr}
                  onChangeQualitative={(paramName, detected) =>
                    setSurfaceQualResults((prev) => ({ ...prev, [paramName]: detected }))
                  }
                  onChangeTpcByLocation={(loc, val) =>
                    setSurfaceTpcByLoc((prev) => ({ ...prev, [loc]: val }))
                  }
                  onChangeMoldByLocation={(loc, val) =>
                    setSurfaceMoldByLoc((prev) => ({ ...prev, [loc]: val }))
                  }
                  onChangeQualitativeByLocation={(paramName, loc, detected) =>
                    setSurfaceQualByLoc((prev) => ({
                      ...prev,
                      [paramName]: { ...(prev[paramName] || {}), [loc]: detected },
                    }))
                  }
                  onChangeMediaLot={(paramName, lot) =>
                    setSurfaceMediaLots((prev) => ({ ...prev, [paramName]: lot }))
                  }
                  onChangeReadingTime={(paramName, val) =>
                    setSurfaceReadingTimes((prev) => ({ ...prev, [paramName]: val }))
                  }
                  onJumpToConfig={() =>
                    jumpToInlineCatalog({ areaId: activeArea?.id })
                  }
                />
                <MonitoringMicroIndicatorsTable
                  section="surface_micro"
                  title="Khu vực kiểm soát"
                  accent="slate"
                  readOnly={isReadOnlyForm}
                  samplingMethodLabel={surfaceControlMethodLabel}
                  hideGroupTagInHeader
                  testIdSuffix="control"
                  idSuffix="control"
                  emptyMessage="Chưa cấu hình vị trí Khu vực kiểm soát cho khu vực này — bổ sung ở mục 1."
                  syncConfig={syncConfig}
                  recordedAt={recordedAt}
                  samplingLocations={surfacePointGroups.controlAreaPoints}
                  tpcStr={surfaceTpcStr}
                  moldStr={surfaceMoldStr}
                  qualitativeResults={surfaceQualResults}
                  tpcByLocation={surfaceTpcByLoc}
                  moldByLocation={surfaceMoldByLoc}
                  qualitativeByLocation={surfaceQualByLoc}
                  mediaLots={surfaceMediaLots}
                  readingTimes={surfaceReadingTimes}
                  onChangeTpc={setSurfaceTpcStr}
                  onChangeMold={setSurfaceMoldStr}
                  onChangeQualitative={(paramName, detected) =>
                    setSurfaceQualResults((prev) => ({ ...prev, [paramName]: detected }))
                  }
                  onChangeTpcByLocation={(loc, val) =>
                    setSurfaceTpcByLoc((prev) => ({ ...prev, [loc]: val }))
                  }
                  onChangeMoldByLocation={(loc, val) =>
                    setSurfaceMoldByLoc((prev) => ({ ...prev, [loc]: val }))
                  }
                  onChangeQualitativeByLocation={(paramName, loc, detected) =>
                    setSurfaceQualByLoc((prev) => ({
                      ...prev,
                      [paramName]: { ...(prev[paramName] || {}), [loc]: detected },
                    }))
                  }
                  onChangeMediaLot={(paramName, lot) =>
                    setSurfaceMediaLots((prev) => ({ ...prev, [paramName]: lot }))
                  }
                  onChangeReadingTime={(paramName, val) =>
                    setSurfaceReadingTimes((prev) => ({ ...prev, [paramName]: val }))
                  }
                  onJumpToConfig={() =>
                    jumpToInlineCatalog({ areaId: activeArea?.id })
                  }
                />
              </div>
            ) : (
              <MonitoringMicroIndicatorsTable
                section="surface_micro"
                readOnly={isReadOnlyForm}
                syncConfig={syncConfig}
                recordedAt={recordedAt}
                samplingLocations={activeSurfaceSamplingPoints}
                tpcStr={surfaceTpcStr}
                moldStr={surfaceMoldStr}
                qualitativeResults={surfaceQualResults}
                tpcByLocation={surfaceTpcByLoc}
                moldByLocation={surfaceMoldByLoc}
                qualitativeByLocation={surfaceQualByLoc}
                mediaLots={surfaceMediaLots}
                readingTimes={surfaceReadingTimes}
                onChangeTpc={setSurfaceTpcStr}
                onChangeMold={setSurfaceMoldStr}
                onChangeQualitative={(paramName, detected) =>
                  setSurfaceQualResults((prev) => ({ ...prev, [paramName]: detected }))
                }
                onChangeTpcByLocation={(loc, val) =>
                  setSurfaceTpcByLoc((prev) => ({ ...prev, [loc]: val }))
                }
                onChangeMoldByLocation={(loc, val) =>
                  setSurfaceMoldByLoc((prev) => ({ ...prev, [loc]: val }))
                }
                onChangeQualitativeByLocation={(paramName, loc, detected) =>
                  setSurfaceQualByLoc((prev) => ({
                    ...prev,
                    [paramName]: { ...(prev[paramName] || {}), [loc]: detected },
                  }))
                }
                onChangeMediaLot={(paramName, lot) =>
                  setSurfaceMediaLots((prev) => ({ ...prev, [paramName]: lot }))
                }
                onChangeReadingTime={(paramName, val) =>
                  setSurfaceReadingTimes((prev) => ({ ...prev, [paramName]: val }))
                }
                onRemoveSamplingLocation={(loc) =>
                  unifiedConfig.removeSamplingPoint('surface_micro', stripExpandedPointSuffix(loc))
                }
                onJumpToConfig={() =>
                  jumpToInlineCatalog({ areaId: activeArea?.id })
                }
              />
            )}

            {syncConfig.qualitativeParameters.length === 0 && (
              <div>
                <label className="inline-flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={isReadOnlyForm}
                    checked={surfacePathogen}
                    onChange={(e) => setSurfacePathogen(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-rose-700 focus:ring-rose-600 disabled:opacity-50"
                  />
                  Phát hiện VSV gây bệnh hoặc DNA ngoại nhiễm (Tiêu chuẩn HDVS 001: Không được có)
                </label>
              </div>
            )}
          </div>
        )}

        {category === 'air_micro' && (
          <div className="space-y-4">
            {renderLocationAndBscSelector(
              'air_micro',
              selectedAirLocations,
              setSelectedAirLocations,
              selectedAirBscs,
              setSelectedAirBscs
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2">
                <label
                  htmlFor="in-air-method"
                  className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700 mb-1.5"
                >
                  <span>Kỹ thuật lấy mẫu</span>
                  {canManageCatalog && !isReadOnlyForm && (
                    <button
                      type="button"
                      data-testid="air-method-catalog-link"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setConfigPanelOpen(true);
                        window.setTimeout(() => {
                          configSectionRef.current?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'center',
                          });
                        }, 60);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900 hover:underline whitespace-nowrap"
                    >
                      <span>Chọn ở mục 1</span>
                      <ChevronDown className="w-3 h-3 rotate-180" aria-hidden="true" />
                    </button>
                  )}
                </label>
                <input
                  id="in-air-method"
                  type="text"
                  readOnly
                  value={syncedAirMethod}
                  placeholder="Chọn kỹ thuật lấy mẫu ở mục 1 phía trên"
                  className="w-full px-3 py-2 text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-md focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <label htmlFor="in-air-blank" className="text-xs font-medium text-slate-700">
                    Mẫu trắng Blank (CFU)
                  </label>
                  <span className="text-[11px] font-mono text-slate-500">YC: = 0</span>
                </div>
                <input
                  id="in-air-blank"
                  type="number"
                  min="0"
                  disabled={isReadOnlyForm}
                  value={blankCfuStr}
                  onChange={(e) => setBlankCfuStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
            </div>

            {activeAirSamplingPoints.length > 0 ? (
              <div className="space-y-4">
                <MonitoringMicroIndicatorsTable
                  section="air_micro"
                  title="Tủ an toàn sinh học"
                  accent="teal"
                  readOnly={isReadOnlyForm}
                  samplingMethodLabel={airBscMethodLabel}
                  hideGroupTagInHeader
                  testIdSuffix="bsc"
                  idSuffix="bsc"
                  emptyMessage="Chưa cấu hình Tủ an toàn sinh học cho khu vực này — bổ sung ở mục 1."
                  syncConfig={syncConfig}
                  airMethod={resolvedAirMethodKey}
                  recordedAt={recordedAt}
                  samplingLocations={airPointGroups.bscPoints}
                  tpcStr={airTpcStr}
                  moldStr={airMoldStr}
                  qualitativeResults={airQualResults}
                  tpcByLocation={airTpcByLoc}
                  moldByLocation={airMoldByLoc}
                  qualitativeByLocation={airQualByLoc}
                  mediaLots={airMediaLots}
                  readingTimes={airReadingTimes}
                  onChangeTpc={setAirTpcStr}
                  onChangeMold={setAirMoldStr}
                  onChangeQualitative={(paramName, detected) =>
                    setAirQualResults((prev) => ({ ...prev, [paramName]: detected }))
                  }
                  onChangeTpcByLocation={(loc, val) =>
                    setAirTpcByLoc((prev) => ({ ...prev, [loc]: val }))
                  }
                  onChangeMoldByLocation={(loc, val) =>
                    setAirMoldByLoc((prev) => ({ ...prev, [loc]: val }))
                  }
                  onChangeQualitativeByLocation={(paramName, loc, detected) =>
                    setAirQualByLoc((prev) => ({
                      ...prev,
                      [paramName]: { ...(prev[paramName] || {}), [loc]: detected },
                    }))
                  }
                  onChangeMediaLot={(paramName, lot) =>
                    setAirMediaLots((prev) => ({ ...prev, [paramName]: lot }))
                  }
                  onChangeReadingTime={(paramName, val) =>
                    setAirReadingTimes((prev) => ({ ...prev, [paramName]: val }))
                  }
                  onJumpToConfig={() =>
                    jumpToInlineCatalog({ areaId: activeArea?.id })
                  }
                />
                <MonitoringMicroIndicatorsTable
                  section="air_micro"
                  title="Khu vực kiểm soát"
                  accent="slate"
                  readOnly={isReadOnlyForm}
                  samplingMethodLabel={airControlMethodLabel}
                  hideGroupTagInHeader
                  testIdSuffix="control"
                  idSuffix="control"
                  emptyMessage="Chưa cấu hình vị trí Khu vực kiểm soát cho khu vực này — bổ sung ở mục 1."
                  syncConfig={syncConfig}
                  airMethod={resolvedAirMethodKey}
                  recordedAt={recordedAt}
                  samplingLocations={airPointGroups.controlAreaPoints}
                  tpcStr={airTpcStr}
                  moldStr={airMoldStr}
                  qualitativeResults={airQualResults}
                  tpcByLocation={airTpcByLoc}
                  moldByLocation={airMoldByLoc}
                  qualitativeByLocation={airQualByLoc}
                  mediaLots={airMediaLots}
                  readingTimes={airReadingTimes}
                  onChangeTpc={setAirTpcStr}
                  onChangeMold={setAirMoldStr}
                  onChangeQualitative={(paramName, detected) =>
                    setAirQualResults((prev) => ({ ...prev, [paramName]: detected }))
                  }
                  onChangeTpcByLocation={(loc, val) =>
                    setAirTpcByLoc((prev) => ({ ...prev, [loc]: val }))
                  }
                  onChangeMoldByLocation={(loc, val) =>
                    setAirMoldByLoc((prev) => ({ ...prev, [loc]: val }))
                  }
                  onChangeQualitativeByLocation={(paramName, loc, detected) =>
                    setAirQualByLoc((prev) => ({
                      ...prev,
                      [paramName]: { ...(prev[paramName] || {}), [loc]: detected },
                    }))
                  }
                  onChangeMediaLot={(paramName, lot) =>
                    setAirMediaLots((prev) => ({ ...prev, [paramName]: lot }))
                  }
                  onChangeReadingTime={(paramName, val) =>
                    setAirReadingTimes((prev) => ({ ...prev, [paramName]: val }))
                  }
                  onJumpToConfig={() =>
                    jumpToInlineCatalog({ areaId: activeArea?.id })
                  }
                />
              </div>
            ) : (
              <MonitoringMicroIndicatorsTable
                section="air_micro"
                readOnly={isReadOnlyForm}
                syncConfig={syncConfig}
                airMethod={resolvedAirMethodKey}
                recordedAt={recordedAt}
                samplingLocations={activeAirSamplingPoints}
                tpcStr={airTpcStr}
                moldStr={airMoldStr}
                qualitativeResults={airQualResults}
                tpcByLocation={airTpcByLoc}
                moldByLocation={airMoldByLoc}
                qualitativeByLocation={airQualByLoc}
                mediaLots={airMediaLots}
                readingTimes={airReadingTimes}
                onChangeTpc={setAirTpcStr}
                onChangeMold={setAirMoldStr}
                onChangeQualitative={(paramName, detected) =>
                  setAirQualResults((prev) => ({ ...prev, [paramName]: detected }))
                }
                onChangeTpcByLocation={(loc, val) =>
                  setAirTpcByLoc((prev) => ({ ...prev, [loc]: val }))
                }
                onChangeMoldByLocation={(loc, val) =>
                  setAirMoldByLoc((prev) => ({ ...prev, [loc]: val }))
                }
                onChangeQualitativeByLocation={(paramName, loc, detected) =>
                  setAirQualByLoc((prev) => ({
                    ...prev,
                    [paramName]: { ...(prev[paramName] || {}), [loc]: detected },
                  }))
                }
                onChangeMediaLot={(paramName, lot) =>
                  setAirMediaLots((prev) => ({ ...prev, [paramName]: lot }))
                }
                onChangeReadingTime={(paramName, val) =>
                  setAirReadingTimes((prev) => ({ ...prev, [paramName]: val }))
                }
                onRemoveSamplingLocation={(loc) =>
                  unifiedConfig.removeSamplingPoint('air_micro', stripExpandedPointSuffix(loc))
                }
                onJumpToConfig={() =>
                  jumpToInlineCatalog({ areaId: activeArea?.id })
                }
              />
            )}

            {(syncConfig.qualitativeParameters.length === 0 ||
              resolvedAirMethodKey === 'dna_check') && (
              <div>
                <label className="inline-flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={isReadOnlyForm}
                    checked={airPathogen}
                    onChange={(e) => setAirPathogen(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-rose-700 focus:ring-rose-600 disabled:opacity-50"
                  />
                  Phát hiện VSV gây bệnh / DNA ngoại nhiễm trong không khí
                </label>
              </div>
            )}
          </div>
        )}

        {category === 'uv_efficacy' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="in-uv-strain-atcc"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Chủng chuẩn — Mã ATCC
                </label>
                <input
                  id="in-uv-strain-atcc"
                  type="text"
                  disabled={isReadOnlyForm}
                  list="monitoring-uv-atcc-list"
                  value={uvStrainAtccCode}
                  onChange={(e) => setUvStrainAtccCode(e.target.value)}
                  placeholder="VD: K. aerogenes ATCC 13048"
                  className="w-full px-3 py-2 text-sm bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
                <datalist id="monitoring-uv-atcc-list">
                  {PRESET_UV_STRAIN_ATCC_CODES.map((code) => (
                    <option key={code} value={code} />
                  ))}
                </datalist>
              </div>
              <div>
                <label
                  htmlFor="in-uv-strain-lab"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Chủng chuẩn — Mã PTN
                </label>
                <input
                  id="in-uv-strain-lab"
                  type="text"
                  disabled={isReadOnlyForm}
                  value={uvStrainLabCode}
                  onChange={(e) => setUvStrainLabCode(e.target.value)}
                  placeholder="VD: PTN-VSCĐ-01"
                  className="w-full px-3 py-2 text-sm font-mono bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
              <div>
                <label
                  htmlFor="in-uv-pca-lot"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Môi trường PCA — Số lô
                </label>
                <input
                  id="in-uv-pca-lot"
                  type="text"
                  disabled={isReadOnlyForm}
                  value={uvPcaLotNumber}
                  onChange={(e) => setUvPcaLotNumber(e.target.value)}
                  placeholder="VD: LOT-PCA-2601"
                  className="w-full px-3 py-2 text-sm font-mono bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
            </div>

            {hasUvConfiguredItems ? (
              <div className="space-y-4">
                <MonitoringUvResultsTable
                  title="Khu vực kiểm tra"
                  accent="slate"
                  testIdKey="control"
                  readOnly={isReadOnlyForm}
                  items={uvControlItems}
                  entries={uvEntriesByItem}
                  limits={syncConfig.uvLimits}
                  emptyMessage="Chưa cấu hình Khu vực kiểm tra cho đèn UV — bổ sung ở mục 1."
                  onChangeEntry={handleUpdateUvEntry}
                  onJumpToConfig={() => jumpToInlineCatalog({ areaId: activeArea?.id })}
                />
                <MonitoringUvResultsTable
                  title="Tủ an toàn sinh học"
                  accent="teal"
                  testIdKey="bsc"
                  readOnly={isReadOnlyForm}
                  items={uvBscItems}
                  entries={uvEntriesByItem}
                  limits={syncConfig.uvLimits}
                  emptyMessage="Chưa cấu hình Tủ an toàn sinh học cho đèn UV — bổ sung ở mục 1."
                  onChangeEntry={handleUpdateUvEntry}
                  onJumpToConfig={() => jumpToInlineCatalog({ areaId: activeArea?.id })}
                />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="in-uv-code"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Mã bóng đèn UV / Tủ ATSH
                    </label>
                    <input
                      id="in-uv-code"
                      type="text"
                      disabled={isReadOnlyForm}
                      list="catalog-uv-list"
                      value={uvLampCode}
                      onChange={(e) => setUvLampCode(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                    />
                    <datalist id="catalog-uv-list">
                      {syncConfig.bscCodes.map((code) => (
                        <option key={`bsc-${code}`} value={code} />
                      ))}
                      {equipment
                        .filter((e) => e.equipmentKind === 'uv_lamp')
                        .map((e) => (
                          <option key={e.id} value={e.code}>
                            {e.name}
                          </option>
                        ))}
                    </datalist>
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label htmlFor="in-uv-hours" className="text-xs font-medium text-slate-700">
                        Số giờ đã sử dụng bóng (giờ)
                      </label>
                      {syncConfig.uvLimits.maxLampHours !== null &&
                        syncConfig.uvLimits.maxLampHours !== undefined && (
                          <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                            Ngưỡng: ≤ {syncConfig.uvLimits.maxLampHours} giờ
                          </span>
                        )}
                    </div>
                    <input
                      id="in-uv-hours"
                      type="number"
                      min="0"
                      disabled={isReadOnlyForm}
                      value={uvHoursStr}
                      onChange={(e) => setUvHoursStr(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label
                        htmlFor="in-uv-a1"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Đĩa đối chứng A1 (CFU)
                      </label>
                      <input
                        id="in-uv-a1"
                        type="number"
                        min="0"
                        disabled={isReadOnlyForm}
                        value={uvA1Str}
                        onChange={(e) => setUvA1Str(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="in-uv-a2"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Đĩa đối chứng A2 (CFU)
                      </label>
                      <input
                        id="in-uv-a2"
                        type="number"
                        min="0"
                        disabled={isReadOnlyForm}
                        value={uvA2Str}
                        onChange={(e) => setUvA2Str(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="in-uv-b1"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Đĩa chiếu UV B1 (CFU)
                      </label>
                      <input
                        id="in-uv-b1"
                        type="number"
                        min="0"
                        disabled={isReadOnlyForm}
                        value={uvB1Str}
                        onChange={(e) => setUvB1Str(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="in-uv-b2"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Đĩa chiếu UV B2 (CFU)
                      </label>
                      <input
                        id="in-uv-b2"
                        type="number"
                        min="0"
                        disabled={isReadOnlyForm}
                        value={uvB2Str}
                        onChange={(e) => setUvB2Str(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                      />
                    </div>
                  </div>

                  {uvLiveCalc && (
                    <div
                      data-testid="uv-live-calc-strip"
                      className="grid grid-cols-3 divide-x divide-slate-200 rounded-md border border-slate-200 bg-slate-50/70 text-xs"
                    >
                      <div className="px-3.5 py-2">
                        <div className="text-[11px] text-slate-500">Trung bình đối chứng (A)</div>
                        <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                          {uvLiveCalc.meanA.toFixed(1)}{' '}
                          <span className="text-[11px] font-normal text-slate-500">CFU</span>
                        </div>
                      </div>
                      <div className="px-3.5 py-2">
                        <div className="text-[11px] text-slate-500">Trung bình chiếu UV (B)</div>
                        <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                          {uvLiveCalc.meanB.toFixed(1)}{' '}
                          <span className="text-[11px] font-normal text-slate-500">CFU</span>
                        </div>
                      </div>
                      <div className="px-3.5 py-2">
                        <div className="text-[11px] text-slate-500">
                          Hiệu suất diệt khuẩn (YC ≥ {syncConfig.uvLimits.minReductionPct}%)
                        </div>
                        <div
                          className={`mt-0.5 font-mono font-semibold tabular-nums ${
                            uvLiveCalc.reductionPct >= syncConfig.uvLimits.minReductionPct
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                          }`}
                        >
                          {uvLiveCalc.reductionPct.toFixed(1)}%
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* Notes */}
        <div>
          <label htmlFor="mon-notes" className="block text-xs font-medium text-slate-700 mb-1.5">
            Ghi chú bổ sung
          </label>
          <input
            id="mon-notes"
            type="text"
            disabled={isReadOnlyForm}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Nhập ghi chú hiện trường (nếu có)..."
            className="w-full px-3 py-2 text-sm bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
          />
        </div>

        {/* Real-time Threshold Evaluation Preview */}
        {liveEval && (
          <div
            data-testid="live-evaluation-preview"
            className={`p-4 rounded-md border ${
              liveEval.status === 'pass'
                ? 'bg-emerald-50/70 border-emerald-200'
                : 'bg-rose-50/80 border-rose-200'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2">
                {liveEval.status === 'pass' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" aria-hidden="true" />
                )}
                <span
                  className={`text-sm font-semibold whitespace-nowrap shrink-0 ${
                    liveEval.status === 'pass' ? 'text-emerald-900' : 'text-rose-900'
                  }`}
                >
                  Đánh giá: {liveEval.status === 'pass' ? 'ĐẠT' : 'KHÔNG ĐẠT — TỰ ĐỘNG KÍCH HOẠT CAPA'}
                </span>
              </div>
              <span className="text-xs font-mono text-slate-600 tabular-nums">
                Ngưỡng: {liveEval.thresholdText}
              </span>
            </div>
            <div className="mt-2 text-xs font-mono text-slate-800 tabular-nums">
              Kết quả: {liveEval.summaryText}
            </div>
            {(syncConfig.activeAcceptancePresetLabel ||
              (activeTab === 'uv_efficacy' && syncConfig.acceptanceCriteria)) && (
              <div
                data-testid="live-eval-ref-acceptance"
                className="mt-1 text-[11px] text-slate-600"
              >
                <span className="font-medium text-slate-700">
                  Mức chấp nhận tham chiếu ({activeArea?.code || 'khu vực'}):{' '}
                </span>
                <span className="font-mono tabular-nums">
                  {syncConfig.activeAcceptancePresetLabel || syncConfig.acceptanceCriteria}
                </span>
              </div>
            )}
            {liveEval.violationDetails && (
              <div className="mt-1.5 text-xs text-rose-800">
                Chi tiết: {liveEval.violationDetails}
              </div>
            )}
            {liveEval.status === 'fail' && liveEval.recommendedActions.length > 0 && (
              <div className="mt-2 pt-2 border-t border-rose-200/80 text-xs text-rose-900">
                <span className="font-semibold">
                  {syncConfig.exceedanceAction
                    ? 'Biện pháp xử lý theo Danh mục dữ liệu: '
                    : 'Khuyến nghị khắc phục theo SOP: '}
                </span>
                {liveEval.recommendedActions[0]}
              </div>
            )}
          </div>
        )}

          </div>

        {formError && (
          <div role="alert" className="text-sm text-rose-700 font-medium">
            {formError}
          </div>
        )}

        {submitBanner && (
          <div
            role="status"
            className={`p-3.5 rounded-md border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm ${
              submitBanner.type === 'pass'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <span>{submitBanner.text}</span>
            {submitBanner.capaId && (
              <button
                type="button"
                onClick={() => onOpenCapa(submitBanner.capaId!)}
                className="text-xs font-semibold text-rose-800 underline hover:text-rose-950 whitespace-nowrap shrink-0"
              >
                Mở phiếu {submitBanner.capaId}
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            data-testid="monitoring-print-draft-btn"
            disabled={!activeArea || !liveEval}
            onClick={handleOpenDraftPrint}
            title={
              !activeArea || !liveEval
                ? 'Nhập kết quả đo để xem trước và in phiếu ghi nhận'
                : 'Xem trước và in phiếu ghi nhận theo biểu mẫu A4'
            }
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 disabled:opacity-50 disabled:hover:bg-teal-50 rounded-md transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>In phiếu ghi nhận</span>
          </button>
          <button
            type="submit"
            disabled={submitting || isReadOnlyForm}
            title={
              !canRecordLogs
                ? 'Vai trò hiện tại ở chế độ chỉ xem'
                : isReadOnlyForm
                  ? 'Hạng mục hoặc khu vực này ngoài phạm vi được phân quyền'
                  : undefined
            }
            className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
          >
            {!canRecordLogs
              ? 'Chế độ chỉ xem (Không có quyền lưu)'
              : isReadOnlyForm
                ? 'Chỉ xem (Ngoài phạm vi phân quyền)'
                : submitting
                  ? 'Đang lưu hồ sơ...'
                  : liveEval?.status === 'fail'
                    ? 'Lưu hồ sơ & Tạo cảnh báo CAPA'
                    : 'Lưu hồ sơ kiểm soát'}
          </button>
        </div>
        </form>

        {/* Integrated Collapsible Area Directory & KPIs inside the SAME unified card */}
        {catalogExpanded &&
          hasEmbeddedCatalog &&
          onUpsertArea &&
          onDeleteArea &&
          onUpsertEquipment &&
          onDeleteEquipment &&
          onUpsertPersonnel &&
          onDeletePersonnel && (
            <div
              ref={catalogSectionRef}
              data-testid="integrated-catalog-section"
              className="border-t border-slate-200 p-4 sm:p-5 bg-slate-50/50 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Danh mục khu vực, thiết bị &amp; nhân sự — {activeProtocolTab.label}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Tìm kiếm, lọc, thêm/sửa/xóa khu vực hoặc bấm &ldquo;Chọn đo&rdquo; để nạp ngay vào phiếu phía trên.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="toggle-integrated-catalog-btn"
                  onClick={() => setCatalogExpanded(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 bg-white border border-slate-300 hover:border-teal-600 hover:text-teal-800 rounded-md"
                >
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Thu gọn</span>
                </button>
              </div>
              <DataCatalogView
                areas={areas}
                equipment={equipment}
                personnel={personnel}
                standards={standards}
                scopedCategory={activeTab}
                embedded
                selectedAreaId={areaId}
                focusTarget={inlineCatalogFocus}
                onConsumeFocusTarget={() => setInlineCatalogFocus(null)}
                onUpsertArea={onUpsertArea}
                onDeleteArea={onDeleteArea}
                onUpsertEquipment={onUpsertEquipment}
                onDeleteEquipment={onDeleteEquipment}
                onUpsertPersonnel={onUpsertPersonnel}
                onDeletePersonnel={onDeletePersonnel}
                onUpsertStandard={onUpsertStandard}
                onDeleteStandard={onDeleteStandard}
                onResetStandards={onResetStandards}
                canManageCatalog={canManageCatalog}
                onSelectAreaForMonitoring={(nextAreaId) => {
                  setAreaId(nextAreaId);
                  recordingFormRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start',
                  });
                }}
              />
            </div>
          )}
      </div>

      {/* Complete Searchable Monitoring Logbook */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Nhật ký Kiểm soát Điều kiện Tiện nghi
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hiển thị {filteredLogs.length} / {logs.length} bản ghi lưu trữ theo ISO/IEC 17025
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm khu vực, biểu mẫu, người đo..."
                aria-label="Tìm kiếm nhật ký kiểm soát"
                className="pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-56 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
            </div>

            <select
              value={filterLaboCode}
              data-testid="logbook-labo-filter"
              onChange={(e) => {
                const nextLabo = e.target.value;
                setFilterLaboCode(nextLabo);
                setFilterAreaKey('all');
              }}
              aria-label="Lọc theo tên Labo"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
            >
              <option value="all">Tất cả Labo</option>
              {logbookLaboOptions.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>

            <select
              value={filterAreaKey}
              data-testid="logbook-area-filter"
              onChange={(e) => setFilterAreaKey(e.target.value)}
              aria-label="Lọc theo Khu vực/Thiết bị"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-700 max-w-[240px] focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
            >
              <option value="all">Tất cả Khu vực/Thiết bị</option>
              {logbookAreaOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              value={filterCategory}
              onChange={(e) => {
                setFilterCategory(e.target.value as 'all' | MonitoringCategory);
              }}
              aria-label="Lọc theo hạng mục kiểm soát"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
            >
              <option value="all">Mọi hạng mục</option>
              {logbookCategoryOptions.map((tab) => (
                <option key={tab.id} value={tab.id}>
                  {tab.label} ({tab.code})
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              {(
                [
                  ['all', 'Tất cả'],
                  ['pass', 'Đạt'],
                  ['fail', 'Không đạt'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setFilterStatus(val)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    filterStatus === val ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              data-testid="monitoring-month-filter"
              aria-label="Lọc theo tháng kiểm soát"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
            >
              <option value="all">Mọi tháng</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabelVi(m)}
                </option>
              ))}
            </select>

            <button
              type="button"
              data-testid="monitoring-print-monthly-btn"
              onClick={() => setShowMonthlyPrintModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              In / Lưu PDF (A4)
            </button>

          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse" data-testid="monitoring-logbook-table">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4 whitespace-nowrap">Thời điểm</th>
                <th className="py-3 px-4 whitespace-nowrap">Labo</th>
                <th className="py-3 px-4">Khu vực / Thiết bị</th>
                <th className="py-3 px-4">Kết quả đo</th>
                <th className="py-3 px-4">Ngưỡng chấp nhận</th>
                <th className="py-3 px-4 whitespace-nowrap">Đánh giá</th>
                <th className="py-3 px-4 whitespace-nowrap">Người thực hiện</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    Không tìm thấy bản ghi nào khớp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const freq =
                    typeof log.metrics?.frequency === 'string' ? log.metrics.frequency : '';
                  const locs =
                    typeof log.metrics?.locations === 'string' ? log.metrics.locations : '';
                  const eqCode =
                    typeof log.metrics?.equipmentCode === 'string' ? log.metrics.equipmentCode : '';
                  const mediaLotsText =
                    typeof log.metrics?.mediaLots === 'string' ? log.metrics.mediaLots : '';
                  const readingTimesText =
                    typeof log.metrics?.readingTimes === 'string' ? log.metrics.readingTimes : '';
                  const indicatorEvaluationsText =
                    typeof log.metrics?.indicatorEvaluations === 'string'
                      ? log.metrics.indicatorEvaluations
                      : '';
                  const matchedArea = areaById.get(log.areaId);
                  const laboName = matchedArea
                    ? resolveAreaLaboCode(matchedArea)
                    : log.labType === 'chem'
                      ? 'HCCĐ'
                      : 'VSCĐ';
                  const displayPerformer =
                    resolveAreaConfiguredPerformer(matchedArea, log.category) || log.recordedBy;
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {log.recordedAt.replace('T', ' ').slice(0, 16)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-xs font-medium text-slate-800">{laboName}</div>
                        <div className="text-[11px] font-mono text-slate-500">{log.formCode}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{log.areaName}</div>
                        {(eqCode ||
                          locs ||
                          freq ||
                          mediaLotsText ||
                          readingTimesText ||
                          indicatorEvaluationsText) && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {[
                              eqCode ? `TB: ${eqCode}` : '',
                              locs,
                              mediaLotsText ? `Lô MT: ${mediaLotsText}` : '',
                              readingTimesText ? `Ngày đọc KQ: ${readingTimesText}` : '',
                              indicatorEvaluationsText ? `ĐG: ${indicatorEvaluationsText}` : '',
                              freq,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                        {log.notes && <div className="text-xs text-slate-500 mt-0.5">{log.notes}</div>}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-800 tabular-nums">
                        {log.summaryText}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{log.thresholdText}</td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs font-semibold">
                        {log.status === 'pass' ? (
                          <span className="text-emerald-700">● Đạt</span>
                        ) : (
                          <span className="text-rose-700">✖ Không đạt</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        <div>{displayPerformer}</div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {log.capaId && (
                            <button
                              type="button"
                              onClick={() => onOpenCapa(log.capaId)}
                              className="text-xs font-mono font-medium text-rose-700 hover:underline"
                            >
                              CAPA
                            </button>
                          )}
                          <button
                            type="button"
                            data-testid={`print-log-btn-${log.id}`}
                            onClick={() =>
                              setRecordPrintTarget({
                                log,
                                isDraft: false,
                              })
                            }
                            aria-label={`In phiếu kết quả ${log.id}`}
                            title="In phiếu kết quả A4"
                            className="p-1 text-slate-500 hover:text-teal-700 transition-colors"
                          >
                            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          {(() => {
                            const canEditThisLog = effectivePermissions
                              ? canEditLogForPermissions(log, areas, effectivePermissions)
                              : canRecordLogs;
                            if (canEditThisLog && onUpdateLog) {
                              return (
                                <button
                                  type="button"
                                  data-testid={`edit-log-btn-${log.id}`}
                                  onClick={() => openEditLogModal(log)}
                                  aria-label={`Điều chỉnh bản ghi ${log.id}`}
                                  title="Điều chỉnh bản ghi"
                                  className="p-1 text-slate-500 hover:text-teal-700 transition-colors"
                                >
                                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              );
                            }
                            return (
                              <span
                                data-testid={`readonly-log-badge-${log.id}`}
                                className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400"
                              >
                                <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                                Chỉ xem
                              </span>
                            );
                          })()}
                          {canDeleteLogs && (
                            <button
                              type="button"
                              onClick={() => onDeleteLog(log.id)}
                              aria-label={`Xóa bản ghi ${log.id}`}
                              className="p-1 text-slate-400 hover:text-rose-700 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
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
      </section>
      </>
      )}
      </>
      )}

      {showMonthlyPrintModal && (
        <MonthlyPrintReportModal
          logs={logs}
          capas={capas}
          areas={areas}
          standards={standards}
          initialMonth={filterMonth}
          initialScopeMode={
            filterAreaKey !== 'all'
              ? 'area'
              : filterLaboCode !== 'all'
                ? 'labo'
                : 'all'
          }
          initialLaboCode={filterLaboCode}
          initialAreaKey={filterAreaKey}
          initialSearchTerm={searchTerm}
          initialCategory={filterCategory}
          initialStatus={filterStatus}
          defaultPreparedBy={_defaultAnalystName}
          onClose={() => setShowMonthlyPrintModal(false)}
        />
      )}

      {recordPrintTarget && (
        <RecordPrintFormModal
          log={recordPrintTarget.log}
          capa={
            recordPrintTarget.log.capaId
              ? capas.find((c) => c.id === recordPrintTarget.log.capaId) || null
              : null
          }
          area={areas.find((a) => a.id === recordPrintTarget.log.areaId) || null}
          isDraft={recordPrintTarget.isDraft}
          uvEvaluatedItems={recordPrintTarget.uvEvaluatedItems}
          uvLimitsText={recordPrintTarget.uvLimitsText}
          onClose={() => setRecordPrintTarget(null)}
        />
      )}
      {editingLog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={() => {
            if (!savingLogEdit) setEditingLog(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-log-modal-title"
            data-testid="edit-log-modal"
            className="w-full max-w-lg bg-white rounded-lg border border-slate-200 shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 id="edit-log-modal-title" className="text-sm font-semibold text-slate-900">
                  Điều chỉnh bản ghi {editingLog.formCode}
                </h3>
                <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                  Mã: {editingLog.id} · {editingLog.areaName}
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng hộp thoại điều chỉnh"
                disabled={savingLogEdit}
                onClick={() => setEditingLog(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveLogEdit} className="p-5 space-y-4">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs space-y-1">
                <div className="font-mono text-slate-800">{editingLog.summaryText}</div>
                <div className="text-slate-500">
                  Đánh giá: {editingLog.status === 'pass' ? 'ĐẠT' : 'KHÔNG ĐẠT'} · Ngưỡng:{' '}
                  {editingLog.thresholdText}
                </div>
              </div>

              {effectivePermissions?.role === 'admin' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="edit-log-recorded-by"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Người thực hiện
                    </label>
                    <input
                      id="edit-log-recorded-by"
                      type="text"
                      list="monitoring-performer-list"
                      value={editLogRecordedBy}
                      onChange={(e) => setEditLogRecordedBy(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="edit-log-recorded-at"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Thời điểm ghi nhận
                    </label>
                    <input
                      id="edit-log-recorded-at"
                      type="datetime-local"
                      value={editLogRecordedAt}
                      onChange={(e) => setEditLogRecordedAt(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="edit-log-notes"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Ghi chú điều chỉnh / hiện trường
                </label>
                <textarea
                  id="edit-log-notes"
                  data-testid="edit-log-notes-input"
                  rows={3}
                  value={editLogNotes}
                  onChange={(e) => setEditLogNotes(e.target.value)}
                  placeholder="Nhập ghi chú bổ sung hoặc lý do điều chỉnh theo ISO/IEC 17025..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
                {effectivePermissions?.role !== 'admin' && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Theo chuẩn lưu vết ISO/IEC 17025, vai trò Nhân viên chỉ được bổ sung hoặc điều chỉnh ghi chú trên bản ghi được phân quyền; số liệu gốc được giữ nguyên.
                  </p>
                )}
              </div>

              {editLogError && (
                <div role="alert" className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded px-3 py-2">
                  {editLogError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={savingLogEdit}
                  onClick={() => setEditingLog(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  data-testid="save-log-edit-btn"
                  disabled={savingLogEdit}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-50"
                >
                  {savingLogEdit ? 'Đang lưu...' : 'Lưu điều chỉnh'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
