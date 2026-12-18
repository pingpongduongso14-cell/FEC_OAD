import React, { useEffect, useState } from 'react';
import { Check, Edit3, Plus, RotateCcw, Star, Trash2, X } from 'lucide-react';
import {
  MICRO_CULTURE_MEDIA_PRESETS,
  PRESET_MICRO_PARAMETERS,
} from '../domain/catalogData';
import {
  ManagedCultureMediaCatalog,
  addCultureMediumOption,
  deleteCultureMediumOption,
  getManagedCultureMediaOptions,
  restoreCultureMediaForParam,
  setDefaultCultureMediumOption,
  updateCultureMediumOption,
} from '../domain/cultureMediaPresets';

export interface CultureMediaCatalogManagerProps {
  catalog: ManagedCultureMediaCatalog;
  activeParam: string;
  onSelectActiveParam: (param: string) => void;
  selectedParamsInSection: string[];
  currentMediaMap: Record<string, string>;
  testIdPrefix: 'surface' | 'air';
  onChangeCatalog: (next: ManagedCultureMediaCatalog) => void;
  onSelectMediumForParam: (param: string, medium: string) => void;
  onRenameMediumAcrossItems: (param: string, oldMedium: string, newMedium: string) => void;
  onDeleteMediumAcrossItems: (param: string, deletedMedium: string, fallbackMedium: string) => void;
  onClose: () => void;
}

