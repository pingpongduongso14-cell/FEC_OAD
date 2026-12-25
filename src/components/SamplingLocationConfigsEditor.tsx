import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Edit3, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { SamplingLocationConfig, SamplingLocationKind } from '../domain/types';
import {
  AirThresholdPreset,
  AllowableThresholdCatalog,
  SurfaceThresholdPreset,
} from '../domain/thresholdPresets';
import { parseMultiSelectTokens, toggleMultiSelectToken } from '../domain/sopData';
import { normalizeLocationPointCount } from '../domain/monitoringSync';
import { ThresholdPresetManager } from './ThresholdPresetManager';

const MAX_POINTS_PER_LOCATION = 5;

interface SamplingLocationConfigsEditorProps {
  section: 'surface_micro' | 'air_micro';
  configs: SamplingLocationConfig[];
  samplingMethodOptions: string[];
  surfacePresets?: SurfaceThresholdPreset[];
  airPresets?: AirThresholdPreset[];
  thresholdCatalog?: AllowableThresholdCatalog;
  selectedParameters?: string[];
  customParameter?: string;
  onChangeThresholdCatalog?: (next: AllowableThresholdCatalog) => void;
  onChangeConfigs: (next: SamplingLocationConfig[]) => void;
  onOpenSamplingMethodManager?: () => void;
  onOpenThresholdManager?: () => void;
  managerOpen?: boolean;
  thresholdManagerOpen?: boolean;
}

function buildNextCode(configs: SamplingLocationConfig[], kind: SamplingLocationKind): string {
  const existing = new Set(configs.map((c) => c.code.trim().toLowerCase()));
  if (kind === 'bsc') {
    let n = 1;
    while (existing.has(`bsc-ii-${String(n).padStart(2, '0')}`)) n++;
    return `BSC-II-${String(n).padStart(2, '0')}`;
  }
  let n = 1;
  while (existing.has(`vt${n}`) || existing.has(`vt ${n}`)) n++;
  return `VT${n}`;
}

function formatPresetOption(
  preset: SurfaceThresholdPreset | AirThresholdPreset,
  isAir: boolean
): string {
  const op = preset.strictLess ? '<' : '≤';
  if (isAir) {
    const p = preset as AirThresholdPreset;
    const unit = p.baseZone === 'bsc' ? 'CFU/30p' : 'CFU/15p';
    return `${p.areaLabel} (${op} ${p.settleMaxTpc} ${unit})`;
  }
  const p = preset as SurfaceThresholdPreset;
  return `${p.areaLabel} (${op} ${p.maxTpcCfu} CFU/cm²)`;
}

function getRowPointCount(cfg: SamplingLocationConfig): number {
  return normalizeLocationPointCount(cfg.pointsPerLocation) ?? 1;
}

