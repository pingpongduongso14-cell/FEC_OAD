import React, { useState } from 'react';
import { Check, Edit3, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  addManagedOption,
  deleteManagedOption,
  ManagedFieldKind,
  sanitizeOptionList,
  updateManagedOption,
} from '../domain/managedFieldOptions';

export interface ManagedFieldOptionsManagerProps {
  fieldKind: ManagedFieldKind;
  title: string;
  fieldLabel: string;
  addPlaceholder: string;
  options: string[];
  defaultOptions: readonly string[];
  selectedValue: string;
  testIdPrefix: string;
  onChangeOptions: (next: string[]) => void;
  onSelectValue: (value: string) => void;
  onRenameValueAcrossItems?: (oldValue: string, newValue: string) => void;
  onDeleteValueAcrossItems?: (deletedValue: string) => void;
  scopeBadgeText?: string;
  onClose?: () => void;
}

export const ManagedFieldOptionsManager: React.FC<ManagedFieldOptionsManagerProps> = ({
  fieldKind,
  title,
  fieldLabel,
  addPlaceholder,
  options,
  defaultOptions,
  selectedValue,
  testIdPrefix,
  onChangeOptions,
  onSelectValue,
  onRenameValueAcrossItems,
  onDeleteValueAcrossItems,
  scopeBadgeText = 'Áp dụng cho tất cả hạng mục kiểm soát',
  onClose,
}) => {
  const [newValue, setNewValue] = useState('');
  const [editingTarget, setEditingTarget] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleAdd = () => {
    setErrorMsg('');
    const result = addManagedOption(options, newValue, fieldLabel);
    if (!result.ok) {
      setErrorMsg(result.error || `Không thể thêm ${fieldLabel.toLowerCase()}.`);
      return;
    }
    onChangeOptions(result.list);
    if (result.item) {
      onSelectValue(result.item);
    }
    setNewValue('');
  };

  const handleStartEdit = (item: string) => {
    setErrorMsg('');
    setEditingTarget(item);
    setEditDraft(item);
  };

  const handleSaveEdit = () => {
    if (!editingTarget) return;
    setErrorMsg('');
    const result = updateManagedOption(options, editingTarget, editDraft, fieldLabel);
    if (!result.ok) {
      setErrorMsg(result.error || `Không thể cập nhật ${fieldLabel.toLowerCase()}.`);
      return;
    }
    onChangeOptions(result.list);
    if (result.item) {
      if (onRenameValueAcrossItems) {
        onRenameValueAcrossItems(editingTarget, result.item);
      } else if (selectedValue === editingTarget) {
        onSelectValue(result.item);
      }
    }
    setEditingTarget(null);
    setEditDraft('');
  };

  const handleCancelEdit = () => {
    setEditingTarget(null);
    setEditDraft('');
    setErrorMsg('');
  };

  const handleDelete = (item: string) => {
    setErrorMsg('');
    const result = deleteManagedOption(options, item);
    onChangeOptions(result.list);
    if (onDeleteValueAcrossItems) {
      onDeleteValueAcrossItems(item);
    } else if (selectedValue === item) {
      onSelectValue('');
    }
    if (editingTarget === item) {
      setEditingTarget(null);
      setEditDraft('');
    }
  };

  const handleRestoreDefaults = () => {
    setErrorMsg('');
    const restored = sanitizeOptionList(defaultOptions);
    onChangeOptions(restored);
    setEditingTarget(null);
    setEditDraft('');
  };

  const gridColsClass =
    fieldKind === 'frequency' ||
    fieldKind === 'surface_sampling_method' ||
    fieldKind === 'air_sampling_method'
      ? 'grid-cols-1 sm:grid-cols-2'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <div
      data-testid={`managed-field-mgr-${testIdPrefix}`}
      className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-800">{title}</span>
          <span className="text-[11px] font-mono text-slate-500">({options.length})</span>
          <span className="text-[10px] text-teal-700 bg-teal-50 border border-teal-200 rounded px-1.5 py-0.5">
            {scopeBadgeText}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid={`mgr-restore-${testIdPrefix}`}
            onClick={handleRestoreDefaults}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-teal-800 bg-white border border-slate-200 rounded transition-colors"
            title={`Khôi phục danh sách mặc định cho ${fieldLabel}`}
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Khôi phục mặc định</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={`Đóng ${title}`}
              className="p-1 text-slate-500 hover:text-slate-800 rounded transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Add new bar */}
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
        <label htmlFor={`mgr-new-${testIdPrefix}`} className="sr-only">
          Thêm {fieldLabel.toLowerCase()} mới
        </label>
        <input
          id={`mgr-new-${testIdPrefix}`}
          type="text"
          value={newValue}
          onChange={(e) => {
            setNewValue(e.target.value);
            if (errorMsg) setErrorMsg('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          placeholder={addPlaceholder}
          className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
        />
        <button
          type="button"
          data-testid={`mgr-add-${testIdPrefix}`}
          onClick={handleAdd}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Thêm mới</span>
        </button>
      </div>

      {errorMsg && (
        <p
          role="alert"
          data-testid={`mgr-error-${testIdPrefix}`}
          className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded px-2.5 py-1.5"
        >
          {errorMsg}
        </p>
      )}

      {/* Existing items grid */}
      {options.length === 0 ? (
        <p className="text-[11px] text-slate-500 py-2 text-center bg-white border border-dashed border-slate-200 rounded">
          Danh sách đang trống. Hãy thêm mục mới hoặc nhấn Khôi phục mặc định.
        </p>
      ) : (
        <div
          data-testid={`mgr-list-${testIdPrefix}`}
          className={`grid ${gridColsClass} gap-1.5 max-h-52 overflow-y-auto pr-0.5`}
        >
          {options.map((item) => {
            const isEditing = editingTarget === item;
            const isSelected = selectedValue === item;

            if (isEditing) {
              return (
                <div
                  key={item}
                  className="flex items-center gap-1 p-1 bg-white border border-teal-500 rounded"
                >
                  <input
                    type="text"
                    aria-label={`Chỉnh sửa ${fieldLabel} ${item}`}
                    data-testid={`mgr-edit-input-${testIdPrefix}`}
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
                    className="flex-1 min-w-0 px-1.5 py-0.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                  />
                  <button
                    type="button"
                    data-testid={`mgr-edit-save-${testIdPrefix}`}
                    onClick={handleSaveEdit}
                    aria-label="Lưu thay đổi"
                    className="p-1 text-teal-700 hover:bg-teal-50 rounded transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    data-testid={`mgr-edit-cancel-${testIdPrefix}`}
                    onClick={handleCancelEdit}
                    aria-label="Hủy chỉnh sửa"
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
                className={`flex items-center justify-between gap-1 px-2 py-1 rounded border text-xs transition-colors ${
                  isSelected
                    ? 'bg-teal-50 border-teal-300 text-teal-900'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectValue(item)}
                  className="flex-1 min-w-0 text-left truncate text-[11px] font-medium"
                  title={`Chọn ${item}`}
                >
                  {item}
                </button>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStartEdit(item)}
                    aria-label={`Sửa ${fieldLabel} ${item}`}
                    className="p-1 text-slate-400 hover:text-teal-700 rounded transition-colors"
                  >
                    <Edit3 className="w-3 h-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    aria-label={`Xóa ${fieldLabel} ${item}`}
                    className="p-1 text-slate-400 hover:text-rose-700 rounded transition-colors"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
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
