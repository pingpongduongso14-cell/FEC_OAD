import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Edit3, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  AirThresholdPreset,
  AllowableThresholdCatalog,
  deleteThresholdPreset,
  formatAirPresetParams,
  formatHumidityPresetParams,
  formatSurfacePresetParams,
  formatTempPresetParams,
  formatUvPresetParams,
  getActiveMicroParamModes,
  getDefaultParameterThreshold,
  getParameterThresholdSuggestions,
  HumidityThresholdPreset,
  restoreDefaultCategoryPresets,
  SurfaceThresholdPreset,
  TemperatureThresholdPreset,
  ThresholdPresetCategory,
  upsertAirPreset,
  upsertHumidityPreset,
  upsertSurfacePreset,
  upsertTemperaturePreset,
  upsertUvPreset,
  UvThresholdPreset,
} from '../domain/thresholdPresets';

type AnyPreset =
  | TemperatureThresholdPreset
  | HumidityThresholdPreset
  | SurfaceThresholdPreset
  | AirThresholdPreset
  | UvThresholdPreset;

export interface ThresholdPresetManagerProps {
  category: ThresholdPresetCategory;
  catalog: AllowableThresholdCatalog;
  activePresetId: string;
  selectedParameters?: string[];
  customParameter?: string;
  initialMode?: 'add' | 'edit';
  initialEditPresetId?: string | null;
  requestKey?: number;
  multiSelect?: boolean;
  selectedPresetIds?: string[];
  onTogglePreset?: (preset: AnyPreset) => void;
  onSelectAllPresets?: (presets: AnyPreset[]) => void;
  onClearAllPresets?: () => void;
  onChangeCatalog: (next: AllowableThresholdCatalog) => void;
  onSelectPreset: (preset: AnyPreset) => void;
  onDeletedPreset?: (deletedId: string) => void;
  onClose?: () => void;
}

const CATEGORY_META: Record<
  ThresholdPresetCategory,
  { title: string; areaPlaceholder: string; fixedIndicatorLabel?: string }
> = {
  temperature: {
    title: 'Ngưỡng nhiệt độ (°C)',
    areaPlaceholder: 'VD: Tủ lạnh bảo quản mẫu, Kho lạnh...',
    fixedIndicatorLabel: 'Chỉ tiêu: Nhiệt độ (°C)',
  },
  humidity: {
    title: 'Ngưỡng độ ẩm (%RH)',
    areaPlaceholder: 'VD: Phòng sấy, Kho bảo quản khô...',
    fixedIndicatorLabel: 'Chỉ tiêu: Độ ẩm (%RH)',
  },
  surface: {
    title: 'Ngưỡng vi sinh bề mặt',
    areaPlaceholder: 'VD: Phòng sạch ISO 7, Phòng PCR vô trùng...',
  },
  air: {
    title: 'Ngưỡng vi sinh không khí',
    areaPlaceholder: 'VD: Phòng cấy vô trùng ISO 6, Hành lang sạch...',
  },
  uv: {
    title: 'Ngưỡng hiệu năng đèn UV',
    areaPlaceholder: 'VD: Đèn UV phòng PCR, Tủ cấy vô trùng...',
    fixedIndicatorLabel: 'Chỉ tiêu: Hiệu suất diệt khuẩn (%) · Thời gian sử dụng bóng (giờ)',
  },
};

function parseNullableNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  return Number(trimmed);
}

function getCategoryItems(
  catalog: AllowableThresholdCatalog,
  category: ThresholdPresetCategory
): AnyPreset[] {
  return catalog[category];
}