export const SamplingLocationConfigsEditor: React.FC<SamplingLocationConfigsEditorProps> = ({
  section,
  configs,
  samplingMethodOptions,
  surfacePresets = [],
  airPresets = [],
  thresholdCatalog,
  selectedParameters,
  customParameter,
  onChangeThresholdCatalog,
  onChangeConfigs,
  onOpenSamplingMethodManager,
  onOpenThresholdManager,
  managerOpen = false,
  thresholdManagerOpen = false,
}) => {
  const isAir = section === 'air_micro';
  const testPrefix = isAir ? 'air' : 'surface';
  const presets = isAir ? airPresets : surfacePresets;
  const canEditPresetsInline = Boolean(thresholdCatalog && onChangeThresholdCatalog);
  const [openMethodRowId, setOpenMethodRowId] = useState<string | null>(null);
  const [openPresetRowId, setOpenPresetRowId] = useState<string | null>(null);
  const [presetLaunchKey, setPresetLaunchKey] = useState(0);

  const indexedConfigs = configs.map((cfg, idx) => ({ cfg, idx }));
  const bscRows = indexedConfigs.filter((item) => item.cfg.kind === 'bsc');
  const otherRows = indexedConfigs.filter((item) => item.cfg.kind !== 'bsc');

  const totalPoints = configs.reduce((sum, c) => sum + getRowPointCount(c), 0);

  const handleAdd = (kind: SamplingLocationKind) => {
    const code = buildNextCode(configs, kind);
    const defaultPreset =
      kind === 'bsc'
        ? presets.find((p) => p.baseZone === 'bsc')?.id
        : presets.find((p) => p.baseZone !== 'bsc')?.id || presets[0]?.id;
    const newItem: SamplingLocationConfig = {
      id: `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind,
      code,
      pointsPerLocation: 1,
      ...(defaultPreset ? { acceptancePresetId: defaultPreset } : {}),
    };
    onChangeConfigs([...configs, newItem]);
  };

  const handleUpdate = (id: string, patch: Partial<SamplingLocationConfig>) => {
    onChangeConfigs(
      configs.map((cfg) => (cfg.id === id ? { ...cfg, ...patch } : cfg))
    );
  };

  const handleRemove = (id: string) => {
    if (openMethodRowId === id) setOpenMethodRowId(null);
    if (openPresetRowId === id) setOpenPresetRowId(null);
    onChangeConfigs(configs.filter((cfg) => cfg.id !== id));
  };

  const handleAddPoint = (cfg: SamplingLocationConfig) => {
    const current = getRowPointCount(cfg);
    if (current >= MAX_POINTS_PER_LOCATION) return;
    handleUpdate(cfg.id, { pointsPerLocation: current + 1 });
  };

  const handleRemovePoint = (cfg: SamplingLocationConfig, ptIdx: number) => {
    const current = getRowPointCount(cfg);
    if (current <= 1) return;
    const nextCount = current - 1;
    let nextLabels: string[] | undefined = undefined;
    if (Array.isArray(cfg.pointLabels) && cfg.pointLabels.length > 0) {
      const padded = Array.from({ length: current }, (_, i) => cfg.pointLabels?.[i] || '');
      padded.splice(ptIdx, 1);
      const trimmed = padded.slice(0, nextCount);
      if (trimmed.some((lbl) => lbl.trim().length > 0)) {
        nextLabels = trimmed;
      }
    }
    handleUpdate(cfg.id, {
      pointsPerLocation: nextCount,
      pointLabels: nextLabels,
    });
  };

  const handleUpdatePointLabel = (cfg: SamplingLocationConfig, ptIdx: number, value: string) => {
    const current = getRowPointCount(cfg);
    const nextLabels = Array.from({ length: current }, (_, i) => cfg.pointLabels?.[i] || '');
    nextLabels[ptIdx] = value;
    handleUpdate(cfg.id, {
      pointLabels: nextLabels.some((lbl) => lbl.trim().length > 0) ? nextLabels : undefined,
    });
  };

  const renderGroupTable = (
    kind: SamplingLocationKind,
    rows: Array<{ cfg: SamplingLocationConfig; idx: number }>
  ) => {
    const isBsc = kind === 'bsc';
    const title = isBsc ? 'Tủ an toàn sinh học' : 'Vị trí khác';
    const maxPts =
      rows.length > 0
        ? Math.max(1, ...rows.map((r) => getRowPointCount(r.cfg)))
        : 3;
    const canAnyAddBeyond = rows.some((r) => getRowPointCount(r.cfg) < MAX_POINTS_PER_LOCATION);
    const showTrailingAddCol =
      rows.length > 0 &&
      maxPts < MAX_POINTS_PER_LOCATION &&
      rows.some((r) => getRowPointCount(r.cfg) === maxPts);
    const colCount =
      (isBsc ? 1 : 2) + // Mã số (+ Mô tả for other)
      maxPts + // Điểm 1..N
      (showTrailingAddCol ? 1 : 0) + // + Điểm header slot
      1; // Xóa

    return (
      <div
        data-testid={`${testPrefix}-${isBsc ? 'bsc' : 'other'}-group`}
        className={`rounded-lg border overflow-hidden ${
          isBsc ? 'border-teal-200/90 bg-white' : 'border-slate-200 bg-white'
        }`}
      >
        {/* Group Header */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b ${
            isBsc
              ? 'bg-teal-50/60 border-teal-200/80'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <span
              className={`w-1.5 h-4 rounded-full ${
                isBsc ? 'bg-teal-600' : 'bg-slate-500'
              }`}
              aria-hidden="true"
            />
            <span
              className={`text-xs font-semibold ${
                isBsc ? 'text-teal-950' : 'text-slate-800'
              }`}
            >
              {title}
            </span>
            <span className="text-[11px] text-slate-500 tabular-nums">
              ({rows.length})
            </span>
          </div>
          <button
            type="button"
            data-testid={isBsc ? `add-${testPrefix}-bsc-btn` : `add-${testPrefix}-location-btn`}
            onClick={() => handleAdd(kind)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
              isBsc
                ? 'text-teal-800 bg-white hover:bg-teal-50 border-teal-300'
                : 'text-slate-700 bg-white hover:bg-slate-100 border-slate-300'
            }`}
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            <span>{isBsc ? 'Thêm Tủ ATSH' : 'Thêm vị trí khác'}</span>
          </button>
        </div>

        {/* Table Body */}
        {rows.length === 0 ? (
          <div className="px-3 py-3 text-[11px] text-slate-400 italic">
            {isBsc
              ? 'Chưa có tủ an toàn sinh học nào. Nhấn "Thêm Tủ ATSH" để thêm.'
              : 'Chưa có vị trí khác nào. Nhấn "Thêm vị trí khác" để thêm.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table
              data-testid={`${testPrefix}-${isBsc ? 'bsc' : 'other'}-table`}
              className="w-full border-collapse text-xs"
            >
              <thead>
                <tr
                  className={`border-b text-left text-[11px] font-medium ${
                    isBsc
                      ? 'bg-teal-50/25 border-teal-100 text-teal-900/80'
                      : 'bg-slate-50/60 border-slate-100 text-slate-600'
                  }`}
                >
                  <th className="px-2.5 py-1.5 whitespace-nowrap w-[112px]">
                    {isBsc ? 'Mã số' : 'Mã'}
                  </th>
                  {!isBsc && (
                    <th className="px-2 py-1.5 whitespace-nowrap min-w-[160px] w-[190px]">
                      Mô tả
                    </th>
                  )}
                  {Array.from({ length: maxPts }, (_, ptIdx) => (
                    <th
                      key={ptIdx}
                      className="px-2 py-1.5 whitespace-nowrap min-w-[118px]"
                    >
                      Điểm {ptIdx + 1}
                    </th>
                  ))}
                  {showTrailingAddCol && (
                    <th className="px-2 py-1.5 whitespace-nowrap w-[84px] text-slate-400 font-normal">
                      {canAnyAddBeyond ? `Điểm ${maxPts + 1}` : ''}
                    </th>
                  )}
                  <th className="px-2 py-1.5 w-[38px]" aria-label="Thao tác" />
                </tr>
              </thead>
              <tbody>
                {rows.map(({ cfg, idx }, rowPos) => {
                  const rowPts = getRowPointCount(cfg);
                  const methodValue = cfg.samplingMethod || '';
                  const selectedTokens = parseMultiSelectTokens(methodValue);
                  const selectedSet = new Set(selectedTokens);
                  const allMethodOpts = [
                    ...samplingMethodOptions,
                    ...selectedTokens.filter((t) => !samplingMethodOptions.includes(t)),
                  ];
                  const isMethodOpen = openMethodRowId === cfg.id;
                  const isPresetOpen = canEditPresetsInline && openPresetRowId === cfg.id;
                  const isLast = rowPos === rows.length - 1;
                  const rowTint = isBsc ? 'bg-teal-50/20' : 'bg-slate-50/45';

                  return (
                    <React.Fragment key={cfg.id}>
                      {/* Primary row: Code, (Note), Điểm 1, Điểm 2, Điểm 3..., Delete */}
                      <tr
                        data-testid={`${testPrefix}-location-item-${idx}`}
                        className="bg-white align-middle"
                      >
                        <td className="px-2.5 pt-2.5 pb-1.5">
                          <input
                            type="text"
                            data-testid={`${testPrefix}-loc-code-${idx}`}
                            aria-label={`Mã vị trí ${idx + 1}`}
                            value={cfg.code}
                            onChange={(e) => handleUpdate(cfg.id, { code: e.target.value })}
                            placeholder={isBsc ? 'BSC-II-01' : 'VT1'}
                            className={`w-full px-2 py-1 text-xs font-mono font-semibold bg-white border rounded focus:outline-none ${
                              isBsc
                                ? 'text-teal-950 border-teal-200 focus:border-teal-600'
                                : 'text-slate-800 border-slate-300 focus:border-teal-600'
                            }`}
                          />
                        </td>

                        {!isBsc && (
                          <td className="px-2 pt-2.5 pb-1.5">
                            <input
                              type="text"
                              data-testid={`${testPrefix}-loc-note-${idx}`}
                              aria-label={`Mô tả vị trí ${cfg.code}`}
                              value={cfg.note || ''}
                              onChange={(e) => handleUpdate(cfg.id, { note: e.target.value })}
                              placeholder="Mô tả vị trí..."
                              className="w-full px-2 py-1 text-xs text-slate-700 bg-white border border-slate-200 rounded placeholder:text-slate-300 focus:outline-none focus:border-teal-600"
                            />
                          </td>
                        )}

                        {Array.from({ length: maxPts }, (_, ptIdx) => {
                          if (ptIdx < rowPts) {
                            const lbl = cfg.pointLabels?.[ptIdx] || '';
                            return (
                              <td key={ptIdx} className="px-2 pt-2.5 pb-1.5">
                                <div className="relative flex items-center">
                                  <input
                                    type="text"
                                    data-testid={`${testPrefix}-loc-point-${idx}-${ptIdx}`}
                                    aria-label={`${cfg.code} - Điểm ${ptIdx + 1}`}
                                    value={lbl}
                                    onChange={(e) =>
                                      handleUpdatePointLabel(cfg, ptIdx, e.target.value)
                                    }
                                    placeholder={`Điểm ${ptIdx + 1}`}
                                    className={`w-full py-1 text-xs text-slate-700 bg-white border border-slate-200 rounded placeholder:text-slate-400 focus:outline-none focus:border-teal-600 ${
                                      rowPts > 1 ? 'pl-2 pr-6' : 'px-2'
                                    }`}
                                  />
                                  {rowPts > 1 && (
                                    <button
                                      type="button"
                                      data-testid={`${testPrefix}-loc-remove-point-${idx}-${ptIdx}`}
                                      onClick={() => handleRemovePoint(cfg, ptIdx)}
                                      title={`Xóa Điểm ${ptIdx + 1}`}
                                      aria-label={`Xóa Điểm ${ptIdx + 1} của ${cfg.code}`}
                                      className="absolute right-1 p-0.5 text-slate-300 hover:text-rose-600 rounded transition-colors"
                                    >
                                      <X className="w-3 h-3" aria-hidden="true" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            );
                          }

                          if (ptIdx === rowPts && rowPts < MAX_POINTS_PER_LOCATION) {
                            return (
                              <td key={ptIdx} className="px-2 pt-2.5 pb-1.5">
                                <button
                                  type="button"
                                  data-testid={`${testPrefix}-loc-add-point-${idx}`}
                                  onClick={() => handleAddPoint(cfg)}
                                  className="w-full px-2 py-1 text-[11px] font-medium text-teal-700 bg-teal-50/30 hover:bg-teal-50 border border-dashed border-teal-300/80 rounded transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap"
                                >
                                  <Plus className="w-3 h-3" aria-hidden="true" />
                                  <span>Điểm {ptIdx + 1}</span>
                                </button>
                              </td>
                            );
                          }

                          return (
                            <td
                              key={ptIdx}
                              className="px-2 pt-2.5 pb-1.5 text-center text-slate-200 select-none"
                            >
                              —
                            </td>
                          );
                        })}

                        {showTrailingAddCol && (
                          <td className="px-2 pt-2.5 pb-1.5">
                            {rowPts === maxPts && rowPts < MAX_POINTS_PER_LOCATION ? (
                              <button
                                type="button"
                                data-testid={`${testPrefix}-loc-add-point-${idx}`}
                                onClick={() => handleAddPoint(cfg)}
                                className="w-full px-2 py-1 text-[11px] font-medium text-teal-700 bg-teal-50/40 hover:bg-teal-50 border border-dashed border-teal-300 rounded transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap"
                              >
                                <Plus className="w-3 h-3" aria-hidden="true" />
                                <span>Điểm</span>
                              </button>
                            ) : null}
                          </td>
                        )}

                        <td className="px-2 pt-2.5 pb-1.5 text-right">
                          <button
                            type="button"
                            data-testid={`${testPrefix}-loc-remove-${idx}`}
                            onClick={() => handleRemove(cfg.id)}
                            title={`Xóa vị trí ${cfg.code}`}
                            aria-label={`Xóa vị trí ${cfg.code}`}
                            className="p-1 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>

                      {/* Compact per-row metadata: Kỹ thuật lấy mẫu, Mức chấp nhận, Số điểm */}
                      <tr
                        className={`${rowTint} ${
                          !isLast || isMethodOpen || isPresetOpen ? 'border-b border-slate-200/80' : ''
                        }`}
                      >
                        <td colSpan={colCount} className="px-2.5 pt-1 pb-2">
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                            {/* Sampling method trigger */}
                            <div className="flex items-center gap-1.5 min-w-0 flex-1 max-w-[390px]">
                              <span className="text-[10px] font-medium text-slate-500 whitespace-nowrap shrink-0">
                                KT lấy mẫu
                              </span>
                              <button
                                type="button"
                                data-testid={`${testPrefix}-loc-method-toggle-${idx}`}
                                aria-expanded={isMethodOpen}
                                onClick={() => {
                                  if (!isMethodOpen) setOpenPresetRowId(null);
                                  setOpenMethodRowId(isMethodOpen ? null : cfg.id);
                                }}
                                className="flex-1 min-w-[160px] h-7 px-2 text-left text-[11px] bg-white border border-slate-200 rounded hover:border-teal-500 focus:outline-none focus:border-teal-600 flex items-center justify-between gap-1.5"
                              >
                                <span
                                  className={`truncate ${
                                    selectedTokens.length > 0
                                      ? 'text-slate-700'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {selectedTokens.length > 0
                                    ? selectedTokens.join(' · ')
                                    : 'Chọn kỹ thuật lấy mẫu...'}
                                </span>
                                {isMethodOpen ? (
                                  <ChevronUp
                                    className="w-3 h-3 text-slate-400 shrink-0"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <ChevronDown
                                    className="w-3 h-3 text-slate-400 shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            </div>

                            {/* Acceptance preset */}
                            <div className="flex items-center gap-1.5 min-w-0 flex-1 max-w-[390px]">
                              <label
                                htmlFor={`${testPrefix}-loc-preset-${idx}`}
                                className="text-[10px] font-medium text-slate-500 whitespace-nowrap shrink-0"
                              >
                                Mức chấp nhận
                              </label>
                              <select
                                id={`${testPrefix}-loc-preset-${idx}`}
                                data-testid={`${testPrefix}-loc-preset-${idx}`}
                                value={cfg.acceptancePresetId || ''}
                                onChange={(e) => {
                                  handleUpdate(cfg.id, {
                                    acceptancePresetId: e.target.value || undefined,
                                  });
                                  if (isPresetOpen) {
                                    setPresetLaunchKey((k) => k + 1);
                                  }
                                }}
                                className="flex-1 min-w-[160px] h-7 px-2 text-[11px] text-slate-700 bg-white border border-slate-200 rounded focus:outline-none focus:border-teal-600 cursor-pointer"
                              >
                                <option value="">— Theo mặc định chung —</option>
                                {presets.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {formatPresetOption(p, isAir)}
                                  </option>
                                ))}
                              </select>
                              {canEditPresetsInline && (
                                <button
                                  type="button"
                                  data-testid={`${testPrefix}-loc-preset-edit-${idx}`}
                                  aria-expanded={isPresetOpen}
                                  aria-label={`Điều chỉnh mức chấp nhận cho ${cfg.code}`}
                                  title="Điều chỉnh hoặc bổ sung mức chấp nhận"
                                  onClick={() => {
                                    if (isPresetOpen) {
                                      setOpenPresetRowId(null);
                                    } else {
                                      setOpenMethodRowId(null);
                                      setOpenPresetRowId(cfg.id);
                                      setPresetLaunchKey((k) => k + 1);
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium rounded border transition-colors shrink-0 whitespace-nowrap ${
                                    isPresetOpen
                                      ? 'bg-teal-50 text-teal-800 border-teal-400'
                                      : 'bg-white text-slate-600 border-slate-200 hover:bg-teal-50 hover:text-teal-800 hover:border-teal-300'
                                  }`}
                                >
                                  <Edit3 className="w-3 h-3" aria-hidden="true" />
                                  <span>{isPresetOpen ? 'Đóng' : 'Điều chỉnh'}</span>
                                </button>
                              )}
                            </div>

                            <span
                              data-testid={`${testPrefix}-loc-points-${idx}`}
                              className="text-[10px] font-medium text-slate-500 tabular-nums whitespace-nowrap ml-auto"
                            >
                              {rowPts} điểm/vị trí
                            </span>
                          </div>

                          {/* Inline ThresholdPresetManager for adjusting/adding/deleting presets right from this row */}
                          {isPresetOpen && thresholdCatalog && onChangeThresholdCatalog && (
                            <div
                              data-testid={`${testPrefix}-loc-preset-panel-${idx}`}
                              className="mt-2"
                            >
                              <ThresholdPresetManager
                                category={isAir ? 'air' : 'surface'}
                                catalog={thresholdCatalog}
                                activePresetId={cfg.acceptancePresetId || ''}
                                selectedParameters={selectedParameters}
                                customParameter={customParameter}
                                initialMode={cfg.acceptancePresetId ? 'edit' : 'add'}
                                initialEditPresetId={cfg.acceptancePresetId || null}
                                requestKey={presetLaunchKey}
                                onChangeCatalog={onChangeThresholdCatalog}
                                onSelectPreset={(preset) =>
                                  handleUpdate(cfg.id, { acceptancePresetId: preset.id })
                                }
                                onDeletedPreset={(deletedId) =>
                                  onChangeConfigs(
                                    configs.map((item) =>
                                      item.acceptancePresetId === deletedId
                                        ? { ...item, acceptancePresetId: undefined }
                                        : item
                                    )
                                  )
                                }
                                onClose={() => setOpenPresetRowId(null)}
                              />
                            </div>
                          )}

                          {/* Inline multi-select panel for sampling methods */}
                          {isMethodOpen && (
                            <div
                              data-testid={`${testPrefix}-loc-method-panel-${idx}`}
                              className="mt-2 p-2 bg-white border border-teal-200 rounded-md space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
                                <span>
                                  Chọn kỹ thuật lấy mẫu cho{' '}
                                  <strong className="font-mono text-slate-800">
                                    {cfg.code}
                                  </strong>
                                </span>
                                <div className="inline-flex items-center gap-2">
                                  {selectedTokens.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdate(cfg.id, { samplingMethod: '' })
                                      }
                                      className="text-[10px] text-slate-500 hover:text-rose-700"
                                    >
                                      Bỏ chọn
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setOpenMethodRowId(null)}
                                    className="text-[10px] font-medium text-teal-700 hover:text-teal-900"
                                  >
                                    Xong
                                  </button>
                                </div>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {allMethodOpts.map((opt) => {
                                  const checked = selectedSet.has(opt);
                                  return (
                                    <label
                                      key={opt}
                                      className={`flex items-start gap-2 px-2 py-1 rounded border text-xs cursor-pointer transition-colors ${
                                        checked
                                          ? 'bg-teal-50 border-teal-400 text-teal-900 font-medium'
                                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() =>
                                          handleUpdate(cfg.id, {
                                            samplingMethod: toggleMultiSelectToken(
                                              methodValue,
                                              opt,
                                              400
                                            ),
                                          })
                                        }
                                        className="w-3.5 h-3.5 mt-0.5 rounded border-slate-300 text-teal-700 shrink-0"
                                      />
                                      <span className="leading-snug flex-1">{opt}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </td>
                      </tr>
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      data-testid={`${testPrefix}-locations-section`}
      className="pt-3 border-t border-slate-100 space-y-3"
    >
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="text-[11px] font-semibold text-slate-700">
            Vị trí thực hiện
          </span>
          <span
            data-testid={`${testPrefix}-locations-summary`}
            className="text-[11px] text-slate-500 tabular-nums"
          >
            {configs.length} vị trí ({bscRows.length} Tủ ATSH · {otherRows.length} Vị trí khác) · Tổng {totalPoints} điểm
          </span>
        </div>
        <div className="inline-flex flex-wrap items-center gap-1.5">
          {onOpenSamplingMethodManager && (
            <button
              type="button"
              data-testid={`toggle-mgr-${testPrefix}-sampling-method`}
              aria-expanded={managerOpen}
              onClick={onOpenSamplingMethodManager}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-teal-800 whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
              <span>{managerOpen ? 'Đóng KT lấy mẫu' : 'Quản lý KT lấy mẫu'}</span>
            </button>
          )}
          {onOpenThresholdManager && (
            <button
              type="button"
              data-testid={`toggle-threshold-mgr-${testPrefix}-loc`}
              aria-expanded={thresholdManagerOpen}
              onClick={onOpenThresholdManager}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-teal-800 whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
              <span>{thresholdManagerOpen ? 'Đóng mức chấp nhận' : 'Quản lý ngưỡng'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Two grouped tables matching the requested layout */}
      <div className="space-y-3">
        {renderGroupTable('bsc', bscRows)}
        {renderGroupTable('other', otherRows)}
      </div>
    </div>
  );
};
