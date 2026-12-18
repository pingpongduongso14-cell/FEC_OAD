import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import {
  buildMonitoringCatalogOptions,
  collectUniqueAssignmentNames,
  PRESET_UV_STRAIN_ATCC_CODES,
  resolveAirMethodKey,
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
  CapaTicket,
  CatalogStandardItem,
  EvaluationResult,
  LabAreaConfig,
  LabEquipmentItem,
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
import {
  aggregateLocationNumericValues,
  applySyncedEvaluationOverrides,
  extractAreaControlItemSyncConfig,
  MicroIndicatorEvaluationOverride,
} from '../domain/monitoringSync';
import {
  DEFAULT_AIR_SAMPLING_METHOD_OPTIONS,
  DEFAULT_SURFACE_SAMPLING_METHOD_OPTIONS,
  loadManagedFieldOptions,
} from '../domain/managedFieldOptions';
import { MonitoringMicroIndicatorsTable } from './MonitoringMicroIndicatorsTable';

interface MonitoringEntryViewProps {
  logs: MonitoringLog[];
  capas?: CapaTicket[];
  areas?: LabAreaConfig[];
  equipment?: LabEquipmentItem[];
  personnel?: LabPersonnelItem[];
  standards?: CatalogStandardItem[];
  initialCategory?: MonitoringCategory;
  initialAreaId?: string;
  defaultAnalystName: string;
  onRecordLog: (
    draft: Omit<MonitoringLog, 'id' | 'ownerId' | 'capaId'>,
    evaluation: EvaluationResult
  ) => Promise<{ log: MonitoringLog; capa: { id: string } | null }>;
  onDeleteLog: (logId: string) => Promise<void>;
  onDeleteLogsByCategory?: (
    category: MonitoringCategory
  ) => Promise<{ deletedLogs: number; deletedCapas: number }>;
  canRecordLogs?: boolean;
  canDeleteLogs?: boolean;
  onOpenCapa: (capaId: string) => void;
  onOpenCatalog?: (subTab?: 'areas' | 'equipment') => void;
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
  initialCategory = 'temp_rh',
  initialAreaId,
  defaultAnalystName: _defaultAnalystName,
  onRecordLog,
  onDeleteLog,
  onDeleteLogsByCategory,
  canRecordLogs = true,
  canDeleteLogs = true,
  onOpenCapa,
  onOpenCatalog,
}: MonitoringEntryViewProps) {
  type ProtocolTabId = 'temp_rh' | 'surface_micro' | 'air_micro' | 'uv_efficacy';
  const safeInitialCategory: ProtocolTabId =
    initialCategory === 'chem_comfort' ? 'temp_rh' : initialCategory;
  const [activeTab, setActiveTab] = useState<ProtocolTabId>(safeInitialCategory);
  const category: MonitoringCategory = activeTab;
  const [recordedAt, setRecordedAt] = useState<string>(getLocalDatetimeNow);
  const [recordedBy, setRecordedBy] = useState<string>('');
  const [approverName, setApproverName] = useState<string>('');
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
    if (initialAreaId && areas.some((a) => a.id === initialAreaId)) {
      return initialAreaId;
    }
    return catalogGroups.matchingAreas[0]?.id || areas[0]?.id || LAB_AREAS[0].id;
  });

  useEffect(() => {
    setActiveTab(
      (initialCategory === 'chem_comfort' ? 'temp_rh' : initialCategory) as ProtocolTabId
    );
  }, [initialCategory]);

  useEffect(() => {
    if (initialAreaId && areas.some((a) => a.id === initialAreaId)) {
      setAreaId(initialAreaId);
    } else if (
      !areaId.startsWith('eq::') &&
      !catalogGroups.matchingAreas.some((a) => a.id === areaId) &&
      !areas.some((a) => a.id === areaId)
    ) {
      setAreaId(catalogGroups.matchingAreas[0]?.id || areas[0]?.id || LAB_AREAS[0].id);
    } else if (areaId.startsWith('eq::')) {
      setAreaId(catalogGroups.matchingAreas[0]?.id || areas[0]?.id || LAB_AREAS[0].id);
    }
  }, [category, catalogGroups.matchingAreas, initialAreaId, areaId, areas]);

  const resolvedTarget = useMemo(
    () => resolveMonitoringTarget(areaId, areas, equipment, category),
    [areaId, areas, equipment, category]
  );

  const activeArea = resolvedTarget.area;

  // Temp & RH state
  const [tempStr, setTempStr] = useState<string>('22.5');
  const [rhStr, setRhStr] = useState<string>('56.0');
  const [shift, setShift] = useState<'morning' | 'afternoon'>('morning');

  const surfaceSamplingOptions = useMemo(
    () =>
      loadManagedFieldOptions(
        'surface_sampling_method',
        DEFAULT_SURFACE_SAMPLING_METHOD_OPTIONS
      ),
    [areas, activeTab]
  );
  const airSamplingOptions = useMemo(
    () => loadManagedFieldOptions('air_sampling_method', DEFAULT_AIR_SAMPLING_METHOD_OPTIONS),
    [areas, activeTab]
  );

  // Protocol 4.2: Surface Micro state
  const [surfaceMethod, setSurfaceMethod] = useState<string>(
    () => surfaceSamplingOptions[0] || DEFAULT_SURFACE_SAMPLING_METHOD_OPTIONS[0] || ''
  );
  const [samplePointsStr, setSamplePointsStr] = useState<string>('3');
  const [surfaceTpcStr, setSurfaceTpcStr] = useState<string>('0');
  const [surfaceMoldStr, setSurfaceMoldStr] = useState<string>('0');
  const [surfacePathogen, setSurfacePathogen] = useState<boolean>(false);
  const [surfaceQualResults, setSurfaceQualResults] = useState<Record<string, boolean>>({});
  const [surfaceTpcByLoc, setSurfaceTpcByLoc] = useState<Record<string, string>>({});
  const [surfaceMoldByLoc, setSurfaceMoldByLoc] = useState<Record<string, string>>({});
  const [surfaceQualByLoc, setSurfaceQualByLoc] = useState<Record<string, Record<string, boolean>>>({});
  const [surfaceMediaLots, setSurfaceMediaLots] = useState<Record<string, string>>({});
  const [surfaceReadingTimes, setSurfaceReadingTimes] = useState<Record<string, string>>({});
  const [surfaceEvalOverrides, setSurfaceEvalOverrides] = useState<
    Record<string, MicroIndicatorEvaluationOverride>
  >({});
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
  const [airEvalOverrides, setAirEvalOverrides] = useState<
    Record<string, MicroIndicatorEvaluationOverride>
  >({});
  const [selectedAirLocations, setSelectedAirLocations] = useState<string[]>([]);
  const [selectedAirBscs, setSelectedAirBscs] = useState<string[]>([]);

  // Protocol 5: UV Efficacy state (BHVS 001/3)
  const [uvLampCode, setUvLampCode] = useState<string>('UV-CAY-01');
  const [uvStrainAtccCode, setUvStrainAtccCode] = useState<string>('K. aerogenes ATCC 13048');
  const [uvStrainLabCode, setUvStrainLabCode] = useState<string>('');
  const [uvPcaLotNumber, setUvPcaLotNumber] = useState<string>('');
  const [uvA1Str, setUvA1Str] = useState<string>('220');
  const [uvA2Str, setUvA2Str] = useState<string>('230');
  const [uvB1Str, setUvB1Str] = useState<string>('12');
  const [uvB2Str, setUvB2Str] = useState<string>('14');
  const [uvHoursStr, setUvHoursStr] = useState<string>('1450');
  const [selectedUvLocations, setSelectedUvLocations] = useState<string[]>([]);
  const [selectedUvBscs, setSelectedUvBscs] = useState<string[]>([]);

  const resolvedAirMethodKey = useMemo(() => resolveAirMethodKey(airMethod), [airMethod]);

  // Unified Master Data synchronization object for the active Area + Control Item
  const syncConfig = useMemo(
    () =>
      extractAreaControlItemSyncConfig(activeArea, activeTab, {
        resolvedEquipmentCode: resolvedTarget.recommendedEquipmentCode,
        airMethod: resolvedAirMethodKey,
        standards,
        equipment,
      }),
    [
      activeArea,
      activeTab,
      resolvedTarget.recommendedEquipmentCode,
      resolvedAirMethodKey,
      standards,
      equipment,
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

  useEffect(() => {
    setRecordedBy(syncConfig.performerName);
    setApproverName(syncConfig.approverName);

    if (activeTab === 'surface_micro') {
      setSurfaceMethod(
        syncConfig.surfaceSamplingMethod ||
          surfaceSamplingOptions[0] ||
          DEFAULT_SURFACE_SAMPLING_METHOD_OPTIONS[0] ||
          ''
      );
      const locLabels = syncConfig.locations.map((l) => l.label);
      const allPoints = [...locLabels, ...syncConfig.bscCodes];
      setSelectedSurfaceLocations(locLabels);
      setSelectedSurfaceBscs([...syncConfig.bscCodes]);
      if (allPoints.length > 0) {
        setSamplePointsStr(String(allPoints.length));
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
      setSurfaceEvalOverrides({});
      setSurfacePathogen(false);
    } else if (activeTab === 'air_micro') {
      setAirMethod(
        syncConfig.airSamplingMethod ||
          airSamplingOptions[0] ||
          DEFAULT_AIR_SAMPLING_METHOD_OPTIONS[0] ||
          ''
      );
      const locLabels = syncConfig.locations.map((l) => l.label);
      const allPoints = [...locLabels, ...syncConfig.bscCodes];
      setSelectedAirLocations(locLabels);
      setSelectedAirBscs([...syncConfig.bscCodes]);
      setAirExposureStr(activeArea?.airZone === 'bsc' ? '30' : '15');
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
      setAirEvalOverrides({});
      setAirPathogen(false);
    } else if (activeTab === 'uv_efficacy') {
      setUvLampCode(syncConfig.equipmentLabel || activeArea?.code || 'UV-CAY-01');
      setUvStrainAtccCode(syncConfig.uvStrainAtccCode || 'K. aerogenes ATCC 13048');
      setUvStrainLabCode(syncConfig.uvStrainLabCode || '');
      setUvPcaLotNumber(syncConfig.uvPcaLotNumber || '');
      setSelectedUvLocations(syncConfig.locations.map((l) => l.label));
      setSelectedUvBscs([...syncConfig.bscCodes]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areaSyncSignature]);

  const activeSurfaceSamplingPoints = useMemo(
    () => [...selectedSurfaceLocations, ...selectedSurfaceBscs],
    [selectedSurfaceLocations, selectedSurfaceBscs]
  );

  const activeAirSamplingPoints = useMemo(
    () => [...selectedAirLocations, ...selectedAirBscs],
    [selectedAirLocations, selectedAirBscs]
  );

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
      if (!tpcAgg.valid || !moldAgg.valid) {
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
        zoneType: activeArea.surfaceZone || 'processing',
        method: resolveSurfaceMethodKey(surfaceMethod),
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
        customLimits: activeArea.customSurface,
      });
      return applySyncedEvaluationOverrides(base, syncConfig, {
        frequency: syncConfig.frequency,
        approverName,
        selectedLocations: selectedSurfaceLocations,
        selectedBscCodes: selectedSurfaceBscs,
        qualitativeResults: surfaceQualResults,
        qualitativeLocationResults: hasPoints ? surfaceQualByLoc : undefined,
        tpcLocationResults: tpcAgg.entries,
        moldLocationResults: moldAgg.entries,
        mediaLots: surfaceMediaLots,
        readingTimes: surfaceReadingTimes,
        evaluationOverrides: surfaceEvalOverrides,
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
        zoneType: activeArea.airZone || 'processing',
        method: resolvedAirMethodKey,
        blankCfu: blank,
        tpcCount: tpcAgg.maxValue,
        yeastMoldCount: moldAgg.maxValue,
        pathogenOrDnaDetected:
          syncConfig.qualitativeParameters.length > 0 ? anyQualFail || airPathogen : airPathogen,
        exposureMinutes: Number.isNaN(exp) ? 15 : exp,
        customLimits: activeArea.customAir,
      });
      return applySyncedEvaluationOverrides(base, syncConfig, {
        frequency: syncConfig.frequency,
        approverName,
        selectedLocations: selectedAirLocations,
        selectedBscCodes: selectedAirBscs,
        qualitativeResults: airQualResults,
        qualitativeLocationResults: hasPoints ? airQualByLoc : undefined,
        tpcLocationResults: tpcAgg.entries,
        moldLocationResults: moldAgg.entries,
        mediaLots: airMediaLots,
        readingTimes: airReadingTimes,
        evaluationOverrides: airEvalOverrides,
        airMethod: resolvedAirMethodKey,
      });
    }

    if (category === 'uv_efficacy') {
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
      const composedStrain = [
        uvStrainAtccCode.trim(),
        uvStrainLabCode.trim() ? `PTN: ${uvStrainLabCode.trim()}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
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
    surfaceMethod,
    samplePointsStr,
    surfaceTpcStr,
    surfaceMoldStr,
    surfacePathogen,
    surfaceQualResults,
    surfaceTpcByLoc,
    surfaceMoldByLoc,
    surfaceQualByLoc,
    surfaceMediaLots,
    surfaceReadingTimes,
    surfaceEvalOverrides,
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
    airEvalOverrides,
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
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitBanner(null);

    if (!canRecordLogs) {
      setFormError('Vai trò hiện tại ở chế độ chỉ xem, không có quyền lưu hồ sơ kiểm soát.');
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

      setNotes('');
      if (capa) {
        setSubmitBanner({
          type: 'fail',
          text: `Đã ghi nhận bản ghi ${log.id} (KHÔNG ĐẠT) và tự động tạo phiếu cảnh báo khắc phục ${capa.id}.`,
          capaId: capa.id,
        });
      } else {
        setSubmitBanner({
          type: 'pass',
          text: `Đã lưu hồ sơ ${log.formCode} (${log.id}) - Kết quả ĐẠT`,
        });
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu bản ghi.');
    } finally {
      setSubmitting(false);
    }
  };

  // Logbook filtering
  const [filterLab, setFilterLab] = useState<'all' | LabType>('all');
  const [filterCategory, setFilterCategory] = useState<'all' | MonitoringCategory>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'pass' | 'fail'>('all');
  const [filterMonth, setFilterMonth] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [confirmClearCat, setConfirmClearCat] = useState<MonitoringCategory | null>(null);
  const [clearingCategory, setClearingCategory] = useState(false);
  const [showMonthlyPrintModal, setShowMonthlyPrintModal] = useState(false);

  const availableMonths = useMemo(() => listAvailableReportMonths(logs), [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return logs.filter((l) => {
      if (filterLab !== 'all' && l.labType !== filterLab) return false;
      if (filterCategory !== 'all' && l.category !== filterCategory) return false;
      if (filterStatus !== 'all' && l.status !== filterStatus) return false;
      if (filterMonth !== 'all' && extractMonthKey(l.recordedAt) !== filterMonth) return false;
      if (
        q &&
        !l.areaName.toLowerCase().includes(q) &&
        !l.formCode.toLowerCase().includes(q) &&
        !l.summaryText.toLowerCase().includes(q) &&
        !l.recordedBy.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [logs, filterLab, filterCategory, filterStatus, filterMonth, searchTerm]);

  const activeBulkClearCategory: MonitoringCategory =
    filterCategory !== 'all' ? filterCategory : category;
  const activeBulkClearCount = useMemo(
    () => logs.filter((l) => l.category === activeBulkClearCategory).length,
    [logs, activeBulkClearCategory]
  );

  const handleConfirmClearCategory = async () => {
    if (!onDeleteLogsByCategory || !confirmClearCat) return;
    setClearingCategory(true);
    try {
      await onDeleteLogsByCategory(confirmClearCat);
      setConfirmClearCat(null);
    } finally {
      setClearingCategory(false);
    }
  };

  const protocolTabs: {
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

  const logbookCategoryOptions: { id: MonitoringCategory; label: string; code: string }[] = [
    { id: 'temp_rh', label: 'Nhiệt độ & Độ ẩm', code: 'BMCL 05/23' },
    { id: 'surface_micro', label: 'Vi sinh bề mặt', code: 'BHVS 001/1' },
    { id: 'air_micro', label: 'Vi sinh không khí', code: 'BHVS 001/2' },
    { id: 'uv_efficacy', label: 'Hiệu năng đèn UV', code: 'BHVS 001/3' },
  ];

  const activeProtocolTab =
    protocolTabs.find((tab) => tab.id === activeTab) || protocolTabs[0];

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
                            ? (next) =>
                                setSamplePointsStr(String(Math.max(1, next.length + selectedBscs.length)))
                            : undefined
                        )
                      }
                      className="w-3.5 h-3.5 mt-0.5 rounded border-slate-300 text-teal-700 shrink-0"
                    />
                    <span className="flex flex-col leading-tight">
                      <span>{loc.label}</span>
                      {showPerLocMethod && (
                        <span className="text-[10px] font-normal text-teal-700 mt-0.5">
                          KT: {loc.samplingMethod}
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
                            ? (next) =>
                                setSamplePointsStr(
                                  String(Math.max(1, selectedLocations.length + next.length))
                                )
                            : undefined
                        )
                      }
                      className="w-3.5 h-3.5 mt-0.5 rounded border-slate-300 text-teal-700 shrink-0"
                    />
                    <span className="flex flex-col leading-tight">
                      <span className="font-mono">{code}</span>
                      {bscMethod && (
                        <span className="text-[10px] font-sans font-normal text-teal-700 mt-0.5">
                          KT: {bscMethod}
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

      {/* Protocol Selector */}
      <div
        role="tablist"
        aria-label="Hạng mục kiểm soát"
        className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-100 rounded-lg border border-slate-200/80"
      >
        {protocolTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            data-testid={`monitoring-tab-${tab.id}`}
            onClick={() => {
              setActiveTab(tab.id);
              const nextGroups = buildMonitoringCatalogOptions(
                areas,
                equipment,
                tab.storageCategory
              );
              const currentMatches = nextGroups.matchingAreas.some((a) => a.id === areaId);
              if (!currentMatches && nextGroups.matchingAreas[0]) {
                setAreaId(nextGroups.matchingAreas[0].id);
              }
              setFormError('');
              setSubmitBanner(null);
            }}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
              activeTab === tab.id
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>{tab.label}</span>
            <span className="font-mono text-[11px] tabular-nums text-slate-400">
              {tab.areaCount}
            </span>
          </button>
        ))}
      </div>

      {/* Structured Measurement Form + Live Master Data Sync & Threshold Evaluation */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Phiếu ghi nhận kiểm soát — {activeProtocolTab.label}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tự động đồng bộ ngưỡng, chỉ tiêu, vị trí, thiết bị và nhân sự phụ trách từ Danh mục dữ liệu.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono text-slate-600 whitespace-nowrap">
            <span>
              Biểu mẫu:{' '}
              <span className="font-semibold text-slate-900">
                {liveEval?.formCode || activeProtocolTab.code}
              </span>
            </span>
          </div>
        </div>

        {/* Section 1: Common Target, Time, Frequency & Assigned Personnel */}
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-4">
              <label
                htmlFor="mon-area"
                className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700 mb-1.5"
              >
                <span>Mã khu vực</span>
                {onOpenCatalog && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onOpenCatalog('areas');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900 hover:underline whitespace-nowrap"
                  >
                    Danh mục dữ liệu
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </label>
              <select
                id="mon-area"
                value={areaId}
                onChange={(e) => setAreaId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              >
                {catalogGroups.matchingAreas.length > 0 && (
                  <optgroup label={`Khu vực đã cấu hình (${catalogGroups.matchingAreas.length})`}>
                    {catalogGroups.matchingAreas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code || a.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {catalogGroups.otherAreas.length > 0 && (
                  <optgroup
                    label={`Khu vực khác trong Danh mục (${catalogGroups.otherAreas.length})`}
                  >
                    {catalogGroups.otherAreas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code || a.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div className="md:col-span-6">
              <label
                htmlFor="mon-area-name"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Khu vực
              </label>
              <input
                id="mon-area-name"
                type="text"
                readOnly
                value={activeArea?.name || ''}
                placeholder="Tự động hiển thị theo mã khu vực"
                className="w-full px-3 py-2 text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-md focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="mon-area-labo"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Labo
              </label>
              <input
                id="mon-area-labo"
                type="text"
                readOnly
                value={
                  activeArea?.laboCode ||
                  (activeArea ? LAB_TYPE_LABELS[activeArea.labType] : '')
                }
                placeholder="—"
                className="w-full px-3 py-2 text-sm font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-md focus:outline-none"
              />
            </div>

            <div className="md:col-span-6">
              <label htmlFor="mon-time" className="block text-xs font-medium text-slate-700 mb-1.5">
                Ngày thực hiện
              </label>
              <input
                id="mon-time"
                type="datetime-local"
                value={recordedAt}
                onChange={(e) => setRecordedAt(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
            </div>

            <div className="md:col-span-6">
              <label
                htmlFor="mon-frequency"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Tần suất thực hiện
              </label>
              <input
                id="mon-frequency"
                type="text"
                readOnly
                value={syncConfig.frequency}
                placeholder="Chưa cài đặt trong Danh mục"
                className="w-full px-3 py-2 text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-md focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="mon-analyst"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Người thực hiện
              </label>
              <input
                id="mon-analyst"
                type="text"
                list="monitoring-performer-list"
                value={recordedBy}
                onChange={(e) => setRecordedBy(e.target.value)}
                placeholder="Chọn hoặc nhập tên người thực hiện..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
            </div>

            <div>
              <label
                htmlFor="mon-approver"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Người phê duyệt
              </label>
              <input
                id="mon-approver"
                type="text"
                list="monitoring-approver-list"
                value={approverName}
                onChange={(e) => setApproverName(e.target.value)}
                placeholder="Chọn hoặc nhập người phê duyệt..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
            </div>
          </div>

        </div>

        {/* Section 2: Protocol-Specific Synchronized Inputs */}
        {activeTab === 'temp_rh' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {syncConfig.monitorTemperature && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="in-temp" className="text-xs font-medium text-slate-700">
                      Nhiệt độ thực đo (°C)
                    </label>
                    <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                      {syncConfig.tempLimitLabel}
                    </span>
                  </div>
                  <input
                    id="in-temp"
                    type="number"
                    step="0.1"
                    value={tempStr}
                    onChange={(e) => setTempStr(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                  />
                </div>
              )}

              {syncConfig.monitorHumidity && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="in-rh" className="text-xs font-medium text-slate-700">
                      Độ ẩm tương đối (%RH)
                    </label>
                    <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                      {syncConfig.rhLimitLabel}
                    </span>
                  </div>
                  <input
                    id="in-rh"
                    type="number"
                    step="0.1"
                    value={rhStr}
                    onChange={(e) => setRhStr(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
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
                  value={shift}
                  onChange={(e) => setShift(e.target.value as 'morning' | 'afternoon')}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                >
                  <option value="morning">Ca sáng (08:00)</option>
                  <option value="afternoon">Ca chiều (14:00)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="in-equip"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Thiết bị đo (Nhiệt ẩm kế)
                </label>
                <input
                  id="in-equip"
                  type="text"
                  readOnly
                  value={syncConfig.equipmentLabel}
                  placeholder="Chưa cài đặt trong Danh mục"
                  className="w-full px-3 py-2 text-sm font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-md focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {syncConfig.acceptanceCriteria &&
          (category === 'surface_micro' ||
            category === 'air_micro' ||
            category === 'uv_efficacy') && (
            <div
              data-testid="synced-acceptance-criteria-banner"
              className="px-3.5 py-2.5 rounded-md border border-teal-200/80 bg-teal-50/50 text-xs text-teal-900"
            >
              <span className="font-semibold">Mức chấp nhận (đồng bộ từ Danh mục):</span>{' '}
              <span className="text-slate-800">{syncConfig.acceptanceCriteria}</span>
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="in-surf-method"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Kỹ thuật lấy mẫu (HDVS 001 §4.2)
                </label>
                <select
                  id="in-surf-method"
                  value={surfaceMethod}
                  onChange={(e) => setSurfaceMethod(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                >
                  {surfaceMethod && !surfaceSamplingOptions.includes(surfaceMethod) && (
                    <option value={surfaceMethod}>{surfaceMethod}</option>
                  )}
                  {surfaceSamplingOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="in-surf-pts"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Số điểm mẫu thực hiện
                </label>
                <input
                  id="in-surf-pts"
                  type="number"
                  min="1"
                  max="20"
                  value={samplePointsStr}
                  onChange={(e) => setSamplePointsStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
            </div>

            <MonitoringMicroIndicatorsTable
              section="surface_micro"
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
              evaluationOverrides={surfaceEvalOverrides}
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
              onChangeEvaluationOverride={(paramName, val) =>
                setSurfaceEvalOverrides((prev) => ({ ...prev, [paramName]: val }))
              }
            />

            {syncConfig.qualitativeParameters.length === 0 && (
              <div>
                <label className="inline-flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={surfacePathogen}
                    onChange={(e) => setSurfacePathogen(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-rose-700 focus:ring-rose-600"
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

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="lg:col-span-2">
                <label
                  htmlFor="in-air-method"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Kỹ thuật lấy mẫu không khí (HDVS 001 §4.3)
                </label>
                <select
                  id="in-air-method"
                  value={airMethod}
                  onChange={(e) => setAirMethod(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                >
                  {airMethod && !airSamplingOptions.includes(airMethod) && (
                    <option value={airMethod}>{airMethod}</option>
                  )}
                  {airSamplingOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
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
                  value={blankCfuStr}
                  onChange={(e) => setBlankCfuStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>

              <div>
                <label
                  htmlFor="in-air-exp"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Thời gian phơi đĩa / lấy mẫu (phút)
                </label>
                <input
                  id="in-air-exp"
                  type="number"
                  min="5"
                  max="60"
                  value={airExposureStr}
                  onChange={(e) => setAirExposureStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
            </div>

            <MonitoringMicroIndicatorsTable
              section="air_micro"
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
              evaluationOverrides={airEvalOverrides}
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
              onChangeEvaluationOverride={(paramName, val) =>
                setAirEvalOverrides((prev) => ({ ...prev, [paramName]: val }))
              }
            />

            {(syncConfig.qualitativeParameters.length === 0 ||
              resolvedAirMethodKey === 'dna_check') && (
              <div>
                <label className="inline-flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={airPathogen}
                    onChange={(e) => setAirPathogen(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-rose-700 focus:ring-rose-600"
                  />
                  Phát hiện VSV gây bệnh / DNA ngoại nhiễm trong không khí
                </label>
              </div>
            )}
          </div>
        )}

        {category === 'uv_efficacy' && (
          <div className="space-y-4">
            {renderLocationAndBscSelector(
              'uv_efficacy',
              selectedUvLocations,
              setSelectedUvLocations,
              selectedUvBscs,
              setSelectedUvBscs
            )}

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
                  list="catalog-uv-list"
                  value={uvLampCode}
                  onChange={(e) => setUvLampCode(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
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
                  value={uvHoursStr}
                  onChange={(e) => setUvHoursStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
            </div>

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
                  list="monitoring-uv-atcc-list"
                  value={uvStrainAtccCode}
                  onChange={(e) => setUvStrainAtccCode(e.target.value)}
                  placeholder="VD: K. aerogenes ATCC 13048"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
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
                  value={uvStrainLabCode}
                  onChange={(e) => setUvStrainLabCode(e.target.value)}
                  placeholder="VD: PTN-VSCĐ-01"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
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
                  value={uvPcaLotNumber}
                  onChange={(e) => setUvPcaLotNumber(e.target.value)}
                  placeholder="VD: LOT-PCA-2601"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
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
                    value={uvA1Str}
                    onChange={(e) => setUvA1Str(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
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
                    value={uvA2Str}
                    onChange={(e) => setUvA2Str(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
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
                    value={uvB1Str}
                    onChange={(e) => setUvB1Str(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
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
                    value={uvB2Str}
                    onChange={(e) => setUvB2Str(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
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
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Nhập ghi chú hiện trường (nếu có)..."
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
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
                  className={`text-sm font-semibold ${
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

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="submit"
            disabled={submitting || !canRecordLogs}
            title={!canRecordLogs ? 'Vai trò hiện tại ở chế độ chỉ xem' : undefined}
            className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
          >
            {!canRecordLogs
              ? 'Chế độ chỉ xem (Không có quyền lưu)'
              : submitting
              ? 'Đang lưu hồ sơ...'
              : liveEval?.status === 'fail'
              ? 'Lưu hồ sơ & Tạo cảnh báo CAPA'
              : 'Lưu hồ sơ kiểm soát'}
          </button>
        </div>
      </form>

      {/* Complete Searchable Monitoring Logbook */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Sổ theo dõi &amp; Nhật ký Kiểm soát Điều kiện Tiện nghi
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

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              {(
                [
                  ['all', 'Tất cả PTN'],
                  ['micro', 'Vi sinh'],
                  ['chem', 'Hóa học'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setFilterLab(val)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    filterLab === val ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              value={filterCategory}
              onChange={(e) => {
                setFilterCategory(e.target.value as 'all' | MonitoringCategory);
                setConfirmClearCat(null);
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
                  ['all', 'Mọi kết quả'],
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
              In kết quả theo tháng
            </button>

            {onDeleteLogsByCategory && canDeleteLogs && activeBulkClearCount > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearCat(activeBulkClearCategory)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Xóa mục{' '}
                {logbookCategoryOptions.find((t) => t.id === activeBulkClearCategory)?.label} ({activeBulkClearCount})
              </button>
            )}
          </div>
        </div>

        {confirmClearCat && (
          <div className="px-5 py-3 bg-rose-50 border-b border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-900">
            <span>
              Xác nhận xóa vĩnh viễn toàn bộ{' '}
              <strong>{logs.filter((l) => l.category === confirmClearCat).length}</strong> ghi nhận
              (và phiếu CAPA liên quan nếu có) thuộc mục{' '}
              <strong>{CATEGORY_LABELS[confirmClearCat]}</strong>?
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={clearingCategory}
                onClick={() => setConfirmClearCat(null)}
                className="px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={clearingCategory}
                onClick={() => void handleConfirmClearCategory()}
                className="px-3 py-1.5 font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded disabled:opacity-50"
              >
                {clearingCategory ? 'Đang xóa...' : 'Xác nhận xóa toàn bộ'}
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse" data-testid="monitoring-logbook-table">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4 whitespace-nowrap">Thời điểm</th>
                <th className="py-3 px-4 whitespace-nowrap">Biểu mẫu</th>
                <th className="py-3 px-4">Khu vực / Thiết bị</th>
                <th className="py-3 px-4">Kết quả đo</th>
                <th className="py-3 px-4">Ngưỡng chấp nhận</th>
                <th className="py-3 px-4 whitespace-nowrap">Đánh giá</th>
                <th className="py-3 px-4 whitespace-nowrap">Người đo / Phê duyệt</th>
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
                  const approver =
                    typeof log.metrics?.approver === 'string' ? log.metrics.approver : '';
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
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {log.recordedAt.replace('T', ' ').slice(0, 16)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-xs font-mono font-medium text-slate-800">{log.formCode}</div>
                        <div className="text-[11px] text-slate-500">
                          {log.labType === 'micro' ? 'Lab Sinh' : 'Lab Hoá'}
                        </div>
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
                        <div>{log.recordedBy}</div>
                        {approver && (
                          <div className="text-[11px] text-slate-500">PD: {approver}</div>
                        )}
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
                            onClick={() => onDeleteLog(log.id)}
                            aria-label={`Xóa bản ghi ${log.id}`}
                            className="p-1 text-slate-400 hover:text-rose-700 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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

      {showMonthlyPrintModal && (
        <MonthlyPrintReportModal
          logs={logs}
          capas={capas}
          initialMonth={
            filterMonth !== 'all' ? filterMonth : getDefaultReportMonth(logs)
          }
          initialLabScope={filterLab}
          initialCategory={filterCategory}
          initialStatus={filterStatus}
          defaultPreparedBy={_defaultAnalystName}
          onClose={() => setShowMonthlyPrintModal(false)}
        />
      )}
    </div>
  );
}