export const ThresholdPresetManager: React.FC<ThresholdPresetManagerProps> = ({
  category,
  catalog,
  activePresetId,
  selectedParameters = [],
  customParameter = '',
  initialMode,
  initialEditPresetId,
  requestKey = 0,
  multiSelect = false,
  selectedPresetIds = [],
  onTogglePreset,
  onSelectAllPresets,
  onClearAllPresets,
  onChangeCatalog,
  onSelectPreset,
  onDeletedPreset,
  onClose,
}) => {
  const selectedIdSet = useMemo(() => new Set(selectedPresetIds), [selectedPresetIds]);
  const selectedItems = useMemo(
    () =>
      multiSelect
        ? getCategoryItems(catalog, category).filter((item) => selectedIdSet.has(item.id))
        : [],
    [multiSelect, catalog, category, selectedIdSet]
  );
  const selectedCount = selectedItems.length;
  const meta = CATEGORY_META[category];
  const items = getCategoryItems(catalog, category);
  const microModes = useMemo(
    () => getActiveMicroParamModes(selectedParameters, customParameter),
    [selectedParameters, customParameter]
  );

  const areaInputRef = useRef<HTMLInputElement | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [areaLabel, setAreaLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Temperature fields
  const [tempMin, setTempMin] = useState('');
  const [tempMax, setTempMax] = useState('25');

  // Humidity fields
  const [rhMin, setRhMin] = useState('');
  const [rhMax, setRhMax] = useState('70');
  const [rhStrict, setRhStrict] = useState(false);

  // Surface fields
  const [surfTpc, setSurfTpc] = useState('5');
  const [surfMold, setSurfMold] = useState('5');
  const [surfStrict, setSurfStrict] = useState(false);

  // Air fields
  const [airSettle, setAirSettle] = useState('5');
  const [airSampler, setAirSampler] = useState('10');
  const [airMold, setAirMold] = useState('5');
  const [airStrict, setAirStrict] = useState(false);

  // Per-indicator thresholds for non-TPC/non-Mold surface & air indicators
  const [paramDrafts, setParamDrafts] = useState<Record<string, string>>({});

  // UV fields
  const [uvMinPct, setUvMinPct] = useState('80');
  const [uvMaxHours, setUvMaxHours] = useState('2000');

  const microKind: 'surface' | 'air' = category === 'air' ? 'air' : 'surface';

  // Union of currently active otherParams and any extra keys loaded from the preset being edited
  const visibleOtherParams = useMemo(() => {
    if (category !== 'surface' && category !== 'air') return [];
    const seen = new Set<string>(microModes.otherParams);
    const ordered = [...microModes.otherParams];
    if (editingId) {
      for (const k of Object.keys(paramDrafts)) {
        if (k !== 'TPC' && k !== 'Men-Mốc' && !seen.has(k)) {
          seen.add(k);
          ordered.push(k);
        }
      }
    }
    return ordered;
  }, [category, microModes.otherParams, editingId, paramDrafts]);

  const formatRowParams = (preset: AnyPreset): string => {
    switch (category) {
      case 'temperature':
        return formatTempPresetParams(preset as TemperatureThresholdPreset);
      case 'humidity':
        return formatHumidityPresetParams(preset as HumidityThresholdPreset);
      case 'surface':
        return formatSurfacePresetParams(
          preset as SurfaceThresholdPreset,
          selectedParameters,
          customParameter
        );
      case 'air':
        return formatAirPresetParams(
          preset as AirThresholdPreset,
          selectedParameters,
          customParameter
        );
      case 'uv':
        return formatUvPresetParams(preset as UvThresholdPreset);
    }
  };

  const resetDraft = () => {
    setEditingId(null);
    setAreaLabel('');
    setErrorMsg('');
    setTempMin('');
    setTempMax('25');
    setRhMin('');
    setRhMax('70');
    setRhStrict(false);
    setSurfTpc('5');
    setSurfMold('5');
    setSurfStrict(false);
    setAirSettle('5');
    setAirSampler('10');
    setAirMold('5');
    setAirStrict(false);
    setParamDrafts({});
    setUvMinPct('80');
    setUvMaxHours('2000');
  };

  const handleStartEdit = (preset: AnyPreset) => {
    setEditingId(preset.id);
    setAreaLabel(preset.areaLabel);
    setErrorMsg('');
    setStatusMsg('');
    switch (category) {
      case 'temperature': {
        const p = preset as TemperatureThresholdPreset;
        setTempMin(p.minTempC === null ? '' : String(p.minTempC));
        setTempMax(String(p.maxTempC));
        break;
      }
      case 'humidity': {
        const p = preset as HumidityThresholdPreset;
        setRhMin(p.minRhPct === null ? '' : String(p.minRhPct));
        setRhMax(String(p.maxRhPct));
        setRhStrict(Boolean(p.maxRhStrict));
        break;
      }
      case 'surface': {
        const p = preset as SurfaceThresholdPreset;
        setSurfTpc(String(p.maxTpcCfu));
        setSurfMold(String(p.maxMoldCfu));
        setSurfStrict(Boolean(p.strictLess));
        setParamDrafts({ ...(p.parameterLimits || {}) });
        break;
      }
      case 'air': {
        const p = preset as AirThresholdPreset;
        setAirSettle(String(p.settleMaxTpc));
        setAirSampler(String(p.samplerMaxTpc));
        setAirMold(String(p.maxMold));
        setAirStrict(Boolean(p.strictLess));
        setParamDrafts({ ...(p.parameterLimits || {}) });
        break;
      }
      case 'uv': {
        const p = preset as UvThresholdPreset;
        setUvMinPct(String(p.minReductionPct));
        setUvMaxHours(p.maxLampHours === null ? '' : String(p.maxLampHours));
        break;
      }
    }
  };

  useEffect(() => {
    if (!initialMode) return;
    if (initialMode === 'edit') {
      const targetId = initialEditPresetId || activePresetId;
      const target = items.find((item) => item.id === targetId);
      if (target) {
        handleStartEdit(target);
      } else {
        resetDraft();
      }
    } else if (initialMode === 'add') {
      resetDraft();
      setStatusMsg('');
    }
    const timer = window.setTimeout(() => {
      areaInputRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMode, initialEditPresetId, requestKey]);

  const handleDelete = (id: string) => {
    setErrorMsg('');
    const target = items.find((item) => item.id === id);
    if (editingId === id) {
      resetDraft();
    }
    switch (category) {
      case 'temperature':
        onChangeCatalog({
          ...catalog,
          temperature: deleteThresholdPreset(catalog.temperature, id),
        });
        break;
      case 'humidity':
        onChangeCatalog({
          ...catalog,
          humidity: deleteThresholdPreset(catalog.humidity, id),
        });
        break;
      case 'surface':
        onChangeCatalog({
          ...catalog,
          surface: deleteThresholdPreset(catalog.surface, id),
        });
        break;
      case 'air':
        onChangeCatalog({
          ...catalog,
          air: deleteThresholdPreset(catalog.air, id),
        });
        break;
      case 'uv':
        onChangeCatalog({
          ...catalog,
          uv: deleteThresholdPreset(catalog.uv, id),
        });
        break;
    }
    onDeletedPreset?.(id);
    setStatusMsg(
      target ? `Đã xóa & lưu danh sách (đã bỏ "${target.areaLabel}").` : 'Đã xóa & lưu danh sách.'
    );
  };

  const handleRestoreDefaults = () => {
    resetDraft();
    onChangeCatalog(restoreDefaultCategoryPresets(catalog, category));
    setStatusMsg('Đã khôi phục & lưu danh sách mặc định SOP.');
  };

  const collectParameterLimitsForSave = (): Record<string, string> | undefined => {
    if (visibleOtherParams.length === 0) return undefined;
    const collected: Record<string, string> = {};
    for (const param of visibleOtherParams) {
      const val = (paramDrafts[param] ?? getDefaultParameterThreshold(param, microKind)).trim();
      if (val) {
        collected[param] = val;
      }
    }
    return Object.keys(collected).length > 0 ? collected : undefined;
  };

  const handleSave = () => {
    setErrorMsg('');
    setStatusMsg('');
    const wasAdding = !editingId;
    const shouldApply = wasAdding || editingId === activePresetId;

    switch (category) {
      case 'temperature': {
        const minVal = parseNullableNumber(tempMin);
        const maxVal = Number(tempMax);
        const res = upsertTemperaturePreset(catalog.temperature, {
          id: editingId,
          areaLabel,
          minTempC: minVal,
          maxTempC: maxVal,
        });
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        onChangeCatalog({ ...catalog, temperature: res.items });
        if (shouldApply) onSelectPreset(res.saved);
        resetDraft();
        setStatusMsg(
          wasAdding
            ? `Đã bổ sung & lưu "${res.saved.areaLabel}".`
            : `Đã cập nhật & lưu "${res.saved.areaLabel}".`
        );
        return;
      }
      case 'humidity': {
        const minVal = parseNullableNumber(rhMin);
        const maxVal = Number(rhMax);
        const res = upsertHumidityPreset(catalog.humidity, {
          id: editingId,
          areaLabel,
          minRhPct: minVal,
          maxRhPct: maxVal,
          maxRhStrict: rhStrict,
        });
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        onChangeCatalog({ ...catalog, humidity: res.items });
        if (shouldApply) onSelectPreset(res.saved);
        resetDraft();
        setStatusMsg(
          wasAdding
            ? `Đã bổ sung & lưu "${res.saved.areaLabel}".`
            : `Đã cập nhật & lưu "${res.saved.areaLabel}".`
        );
        return;
      }
      case 'surface': {
        const parameterLimits = collectParameterLimitsForSave();
        const res = upsertSurfacePreset(catalog.surface, {
          id: editingId,
          areaLabel,
          maxTpcCfu: microModes.hasTpc ? Number(surfTpc) : Number(surfTpc || 5),
          maxMoldCfu: microModes.hasMold ? Number(surfMold) : Number(surfMold || 5),
          strictLess: surfStrict,
          ...(parameterLimits ? { parameterLimits } : {}),
        });
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        onChangeCatalog({ ...catalog, surface: res.items });
        if (wasAdding && multiSelect && onTogglePreset) {
          onTogglePreset(res.saved);
        } else if (shouldApply) {
          onSelectPreset(res.saved);
        }
        resetDraft();
        setStatusMsg(
          wasAdding
            ? `Đã bổ sung & lưu "${res.saved.areaLabel}".`
            : `Đã cập nhật & lưu "${res.saved.areaLabel}".`
        );
        return;
      }
      case 'air': {
        const parameterLimits = collectParameterLimitsForSave();
        const res = upsertAirPreset(catalog.air, {
          id: editingId,
          areaLabel,
          settleMaxTpc: microModes.hasTpc ? Number(airSettle) : Number(airSettle || 5),
          samplerMaxTpc: microModes.hasTpc ? Number(airSampler) : Number(airSampler || 10),
          maxMold: microModes.hasMold ? Number(airMold) : Number(airMold || 5),
          strictLess: airStrict,
          ...(parameterLimits ? { parameterLimits } : {}),
        });
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        onChangeCatalog({ ...catalog, air: res.items });
        if (wasAdding && multiSelect && onTogglePreset) {
          onTogglePreset(res.saved);
        } else if (shouldApply) {
          onSelectPreset(res.saved);
        }
        resetDraft();
        setStatusMsg(
          wasAdding
            ? `Đã bổ sung & lưu "${res.saved.areaLabel}".`
            : `Đã cập nhật & lưu "${res.saved.areaLabel}".`
        );
        return;
      }
      case 'uv': {
        const hoursVal = parseNullableNumber(uvMaxHours);
        const res = upsertUvPreset(catalog.uv, {
          id: editingId,
          areaLabel,
          minReductionPct: Number(uvMinPct),
          maxLampHours: hoursVal,
        });
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        onChangeCatalog({ ...catalog, uv: res.items });
        if (shouldApply) onSelectPreset(res.saved);
        resetDraft();
        setStatusMsg(
          wasAdding
            ? `Đã bổ sung & lưu "${res.saved.areaLabel}".`
            : `Đã cập nhật & lưu "${res.saved.areaLabel}".`
        );
        return;
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSave();
    }
  };

  const indicatorContextText = useMemo(() => {
    if (meta.fixedIndicatorLabel) return meta.fixedIndicatorLabel;
    if (microModes.allParams.length > 0) {
      return `Theo chỉ tiêu đã chọn: ${microModes.allParams.join(', ')}`;
    }
    return category === 'surface'
      ? 'Mặc định TPC & Men-Mốc · Chọn chỉ tiêu kiểm soát ở trên để thêm ngưỡng riêng cho từng chỉ tiêu'
      : 'Mặc định TPC (lắng / hút khí) & Men-Mốc · Chọn chỉ tiêu kiểm soát ở trên để thêm ngưỡng riêng cho từng chỉ tiêu';
  }, [meta.fixedIndicatorLabel, microModes.allParams, category]);

  return (
    <div
      data-testid={`threshold-manager-${category}`}
      className="mt-2 p-2.5 bg-slate-50 border border-slate-200 rounded-md space-y-2.5"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-slate-800 truncate">
            {meta.title}
          </p>
          <p className="text-[10px] text-slate-500">
            {multiSelect ? (
              <>
                {items.length} khu vực cấu hình · Chọn nhiều để áp dụng, sửa hoặc xóa ·{' '}
                <span
                  data-testid={`threshold-mgr-selected-count-${category}`}
                  className={`tabular-nums ${
                    selectedCount > 0 ? 'font-medium text-teal-700' : 'text-slate-500'
                  }`}
                >
                  Đã chọn {selectedCount}/{items.length}
                </span>
              </>
            ) : (
              <>{items.length} khu vực cấu hình · Chọn để áp dụng, sửa hoặc xóa</>
            )}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {multiSelect && items.length > 0 && onSelectAllPresets && selectedCount < items.length && (
            <button
              type="button"
              data-testid={`threshold-mgr-select-all-${category}`}
              aria-label={`Chọn tất cả ${items.length} ngưỡng`}
              onClick={() => onSelectAllPresets(items)}
              className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-medium text-teal-700 hover:text-teal-900 bg-white hover:bg-teal-50 border border-teal-200 rounded transition-colors whitespace-nowrap"
            >
              Chọn tất cả ({items.length})
            </button>
          )}
          {multiSelect && onClearAllPresets && selectedCount > 0 && (
            <button
              type="button"
              data-testid={`threshold-mgr-clear-all-${category}`}
              aria-label={`Bỏ chọn ${selectedCount} ngưỡng đang chọn`}
              onClick={onClearAllPresets}
              className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-medium text-slate-600 hover:text-rose-700 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded transition-colors whitespace-nowrap"
            >
              Bỏ chọn ({selectedCount})
            </button>
          )}
          <button
            type="button"
            onClick={handleRestoreDefaults}
            title="Khôi phục danh sách mặc định SOP"
            className="inline-flex items-center gap-1 px-1.5 py-1 text-[10px] font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded transition-colors"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Mặc định</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={`Đóng quản lý ${meta.title}`}
              className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {multiSelect && selectedItems.length > 0 && (
        <div
          data-testid={`threshold-mgr-selected-summary-${category}`}
          className="px-2 py-1 text-[10px] text-teal-900 bg-teal-50/80 border border-teal-200/80 rounded"
        >
          <span className="font-semibold">Đang chọn ({selectedItems.length}):</span>{' '}
          {selectedItems.map((item) => item.areaLabel).join(' · ')}
        </div>
      )}

      {/* Existing presets list */}
      <div
        {...(multiSelect
          ? { role: 'group', 'aria-label': `Chọn nhiều ${meta.title}` }
          : {})}
        className="max-h-48 overflow-y-auto bg-white border border-slate-200 rounded divide-y divide-slate-100"
      >
        {items.length === 0 ? (
          <div className="px-2.5 py-3 text-[11px] text-slate-500 text-center">
            Chưa có ngưỡng khu vực nào. Thêm mới bên dưới hoặc bấm Mặc định.
          </div>
        ) : (
          items.map((preset) => {
            const isActive = preset.id === activePresetId;
            const isSelected = multiSelect && selectedIdSet.has(preset.id);
            const isEditing = preset.id === editingId;
            const paramText = formatRowParams(preset);
            return (
              <div
                key={preset.id}
                data-testid={`threshold-row-${category}-${preset.id}`}
                className={`flex items-center justify-between gap-2 px-2 py-1.5 transition-colors ${
                  isEditing
                    ? 'bg-amber-50/80'
                    : isSelected || (!multiSelect && isActive)
                    ? 'bg-teal-50/70'
                    : 'hover:bg-slate-50'
                }`}
              >
                {multiSelect ? (
                  <label className="min-w-0 flex-1 flex items-start gap-2 cursor-pointer text-left">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onTogglePreset?.(preset)}
                      aria-label={`Chọn ${preset.areaLabel}`}
                      className="w-3.5 h-3.5 mt-0.5 rounded border-slate-300 text-teal-700 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-medium text-slate-800 truncate">
                          {preset.areaLabel}
                        </span>
                        {isSelected ? (
                          <span className="text-[10px] font-medium text-teal-700 shrink-0">
                            · Đã chọn
                          </span>
                        ) : isActive ? (
                          <span className="text-[10px] text-slate-500 shrink-0">
                            · Ngưỡng chính
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[10px] font-mono tabular-nums text-slate-500 truncate">
                        {paramText}
                      </div>
                    </div>
                  </label>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectPreset(preset)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-medium text-slate-800 truncate">
                        {preset.areaLabel}
                      </span>
                      {isActive && (
                        <span className="text-[10px] font-medium text-teal-700 shrink-0">
                          · Đang chọn
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono tabular-nums text-slate-500 truncate">
                      {paramText}
                    </div>
                  </button>
                )}
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStartEdit(preset)}
                    aria-label={`Sửa ngưỡng ${preset.areaLabel}`}
                    className="p-1 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(preset.id)}
                    aria-label={`Xóa ngưỡng ${preset.areaLabel}`}
                    className="p-1 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add / Edit inline editor */}
      <div className="pt-2 border-t border-slate-200 space-y-2" onKeyDown={handleKeyDown}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-700">
            {editingId ? 'Điều chỉnh khu vực & thông số' : 'Thêm khu vực & thông số mới'}
          </span>
          {editingId && (
            <button
              type="button"
              onClick={resetDraft}
              className="text-[10px] font-medium text-slate-500 hover:text-slate-800"
            >
              Hủy sửa
            </button>
          )}
        </div>

        {/* Indicator context banner */}
        <div
          data-testid={`threshold-mgr-indicator-context-${category}`}
          className="px-2 py-1 text-[10px] text-teal-900 bg-teal-50/70 border border-teal-200/80 rounded"
        >
          {indicatorContextText}
        </div>

        <div>
          <label
            htmlFor={`tm-${category}-area`}
            className="block text-[10px] font-medium text-slate-600 mb-0.5"
          >
            Tên khu vực / phạm vi
          </label>
          <input
            ref={areaInputRef}
            id={`tm-${category}-area`}
            type="text"
            value={areaLabel}
            onChange={(e) => {
              setAreaLabel(e.target.value);
              if (errorMsg) setErrorMsg('');
            }}
            placeholder={meta.areaPlaceholder}
            className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
          />
        </div>

        {category === 'temperature' && (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="tm-temperature-min"
                className="block text-[10px] text-slate-600 mb-0.5"
              >
                Nhiệt độ min (°C, tùy chọn)
              </label>
              <input
                id="tm-temperature-min"
                type="number"
                step="0.5"
                value={tempMin}
                onChange={(e) => setTempMin(e.target.value)}
                placeholder="Trống = ≤ max"
                className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label
                htmlFor="tm-temperature-max"
                className="block text-[10px] text-slate-600 mb-0.5"
              >
                Nhiệt độ max (°C)
              </label>
              <input
                id="tm-temperature-max"
                type="number"
                step="0.5"
                value={tempMax}
                onChange={(e) => setTempMax(e.target.value)}
                placeholder="VD: 25"
                className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>
        )}

        {category === 'humidity' && (
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="tm-humidity-min"
                  className="block text-[10px] text-slate-600 mb-0.5"
                >
                  Độ ẩm min (%RH, tùy chọn)
                </label>
                <input
                  id="tm-humidity-min"
                  type="number"
                  step="1"
                  value={rhMin}
                  onChange={(e) => setRhMin(e.target.value)}
                  placeholder="Trống = ≤ max"
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label
                  htmlFor="tm-humidity-max"
                  className="block text-[10px] text-slate-600 mb-0.5"
                >
                  Độ ẩm max (%RH)
                </label>
                <input
                  id="tm-humidity-max"
                  type="number"
                  step="1"
                  value={rhMax}
                  onChange={(e) => setRhMax(e.target.value)}
                  placeholder="VD: 70"
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
              <input
                id="tm-humidity-strict"
                type="checkbox"
                checked={rhStrict}
                onChange={(e) => setRhStrict(e.target.checked)}
                className="w-3 h-3 rounded border-slate-300 text-teal-700"
              />
              <span>Nghiêm ngặt (&lt; RH max)</span>
            </label>
          </div>
        )}

        {category === 'surface' && (
          <div className="space-y-2">
            {(microModes.hasTpc || microModes.hasMold) && (
              <div className="space-y-1.5">
                <div
                  className={`grid gap-2 ${
                    microModes.hasTpc && microModes.hasMold ? 'grid-cols-2' : 'grid-cols-1'
                  }`}
                >
                  {microModes.hasTpc && (
                    <div>
                      <label
                        htmlFor="tm-surface-tpc"
                        className="block text-[10px] text-slate-600 mb-0.5"
                      >
                        TPC max (CFU/cm²)
                      </label>
                      <input
                        id="tm-surface-tpc"
                        type="number"
                        min="0"
                        step="1"
                        value={surfTpc}
                        onChange={(e) => setSurfTpc(e.target.value)}
                        className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                      />
                    </div>
                  )}
                  {microModes.hasMold && (
                    <div>
                      <label
                        htmlFor="tm-surface-mold"
                        className="block text-[10px] text-slate-600 mb-0.5"
                      >
                        Men-Mốc max (CFU/cm²)
                      </label>
                      <input
                        id="tm-surface-mold"
                        type="number"
                        min="0"
                        step="1"
                        value={surfMold}
                        onChange={(e) => setSurfMold(e.target.value)}
                        className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                      />
                    </div>
                  )}
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                  <input
                    id="tm-surface-strict"
                    type="checkbox"
                    checked={surfStrict}
                    onChange={(e) => setSurfStrict(e.target.checked)}
                    className="w-3 h-3 rounded border-slate-300 text-teal-700"
                  />
                  <span>Nghiêm ngặt (&lt; giá trị max)</span>
                </label>
              </div>
            )}

            {visibleOtherParams.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {visibleOtherParams.map((param, idx) => {
                  const listId = `tm-surface-param-list-${idx}`;
                  const suggestions = getParameterThresholdSuggestions(param, 'surface');
                  const value =
                    paramDrafts[param] ?? getDefaultParameterThreshold(param, 'surface');
                  return (
                    <div key={param}>
                      <label
                        htmlFor={`tm-surface-param-${idx}`}
                        className="block text-[10px] font-medium text-slate-600 mb-0.5 truncate"
                      >
                        Ngưỡng {param}
                      </label>
                      <input
                        id={`tm-surface-param-${idx}`}
                        data-param={param}
                        type="text"
                        list={listId}
                        value={value}
                        onChange={(e) =>
                          setParamDrafts((prev) => ({ ...prev, [param]: e.target.value }))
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
            )}
          </div>
        )}

        {category === 'air' && (
          <div className="space-y-2">
            {(microModes.hasTpc || microModes.hasMold) && (
              <div className="space-y-1.5">
                <div
                  className={`grid gap-1.5 ${
                    microModes.hasTpc && microModes.hasMold
                      ? 'grid-cols-3'
                      : microModes.hasTpc
                      ? 'grid-cols-2'
                      : 'grid-cols-1'
                  }`}
                >
                  {microModes.hasTpc && (
                    <>
                      <div>
                        <label
                          htmlFor="tm-air-settle"
                          className="block text-[10px] text-slate-600 mb-0.5"
                        >
                          TPC lắng bụi (30 phút CFU/đĩa)
                        </label>
                        <input
                          id="tm-air-settle"
                          type="number"
                          min="0"
                          step="1"
                          value={airSettle}
                          onChange={(e) => setAirSettle(e.target.value)}
                          className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="tm-air-sampler"
                          className="block text-[10px] text-slate-600 mb-0.5"
                        >
                          TPC hút khí (30 phút CFU/m³)
                        </label>
                        <input
                          id="tm-air-sampler"
                          type="number"
                          min="0"
                          step="1"
                          value={airSampler}
                          onChange={(e) => setAirSampler(e.target.value)}
                          className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    </>
                  )}
                  {microModes.hasMold && (
                    <div>
                      <label
                        htmlFor="tm-air-mold"
                        className="block text-[10px] text-slate-600 mb-0.5"
                      >
                        Men-Mốc max (30 phút CFU)
                      </label>
                      <input
                        id="tm-air-mold"
                        type="number"
                        min="0"
                        step="1"
                        value={airMold}
                        onChange={(e) => setAirMold(e.target.value)}
                        className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                      />
                    </div>
                  )}
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                  <input
                    id="tm-air-strict"
                    type="checkbox"
                    checked={airStrict}
                    onChange={(e) => setAirStrict(e.target.checked)}
                    className="w-3 h-3 rounded border-slate-300 text-teal-700"
                  />
                  <span>Nghiêm ngặt (&lt; giá trị max)</span>
                </label>
              </div>
            )}

            {visibleOtherParams.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {visibleOtherParams.map((param, idx) => {
                  const listId = `tm-air-param-list-${idx}`;
                  const suggestions = getParameterThresholdSuggestions(param, 'air');
                  const value =
                    paramDrafts[param] ?? getDefaultParameterThreshold(param, 'air');
                  return (
                    <div key={param}>
                      <label
                        htmlFor={`tm-air-param-${idx}`}
                        className="block text-[10px] font-medium text-slate-600 mb-0.5 truncate"
                      >
                        Ngưỡng {param}
                      </label>
                      <input
                        id={`tm-air-param-${idx}`}
                        data-param={param}
                        type="text"
                        list={listId}
                        value={value}
                        onChange={(e) =>
                          setParamDrafts((prev) => ({ ...prev, [param]: e.target.value }))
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
            )}
          </div>
        )}

        {category === 'uv' && (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="tm-uv-minpct"
                className="block text-[10px] text-slate-600 mb-0.5"
              >
                Hiệu suất diệt khuẩn min (%)
              </label>
              <input
                id="tm-uv-minpct"
                type="number"
                min="1"
                max="100"
                step="1"
                value={uvMinPct}
                onChange={(e) => setUvMinPct(e.target.value)}
                className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label
                htmlFor="tm-uv-hours"
                className="block text-[10px] text-slate-600 mb-0.5"
              >
                Giờ sử dụng đèn max (tùy chọn)
              </label>
              <input
                id="tm-uv-hours"
                type="number"
                min="1"
                step="100"
                value={uvMaxHours}
                onChange={(e) => setUvMaxHours(e.target.value)}
                placeholder="Trống = không giới hạn"
                className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <p
            role="alert"
            data-testid={`threshold-mgr-error-${category}`}
            className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded px-2 py-1"
          >
            {errorMsg}
          </p>
        )}

        {statusMsg && !errorMsg && (
          <p
            data-testid={`threshold-mgr-status-${category}`}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded px-2 py-1"
          >
            <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{statusMsg}</span>
          </p>
        )}

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleSave}
            data-testid={`threshold-mgr-save-${category}`}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-white bg-teal-700 hover:bg-teal-800 rounded transition-colors"
          >
            {editingId ? (
              <>
                <Check className="w-3 h-3" aria-hidden="true" />
                <span>Cập nhật &amp; Lưu</span>
              </>
            ) : (
              <>
                <Plus className="w-3 h-3" aria-hidden="true" />
                <span>Bổ sung &amp; Lưu</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
