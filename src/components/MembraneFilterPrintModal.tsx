import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FileDown, Printer, X } from 'lucide-react';
import {
  formatDateShortVi,
  formatPrVi,
  formatStatusLabelVi,
  MEMBRANE_FILTER_FULL_REF,
  MEMBRANE_FILTER_TITLE,
  MembraneFilterRecord,
} from '../domain/membraneFilterCheck';

export interface MembraneFilterPrintModalProps {
  record: MembraneFilterRecord | null;
  onClose: () => void;
}

const MIN_DATA_ROWS = 3;

export function MembraneFilterPrintModal({
  record,
  onClose,
}: MembraneFilterPrintModalProps) {
  useEffect(() => {
    document.body.classList.add('printing-monthly-modal');
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.classList.remove('printing-monthly-modal');
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-print-page-orientation', 'membrane-landscape');
    styleEl.textContent = `@media print { @page { size: A4 landscape; margin: 10mm; } }`;
    document.head.appendChild(styleEl);
    return () => {
      styleEl.remove();
    };
  }, []);

  const rows = record?.rows || [];
  const emptyRowCount = Math.max(0, MIN_DATA_ROWS - rows.length);

  const handlePrint = () => {
    const prevTitle = document.title;
    const lotSlug = record?.filterLot ? `-${record.filterLot.replace(/\s+/g, '_')}` : '';
    document.title = `BHVS-019-1-Phieu-kiem-tra-mang-loc${lotSlug}`;
    window.print();
    window.setTimeout(() => {
      document.title = prevTitle;
    }, 300);
  };

  const approvedParts = record?.approvedDate ? record.approvedDate.split('-') : [];
  const dayText = approvedParts.length === 3 ? approvedParts[2] : '.....';
  const monthText = approvedParts.length === 3 ? approvedParts[1] : '.....';
  const yearText = approvedParts.length === 3 ? approvedParts[0] : '202...';

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xem trước và in phiếu BHVS 019/1"
      data-testid="mf-print-modal"
      className="print-modal-root fixed inset-0 z-50 bg-slate-900/55 overflow-y-auto p-3 sm:p-6 flex justify-center items-start"
    >
      <div className="print-modal-dialog w-full max-w-6xl bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden my-auto">
        {/* Toolbar (hidden on print) */}
        <div className="no-print px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-medium text-slate-700">
            Xem trước bản in A4 Ngang —{' '}
            <span className="font-mono font-semibold">{MEMBRANE_FILTER_FULL_REF}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="mf-print-trigger-btn"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              In A4
            </button>
            <button
              type="button"
              data-testid="mf-print-pdf-btn"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
              Lưu PDF
            </button>
            <button
              type="button"
              data-testid="mf-print-close-btn"
              onClick={onClose}
              aria-label="Đóng cửa sổ in phiếu kiểm tra màng lọc"
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              Đóng
            </button>
          </div>
        </div>

        {/* Printable A4 Landscape Sheet matching BHVS 019/1 - LBH:02 */}
        <div className="print-a4-desk bg-slate-200/75 p-4 sm:p-6 overflow-x-auto">
          <article
            data-testid="mf-print-sheet"
            className="print-only-full mx-auto bg-white border border-slate-300 shadow-md p-6 sm:p-9 max-w-[297mm] min-h-[190mm] text-slate-900 font-serif flex flex-col"
          >
            {/* Title */}
            <h3 className="text-center text-base sm:text-lg font-bold tracking-tight text-slate-900 uppercase">
              {MEMBRANE_FILTER_TITLE}
            </h3>

            {/* Header metadata lines */}
            <div className="mt-4 space-y-2.5 text-xs sm:text-[13px] leading-snug text-slate-900">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <div className="flex items-baseline gap-1 min-w-[220px] flex-1">
                  <span className="whitespace-nowrap">Lô màng lọc:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans font-medium">
                    {record?.filterLot || '\u00A0'}
                  </span>
                </div>
                <div className="flex items-baseline gap-1 min-w-[220px] flex-1">
                  <span className="whitespace-nowrap">Hãng sản xuất:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.manufacturer || '\u00A0'}
                  </span>
                </div>
                <div className="flex items-center gap-3 whitespace-nowrap">
                  <span>Vô trùng:</span>
                  <span className="inline-flex items-center gap-1">
                    Có
                    <span className="inline-flex items-center justify-center w-4 h-4 border border-slate-900 text-[11px] leading-none font-bold">
                      {record?.sterile === 'yes' ? '✓' : ''}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    Không
                    <span className="inline-flex items-center justify-center w-4 h-4 border border-slate-900 text-[11px] leading-none font-bold">
                      {record?.sterile === 'no' ? '✓' : ''}
                    </span>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-x-4 gap-y-1.5">
                <div className="sm:col-span-7 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">Chủng vi sinh vật mục tiêu:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.targetStrain || '\u00A0'}
                  </span>
                </div>
                <div className="sm:col-span-5 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">Lô chủng:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.targetLot || '\u00A0'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-x-4 gap-y-1.5">
                <div className="sm:col-span-7 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">Chủng vi sinh vật kiểm tra độ chọn lọc:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.selectivityStrain || '\u00A0'}
                  </span>
                </div>
                <div className="sm:col-span-5 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">Lô chủng:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.selectivityLot || '\u00A0'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-x-4 gap-y-1.5">
                <div className="sm:col-span-7 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">Chủng vi sinh vật kiểm tra độ đặc hiệu:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.specificityStrain || '\u00A0'}
                  </span>
                </div>
                <div className="sm:col-span-5 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">Lô chủng:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.specificityLot || '\u00A0'}
                  </span>
                </div>
              </div>

              <div className="flex items-baseline gap-1.5">
                <span className="font-bold whitespace-nowrap">Tiêu chí:</span>
                <span className="flex-1 font-sans">{record?.criteriaText || ''}</span>
              </div>

              <div className="flex items-baseline gap-1.5">
                <span className="font-bold whitespace-nowrap">Tên môi trường:</span>
                <span className="flex-1 font-sans font-medium">{record?.mediumName || ''}</span>
              </div>
            </div>

            {/* Main 8-column Table matching attached form */}
            <div className="mt-4 overflow-x-auto">
              <table className="w-full table-fixed border-collapse border border-slate-900 text-xs leading-tight">
                <colgroup>
                  <col className="w-[17%]" />
                  <col className="w-[15%]" />
                  <col className="w-[11%]" />
                  <col className="w-[11%]" />
                  <col className="w-[11%]" />
                  <col className="w-[13%]" />
                  <col className="w-[13%]" />
                  <col className="w-[9%]" />
                </colgroup>
                <thead>
                  <tr className="text-center font-bold text-slate-900">
                    <th rowSpan={2} className="border border-slate-900 px-2 py-2">
                      Ngày kiểm tra
                    </th>
                    <th rowSpan={2} className="border border-slate-900 px-2 py-2">
                      Ngày đọc kết quả
                    </th>
                    <th colSpan={3} className="border border-slate-900 px-2 py-1.5">
                      Hiệu năng
                    </th>
                    <th rowSpan={2} className="border border-slate-900 px-2 py-2">
                      Độ chọn lọc
                    </th>
                    <th rowSpan={2} className="border border-slate-900 px-2 py-2">
                      Độ đặc hiệu
                    </th>
                    <th rowSpan={2} className="border border-slate-900 px-2 py-2">
                      Ghi chú
                    </th>
                  </tr>
                  <tr className="text-center font-bold text-slate-900">
                    <th className="border border-slate-900 px-1.5 py-1.5">No</th>
                    <th className="border border-slate-900 px-1.5 py-1.5">
                      N<sub>S</sub>
                    </th>
                    <th className="border border-slate-900 px-1.5 py-1.5">
                      P<sub>R</sub>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => (
                    <tr key={`mf-print-row-${idx}`} className="h-9 text-center align-middle">
                      <td className="border border-slate-900 px-1.5 py-1 tabular-nums">
                        {formatDateShortVi(row.testDate)}
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1 tabular-nums">
                        {row.readDate ? formatDateShortVi(row.readDate) : ''}
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1 tabular-nums">
                        {row.no !== null ? row.no : ''}
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1 tabular-nums">
                        {row.ns !== null ? row.ns : ''}
                      </td>
                      <td
                        className={`border border-slate-900 px-1.5 py-1 tabular-nums font-semibold ${
                          row.prStatus === 'fail' ? 'text-rose-800' : 'text-slate-900'
                        }`}
                      >
                        {row.pr !== null ? formatPrVi(row.pr) : ''}
                      </td>
                      <td
                        className={`border border-slate-900 px-1.5 py-1 ${
                          row.selectivityStatus === 'fail' ? 'font-bold text-rose-800' : ''
                        }`}
                      >
                        {row.selectivity}
                      </td>
                      <td
                        className={`border border-slate-900 px-1.5 py-1 ${
                          row.specificityStatus === 'fail' ? 'font-bold text-rose-800' : ''
                        }`}
                      >
                        {row.specificity}
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1 text-left text-[10.5px]">
                        {row.notes}
                      </td>
                    </tr>
                  ))}
                  {Array.from({ length: emptyRowCount }).map((_, idx) => (
                    <tr key={`mf-empty-${idx}`} className="h-8">
                      <td className="border border-slate-900" />
                      <td className="border border-slate-900" />
                      <td className="border border-slate-900" />
                      <td className="border border-slate-900" />
                      <td className="border border-slate-900" />
                      <td className="border border-slate-900" />
                      <td className="border border-slate-900" />
                      <td className="border border-slate-900" />
                    </tr>
                  ))}

                  {/* Footer rows matching exact spans from attached image */}
                  <tr className="h-8">
                    <td className="border border-slate-900 px-2 py-1 font-bold text-left">
                      Tiêu chí đánh giá
                    </td>
                    <td colSpan={7} className="border border-slate-900 px-2 py-1 text-center font-bold">
                      0.7 &lt; P<sub>R</sub> &lt; 1.4
                    </td>
                  </tr>
                  <tr className="h-8">
                    <td className="border border-slate-900 px-2 py-1 font-bold text-left">
                      Đánh giá
                    </td>
                    <td
                      colSpan={7}
                      className={`border border-slate-900 px-2 py-1 text-center font-bold ${
                        record?.overallStatus === 'fail'
                          ? 'text-rose-800'
                          : record?.overallStatus === 'pass'
                            ? 'text-emerald-800'
                            : ''
                      }`}
                    >
                      {record ? formatStatusLabelVi(record.overallStatus) : ''}
                    </td>
                  </tr>
                  <tr className="h-8">
                    <td className="border border-slate-900 px-2 py-1 font-bold text-left">
                      Môi trường
                    </td>
                    <td colSpan={2} className="border border-slate-900 px-2 py-1 text-center font-sans text-[11px]">
                      {record?.mediaProductivity || ''}
                    </td>
                    <td colSpan={2} className="border border-slate-900 px-2 py-1 text-center font-sans text-[11px]">
                      {record?.mediaSelectivity || ''}
                    </td>
                    <td colSpan={2} className="border border-slate-900 px-2 py-1 text-center font-sans text-[11px]">
                      {record?.mediaSpecificity || ''}
                    </td>
                    <td className="border border-slate-900 px-1.5 py-1 text-center font-sans text-[10.5px]">
                      {record?.mediaNotes || ''}
                    </td>
                  </tr>
                  <tr className="h-8">
                    <td className="border border-slate-900 px-2 py-1 font-bold text-left">
                      Ngày pha môi trường
                    </td>
                    <td colSpan={2} className="border border-slate-900 px-2 py-1 text-center tabular-nums text-[11px]">
                      {record?.prepDateProductivity
                        ? formatDateShortVi(record.prepDateProductivity)
                        : ''}
                    </td>
                    <td colSpan={2} className="border border-slate-900 px-2 py-1 text-center tabular-nums text-[11px]">
                      {record?.prepDateSelectivity
                        ? formatDateShortVi(record.prepDateSelectivity)
                        : ''}
                    </td>
                    <td colSpan={2} className="border border-slate-900 px-2 py-1 text-center tabular-nums text-[11px]">
                      {record?.prepDateSpecificity
                        ? formatDateShortVi(record.prepDateSpecificity)
                        : ''}
                    </td>
                    <td className="border border-slate-900 px-1.5 py-1 text-center text-[10.5px]">
                      {record?.prepDateNotes || ''}
                    </td>
                  </tr>
                  <tr className="h-9">
                    <td className="border border-slate-900 px-2 py-1 font-bold text-left">
                      Người thực hiện
                    </td>
                    <td colSpan={7} className="border border-slate-900 px-3 py-1 text-left font-sans">
                      {record?.analyst || ''}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Footer note & signature */}
            <div className="mt-3 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 text-xs sm:text-[13px] text-slate-900">
              <div className="font-bold pl-2">
                * Đánh giá: Đạt (Đ)/ Không đạt (K)
              </div>
              <div className="text-center pr-4 sm:pr-14 space-y-1">
                <div>
                  Ngày {dayText} tháng {monthText} năm {yearText}
                </div>
                <div className="font-bold">Trưởng phòng</div>
                <div className="h-12" aria-hidden="true" />
              </div>
            </div>

            {/* Form Reference Code bottom right */}
            <div className="mt-auto pt-4 text-right text-xs font-medium text-slate-900">
              {MEMBRANE_FILTER_FULL_REF}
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