export const CultureMediaCatalogManager: React.FC<CultureMediaCatalogManagerProps> = ({
  catalog,
  activeParam,
  onSelectActiveParam,
  selectedParamsInSection,
  currentMediaMap,
  testIdPrefix,
  onChangeCatalog,
  onSelectMediumForParam,
  onRenameMediumAcrossItems,
  onDeleteMediumAcrossItems,
  onClose,
}) => {
  const [newMedium, setNewMedium] = useState('');
  const [editingTarget, setEditingTarget] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setEditingTarget(null);
    setEditDraft('');
    setErrorMsg('');
  }, [activeParam]);

  const microParams = PRESET_MICRO_PARAMETERS.filter((p) =>
    Object.prototype.hasOwnProperty.call(MICRO_CULTURE_MEDIA_PRESETS, p)
  );
  const resolvedParam = microParams.includes(activeParam) ? activeParam : microParams[0] || 'TPC';
  const options = getManagedCultureMediaOptions(catalog, resolvedParam);
  const presetMeta = MICRO_CULTURE_MEDIA_PRESETS[resolvedParam];
  const isParamEnabledInSection = selectedParamsInSection.includes(resolvedParam);
  const selectedMedium = currentMediaMap[resolvedParam] || options[0] || '';

  const handleAdd = () => {
    setErrorMsg('');
    const result = addCultureMediumOption(catalog, resolvedParam, newMedium);
    if (!result.ok) {
      setErrorMsg(result.error || 'Không thể thêm môi trường nuôi cấy.');
      return;
    }
    onChangeCatalog(result.catalog);
    if (result.item && isParamEnabledInSection) {
      onSelectMediumForParam(resolvedParam, result.item);
    }
    setNewMedium('');
  };

  const handleStartEdit = (item: string) => {
    setErrorMsg('');
    setEditingTarget(item);
    setEditDraft(item);
  };

  const handleSaveEdit = () => {
    if (!editingTarget) return;
    setErrorMsg('');
    const result = updateCultureMediumOption(catalog, resolvedParam, editingTarget, editDraft);
    if (!result.ok) {
      setErrorMsg(result.error || 'Không thể cập nhật môi trường nuôi cấy.');
      return;
    }
    onChangeCatalog(result.catalog);
    if (result.item) {
      onRenameMediumAcrossItems(resolvedParam, editingTarget, result.item);
    }
    setEditingTarget(null);
    setEditDraft('');
  };

  const handleCancelEdit = () => {
    setEditingTarget(null);
    setEditDraft('');
    setErrorMsg('');
  };

  const handleSetDefault = (item: string) => {
    setErrorMsg('');
    const result = setDefaultCultureMediumOption(catalog, resolvedParam, item);
    if (!result.ok) {
      setErrorMsg(result.error || 'Không thể đặt làm môi trường mặc định.');
      return;
    }
    onChangeCatalog(result.catalog);
    if (isParamEnabledInSection) {
      onSelectMediumForParam(resolvedParam, item);
    }
  };

  const handleDelete = (item: string) => {
    setErrorMsg('');
    const result = deleteCultureMediumOption(catalog, resolvedParam, item);
    onChangeCatalog(result.catalog);
    const nextList = getManagedCultureMediaOptions(result.catalog, resolvedParam);
    onDeleteMediumAcrossItems(resolvedParam, item, nextList[0] || '');
    if (editingTarget === item) {
      setEditingTarget(null);
      setEditDraft('');
    }
  };

  const handleRestoreDefaults = () => {
    setErrorMsg('');
    const restored = restoreCultureMediaForParam(catalog, resolvedParam);
    onChangeCatalog(restored);
    const nextDefault = getManagedCultureMediaOptions(restored, resolvedParam)[0] || '';
    if (isParamEnabledInSection && nextDefault && !getManagedCultureMediaOptions(restored, resolvedParam).includes(selectedMedium)) {
      onSelectMediumForParam(resolvedParam, nextDefault);
    }
    setEditingTarget(null);
    setEditDraft('');
  };

  return (
    <div
      data-testid={`culture-media-mgr-${testIdPrefix}`}
      className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-2.5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-800">
            Quản lý loại Môi trường nuôi cấy theo Chỉ tiêu vi sinh
          </span>
          <span className="text-[10px] text-teal-700 bg-teal-50 border border-teal-200 rounded px-1.5 py-0.5">
            Đồng bộ Vi sinh bề mặt &amp; Không khí
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid={`culture-media-mgr-restore-${testIdPrefix}`}
            onClick={handleRestoreDefaults}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-teal-800 bg-white border border-slate-200 rounded transition-colors"
            title={`Khôi phục danh sách môi trường mặc định cho ${resolvedParam}`}
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Khôi phục {resolvedParam}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng quản lý môi trường nuôi cấy"
            className="p-1 text-slate-500 hover:text-slate-800 rounded transition-colors"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Indicator selector tabs */}
      <div
        role="tablist"
        aria-label="Chọn chỉ tiêu vi sinh để quản lý môi trường"
        data-testid={`culture-media-mgr-tabs-${testIdPrefix}`}
        className="flex flex-wrap gap-1"
      >
        {microParams.map((param) => {
          const isActive = param === resolvedParam;
          const isEnabled = selectedParamsInSection.includes(param);
          const count = getManagedCultureMediaOptions(catalog, param).length;
          return (
            <button
              key={param}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`culture-media-tab-${testIdPrefix}-${param}`}
              onClick={() => onSelectActiveParam(param)}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] transition-colors ${
                isActive
                  ? 'bg-teal-700 border-teal-700 text-white font-semibold'
                  : isEnabled
                    ? 'bg-teal-50/70 border-teal-200 text-teal-900 hover:bg-teal-100/70 font-medium'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              <span>{param}</span>
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  isActive ? 'text-teal-100' : 'text-slate-400'
                }`}
              >
                ({count})
              </span>
            </button>
          );
        })}
      </div>

      {/* Active indicator meta */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-800">{resolvedParam}</span>
          {presetMeta?.isoRef && (
            <span className="font-mono text-[10px] text-slate-500 bg-white border border-slate-200 rounded px-1.5 py-0.5">
              {presetMeta.isoRef}
            </span>
          )}
        </div>
        <span className="text-[10px] text-slate-500">
          Mục đầu tiên là môi trường mặc định khi chọn chỉ tiêu
        </span>
      </div>

      {/* Add new medium bar */}
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
        <label htmlFor={`cm-new-${testIdPrefix}`} className="sr-only">
          Thêm loại môi trường nuôi cấy mới cho {resolvedParam}
        </label>
        <input
          id={`cm-new-${testIdPrefix}`}
          data-testid={`culture-media-add-input-${testIdPrefix}`}
          type="text"
          value={newMedium}
          onChange={(e) => {
            setNewMedium(e.target.value);
            if (errorMsg) setErrorMsg('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          placeholder={`Thêm môi trường mới cho ${resolvedParam} (VD: PCA + Lecithin, TSA trung hòa...)`}
          className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
        />
        <button
          type="button"
          data-testid={`culture-media-add-btn-${testIdPrefix}`}
          onClick={handleAdd}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Bổ sung</span>
        </button>
      </div>

      {errorMsg && (
        <p
          role="alert"
          data-testid={`culture-media-mgr-error-${testIdPrefix}`}
          className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded px-2.5 py-1.5"
        >
          {errorMsg}
        </p>
      )}

      {/* Existing media list */}
      {options.length === 0 ? (
        <p className="text-[11px] text-slate-500 py-2 text-center bg-white border border-dashed border-slate-200 rounded">
          Danh sách môi trường cho {resolvedParam} đang trống. Hãy bổ sung mới hoặc nhấn Khôi phục {resolvedParam}.
        </p>
      ) : (
        <div
          data-testid={`culture-media-list-${testIdPrefix}`}
          className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5"
        >
          {options.map((item, idx) => {
            const isEditing = editingTarget === item;
            const isDefault = idx === 0;
            const isSelected = isParamEnabledInSection && selectedMedium === item;

            if (isEditing) {
              return (
                <div
                  key={item}
                  className="flex items-center gap-1.5 p-1.5 bg-white border border-teal-500 rounded"
                >
                  <input
                    type="text"
                    aria-label={`Chỉnh sửa môi trường ${item}`}
                    data-testid={`culture-media-edit-input-${testIdPrefix}`}
                    value={editDraft}
                    onChange={(e) => {
                      setEditDraft(e.target.value);
                      if (errorMsg) setErrorMsg('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveEdit();
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        handleCancelEdit();
                      }
                    }}
                    autoFocus
                    className="flex-1 min-w-0 px-2 py-1 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                  />
                  <button
                    type="button"
                    data-testid={`culture-media-edit-save-${testIdPrefix}`}
                    onClick={handleSaveEdit}
                    aria-label="Lưu thay đổi môi trường"
                    className="p-1 text-teal-700 hover:bg-teal-50 rounded transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    data-testid={`culture-media-edit-cancel-${testIdPrefix}`}
                    onClick={handleCancelEdit}
                    aria-label="Hủy chỉnh sửa môi trường"
                    className="p-1 text-slate-500 hover:bg-slate-100 rounded transition-colors"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            }

            return (
              <div
                key={item}
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border text-xs transition-colors ${
                  isSelected
                    ? 'bg-teal-50 border-teal-300 text-teal-900'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {isParamEnabledInSection ? (
                    <button
                      type="button"
                      onClick={() => onSelectMediumForParam(resolvedParam, item)}
                      className="text-left truncate text-xs font-medium hover:text-teal-800"
                      title={`Chọn ${item} cho ${resolvedParam}`}
                    >
                      {item}
                    </button>
                  ) : (
                    <span className="truncate text-xs font-medium" title={item}>
                      {item}
                    </span>
                  )}
                  {isDefault && (
                    <span className="text-[10px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5 shrink-0">
                      Mặc định
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  {!isDefault && (
                    <button
                      type="button"
                      onClick={() => handleSetDefault(item)}
                      aria-label={`Đặt ${item} làm mặc định cho ${resolvedParam}`}
                      title="Đặt làm môi trường mặc định"
                      className="p-1 text-slate-400 hover:text-amber-600 rounded transition-colors"
                    >
                      <Star className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleStartEdit(item)}
                    aria-label={`Sửa môi trường ${item}`}
                    title="Chỉnh sửa tên môi trường"
                    className="p-1 text-slate-400 hover:text-teal-700 rounded transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    aria-label={`Xóa môi trường ${item}`}
                    title="Xóa khỏi danh sách"
                    className="p-1 text-slate-400 hover:text-rose-700 rounded transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
