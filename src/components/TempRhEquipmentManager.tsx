import React, { useState } from 'react';
import { Check, Edit3, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  addTempRhEquipmentOption,
  deleteTempRhEquipmentOption,
  restoreDefaultTempRhEquipmentList,
  updateTempRhEquipmentOption,
} from '../domain/tempRhEquipmentPresets';

export interface TempRhEquipmentManagerProps {
  options: string[];
  selectedValue: string;
  onChangeOptions: (next: string[]) => void;
  onSelectValue: (value: string) => void;
  onClose?: () => void;
}

export const TempRhEquipmentManager: React.FC<TempRhEquipmentManagerProps> = ({
  options,
  selectedValue,
  onChangeOptions,
  onSelectValue,
  onClose,
}) => {
  const [newEquipment, setNewEquipment] = useState('');
  const [editingTarget, setEditingTarget] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleAdd = () => {
    setErrorMsg('');
    const result = addTempRhEquipmentOption(options, newEquipment);
    if (!result.ok) {
      setErrorMsg(result.error || 'Không thể thêm thiết bị đo.');
      return;
    }
    onChangeOptions(result.list);
    if (result.item) {
      onSelectValue(result.item);
    }
    setNewEquipment('');
  };

  const handleStartEdit = (item: string) => {
    setErrorMsg('');
    setEditingTarget(item);
    setEditDraft(item);
  };

  const handleSaveEdit = () => {
    if (!editingTarget) return;
    setErrorMsg('');
    const result = updateTempRhEquipmentOption(options, editingTarget, editDraft);
    if (!result.ok) {
      setErrorMsg(result.error || 'Không thể cập nhật thiết bị đo.');
      return;
    }
    onChangeOptions(result.list);
    if (selectedValue === editingTarget && result.item) {
      onSelectValue(result.item);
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
    const result = deleteTempRhEquipmentOption(options, item);
    onChangeOptions(result.list);
    if (selectedValue === item) {
      onSelectValue('');
    }
    if (editingTarget === item) {
      setEditingTarget(null);
      setEditDraft('');
    }
  };

  const handleRestoreDefaults = () => {
    setErrorMsg('');
    const defaults = restoreDefaultTempRhEquipmentList();
    onChangeOptions(defaults);
    setEditingTarget(null);
    setEditDraft('');
  };

  return (
    <div
      data-testid="temprh-equipment-manager"
      className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-800">
            Quản lý danh sách Thiết bị đo
          </span>
          <span className="text-[11px] font-mono text-slate-500">({options.length})</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="temprh-eq-restore-btn"
            onClick={handleRestoreDefaults}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-teal-800 bg-white border border-slate-200 rounded transition-colors"
            title="Khôi phục 22 thiết bị mặc định"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Khôi phục mặc định</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng quản lý thiết bị đo"
              className="p-1 text-slate-500 hover:text-slate-800 rounded transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Add new device bar */}
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
        <label htmlFor="tm-temprh-eq-new" className="sr-only">
          Thêm thiết bị đo mới
        </label>
        <input
          id="tm-temprh-eq-new"
          type="text"
          value={newEquipment}
          onChange={(e) => {
            setNewEquipment(e.target.value);
            if (errorMsg) setErrorMsg('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          placeholder="Thêm mã thiết bị mới (VD: TH-VS-18/Extech, NS-TH-08/Extech...)"
          className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
        />
        <button
          type="button"
          data-testid="temprh-eq-add-btn"
          onClick={handleAdd}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Thêm thiết bị</span>
        </button>
      </div>

      {errorMsg && (
        <p
          role="alert"
          data-testid="temprh-eq-error"
          className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded px-2.5 py-1.5"
        >
          {errorMsg}
        </p>
      )}

      {/* Existing items list */}
      {options.length === 0 ? (
        <p className="text-[11px] text-slate-500 py-2 text-center bg-white border border-dashed border-slate-200 rounded">
          Danh sách thiết bị đang trống. Hãy thêm thiết bị mới hoặc nhấn Khôi phục mặc định.
        </p>
      ) : (
        <div
          data-testid="temprh-eq-list"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-52 overflow-y-auto pr-0.5"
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
                    aria-label={`Sửa tên thiết bị ${item}`}
                    data-testid="temprh-eq-edit-input"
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
                    data-testid="temprh-eq-edit-save"
                    onClick={handleSaveEdit}
                    aria-label="Lưu thay đổi thiết bị"
                    className="p-1 text-teal-700 hover:bg-teal-50 rounded transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    data-testid="temprh-eq-edit-cancel"
                    onClick={handleCancelEdit}
                    aria-label="Hủy sửa thiết bị"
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
                  className="flex-1 min-w-0 text-left truncate font-mono text-[11px] font-medium"
                  title={`Chọn ${item}`}
                >
                  {item}
                </button>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStartEdit(item)}
                    aria-label={`Sửa thiết bị ${item}`}
                    className="p-1 text-slate-400 hover:text-teal-700 rounded transition-colors"
                  >
                    <Edit3 className="w-3 h-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    aria-label={`Xóa thiết bị ${item}`}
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
