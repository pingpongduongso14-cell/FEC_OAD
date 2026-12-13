import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Search,
  Trash2,
} from 'lucide-react';
import {
  buildMonitoringCatalogOptions,
  resolveMonitoringTarget,
} from '../domain/catalogData';
import {
  CATEGORY_LABELS,
  evaluateAirMicro,
  evaluateEquipmentTemp,
  evaluateSurfaceMicro,
  evaluateTempRh,
  evaluateUvEfficacy,
  LAB_AREAS,
  LAB_TYPE_LABELS,
} from '../domain/isoRules';
import {
  AirMethod,
  EvaluationResult,
  LabAreaConfig,
  LabEquipmentItem,
  LabPersonnelItem,
  LabType,
  MonitoringCategory,
  MonitoringLog,
  SurfaceMethod,
} from '../domain/types';

interface MonitoringEntryViewProps {
  logs: MonitoringLog[];
  areas?: LabAreaConfig[];
  equipment?: LabEquipmentItem[];
  personnel?: LabPersonnelItem[];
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
  areas = LAB_AREAS,
  equipment = [],
  personnel = [],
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
  type ProtocolTabId = 'temp_rh' | 'surface_micro' | 'air_micro' | 'uv_efficacy' | 'equip_temp';
  const safeInitialCategory: MonitoringCategory =
    initialCategory === 'chem_comfort' ? 'temp_rh' : initialCategory;
  const [activeTab, setActiveTab] = useState<ProtocolTabId>(
    safeInitialCategory as ProtocolTabId
  );
  const category: MonitoringCategory = activeTab === 'equip_temp' ? 'temp_rh' : activeTab;
  const [recordedAt, setRecordedAt] = useState<string>(getLocalDatetimeNow);
  const [recordedBy, setRecordedBy] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [formError, setFormError] = useState<string>('');
  const [submitBanner, setSubmitBanner] = useState<{
    type: 'pass' | 'fail';
    text: string;
    capaId?: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Live catalog options (Areas + Calibrated Equipment) from Danh mục dữ liệu
  const catalogGroups = useMemo(
    () => buildMonitoringCatalogOptions(areas, equipment, category),
    [areas, equipment, category]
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
    } else if (
      areaId.startsWith('eq::') &&
      !equipment.some((e) => `eq::${e.id}` === areaId)
    ) {
      setAreaId(catalogGroups.matchingAreas[0]?.id || areas[0]?.id || LAB_AREAS[0].id);
    }
  }, [category, catalogGroups.matchingAreas, initialAreaId, areaId, areas, equipment]);

  const resolvedTarget = useMemo(
    () => resolveMonitoringTarget(areaId, areas, equipment, category),
    [areaId, areas, equipment, category]
  );

  const activeArea = resolvedTarget.area;

  // Temp & RH state
  const [tempStr, setTempStr] = useState<string>('22.5');
  const [rhStr, setRhStr] = useState<string>('56.0');
  const [shift, setShift] = useState<'morning' | 'afternoon'>('morning');
  const [equipmentCode, setEquipmentCode] = useState<string>('TH-LAB-01');

  // Equipment Temperature state (Nhiệt độ thiết bị)
  const [equipPreset, setEquipPreset] = useState<string>('fridge_2_8');
  const [equipTempStr, setEquipTempStr] = useState<string>('4.5');
  const [equipMinStr, setEquipMinStr] = useState<string>('2.0');
  const [equipMaxStr, setEquipMaxStr] = useState<string>('8.0');
  const [equipShift, setEquipShift] = useState<'morning' | 'afternoon'>('morning');
  const [equipCodeStr, setEquipCodeStr] = useState<string>('TM-VS-01');

  // Protocol 4.2: Surface Micro state
  const [surfaceMethod, setSurfaceMethod] = useState<SurfaceMethod>('contact_plate');
  const [samplePointsStr, setSamplePointsStr] = useState<string>('3');
  const [surfaceTpcStr, setSurfaceTpcStr] = useState<string>('0');
  const [surfaceMoldStr, setSurfaceMoldStr] = useState<string>('0');
  const [surfacePathogen, setSurfacePathogen] = useState<boolean>(false);

  // Protocol 4.3: Air Micro state
  const [airMethod, setAirMethod] = useState<AirMethod>('settle_plate');
  const [blankCfuStr, setBlankCfuStr] = useState<string>('0');
  const [airTpcStr, setAirTpcStr] = useState<string>('2');
  const [airMoldStr, setAirMoldStr] = useState<string>('0');
  const [airPathogen, setAirPathogen] = useState<boolean>(false);
  const [airExposureStr, setAirExposureStr] = useState<string>('15');

  // Protocol 5: UV Efficacy state (BHVS 001/3)
  const [uvLampCode, setUvLampCode] = useState<string>('UV-CAY-01');
  const [uvStrainLot, setUvStrainLot] = useState<string>('K. aerogenes ATCC 13048');
  const [uvA1Str, setUvA1Str] = useState<string>('220');
  const [uvA2Str, setUvA2Str] = useState<string>('230');
  const [uvB1Str, setUvB1Str] = useState<string>('12');
  const [uvB2Str, setUvB2Str] = useState<string>('14');
  const [uvHoursStr, setUvHoursStr] = useState<string>('1450');

  // Sync linked calibrated equipment code from Danh mục dữ liệu
  useEffect(() => {
    if (resolvedTarget.recommendedEquipmentCode) {
      if (activeTab === 'temp_rh') {
        setEquipmentCode(resolvedTarget.recommendedEquipmentCode);
      } else if (activeTab === 'equip_temp') {
        setEquipCodeStr(resolvedTarget.recommendedEquipmentCode);
      } else if (activeTab === 'uv_efficacy') {
        setUvLampCode(resolvedTarget.recommendedEquipmentCode);
      }
    }
  }, [activeTab, resolvedTarget.recommendedEquipmentCode]);

  // Live evaluation preview
  const liveEval = useMemo<EvaluationResult | null>(() => {
    if (!activeArea) return null;
    if (activeTab === 'equip_temp') {
      const t = Number(equipTempStr);
      const minT = Number(equipMinStr);
      const maxT = Number(equipMaxStr);
      if (
        equipTempStr.trim() === '' ||
        equipMinStr.trim() === '' ||
        equipMaxStr.trim() === '' ||
        Number.isNaN(t) ||
        Number.isNaN(minT) ||
        Number.isNaN(maxT)
      ) {
        return null;
      }
      return evaluateEquipmentTemp({
        areaId: activeArea.id,
        areaName: activeArea.name,
        equipmentCode: equipCodeStr,
        temperatureC: t,
        minTempC: minT,
        maxTempC: maxT,
        shift: equipShift,
      });
    }
    if (activeTab === 'temp_rh') {
      const checkTemp = activeArea.monitorTemperature !== false;
      const checkRh = activeArea.monitorHumidity !== false;
      const t = Number(tempStr);
      const r = Number(rhStr);
      if (
        (checkTemp && (tempStr.trim() === '' || Number.isNaN(t))) ||
        (checkRh && (rhStr.trim() === '' || Number.isNaN(r)))
      ) {
        return null;
      }
      return evaluateTempRh({
        areaId: activeArea.id,
        areaName: activeArea.name,
        labType: activeArea.labType,
        zoneType: activeArea.tempRhZone || 'micro_testing',
        temperatureC: checkTemp ? t : 22,
        humidityPct: checkRh ? r : 50,
        shift,
        equipmentCode,
        customLimits: activeArea.customTempRh,
        monitorTemperature: checkTemp,
        monitorHumidity: checkRh,
      });
    }
    if (category === 'surface_micro') {
      const tpc = Number(surfaceTpcStr);
      const mold = Number(surfaceMoldStr);
      const pts = Number(samplePointsStr);
      if (
        surfaceTpcStr.trim() === '' ||
        surfaceMoldStr.trim() === '' ||
        Number.isNaN(tpc) ||
        Number.isNaN(mold) ||
        tpc < 0 ||
        mold < 0
      ) {
        return null;
      }
      return evaluateSurfaceMicro({
        areaId: activeArea.id,
        areaName: activeArea.name,
        zoneType: activeArea.surfaceZone || 'processing',
        method: surfaceMethod,
        samplePoints: Number.isNaN(pts) ? 3 : pts,
        tpcCfuPerCm2: tpc,
        yeastMoldCfuPerCm2: mold,
        pathogenOrDnaDetected: surfacePathogen,
        disinfectionRef: 'HDVS 002',
        customLimits: activeArea.customSurface,
      });
    }
    if (category === 'air_micro') {
      const blank = Number(blankCfuStr);
      const tpc = Number(airTpcStr);
      const mold = Number(airMoldStr);
      const exp = Number(airExposureStr);
      if (
        blankCfuStr.trim() === '' ||
        airTpcStr.trim() === '' ||
        airMoldStr.trim() === '' ||
        Number.isNaN(blank) ||
        Number.isNaN(tpc) ||
        Number.isNaN(mold) ||
        blank < 0 ||
        tpc < 0 ||
        mold < 0
      ) {
        return null;
      }
      return evaluateAirMicro({
        areaId: activeArea.id,
        areaName: activeArea.name,
        zoneType: activeArea.airZone || 'processing',
        method: airMethod,
        blankCfu: blank,
        tpcCount: tpc,
        yeastMoldCount: mold,
        pathogenOrDnaDetected: airPathogen,
        exposureMinutes: Number.isNaN(exp) ? 15 : exp,
        customLimits: activeArea.customAir,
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
      return evaluateUvEfficacy({
        areaId: activeArea.id,
        areaName: activeArea.name,
        lampCode: uvLampCode,
        strainLot: uvStrainLot,
        controlPlate1: a1,
        controlPlate2: a2,
        uvPlate1: b1,
        uvPlate2: b2,
        exposureMinutes: 2,
        lampHoursUsed: Number.isNaN(hrs) ? 0 : hrs,
      });
    }
    return null;
  }, [
    activeArea,
    activeTab,
    category,
    tempStr,
    rhStr,
    shift,
    equipmentCode,
    equipTempStr,
    equipMinStr,
    equipMaxStr,
    equipShift,
    equipCodeStr,
    surfaceMethod,
    samplePointsStr,
    surfaceTpcStr,
    surfaceMoldStr,
    surfacePathogen,
    airMethod,
    blankCfuStr,
    airTpcStr,
    airMoldStr,
    airPathogen,
    airExposureStr,
    uvLampCode,
    uvStrainLot,
    uvA1Str,
    uvA2Str,
    uvB1Str,
    uvB2Str,
    uvHoursStr,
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
      setFormError('Vui lòng nhập tên nhân viên thực hiện đo kiểm.');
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
          text: `Đã lưu hồ sơ ${log.formCode} (${log.id}) — Kết quả ĐẠT chuẩn ISO 17025/GLP.`,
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
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [confirmClearCat, setConfirmClearCat] = useState<MonitoringCategory | null>(null);
  const [clearingCategory, setClearingCategory] = useState(false);

  const filteredLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return logs.filter((l) => {
      if (filterLab !== 'all' && l.labType !== filterLab) return false;
      if (filterCategory !== 'all' && l.category !== filterCategory) return false;
      if (filterStatus !== 'all' && l.status !== filterStatus) return false;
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
  }, [logs, filterLab, filterCategory, filterStatus, searchTerm]);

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
  }[] = [
    { id: 'temp_rh', label: 'Nhiệt độ & Độ ẩm', code: 'BMCL 05/23', storageCategory: 'temp_rh' },
    { id: 'surface_micro', label: 'Vi sinh bề mặt', code: 'BHVS 001/1', storageCategory: 'surface_micro' },
    { id: 'air_micro', label: 'Vi sinh không khí', code: 'BHVS 001/2', storageCategory: 'air_micro' },
    { id: 'uv_efficacy', label: 'Hiệu năng đèn UV', code: 'BHVS 001/3', storageCategory: 'uv_efficacy' },
    { id: 'equip_temp', label: 'Nhiệt độ thiết bị', code: 'BMCL 05/23', storageCategory: 'temp_rh' },
  ];

  const logbookCategoryOptions: { id: MonitoringCategory; label: string; code: string }[] = [
    { id: 'temp_rh', label: 'Nhiệt độ & Độ ẩm', code: 'BMCL 05/23' },
    { id: 'surface_micro', label: 'Vi sinh bề mặt', code: 'BHVS 001/1' },
    { id: 'air_micro', label: 'Vi sinh không khí', code: 'BHVS 001/2' },
    { id: 'uv_efficacy', label: 'Hiệu năng đèn UV', code: 'BHVS 001/3' },
  ];

  const activeProtocolTab =
    protocolTabs.find((tab) => tab.id === activeTab) || protocolTabs[0];

  const applyEquipTempPreset = (presetKey: string) => {
    setEquipPreset(presetKey);
    const presets: Record<string, { min: string; max: string; sample: string }> = {
      fridge_2_8: { min: '2.0', max: '8.0', sample: '4.5' },
      freezer_m20: { min: '-25.0', max: '-15.0', sample: '-20.0' },
      incubator_30: { min: '29.0', max: '31.0', sample: '30.0' },
      incubator_37: { min: '36.0', max: '38.0', sample: '37.0' },
      incubator_41_5: { min: '40.5', max: '42.5', sample: '41.5' },
      oven_160_180: { min: '160.0', max: '180.0', sample: '170.0' },
    };
    const match = presets[presetKey];
    if (match) {
      setEquipMinStr(match.min);
      setEquipMaxStr(match.max);
      setEquipTempStr(match.sample);
    }
  };

  return (
    <div className="space-y-8">
      {/* Protocol Selector */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-100 rounded-lg border border-slate-200/80">
        {protocolTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActiveTab(tab.id);
              const nextGroups = buildMonitoringCatalogOptions(
                areas,
                equipment,
                tab.storageCategory
              );
              const currentMatches =
                nextGroups.matchingAreas.some((a) => a.id === areaId) ||
                nextGroups.matchingEquipment.some((eq) => `eq::${eq.id}` === areaId);
              if (!currentMatches && nextGroups.matchingAreas[0]) {
                setAreaId(nextGroups.matchingAreas[0].id);
              }
              setFormError('');
              setSubmitBanner(null);
            }}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Structured Measurement Form + Live Threshold Evaluation */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Phiếu kiểm soát {activeProtocolTab.label}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hệ thống tự động đối chiếu ngưỡng quy định và kích hoạt quy trình CAPA khi vượt ngưỡng.
            </p>
          </div>
          {liveEval && (
            <div className="text-xs font-mono text-slate-600 whitespace-nowrap">
              Biểu mẫu: <span className="font-semibold text-slate-900">{liveEval.formCode}</span>
            </div>
          )}
        </div>

        {/* Common Header Fields */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="mon-area"
              className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700 mb-1.5"
            >
              <span>Khu vực / Thiết bị kiểm soát</span>
              {onOpenCatalog && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenCatalog(resolvedTarget.selectedEquipment ? 'equipment' : 'areas');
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
                <optgroup label={`Khu vực chuẩn (${catalogGroups.matchingAreas.length})`}>
                  {catalogGroups.matchingAreas.map((a) => (
                    <option key={a.id} value={a.id}>
                      [{a.laboCode || LAB_TYPE_LABELS[a.labType]}] {a.code} — {a.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {catalogGroups.matchingEquipment.length > 0 && (
                <optgroup
                  label={`Thiết bị trong Danh mục (${catalogGroups.matchingEquipment.length})`}
                >
                  {catalogGroups.matchingEquipment.map((eq) => (
                    <option key={`eq::${eq.id}`} value={`eq::${eq.id}`}>
                      [TB · {eq.code}] {eq.name}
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
                      [{a.laboCode || LAB_TYPE_LABELS[a.labType]}] {a.code} — {a.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            {activeArea && (
              <p
                data-testid="linked-catalog-meta"
                className="mt-1 text-[11px] text-slate-500 font-mono leading-snug"
              >
                {resolvedTarget.selectedEquipment
                  ? `TB: ${resolvedTarget.selectedEquipment.code} · KV: ${activeArea.code} · HC: ${resolvedTarget.selectedEquipment.calibrationDueDate}`
                  : `Mã KV: ${activeArea.code}${activeArea.laboCode ? ` · Labo: ${activeArea.laboCode}` : ''}${
                      resolvedTarget.recommendedEquipmentCode
                        ? ` · TB: ${resolvedTarget.recommendedEquipmentCode}`
                        : ''
                    }`}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="mon-time" className="block text-xs font-medium text-slate-700 mb-1.5">
              Thời điểm đo kiểm
            </label>
            <input
              id="mon-time"
              type="datetime-local"
              value={recordedAt}
              onChange={(e) => setRecordedAt(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
            />
          </div>

          <div>
            <label htmlFor="mon-analyst" className="block text-xs font-medium text-slate-700 mb-1.5">
              Nhân viên
            </label>
            <input
              id="mon-analyst"
              type="text"
              list="catalog-personnel-list"
              value={recordedBy}
              onChange={(e) => setRecordedBy(e.target.value)}
              placeholder=""
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
            />
            <datalist id="catalog-personnel-list">
              {personnel
                .filter((p) => p.active)
                .map((p) => (
                  <option key={p.id} value={p.fullName} />
                ))}
            </datalist>
          </div>
        </div>

        {/* Protocol-specific Numeric Inputs */}
        {activeTab === 'temp_rh' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {activeArea?.monitorTemperature !== false && (
              <div>
                <label htmlFor="in-temp" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nhiệt độ thực đo (°C)
                </label>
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
            {activeArea?.monitorHumidity !== false && (
              <div>
                <label htmlFor="in-rh" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Độ ẩm tương đối (%RH)
                </label>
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
              <label htmlFor="in-shift" className="block text-xs font-medium text-slate-700 mb-1.5">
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
              <label htmlFor="in-equip" className="block text-xs font-medium text-slate-700 mb-1.5">
                Mã nhiệt ẩm kế (đã hiệu chuẩn)
              </label>
              <input
                id="in-equip"
                type="text"
                list="catalog-thermo-list"
                value={equipmentCode}
                onChange={(e) => setEquipmentCode(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
              <datalist id="catalog-thermo-list">
                {equipment
                  .filter((e) => e.equipmentKind === 'thermo_hygrometer')
                  .map((e) => (
                    <option key={e.id} value={e.code}>
                      {e.name}
                    </option>
                  ))}
              </datalist>
            </div>
          </div>
        )}

        {activeTab === 'equip_temp' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="in-eq-preset" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Dải nhiệt độ thiết bị
                </label>
                <select
                  id="in-eq-preset"
                  value={equipPreset}
                  onChange={(e) => applyEquipTempPreset(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                >
                  <option value="fridge_2_8">Tủ mát / Bảo quản (2,0–8,0 °C)</option>
                  <option value="freezer_m20">Tủ đông (-25,0 đến -15,0 °C)</option>
                  <option value="incubator_30">Tủ ấm 30 °C (29,0–31,0 °C)</option>
                  <option value="incubator_37">Tủ ấm 37 °C (36,0–38,0 °C)</option>
                  <option value="incubator_41_5">Tủ ấm 41,5 °C (40,5–42,5 °C)</option>
                  <option value="oven_160_180">Tủ sấy (160,0–180,0 °C)</option>
                  <option value="custom">Tùy chỉnh ngưỡng (°C)</option>
                </select>
              </div>
              <div>
                <label htmlFor="in-eq-code" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Mã thiết bị kiểm soát
                </label>
                <input
                  id="in-eq-code"
                  type="text"
                  list="catalog-all-equip-list"
                  value={equipCodeStr}
                  onChange={(e) => setEquipCodeStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
                <datalist id="catalog-all-equip-list">
                  {equipment.map((e) => (
                    <option key={e.id} value={e.code}>
                      {e.name}
                    </option>
                  ))}
                </datalist>
              </div>
              <div>
                <label htmlFor="in-eq-shift" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Ca theo dõi hàng ngày
                </label>
                <select
                  id="in-eq-shift"
                  value={equipShift}
                  onChange={(e) => setEquipShift(e.target.value as 'morning' | 'afternoon')}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                >
                  <option value="morning">Ca sáng (08:00)</option>
                  <option value="afternoon">Ca chiều (14:00)</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="in-eq-temp" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nhiệt độ thực đo (°C)
                </label>
                <input
                  id="in-eq-temp"
                  type="number"
                  step="0.1"
                  value={equipTempStr}
                  onChange={(e) => setEquipTempStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
              <div>
                <label htmlFor="in-eq-min" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Ngưỡng min (°C)
                </label>
                <input
                  id="in-eq-min"
                  type="number"
                  step="0.1"
                  value={equipMinStr}
                  onChange={(e) => {
                    setEquipMinStr(e.target.value);
                    setEquipPreset('custom');
                  }}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
              <div>
                <label htmlFor="in-eq-max" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Ngưỡng max (°C)
                </label>
                <input
                  id="in-eq-max"
                  type="number"
                  step="0.1"
                  value={equipMaxStr}
                  onChange={(e) => {
                    setEquipMaxStr(e.target.value);
                    setEquipPreset('custom');
                  }}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
            </div>
          </div>
        )}

        {category === 'surface_micro' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="lg:col-span-2">
              <label htmlFor="in-surf-method" className="block text-xs font-medium text-slate-700 mb-1.5">
                Kỹ thuật lấy mẫu (HDVS 001 §4.2)
              </label>
              <select
                id="in-surf-method"
                value={surfaceMethod}
                onChange={(e) => setSurfaceMethod(e.target.value as SurfaceMethod)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              >
                <option value="contact_plate">Đĩa tiếp xúc (25 cm², ấn 10–15s)</option>
                <option value="swab">Tăm bông (100 cm², 10 mL dịch)</option>
                <option value="gauze">Gạc vải 2x2 cm (200 cm², 25 mL canh thang)</option>
              </select>
            </div>
            <div>
              <label htmlFor="in-surf-pts" className="block text-xs font-medium text-slate-700 mb-1.5">
                Số điểm mẫu (2–5)
              </label>
              <input
                id="in-surf-pts"
                type="number"
                min="1"
                max="10"
                value={samplePointsStr}
                onChange={(e) => setSamplePointsStr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="in-surf-tpc" className="block text-xs font-medium text-slate-700 mb-1.5">
                TPC (CFU/cm²)
              </label>
              <input
                id="in-surf-tpc"
                type="number"
                step="0.1"
                min="0"
                value={surfaceTpcStr}
                onChange={(e) => setSurfaceTpcStr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="in-surf-mold" className="block text-xs font-medium text-slate-700 mb-1.5">
                Nấm men-mốc (CFU/cm²)
              </label>
              <input
                id="in-surf-mold"
                type="number"
                step="0.1"
                min="0"
                value={surfaceMoldStr}
                onChange={(e) => setSurfaceMoldStr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-5">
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
          </div>
        )}

        {category === 'air_micro' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="lg:col-span-2">
              <label htmlFor="in-air-method" className="block text-xs font-medium text-slate-700 mb-1.5">
                Kỹ thuật lấy mẫu không khí (HDVS 001 §4.3)
              </label>
              <select
                id="in-air-method"
                value={airMethod}
                onChange={(e) => setAirMethod(e.target.value as AirMethod)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
              >
                <option value="settle_plate">Lắng bụi (đĩa mở nắp PCA / YGC / DG18)</option>
                <option value="air_sampler">Hút bụi máy lấy mẫu không khí (CFU/m³)</option>
                <option value="dna_check">DNA ngoại nhiễm (ống 0,5 mL BPW mở 30 phút)</option>
              </select>
            </div>
            <div>
              <label htmlFor="in-air-blank" className="block text-xs font-medium text-slate-700 mb-1.5">
                Mẫu trắng Blank (CFU)
              </label>
              <input
                id="in-air-blank"
                type="number"
                min="0"
                value={blankCfuStr}
                onChange={(e) => setBlankCfuStr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="in-air-tpc" className="block text-xs font-medium text-slate-700 mb-1.5">
                TPC ({airMethod === 'air_sampler' ? 'CFU/m³' : 'CFU/đĩa'})
              </label>
              <input
                id="in-air-tpc"
                type="number"
                min="0"
                value={airTpcStr}
                onChange={(e) => setAirTpcStr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="in-air-mold" className="block text-xs font-medium text-slate-700 mb-1.5">
                Nấm men-mốc ({airMethod === 'air_sampler' ? 'CFU/m³' : 'CFU/đĩa'})
              </label>
              <input
                id="in-air-mold"
                type="number"
                min="0"
                value={airMoldStr}
                onChange={(e) => setAirMoldStr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3 flex items-center">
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
            <div className="lg:col-span-2">
              <label htmlFor="in-air-exp" className="block text-xs font-medium text-slate-700 mb-1.5">
                Thời gian phơi đĩa / lấy mẫu (phút)
              </label>
              <input
                id="in-air-exp"
                type="number"
                min="5"
                max="60"
                value={airExposureStr}
                onChange={(e) => setAirExposureStr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
              />
            </div>
          </div>
        )}

        {category === 'uv_efficacy' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="in-uv-code" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Mã bóng đèn UV
                </label>
                <input
                  id="in-uv-code"
                  type="text"
                  list="catalog-uv-list"
                  value={uvLampCode}
                  onChange={(e) => setUvLampCode(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md"
                />
                <datalist id="catalog-uv-list">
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
                <label htmlFor="in-uv-strain" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Chủng thử nghiệm (0,5 mL · 200–250 CFU)
                </label>
                <input
                  id="in-uv-strain"
                  type="text"
                  value={uvStrainLot}
                  onChange={(e) => setUvStrainLot(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="in-uv-hours" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Số giờ đã sử dụng bóng (giờ)
                </label>
                <input
                  id="in-uv-hours"
                  type="number"
                  min="0"
                  value={uvHoursStr}
                  onChange={(e) => setUvHoursStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="in-uv-a1" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Đĩa đối chứng A1 (CFU)
                </label>
                <input
                  id="in-uv-a1"
                  type="number"
                  min="0"
                  value={uvA1Str}
                  onChange={(e) => setUvA1Str(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="in-uv-a2" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Đĩa đối chứng A2 (CFU)
                </label>
                <input
                  id="in-uv-a2"
                  type="number"
                  min="0"
                  value={uvA2Str}
                  onChange={(e) => setUvA2Str(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="in-uv-b1" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Đĩa chiếu UV B1 (CFU)
                </label>
                <input
                  id="in-uv-b1"
                  type="number"
                  min="0"
                  value={uvB1Str}
                  onChange={(e) => setUvB1Str(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="in-uv-b2" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Đĩa chiếu UV B2 (CFU)
                </label>
                <input
                  id="in-uv-b2"
                  type="number"
                  min="0"
                  value={uvB2Str}
                  onChange={(e) => setUvB2Str(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>
          </div>
        )}

        {/* Notes */}
        <div>
          <label htmlFor="mon-notes" className="block text-xs font-medium text-slate-700 mb-1.5">
            Ghi chú
          </label>
          <input
            id="mon-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder=""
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
                <span className="font-semibold">Khuyến nghị khắc phục theo SOP: </span>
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
                <th className="py-3 px-4 whitespace-nowrap">Người đo</th>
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
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {log.recordedAt.replace('T', ' ').slice(0, 16)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="text-xs font-mono font-medium text-slate-800">{log.formCode}</div>
                      <div className="text-[11px] text-slate-500">{LAB_TYPE_LABELS[log.labType]}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{log.areaName}</div>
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
                      {log.recordedBy}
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
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
