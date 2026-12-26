import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileDown, Printer, X } from 'lucide-react';
import { CATEGORY_LABELS } from '../domain/isoRules';
import { resolveAreaLaboCode } from '../domain/catalogData';
import {
  filterCapasForMonth,
  filterLogsForMonth,
  formatMonthLabelVi,
  getDefaultReportMonth,
  listAvailableReportMonths,
  resolveReportFormCodes,
} from '../domain/monthlyReport';
import {
  CapaTicket,
  CatalogStandardItem,
  LabAreaConfig,
  LaboCode,
  LabType,
  MonitoringCategory,
  MonitoringLog,
} from '../domain/types';

export type PrintScopeMode = 'all' | 'labo' | 'area';
export type PrintPaperOrientation = 'portrait' | 'landscape';

export interface MonthlyPrintReportModalProps {
  logs: MonitoringLog[];
  capas?: CapaTicket[];
  areas?: LabAreaConfig[];
  standards?: CatalogStandardItem[];
  initialMonth?: string;
  initialScopeMode?: PrintScopeMode;
  initialLaboCode?: string;
  initialAreaKey?: string;
  initialSearchTerm?: string;
  initialLabScope?: 'all' | LabType;
  initialCategory?: 'all' | MonitoringCategory;
  initialStatus?: 'all' | 'pass' | 'fail';
  defaultPreparedBy?: string;
  onClose: () => void;
}

