import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import {
  CATEGORY_LABELS,
  computeComplianceSummary,
  LAB_TYPE_LABELS,
} from '../domain/isoRules';
import {
  buildMonthlyCategoryStats,
  filterCapasForMonth,
  filterLogsForMonth,
  formatMonthLabelVi,
  getDefaultReportMonth,
  listAvailableReportMonths,
} from '../domain/monthlyReport';
import {
  CapaTicket,
  LabType,
  MonitoringCategory,
  MonitoringLog,
} from '../domain/types';

export interface MonthlyPrintReportModalProps {
  logs: MonitoringLog[];
  capas?: CapaTicket[];
  initialMonth?: string;
  initialLabScope?: 'all' | LabType;
  initialCategory?: 'all' | MonitoringCategory;
  initialStatus?: 'all' | 'pass' | 'fail';
  defaultPreparedBy?: string;
  onClose: () => void;
}

export function MonthlyPrintReportModal({
  logs,
  capas = [],
  initialMonth,
  initialLabScope = 'all',
  initialCategory = 'all',
  initialStatus = 'all',
  defaultPreparedBy = 'KTV. Nguyễn Minh Anh',
  onClose,
}: MonthlyPrintReportModalProps) {
  const availableMonths = useMemo(() => listAvailableReportMonths(logs), [logs]);
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    initialMonth && initialMonth !== 'all'
      ? initialMonth
      : getDefaultReportMonth(logs)
  );
  const [labScope, setLabScope] = useState<'all' | LabType>(initialLabScope);
  const [categoryFilter, setCategoryFilter] = useState<'all' | MonitoringCategory>(
    initialCategory
  );
  const [statusFilter, setStatusFilter] = useState<'all' | 'pass' | 'fail'>(
    initialStatus
  );
  const [preparedBy, setPreparedBy] = useState<string>(defaultPreparedBy);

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

  const monthLogs = useMemo(
    () => filterLogsForMonth(logs, selectedMonth, 'asc'),
    [logs, selectedMonth]
  );

  const filteredLogs = useMemo(() => {
    return monthLogs.filter((l) => {
      if (labScope !== 'all' && l.labType !== labScope) return false;
      if (categoryFilter !== 'all' && l.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      return true;
    });
  }, [monthLogs, labScope, categoryFilter, statusFilter]);

  const filteredCapas = useMemo(() => {
    const monthCapas = filterCapasForMonth(capas, monthLogs, selectedMonth);
    return monthCapas.filter((c) => {
      if (labScope !== 'all' && c.labType !== labScope) return false;
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      return true;
    });
  }, [capas, monthLogs, selectedMonth, labScope, categoryFilter]);

  const summary = useMemo(
    () => computeComplianceSummary(filteredLogs, filteredCapas),
    [filteredLogs, filteredCapas]
  );

  const categoryStats = useMemo(
    () => buildMonthlyCategoryStats(filteredLogs),
    [filteredLogs]
  );

  const periodTitle = formatMonthLabelVi(selectedMonth);
  const labScopeLabel =
    labScope === 'all'
      ? 'Toàn bộ PTN Vi sinh & Hóa học'
      : LAB_TYPE_LABELS[labScope];
  const categoryTitle =
    categoryFilter === 'all'
      ? 'Tất cả hạng mục kiểm soát'
      : CATEGORY_LABELS[categoryFilter];

  const handlePrint = () => {
    window.print();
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
      aria-labelledby="monthly-print-modal-title"
      data-testid="monthly-print-modal"
      className="print-modal-root fixed inset-0 z-50 bg-slate-900/55 overflow-y-auto p-3 sm:p-6 flex justify-center items-start"
    >
      <div className="print-modal-dialog w-full max-w-5xl bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden my-auto">
        {/* Modal Header & Print Controls (hidden in print) */}
        <div className="no-print px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="monthly-print-modal-title"
              className="text-sm sm:text-base font-semibold text-slate-900"
            >
              In kết quả kiểm soát theo tháng
            </h2>
            <p className="text-xs text-slate-500">
              Xem trước bản in chuẩn A4 theo ISO/IEC 17025 &amp; HDVS 001 trước khi in hoặc lưu PDF
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="monthly-print-trigger-btn"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              In {periodTitle}
            </button>
            <button
              type="button"
              data-testid="monthly-print-close-btn"
              onClick={onClose}
              aria-label="Đóng cửa sổ in theo tháng"
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              Đóng
            </button>
          </div>
        </div>

        {/* Filter Bar (hidden in print) */}
        <div className="no-print px-5 py-3.5 border-b border-slate-200 bg-white grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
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
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabelVi(m)}
                </option>
              ))}
              <option value="all">Tất cả các tháng</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="mp-month-picker"
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              Chọn tháng bất kỳ
            </label>
            <input
              id="mp-month-picker"
              data-testid="monthly-print-month-input"
              type="month"
              value={selectedMonth === 'all' ? '' : selectedMonth}
              onChange={(e) => {
                if (e.target.value) setSelectedMonth(e.target.value);
              }}
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
            />
          </div>

          <div>
            <label
              htmlFor="mp-lab-select"
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              Lĩnh vực PTN
            </label>
            <select
              id="mp-lab-select"
              value={labScope}
              onChange={(e) => setLabScope(e.target.value as 'all' | LabType)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="all">Tất cả PTN</option>
              <option value="micro">Vi sinh - SHPT</option>
              <option value="chem">Hóa học - Phân tích</option>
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
              Kết quả · Người lập
            </label>
            <div className="flex gap-1.5">
              <select
                id="mp-status-select"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | 'pass' | 'fail')
                }
                aria-label="Lọc theo kết quả đạt hay không đạt"
                className="w-24 shrink-0 px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
              >
                <option value="all">Mọi KQ</option>
                <option value="pass">Đạt</option>
                <option value="fail">Không đạt</option>
              </select>
              <input
                type="text"
                value={preparedBy}
                onChange={(e) => setPreparedBy(e.target.value)}
                aria-label="Người lập báo cáo"
                placeholder="Người lập..."
                className="min-w-0 flex-1 px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
              />
            </div>
          </div>
        </div>

        {/* Printable A4 Sheet */}
        <article
          data-testid="monthly-print-sheet"
          className="print-only-full bg-white p-6 sm:p-8 space-y-5"
        >
          {/* Formal ISO Document Header */}
          <div className="border-b-2 border-slate-900 pb-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">
                PHÒNG THỬ NGHIỆM VI SINH – HÓA HỌC · HỆ THỐNG QUẢN LÝ CHẤT LƯỢNG ISO/IEC 17025 &amp; GLP
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
                KẾT QUẢ KIỂM SOÁT ĐIỀU KIỆN TIỆN NGHI — {periodTitle.toUpperCase()}
              </h3>
              <div className="mt-1.5 text-xs text-slate-600 flex flex-wrap items-center gap-2">
                <span>
                  Phạm vi: <strong className="text-slate-900">{labScopeLabel}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>{categoryTitle}</span>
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
              <div>Biểu mẫu: BMCL 05/23 · BHVS 001/1–3</div>
              <div>Kỳ tổng hợp: {periodTitle}</div>
            </div>
          </div>

          {/* 4-column Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <div className="text-[11px] text-slate-500">Tổng lượt kiểm soát</div>
              <div
                data-testid="monthly-print-total-count"
                className="mt-1 text-xl font-mono font-semibold text-slate-900 tabular-nums"
              >
                {summary.totalRecords}
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <div className="text-[11px] text-slate-500">Tỷ lệ tuân thủ</div>
              <div className="mt-1 text-xl font-mono font-semibold text-emerald-700 tabular-nums">
                {summary.complianceRate.toFixed(1)}%
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <div className="text-[11px] text-slate-500">Lượt đạt chuẩn</div>
              <div className="mt-1 text-xl font-mono font-semibold text-slate-900 tabular-nums">
                {summary.passRecords}
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded">
              <div className="text-[11px] text-slate-500">Lượt vượt ngưỡng</div>
              <div className="mt-1 text-xl font-mono font-semibold text-rose-700 tabular-nums">
                {summary.failRecords}
              </div>
            </div>
          </div>

          {/* Category Summary Breakdown */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {categoryStats.map((stat) => (
              <div
                key={stat.category}
                className="px-3 py-2 border border-slate-200 rounded flex items-center justify-between gap-2"
              >
                <span className="text-slate-700 truncate">{stat.label}</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                  {stat.pass}/{stat.total}
                </span>
              </div>
            ))}
          </div>

          {/* Section 1: Chronological Control Records Table */}
          <div>
            <h4 className="text-sm font-semibold text-slate-900 mb-2.5">
              1. Chi tiết nhật ký kiểm soát ({filteredLogs.length} bản ghi)
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-y border-slate-300 bg-slate-50 text-slate-700 font-semibold">
                    <th className="py-2 px-2.5">STT</th>
                    <th className="py-2 px-2.5 whitespace-nowrap">Thời điểm</th>
                    <th className="py-2 px-2.5 whitespace-nowrap">Biểu mẫu</th>
                    <th className="py-2 px-2.5">Khu vực / Thiết bị</th>
                    <th className="py-2 px-2.5">Kết quả thực đo</th>
                    <th className="py-2 px-2.5">Ngưỡng chấp nhận</th>
                    <th className="py-2 px-2.5 whitespace-nowrap">Kết luận</th>
                    <th className="py-2 px-2.5 whitespace-nowrap">Người thực hiện</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-500">
                        Không có dữ liệu kiểm soát nào trong {periodTitle.toLowerCase()} theo bộ lọc đang chọn.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log, idx) => {
                      const approver =
                        typeof log.metrics?.approver === 'string'
                          ? log.metrics.approver
                          : '';
                      return (
                        <tr key={log.id}>
                          <td className="py-2 px-2.5 font-mono tabular-nums text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-2.5 font-mono tabular-nums whitespace-nowrap">
                            {log.recordedAt.replace('T', ' ').slice(0, 16)}
                          </td>
                          <td className="py-2 px-2.5 font-mono whitespace-nowrap">
                            {log.formCode}
                          </td>
                          <td className="py-2 px-2.5">
                            <div className="font-medium text-slate-900">{log.areaName}</div>
                            {log.notes && (
                              <div className="text-[11px] text-slate-500">{log.notes}</div>
                            )}
                          </td>
                          <td className="py-2 px-2.5 font-mono tabular-nums">
                            {log.summaryText}
                          </td>
                          <td className="py-2 px-2.5 text-slate-600">
                            {log.thresholdText}
                          </td>
                          <td
                            className={`py-2 px-2.5 font-semibold whitespace-nowrap ${
                              log.status === 'pass'
                                ? 'text-emerald-700'
                                : 'text-rose-700'
                            }`}
                          >
                            {log.status === 'pass' ? 'ĐẠT' : 'KHÔNG ĐẠT'}
                          </td>
                          <td className="py-2 px-2.5 whitespace-nowrap">
                            <div>{log.recordedBy}</div>
                            {approver && (
                              <div className="text-[11px] text-slate-500">
                                PD: {approver}
                              </div>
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

          {/* Section 2: CAPA in the selected month (if any) */}
          {filteredCapas.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-slate-900 mb-2.5">
                2. Sự cố vượt ngưỡng &amp; Khắc phục CAPA trong kỳ ({filteredCapas.length} phiếu)
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-y border-slate-300 bg-slate-50 text-slate-700 font-semibold">
                      <th className="py-2 px-2.5 whitespace-nowrap">Mã CAPA</th>
                      <th className="py-2 px-2.5">Khu vực</th>
                      <th className="py-2 px-2.5">Nội dung vượt ngưỡng</th>
                      <th className="py-2 px-2.5">Biện pháp khắc phục</th>
                      <th className="py-2 px-2.5">Kết quả tái kiểm</th>
                      <th className="py-2 px-2.5 whitespace-nowrap">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredCapas.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2 px-2.5 font-mono font-medium whitespace-nowrap">
                          {c.id}
                        </td>
                        <td className="py-2 px-2.5 font-medium text-slate-900">
                          {c.areaName}
                        </td>
                        <td className="py-2 px-2.5 text-rose-800">
                          {c.deviationSummary}
                        </td>
                        <td className="py-2 px-2.5 text-slate-700">
                          {c.selectedAction || c.recommendedAction}
                        </td>
                        <td className="py-2 px-2.5 text-slate-700">
                          {c.retestResult || 'Đang theo dõi tái kiểm'}
                        </td>
                        <td
                          className={`py-2 px-2.5 font-semibold whitespace-nowrap ${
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
          <div className="pt-5 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-6 text-center text-xs">
            <div>
              <div className="font-semibold text-slate-900">Người lập báo cáo</div>
              <div className="text-slate-500 mt-0.5">(Ký và ghi rõ họ tên)</div>
              <div className="h-14" />
              <div className="font-medium text-slate-900">
                {preparedBy.trim() || '........................................'}
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">
                Trưởng Labo Vi sinh / Hóa
              </div>
              <div className="text-slate-500 mt-0.5">
                (Giám sát thực hiện theo HDVS 001)
              </div>
              <div className="h-14" />
              <div className="text-slate-500">
                ........................................
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">
                Quản lý Chất lượng (QA)
              </div>
              <div className="text-slate-500 mt-0.5">
                (Phê duyệt tuân thủ ISO 17025/GLP)
              </div>
              <div className="h-14" />
              <div className="text-slate-500">
                ........................................
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return null;
  }
  return createPortal(content, document.body);
}
