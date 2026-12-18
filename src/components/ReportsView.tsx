import React, { useMemo, useState } from 'react';
import {
  Archive,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  computeComplianceSummary,
  generateCsvExport,
  generateHtmlReport,
  LAB_TYPE_LABELS,
} from '../domain/isoRules';
import {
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
  SavedReport,
} from '../domain/types';

interface ReportsViewProps {
  logs: MonitoringLog[];
  capas: CapaTicket[];
  savedReports: SavedReport[];
  defaultPreparedBy: string;
  onSaveReport: (
    draft: Omit<SavedReport, 'id' | 'ownerId' | 'createdAtIso'>
  ) => Promise<SavedReport>;
}

function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function ReportsView({
  logs,
  capas,
  savedReports,
  defaultPreparedBy,
  onSaveReport,
}: ReportsViewProps) {
  const availableMonths = useMemo(() => listAvailableReportMonths(logs), [logs]);
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    getDefaultReportMonth(logs)
  );
  const [labScope, setLabScope] = useState<'all' | LabType>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | MonitoringCategory>('all');
  const [periodLabel, setPeriodLabel] = useState<string>(() => {
    const defMonth = getDefaultReportMonth(logs);
    return `${formatMonthLabelVi(defMonth)} (ISO 17025/GLP)`;
  });
  const [preparedBy, setPreparedBy] = useState<string>(defaultPreparedBy || 'TS. Vũ Đình Long');
  const [statusNotice, setStatusNotice] = useState<string>('');
  const [archiving, setArchiving] = useState<boolean>(false);

  const handleSelectMonth = (nextMonth: string) => {
    setSelectedMonth(nextMonth);
    setPeriodLabel(`${formatMonthLabelVi(nextMonth)} (ISO 17025/GLP)`);
  };

  const monthLogs = useMemo(
    () => filterLogsForMonth(logs, selectedMonth, 'asc'),
    [logs, selectedMonth]
  );

  const filteredLogs = useMemo(() => {
    return monthLogs.filter((l) => {
      if (labScope !== 'all' && l.labType !== labScope) return false;
      if (categoryFilter !== 'all' && l.category !== categoryFilter) return false;
      return true;
    });
  }, [monthLogs, labScope, categoryFilter]);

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

  const labScopeLabel =
    labScope === 'all'
      ? 'Toàn bộ PTN Vi sinh & Hóa học'
      : LAB_TYPE_LABELS[labScope];

  const reportTitle = useMemo(() => {
    if (categoryFilter === 'all') {
      return `Báo cáo Kiểm soát Điều kiện Tiện nghi — ${labScopeLabel}`;
    }
    return `Báo cáo ${CATEGORY_LABELS[categoryFilter]} — ${labScopeLabel}`;
  }, [categoryFilter, labScopeLabel]);

  const handleExportCsv = () => {
    const csv = generateCsvExport(filteredLogs);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(`ISO17025_DieuKienTienNghi_${stamp}.csv`, csv, 'text/csv;charset=utf-8;');
    setStatusNotice(`Đã xuất tệp Excel CSV (${filteredLogs.length} bản ghi, chuẩn UTF-8 BOM).`);
  };

  const handleExportHtml = () => {
    const html = generateHtmlReport(filteredLogs, filteredCapas, summary, {
      title: reportTitle,
      periodLabel,
      labScopeLabel,
      preparedBy,
    });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(`BaoCao_ISO17025_${stamp}.html`, html, 'text/html;charset=utf-8;');
    setStatusNotice('Đã xuất báo cáo điện tử HTML sẵn sàng lưu hồ sơ đánh giá ISO 17025.');
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handleArchiveSnapshot = async () => {
    setArchiving(true);
    setStatusNotice('');
    try {
      const saved = await onSaveReport({
        title: reportTitle,
        periodLabel: periodLabel.trim() || 'Kỳ hiện tại',
        labScope,
        totalRecords: summary.totalRecords,
        passRecords: summary.passRecords,
        failRecords: summary.failRecords,
        openCapas: summary.openCapas,
        complianceRate: summary.complianceRate,
        preparedBy: preparedBy.trim() || 'Trưởng Labo',
      });
      setStatusNotice(`Đã phát hành và lưu bản chụp báo cáo ${saved.id} vào lịch sử hồ sơ.`);
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Không thể lưu bản chụp báo cáo.');
    } finally {
      setArchiving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Report Configuration & Automated Export Bar */}
      <section className="no-print bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label htmlFor="rpt-month" className="block text-xs font-medium text-slate-700 mb-1.5">
              Tháng kiểm soát
            </label>
            <select
              id="rpt-month"
              data-testid="reports-month-select"
              value={selectedMonth}
              onChange={(e) => handleSelectMonth(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
            >
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabelVi(m)}
                </option>
              ))}
              <option value="all">Tất cả các tháng</option>
            </select>
          </div>

          <div>
            <label htmlFor="rpt-scope" className="block text-xs font-medium text-slate-700 mb-1.5">
              Phạm vi lĩnh vực PTN
            </label>
            <select
              id="rpt-scope"
              value={labScope}
              onChange={(e) => setLabScope(e.target.value as 'all' | LabType)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
            >
              <option value="all">Tất cả PTN (Vi sinh &amp; Hóa)</option>
              <option value="micro">Lĩnh vực Vi sinh - SHPT (HDVS 001)</option>
              <option value="chem">Lĩnh vực Hóa học - Phân tích (GLP)</option>
            </select>
          </div>

          <div>
            <label htmlFor="rpt-cat" className="block text-xs font-medium text-slate-700 mb-1.5">
              Biểu mẫu / Hạng mục báo cáo
            </label>
            <select
              id="rpt-cat"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | MonitoringCategory)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
            >
              <option value="all">Tổng hợp tất cả biểu mẫu</option>
              <option value="temp_rh">Sổ theo dõi Nhiệt độ - Độ ẩm (BMCL 05/23)</option>
              <option value="surface_micro">Phiếu Vi sinh bề mặt (BHVS 001/1)</option>
              <option value="air_micro">Phiếu Vi sinh không khí (BHVS 001/2)</option>
              <option value="uv_efficacy">Phiếu Hiệu năng đèn UV (BHVS 001/3)</option>
            </select>
          </div>

          <div>
            <label htmlFor="rpt-period" className="block text-xs font-medium text-slate-700 mb-1.5">
              Kỳ báo cáo
            </label>
            <input
              id="rpt-period"
              type="text"
              value={periodLabel}
              onChange={(e) => setPeriodLabel(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
            />
          </div>

          <div>
            <label htmlFor="rpt-author" className="block text-xs font-medium text-slate-700 mb-1.5">
              Người lập báo cáo
            </label>
            <input
              id="rpt-author"
              type="text"
              value={preparedBy}
              onChange={(e) => setPreparedBy(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="reports-print-monthly-btn"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              In kết quả theo tháng
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:border-teal-700 rounded-md transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              Xuất Excel (CSV)
            </button>
            <button
              type="button"
              onClick={handleExportHtml}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:border-teal-700 rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-sky-700" />
              Tải báo cáo HTML
            </button>
          </div>

          <button
            type="button"
            disabled={archiving}
            onClick={handleArchiveSnapshot}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-md transition-colors whitespace-nowrap"
          >
            <Archive className="w-3.5 h-3.5" />
            {archiving ? 'Đang lưu...' : 'Lưu bản chụp vào lịch sử'}
          </button>
        </div>

        {statusNotice && (
          <div role="status" className="text-xs font-medium text-teal-800">
            {statusNotice}
          </div>
        )}
      </section>

      {/* Live Print-Ready Formal ISO 17025 / GLP Report Sheet */}
      <article
        className="print-only-full bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6"
        data-testid="automated-report-sheet"
      >
        {/* Official ISO Document Header */}
        <div className="border-b-2 border-slate-900 pb-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-slate-500">
              PHÒNG THỬ NGHIỆM VI SINH – HÓA HỌC · HỆ THỐNG QUẢN LÝ CHẤT LƯỢNG ISO/IEC 17025 &amp; GLP
            </div>
            <h2 className="text-xl font-bold text-slate-900 mt-1">{reportTitle}</h2>
            <div className="mt-1.5 text-xs text-slate-600 flex flex-wrap items-center gap-2">
              <span>Kỳ báo cáo: <strong className="text-slate-900">{periodLabel}</strong></span>
              <span aria-hidden="true">·</span>
              <span>Ngày tổng hợp: <span className="font-mono tabular-nums">{new Date().toISOString().slice(0, 10)}</span></span>
            </div>
          </div>

          <div className="text-xs font-mono text-slate-700 sm:text-right shrink-0 space-y-0.5">
            <div>Mã TL: <strong>HDVS 001 - LBH: 08</strong></div>
            <div>Biểu mẫu: BMCL 05/23 · BHVS 001/1–3</div>
            <div>Ngày ban hành SOP: 18.03.2024</div>
          </div>
        </div>

        {/* Report Compliance Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded">
            <div className="text-[11px] text-slate-500">Tổng lượt đo trong kỳ</div>
            <div className="mt-1 text-2xl font-mono font-semibold text-slate-900 tabular-nums">
              {summary.totalRecords}
            </div>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded">
            <div className="text-[11px] text-slate-500">Tỷ lệ tuân thủ</div>
            <div className="mt-1 text-2xl font-mono font-semibold text-emerald-700 tabular-nums">
              {summary.complianceRate.toFixed(1)}%
            </div>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded">
            <div className="text-[11px] text-slate-500">Lượt vượt ngưỡng</div>
            <div className="mt-1 text-2xl font-mono font-semibold text-rose-700 tabular-nums">
              {summary.failRecords}
            </div>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded">
            <div className="text-[11px] text-slate-500">CAPA đã đóng / tổng</div>
            <div className="mt-1 text-2xl font-mono font-semibold text-slate-900 tabular-nums">
              {summary.closedCapas}/{filteredCapas.length}
            </div>
          </div>
        </div>

        {/* Section 1: Detailed Measurements */}
        <div>
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            1. Bảng tổng hợp kết quả kiểm soát điều kiện tiện nghi ({filteredLogs.length} bản ghi)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-y border-slate-300 bg-slate-50 text-slate-700 font-semibold">
                  <th className="py-2.5 px-3">STT</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Thời điểm</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Biểu mẫu</th>
                  <th className="py-2.5 px-3">Khu vực / Thiết bị</th>
                  <th className="py-2.5 px-3">Kết quả thực đo</th>
                  <th className="py-2.5 px-3">Ngưỡng chấp nhận</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Kết luận</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Người thực hiện</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-slate-500">
                      Không có dữ liệu trong phạm vi lọc đã chọn.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log, idx) => (
                    <tr key={log.id}>
                      <td className="py-2 px-3 font-mono tabular-nums text-slate-500">{idx + 1}</td>
                      <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">
                        {log.recordedAt.replace('T', ' ').slice(0, 16)}
                      </td>
                      <td className="py-2 px-3 font-mono whitespace-nowrap">{log.formCode}</td>
                      <td className="py-2 px-3 font-medium text-slate-900">{log.areaName}</td>
                      <td className="py-2 px-3 font-mono tabular-nums">{log.summaryText}</td>
                      <td className="py-2 px-3 text-slate-600">{log.thresholdText}</td>
                      <td
                        className={`py-2 px-3 font-semibold whitespace-nowrap ${
                          log.status === 'pass' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {log.status === 'pass' ? 'ĐẠT' : 'KHÔNG ĐẠT'}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">{log.recordedBy}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Section 2: Exceedance & CAPA Summary */}
        <div>
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            2. Tổng hợp cảnh báo vượt ngưỡng &amp; kết quả khắc phục CAPA ({filteredCapas.length} phiếu)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-y border-slate-300 bg-slate-50 text-slate-700 font-semibold">
                  <th className="py-2.5 px-3 whitespace-nowrap">Mã CAPA</th>
                  <th className="py-2.5 px-3">Khu vực</th>
                  <th className="py-2.5 px-3">Nội dung vượt ngưỡng</th>
                  <th className="py-2.5 px-3">Biện pháp khắc phục</th>
                  <th className="py-2.5 px-3">Kết quả tái kiểm</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredCapas.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      Không phát sinh sự cố vượt ngưỡng trong phạm vi báo cáo.
                    </td>
                  </tr>
                ) : (
                  filteredCapas.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2 px-3 font-mono font-medium whitespace-nowrap">{c.id}</td>
                      <td className="py-2 px-3 font-medium text-slate-900">{c.areaName}</td>
                      <td className="py-2 px-3 text-rose-800">{c.deviationSummary}</td>
                      <td className="py-2 px-3 text-slate-700">
                        {c.selectedAction || c.recommendedAction}
                      </td>
                      <td className="py-2 px-3 text-slate-700">
                        {c.retestResult || 'Đang theo dõi tái kiểm'}
                      </td>
                      <td
                        className={`py-2 px-3 font-semibold whitespace-nowrap ${
                          c.status === 'closed' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {c.status === 'closed' ? 'Đã đóng (Đạt)' : 'Đang xử lý'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Official ISO 17025 Signature Block */}
        <div className="pt-6 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-6 text-center text-xs">
          <div>
            <div className="font-semibold text-slate-900">Người lập báo cáo</div>
            <div className="text-slate-500 mt-0.5">(Ký và ghi rõ họ tên)</div>
            <div className="h-14" />
            <div className="font-medium text-slate-900">{preparedBy}</div>
          </div>
          <div>
            <div className="font-semibold text-slate-900">Trưởng Labo Vi sinh / Hóa</div>
            <div className="text-slate-500 mt-0.5">(Giám sát thực hiện theo HDVS 001)</div>
            <div className="h-14" />
            <div className="text-slate-500">........................................</div>
          </div>
          <div>
            <div className="font-semibold text-slate-900">Quản lý Chất lượng (QA)</div>
            <div className="text-slate-500 mt-0.5">(Phê duyệt tuân thủ ISO 17025/GLP)</div>
            <div className="h-14" />
            <div className="text-slate-500">........................................</div>
          </div>
        </div>
      </article>

      {/* Archived Report History */}
      <section className="no-print bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <FileText className="w-4 h-4 text-teal-700" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900">
            Lịch sử bản chụp báo cáo đã phát hành ({savedReports.length})
          </h3>
        </div>
        <div className="divide-y divide-slate-100">
          {savedReports.map((r) => (
            <div
              key={r.id}
              className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
            >
              <div>
                <div className="font-medium text-slate-900">{r.title}</div>
                <div className="text-slate-500 mt-0.5 font-mono">
                  {r.id} · Kỳ: {r.periodLabel} · Lập bởi: {r.preparedBy}
                </div>
              </div>
              <div className="flex items-center gap-4 font-mono tabular-nums text-slate-700 shrink-0">
                <span>{r.totalRecords} lượt đo</span>
                <span className="text-emerald-700 font-semibold">{r.complianceRate}% đạt</span>
                <span className={r.openCapas > 0 ? 'text-rose-700' : 'text-slate-500'}>
                  {r.openCapas} CAPA mở
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