export function MonthlyPrintReportModal({
  logs,
  capas = [],
  areas = [],
  standards = [],
  initialMonth,
  initialScopeMode,
  initialLaboCode = 'all',
  initialAreaKey = 'all',
  initialSearchTerm = '',
  initialLabScope = 'all',
  initialCategory = 'all',
  initialStatus = 'all',
  defaultPreparedBy: _defaultPreparedBy = '',
  onClose,
}: MonthlyPrintReportModalProps) {
  const availableMonths = useMemo(() => listAvailableReportMonths(logs), [logs]);
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    initialMonth ? initialMonth : getDefaultReportMonth(logs)
  );
  const [scopeMode, setScopeMode] = useState<PrintScopeMode>(() => {
    if (initialScopeMode) return initialScopeMode;
    return initialLabScope !== 'all' ? 'labo' : 'all';
  });
  const [laboCodeFilter, setLaboCodeFilter] = useState<string>(initialLaboCode);
  const [areaKeyFilter, setAreaKeyFilter] = useState<string>(initialAreaKey);
  const [categoryFilter, setCategoryFilter] = useState<'all' | MonitoringCategory>(
    initialCategory
  );
  const [statusFilter, setStatusFilter] = useState<'all' | 'pass' | 'fail'>(
    initialStatus
  );
  const [searchQuery, setSearchQuery] = useState<string>(initialSearchTerm);
  const [orientation, setOrientation] = useState<PrintPaperOrientation>('landscape');

  useEffect(() => {
    document.body.classList.add('printing-monthly-modal');
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.classList.remove('printing-monthly-modal');
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-print-page-orientation', orientation);
    styleEl.textContent = `@media print { @page { size: A4 ${orientation}; margin: 10mm; } }`;
    document.head.appendChild(styleEl);
    return () => {
      styleEl.remove();
    };
  }, [orientation]);

  const areaById = useMemo(() => {
    const map = new Map<string, LabAreaConfig>();
    for (const a of areas) {
      map.set(a.id, a);
    }
    return map;
  }, [areas]);

  const laboOptions = useMemo<LaboCode[]>(() => {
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

  const areaOptions = useMemo<{ value: string; label: string }[]>(() => {
    const map = new Map<string, string>();
    for (const l of logs) {
      const eqCode =
        typeof l.metrics?.equipmentCode === 'string' ? l.metrics.equipmentCode.trim() : '';
      const key = l.areaId || l.areaName;
      if (key && !map.has(key)) {
        map.set(key, eqCode ? `${l.areaName} (${eqCode})` : l.areaName);
      }
    }
    for (const a of areas) {
      if (!map.has(a.id)) {
        map.set(a.id, a.code ? `${a.code} — ${a.name}` : a.name);
      }
    }
    return Array.from(map.entries())
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'vi'));
  }, [logs, areas]);

  const monthLogs = useMemo(
    () => filterLogsForMonth(logs, selectedMonth, 'asc'),
    [logs, selectedMonth]
  );

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthLogs.filter((l) => {
      const matched = areaById.get(l.areaId);
      const labo = matched
        ? resolveAreaLaboCode(matched)
        : l.labType === 'chem'
          ? 'HCCĐ'
          : 'VSCĐ';

      if (scopeMode === 'labo') {
        if (laboCodeFilter !== 'all') {
          if (labo !== laboCodeFilter) return false;
        } else if (!initialScopeMode && initialLabScope !== 'all' && l.labType !== initialLabScope) {
          return false;
        }
      }
      if (
        scopeMode === 'area' &&
        areaKeyFilter !== 'all' &&
        l.areaId !== areaKeyFilter &&
        l.areaName !== areaKeyFilter
      ) {
        return false;
      }
      if (categoryFilter !== 'all' && l.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (
        q &&
        !l.areaName.toLowerCase().includes(q) &&
        !labo.toLowerCase().includes(q) &&
        !l.formCode.toLowerCase().includes(q) &&
        !l.summaryText.toLowerCase().includes(q) &&
        !l.recordedBy.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [
    monthLogs,
    areaById,
    scopeMode,
    laboCodeFilter,
    areaKeyFilter,
    categoryFilter,
    statusFilter,
    searchQuery,
    initialScopeMode,
    initialLabScope,
  ]);

  const filteredCapas = useMemo(() => {
    const filteredLogIds = new Set(filteredLogs.map((l) => l.id));
    const filteredCapaIds = new Set(filteredLogs.map((l) => l.capaId).filter(Boolean));
    const monthCapas = filterCapasForMonth(capas, monthLogs, selectedMonth);
    return monthCapas.filter((c) => {
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (
        scopeMode === 'labo' && laboCodeFilter !== 'all' ||
        scopeMode === 'area' && areaKeyFilter !== 'all' ||
        statusFilter !== 'all' ||
        searchQuery.trim() !== ''
      ) {
        return filteredCapaIds.has(c.id) || (c.logId && filteredLogIds.has(c.logId));
      }
      return true;
    });
  }, [
    capas,
    monthLogs,
    selectedMonth,
    filteredLogs,
    scopeMode,
    laboCodeFilter,
    areaKeyFilter,
    categoryFilter,
    statusFilter,
    searchQuery,
  ]);

  const periodTitle = formatMonthLabelVi(selectedMonth);
  const categoryTitle =
    categoryFilter === 'all'
      ? 'Tất cả hạng mục kiểm soát'
      : CATEGORY_LABELS[categoryFilter];

  const resolvedForms = useMemo(
    () =>
      resolveReportFormCodes({
        standards,
        areas,
        logs: filteredLogs,
        categoryFilter,
        scopeMode,
        laboCodeFilter,
        areaKeyFilter,
        initialLabScope,
      }),
    [
      standards,
      areas,
      filteredLogs,
      categoryFilter,
      scopeMode,
      laboCodeFilter,
      areaKeyFilter,
      initialLabScope,
    ]
  );

  const activeScopeSummary = useMemo(() => {
    const parts: string[] = [];
    if (scopeMode === 'labo' && laboCodeFilter !== 'all') {
      parts.push(`Labo: ${laboCodeFilter}`);
    } else if (scopeMode === 'area' && areaKeyFilter !== 'all') {
      const opt = areaOptions.find((o) => o.value === areaKeyFilter);
      parts.push(`Khu vực/Thiết bị: ${opt ? opt.label : areaKeyFilter}`);
    }
    if (statusFilter === 'pass') parts.push('Kết quả: Đạt');
    if (statusFilter === 'fail') parts.push('Kết quả: Không đạt');
    if (searchQuery.trim()) parts.push(`Từ khóa: "${searchQuery.trim()}"`);
    return parts;
  }, [scopeMode, laboCodeFilter, areaKeyFilter, areaOptions, statusFilter, searchQuery]);

  const buildSuggestedFilename = () => {
    const parts = ['Ket-qua-kiem-soat'];
    if (scopeMode === 'labo' && laboCodeFilter !== 'all') parts.push(laboCodeFilter);
    if (selectedMonth !== 'all') parts.push(selectedMonth);
    else parts.push('tat-ca');
    return parts.join('-').replace(/\s+/g, '-');
  };

  const handlePrint = () => {
    const prevTitle = document.title;
    document.title = buildSuggestedFilename();
    window.print();
    window.setTimeout(() => {
      document.title = prevTitle;
    }, 300);
  };

  const monthOptions = useMemo(() => {
    if (selectedMonth !== 'all' && !availableMonths.includes(selectedMonth)) {
      return [selectedMonth, ...availableMonths].sort((a, b) => b.localeCompare(a));
    }
    return availableMonths;
  }, [availableMonths, selectedMonth]);

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xem trước và in biểu mẫu A4"
      data-testid="monthly-print-modal"
      className="print-modal-root fixed inset-0 z-50 bg-slate-900/55 overflow-y-auto p-3 sm:p-6 flex justify-center items-start"
    >
      <div className="print-modal-dialog w-full max-w-6xl bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden my-auto">
        {/* Modal Header & Print Controls (hidden in print) */}
        <div className="no-print px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex items-center gap-0.5 p-0.5 bg-slate-200/80 rounded-md"
              role="group"
              aria-label="Chọn khổ giấy A4"
            >
              {(
                [
                  ['landscape', 'A4 Ngang'],
                  ['portrait', 'A4 Dọc'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  data-testid={`monthly-print-orient-${val}`}
                  onClick={() => setOrientation(val)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    orientation === val
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              data-testid="monthly-print-trigger-btn"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              In A4
            </button>
            <button
              type="button"
              data-testid="monthly-print-pdf-btn"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
              Lưu PDF
            </button>
            <button
              type="button"
              data-testid="monthly-print-close-btn"
              onClick={onClose}
              aria-label="Đóng cửa sổ in A4"
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              Đóng
            </button>
          </div>
        </div>

        {/* Filter Bar (hidden in print) */}
        <div className="no-print px-5 py-3.5 border-b border-slate-200 bg-white space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label
                htmlFor="mp-month-select"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Tháng kiểm soát
              </label>
              <select
                id="mp-month-select"
                data-testid="monthly-print-month-select"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
              >
                <option value="all">Tất cả các tháng</option>
                {monthOptions.map((m) => (
                  <option key={m} value={m}>
                    {formatMonthLabelVi(m)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="mp-scope-select"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Lọc theo phạm vi
              </label>
              <select
                id="mp-scope-select"
                data-testid="monthly-print-scope-select"
                value={scopeMode}
                onChange={(e) => {
                  const next = e.target.value as PrintScopeMode;
                  setScopeMode(next);
                  if (next === 'all') {
                    setLaboCodeFilter('all');
                    setAreaKeyFilter('all');
                  } else if (next === 'labo') {
                    setAreaKeyFilter('all');
                  } else {
                    setLaboCodeFilter('all');
                  }
                }}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
              >
                <option value="all">Tất cả</option>
                <option value="labo">Labo</option>
                <option value="area">Khu vực/Thiết bị</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="mp-cat-select"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Hạng mục kiểm soát
              </label>
              <select
                id="mp-cat-select"
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as 'all' | MonitoringCategory)
                }
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
              >
                <option value="all">Tất cả hạng mục</option>
                <option value="temp_rh">Nhiệt độ &amp; Độ ẩm (BMCL 05/23)</option>
                <option value="surface_micro">Vi sinh bề mặt (BHVS 001/1)</option>
                <option value="air_micro">Vi sinh không khí (BHVS 001/2)</option>
                <option value="uv_efficacy">Hiệu năng đèn UV (BHVS 001/3)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="mp-status-select"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Kết quả
              </label>
              <select
                id="mp-status-select"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | 'pass' | 'fail')
                }
                aria-label="Lọc theo kết quả đạt hay không đạt"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
              >
                <option value="all">Tất cả</option>
                <option value="pass">Đạt</option>
                <option value="fail">Không đạt</option>
              </select>
            </div>
          </div>

          {(scopeMode === 'labo' || scopeMode === 'area' || searchQuery.trim() !== '') && (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {scopeMode === 'labo' && (
                <select
                  value={laboCodeFilter}
                  onChange={(e) => setLaboCodeFilter(e.target.value)}
                  data-testid="monthly-print-labo-select"
                  aria-label="Chọn Labo để lọc bản in"
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-700"
                >
                  <option value="all">Tất cả Labo</option>
                  {laboOptions.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              )}

              {scopeMode === 'area' && (
                <select
                  value={areaKeyFilter}
                  onChange={(e) => setAreaKeyFilter(e.target.value)}
                  data-testid="monthly-print-area-select"
                  aria-label="Chọn Khu vực/Thiết bị để lọc bản in"
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-700 max-w-xs"
                >
                  <option value="all">Tất cả Khu vực/Thiết bị</option>
                  {areaOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              )}

              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Lọc thêm theo từ khóa..."
                aria-label="Lọc từ khóa bản in A4"
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-56"
              />
            </div>
          )}
        </div>

        {/* A4 Preview Desk */}
        <div className="print-a4-desk bg-slate-200/75 p-4 sm:p-6 overflow-x-auto">
          {/* Printable A4 Sheet */}
          <article
            data-testid="monthly-print-sheet"
            data-orientation={orientation}
            className={`print-only-full mx-auto bg-white border border-slate-300 shadow-md p-6 sm:p-8 space-y-5 ${
              orientation === 'landscape'
                ? 'max-w-[297mm] min-h-[210mm]'
                : 'max-w-[210mm] min-h-[297mm]'
            }`}
          >
            {/* Formal ISO Document Header */}
            <div className="border-b-2 border-slate-900 pb-3.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900">
                  KẾT QUẢ KIỂM SOÁT ĐIỀU KIỆN TIỆN NGHI — {periodTitle.toUpperCase()}
                </h3>
                <div className="mt-1.5 text-xs text-slate-600 flex flex-wrap items-center gap-2">
                  <span>{categoryTitle}</span>
                  {activeScopeSummary.map((item) => (
                    <React.Fragment key={item}>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-800">{item}</span>
                    </React.Fragment>
                  ))}
                  <span aria-hidden="true">·</span>
                  <span>
                    Ngày in:{' '}
                    <span className="font-mono tabular-nums">
                      {new Date().toISOString().slice(0, 10)}
                    </span>
                  </span>
                </div>
              </div>

              <div className="text-xs font-mono text-slate-700 sm:text-right shrink-0 space-y-0.5">
                <div>
                  Mã TL: <strong>HDVS 001 - LBH: 08</strong>
                </div>
                <div
                  data-testid="monthly-print-form-codes"
                  title={resolvedForms.tooltipText || undefined}
                  className={
                    orientation === 'portrait'
                      ? 'sm:max-w-[290px] leading-snug'
                      : 'leading-snug'
                  }
                >
                  Biểu mẫu:{' '}
                  {resolvedForms.codes.length > 0 ? (
                    resolvedForms.codes.map((code, idx) => (
                      <React.Fragment key={code}>
                        {idx > 0 && <span aria-hidden="true"> · </span>}
                        <span className="whitespace-nowrap">{code}</span>
                      </React.Fragment>
                    ))
                  ) : (
                    <span>{resolvedForms.displayText}</span>
                  )}
                </div>
                <div>Kỳ tổng hợp: {periodTitle}</div>
              </div>
            </div>

            {/* Section 1: Chronological Control Records Table */}
            <div>
              <h4 className="text-sm font-semibold text-slate-900 mb-2">
                1. Chi tiết nhật ký kiểm soát ({filteredLogs.length} bản ghi)
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse border border-slate-300 text-[11px]">
                  <thead>
                    <tr className="bg-slate-50 text-slate-800 font-semibold">
                      <th className="py-2 px-2 border border-slate-300 text-center w-9">STT</th>
                      <th className="py-2 px-2 border border-slate-300 whitespace-nowrap">Thời điểm</th>
                      <th className="py-2 px-2 border border-slate-300 whitespace-nowrap">Labo</th>
                      <th className="py-2 px-2 border border-slate-300">Khu vực / Thiết bị</th>
                      <th className="py-2 px-2 border border-slate-300">Kết quả thực đo</th>
                      <th className="py-2 px-2 border border-slate-300">Mức chấp nhận</th>
                      <th className="py-2 px-2 border border-slate-300 whitespace-nowrap text-center">Kết luận</th>
                      <th className="py-2 px-2 border border-slate-300 whitespace-nowrap">Người thực hiện</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLogs.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-500 border border-slate-300">
                          Không có dữ liệu kiểm soát nào khớp với bộ lọc đã chọn.
                        </td>
                      </tr>
                    ) : (
                      filteredLogs.map((log, idx) => {
                        const matchedArea = areaById.get(log.areaId);
                        const laboName = matchedArea
                          ? resolveAreaLaboCode(matchedArea)
                          : log.labType === 'chem'
                            ? 'HCCĐ'
                            : 'VSCĐ';
                        return (
                          <tr key={log.id} className="align-top">
                            <td className="py-1.5 px-2 border border-slate-300 font-mono tabular-nums text-slate-600 text-center">
                              {idx + 1}
                            </td>
                            <td className="py-1.5 px-2 border border-slate-300 font-mono tabular-nums whitespace-nowrap">
                              {log.recordedAt.replace('T', ' ').slice(0, 16)}
                            </td>
                            <td className="py-1.5 px-2 border border-slate-300 font-medium text-slate-800 whitespace-nowrap">
                              {laboName}
                            </td>
                            <td className="py-1.5 px-2 border border-slate-300">
                              <div className="font-medium text-slate-900">{log.areaName}</div>
                              {log.notes && (
                                <div className="text-[10px] text-slate-500 mt-0.5">{log.notes}</div>
                              )}
                            </td>
                            <td className="py-1.5 px-2 border border-slate-300 font-mono tabular-nums">
                              {log.summaryText}
                            </td>
                            <td className="py-1.5 px-2 border border-slate-300 text-slate-700">
                              {log.thresholdText}
                            </td>
                            <td
                              className={`py-1.5 px-2 border border-slate-300 font-semibold whitespace-nowrap text-center ${
                                log.status === 'pass'
                                  ? 'text-emerald-700'
                                  : 'text-rose-700'
                              }`}
                            >
                              {log.status === 'pass' ? 'ĐẠT' : 'KHÔNG ĐẠT'}
                            </td>
                            <td className="py-1.5 px-2 border border-slate-300 whitespace-nowrap">
                              <div>{log.recordedBy}</div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Section 2: CAPA in the selected data (if any) */}
            {filteredCapas.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-slate-900 mb-2">
                  2. Sự cố vượt ngưỡng &amp; Khắc phục CAPA trong kỳ ({filteredCapas.length} phiếu)
                </h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse border border-slate-300 text-[11px]">
                    <thead>
                      <tr className="bg-slate-50 text-slate-800 font-semibold">
                        <th className="py-2 px-2 border border-slate-300 whitespace-nowrap">Mã CAPA</th>
                        <th className="py-2 px-2 border border-slate-300">Khu vực</th>
                        <th className="py-2 px-2 border border-slate-300">Nội dung vượt ngưỡng</th>
                        <th className="py-2 px-2 border border-slate-300">Biện pháp khắc phục</th>
                        <th className="py-2 px-2 border border-slate-300">Kết quả tái kiểm</th>
                        <th className="py-2 px-2 border border-slate-300 whitespace-nowrap text-center">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCapas.map((c) => (
                        <tr key={c.id} className="align-top">
                          <td className="py-1.5 px-2 border border-slate-300 font-mono font-medium whitespace-nowrap">
                            {c.id}
                          </td>
                          <td className="py-1.5 px-2 border border-slate-300 font-medium text-slate-900">
                            {c.areaName}
                          </td>
                          <td className="py-1.5 px-2 border border-slate-300 text-rose-800">
                            {c.deviationSummary}
                          </td>
                          <td className="py-1.5 px-2 border border-slate-300 text-slate-700">
                            {c.selectedAction || c.recommendedAction}
                          </td>
                          <td className="py-1.5 px-2 border border-slate-300 text-slate-700">
                            {c.retestResult || 'Đang theo dõi tái kiểm'}
                          </td>
                          <td
                            className={`py-1.5 px-2 border border-slate-300 font-semibold whitespace-nowrap text-center ${
                              c.status === 'closed'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {c.status === 'closed' ? 'Đã đóng (Đạt)' : 'Đang xử lý'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Official Signature Block */}
            <div className="pt-6 border-t border-slate-200 flex justify-end text-center text-xs break-inside-avoid">
              <div className="w-64">
                <div className="font-semibold text-slate-900">Trưởng phòng</div>
                <div className="text-slate-500 mt-0.5">(Ký và ghi rõ họ tên)</div>
                <div className="h-16" />
                <div className="text-slate-500">
                  ........................................
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return null;
  }
  return createPortal(content, document.body);
}
