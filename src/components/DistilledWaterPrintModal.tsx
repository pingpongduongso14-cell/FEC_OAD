import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileDown, Printer, X } from 'lucide-react';
import {
  buildMonthlyConductivitySlots,
  DISTILLED_WATER_FULL_REF,
  DISTILLED_WATER_TITLE,
  DistilledWaterStore,
  DW_CRITERIA,
  extractMonthKey,
  formatDateShortVi,
  formatMonthLabelVi,
  formatNumberVi,
  listAvailableDistilledWaterMonths,
} from '../domain/distilledWaterCheck';

export interface DistilledWaterPrintModalProps {
  store: DistilledWaterStore;
  initialMonth?: string;
  onClose: () => void;
}

const MIN_PERIODIC_ROWS = 5;

function getCurrentMonthKey(): string {
  const d = new Date();
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 7);
}

function shortenAnalystName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return fullName.trim();
  const last = parts[parts.length - 1];
  const initials = parts
    .slice(0, -1)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
  return `${initials}.${last}`;
}

export function DistilledWaterPrintModal({
  store,
  initialMonth,
  onClose,
}: DistilledWaterPrintModalProps) {
  const availableMonths = useMemo(
    () =>
      listAvailableDistilledWaterMonths(
        store,
        initialMonth ? `${initialMonth}-01` : `${getCurrentMonthKey()}-01`
      ),
    [store, initialMonth]
  );

  const [selectedMonth, setSelectedMonth] = useState<string>(
    initialMonth || availableMonths[0] || getCurrentMonthKey()
  );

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
    styleEl.setAttribute('data-print-page-orientation', 'distilled-water-landscape');
    styleEl.textContent = `@media print { @page { size: A4 landscape; margin: 8mm; } }`;
    document.head.appendChild(styleEl);
    return () => {
      styleEl.remove();
    };
  }, []);

  const monthPeriodic = useMemo(
    () =>
      store.periodic
        .filter((r) => extractMonthKey(r.date) === selectedMonth)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [store.periodic, selectedMonth]
  );

  const conductivitySlots = useMemo(
    () => buildMonthlyConductivitySlots(store.conductivity, selectedMonth, 31),
    [store.conductivity, selectedMonth]
  );

  const emptyPeriodicCount = Math.max(0, MIN_PERIODIC_ROWS - monthPeriodic.length);

  // Aggregate footer notes per indicator column for Table 1
  const indicatorNotes = useMemo(() => {
    const ph: string[] = [];
    const cl: string[] = [];
    const t22: string[] = [];
    const t36: string[] = [];
    for (const r of monthPeriodic) {
      if (r.phNote) ph.push(r.phNote);
      if (r.chlorineNote) cl.push(r.chlorineNote);
      if (r.tpc22Note) t22.push(r.tpc22Note);
      if (r.tpc36Note) t36.push(r.tpc36Note);
      if (r.notes) {
        if (r.phResult && !r.phNote) ph.push(r.notes);
        else if (r.chlorineResult && !r.chlorineNote) cl.push(r.notes);
        else if (r.tpc22Result && !r.tpc22Note) t22.push(r.notes);
        else if (r.tpc36Result && !r.tpc36Note) t36.push(r.notes);
      }
    }
    return {
      ph: Array.from(new Set(ph)).join('; '),
      cl: Array.from(new Set(cl)).join('; '),
      t22: Array.from(new Set(t22)).join('; '),
      t36: Array.from(new Set(t36)).join('; '),
    };
  }, [monthPeriodic]);

  const handlePrint = () => {
    const prevTitle = document.title;
    document.title = `BHVS-003-1-Phieu-kiem-tra-nuoc-cat-${selectedMonth}`;
    window.print();
    window.setTimeout(() => {
      document.title = prevTitle;
    }, 300);
  };

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xem trước và in phiếu BHVS 003/1"
      data-testid="dw-print-modal"
      className="print-modal-root fixed inset-0 z-50 bg-slate-900/55 overflow-y-auto p-3 sm:p-6 flex justify-center items-start"
    >
      <div className="print-modal-dialog w-full max-w-6xl bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden my-auto">
        {/* Toolbar (hidden on print) */}
        <div className="no-print px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-slate-700">
              Xem trước bản in A4 Ngang —{' '}
              <span className="font-mono font-semibold">{DISTILLED_WATER_FULL_REF}</span>
            </span>
            <select
              aria-label="Chọn tháng in phiếu kiểm tra nước cất"
              data-testid="dw-print-month-select"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            >
              {availableMonths.map((mk) => (
                <option key={mk} value={mk}>
                  {formatMonthLabelVi(mk)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="dw-print-trigger-btn"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              In A4
            </button>
            <button
              type="button"
              data-testid="dw-print-pdf-btn"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
              Lưu PDF
            </button>
            <button
              type="button"
              data-testid="dw-print-close-btn"
              onClick={onClose}
              aria-label="Đóng cửa sổ in phiếu kiểm tra nước cất"
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              Đóng
            </button>
          </div>
        </div>

        {/* Printable A4 Landscape Sheet matching BHVS 003/1 – LBH: 02 */}
        <div className="print-a4-desk bg-slate-200/75 p-4 sm:p-6 overflow-x-auto">
          <article
            data-testid="dw-print-sheet"
            className="print-only-full mx-auto bg-white border border-slate-300 shadow-md p-6 sm:p-7 max-w-[297mm] min-h-[195mm] text-slate-900 font-serif"
          >
            {/* Title */}
            <h3 className="text-center text-sm sm:text-base font-bold tracking-tight text-slate-900 uppercase">
              {DISTILLED_WATER_TITLE}
            </h3>

            {/* TABLE 1: Periodic Parameters (pH, Chlorine, TPC 22°C, TPC 36°C) */}
            <div className="mt-5">
              <table className="w-full table-fixed border-collapse border border-slate-900 text-[11px] leading-tight">
                <colgroup>
                  <col className="w-[12%]" />
                  <col className="w-[10.5%]" />
                  <col className="w-[11.5%]" />
                  <col className="w-[10.5%]" />
                  <col className="w-[11.5%]" />
                  <col className="w-[9.5%]" />
                  <col className="w-[12.5%]" />
                  <col className="w-[9.5%]" />
                  <col className="w-[12.5%]" />
                </colgroup>
                <thead>
                  <tr className="text-center font-bold text-slate-900">
                    <th
                      rowSpan={2}
                      className="relative border border-slate-900 p-0 h-16 align-middle overflow-hidden"
                    >
                      <svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        className="absolute inset-0 w-full h-full pointer-events-none"
                        aria-hidden="true"
                      >
                        <line x1="0" y1="0" x2="100" y2="100" stroke="#0f172a" strokeWidth="1" />
                      </svg>
                      <span className="absolute top-1.5 right-2 text-[11px] font-bold">
                        Chỉ tiêu
                      </span>
                      <span className="absolute bottom-1.5 left-2 text-[11px] font-bold">
                        Ngày
                      </span>
                    </th>
                    <th colSpan={2} className="border border-slate-900 px-1.5 py-1.5">
                      pH
                    </th>
                    <th colSpan={2} className="border border-slate-900 px-1.5 py-1.5">
                      Chlorine
                      <br />
                      (ppm)
                    </th>
                    <th colSpan={2} className="border border-slate-900 px-1 py-1.5">
                      TPC (22 ±2)°C /(68 ± 4)h
                      <br />
                      (CFU/ml)
                    </th>
                    <th colSpan={2} className="border border-slate-900 px-1 py-1.5">
                      TPC (36±2)°C /(44 ± 4)h
                      <br />
                      (CFU/ml)
                    </th>
                  </tr>
                  <tr className="text-center font-bold text-slate-900">
                    <th className="border border-slate-900 px-1 py-1">Kết quả</th>
                    <th className="border border-slate-900 px-1 py-1">
                      Người
                      <br />
                      thực hiện
                    </th>
                    <th className="border border-slate-900 px-1 py-1">Kết quả</th>
                    <th className="border border-slate-900 px-1 py-1">
                      Người
                      <br />
                      thực hiện
                    </th>
                    <th className="border border-slate-900 px-1 py-1">Kết quả</th>
                    <th className="border border-slate-900 px-1 py-1">
                      Ngày đọc/
                      <br />
                      Người đọc
                    </th>
                    <th className="border border-slate-900 px-1 py-1">Kết quả</th>
                    <th className="border border-slate-900 px-1 py-1">
                      Ngày đọc/
                      <br />
                      Người đọc
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {monthPeriodic.map((rec) => (
                    <tr key={rec.id} className="h-8 text-center align-middle">
                      <td className="border border-slate-900 px-1.5 py-1 font-mono tabular-nums text-[10.5px]">
                        {formatDateShortVi(rec.date)}
                      </td>
                      <td
                        className={`border border-slate-900 px-1 py-1 font-mono tabular-nums ${
                          rec.phStatus === 'fail' ? 'font-bold text-rose-800' : ''
                        }`}
                      >
                        {rec.phResult || ''}
                      </td>
                      <td className="border border-slate-900 px-1 py-1 text-[10px]">
                        {rec.phAnalyst || ''}
                      </td>
                      <td
                        className={`border border-slate-900 px-1 py-1 font-mono tabular-nums ${
                          rec.chlorineStatus === 'fail' ? 'font-bold text-rose-800' : ''
                        }`}
                      >
                        {rec.chlorineResult || ''}
                      </td>
                      <td className="border border-slate-900 px-1 py-1 text-[10px]">
                        {rec.chlorineAnalyst || ''}
                      </td>
                      <td
                        className={`border border-slate-900 px-1 py-1 font-mono tabular-nums ${
                          rec.tpc22Status === 'fail' ? 'font-bold text-rose-800' : ''
                        }`}
                      >
                        {rec.tpc22Result || ''}
                      </td>
                      <td className="border border-slate-900 px-1 py-1 text-[9.5px]">
                        {rec.tpc22ReadInfo || ''}
                      </td>
                      <td
                        className={`border border-slate-900 px-1 py-1 font-mono tabular-nums ${
                          rec.tpc36Status === 'fail' ? 'font-bold text-rose-800' : ''
                        }`}
                      >
                        {rec.tpc36Result || ''}
                      </td>
                      <td className="border border-slate-900 px-1 py-1 text-[9.5px]">
                        {rec.tpc36ReadInfo || ''}
                      </td>
                    </tr>
                  ))}
                  {Array.from({ length: emptyPeriodicCount }).map((_, idx) => (
                    <tr key={`dw-empty-${idx}`} className="h-7">
                      <td className="border border-slate-900" />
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
                  {/* Summary Rows matching image */}
                  <tr className="h-7 text-center">
                    <td className="border border-slate-900 px-2 py-1 font-bold text-left">
                      Mức chấp nhận
                    </td>
                    <td colSpan={2} className="border border-slate-900 px-1.5 py-1">
                      {DW_CRITERIA.ph.acceptanceText}
                    </td>
                    <td colSpan={2} className="border border-slate-900 px-1.5 py-1">
                      {DW_CRITERIA.chlorine.acceptanceText}
                    </td>
                    <td colSpan={2} className="border border-slate-900 px-1.5 py-1">
                      {DW_CRITERIA.tpc22.acceptanceText}
                    </td>
                    <td colSpan={2} className="border border-slate-900 px-1.5 py-1">
                      {DW_CRITERIA.tpc36.acceptanceText}
                    </td>
                  </tr>
                  <tr className="h-7 text-center">
                    <td className="border border-slate-900 px-2 py-1 font-bold text-left">
                      Định kỳ kiểm tra
                    </td>
                    <td colSpan={2} className="border border-slate-900 px-1.5 py-1">
                      {DW_CRITERIA.ph.frequencyText}
                    </td>
                    <td colSpan={2} className="border border-slate-900 px-1.5 py-1">
                      {DW_CRITERIA.chlorine.frequencyText}
                    </td>
                    <td colSpan={2} className="border border-slate-900 px-1.5 py-1">
                      {DW_CRITERIA.tpc22.frequencyText}
                    </td>
                    <td colSpan={2} className="border border-slate-900 px-1.5 py-1">
                      {DW_CRITERIA.tpc36.frequencyText}
                    </td>
                  </tr>
                  <tr className="min-h-8">
                    <td className="border border-slate-900 px-2 py-2 font-bold text-left align-middle">
                      Ghi chú
                    </td>
                    <td colSpan={2} className="border border-slate-900 px-1.5 py-1.5 text-[9.5px] align-top">
                      {indicatorNotes.ph}
                    </td>
                    <td colSpan={2} className="border border-slate-900 px-1.5 py-1.5 text-[9.5px] align-top">
                      {indicatorNotes.cl}
                    </td>
                    <td colSpan={2} className="border border-slate-900 px-1.5 py-1.5 text-[9.5px] align-top">
                      {indicatorNotes.t22}
                    </td>
                    <td colSpan={2} className="border border-slate-900 px-1.5 py-1.5 text-[9.5px] align-top">
                      {indicatorNotes.t36}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* TABLE 2: Daily Conductivity Horizontal 31-day Matrix */}
            <div className="mt-8">
              <table className="w-full table-fixed border-collapse border border-slate-900 text-[9.5px] leading-tight">
                <colgroup>
                  <col style={{ width: '8%' }} />
                  {conductivitySlots.map((slot) => (
                    <col key={`col-${slot.day}`} style={{ width: `${92 / 31}%` }} />
                  ))}
                </colgroup>
                <tbody>
                  <tr className="h-7">
                    <th className="border border-slate-900 px-1 py-1 font-bold text-left text-[10.5px]">
                      Ngày
                    </th>
                    {conductivitySlots.map((slot) => (
                      <td
                        key={`day-${slot.day}`}
                        className="border border-slate-900 px-0.5 py-1 text-center font-mono tabular-nums text-[8.5px]"
                      >
                        {slot.record ? slot.day : ''}
                      </td>
                    ))}
                  </tr>
                  <tr className="h-14">
                    <th className="border border-slate-900 px-1 py-1 font-bold text-left text-[10px] leading-tight">
                      Độ
                      <br />
                      dẫn
                      <br />
                      điện
                      <br />
                      (µS/cm)
                    </th>
                    {conductivitySlots.map((slot) => (
                      <td
                        key={`val-${slot.day}`}
                        className={`border border-slate-900 px-0.5 py-1 text-center tabular-nums text-[8.5px] ${
                          slot.record?.status === 'fail' ? 'font-bold text-rose-800' : 'font-semibold'
                        }`}
                      >
                        {slot.record ? formatNumberVi(slot.record.value, 1) : ''}
                      </td>
                    ))}
                  </tr>
                  <tr className="h-11">
                    <th className="border border-slate-900 px-1 py-1 font-bold text-left text-[10px] leading-tight">
                      Người
                      <br />
                      thực
                      <br />
                      hiện
                    </th>
                    {conductivitySlots.map((slot) => (
                      <td
                        key={`ana-${slot.day}`}
                        className="border border-slate-900 px-0.5 py-0.5 text-center text-[7px] break-all leading-tight align-middle"
                        title={slot.record?.analyst}
                      >
                        {slot.record ? shortenAnalystName(slot.record.analyst) : ''}
                      </td>
                    ))}
                  </tr>
                  <tr className="h-10">
                    <th className="border border-slate-900 px-1 py-1 font-bold text-left text-[10.5px]">
                      Ghi chú
                    </th>
                    {conductivitySlots.map((slot) => (
                      <td
                        key={`note-${slot.day}`}
                        className="border border-slate-900 px-0.5 py-0.5 text-center text-[6.5px] break-words leading-[1.15] align-middle"
                        title={slot.record?.notes}
                      >
                        {slot.record?.notes
                          ? slot.record.notes.length > 12
                            ? `${slot.record.notes.slice(0, 10)}…`
                            : slot.record.notes
                          : ''}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td
                      colSpan={32}
                      className="border border-slate-900 px-3 py-1.5 text-center text-[11px] leading-snug"
                    >
                      <div>
                        <span className="font-bold">Mức chấp nhận:</span>{' '}
                        {DW_CRITERIA.conductivity.acceptanceText}
                      </div>
                      <div>
                        <span className="font-bold">Định kỳ kiểm tra:</span>{' '}
                        {DW_CRITERIA.conductivity.frequencyText}
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Form Reference Code at bottom right */}
            <div className="mt-6 flex items-center justify-between text-xs text-slate-900">
              <span className="text-[10.5px] italic text-slate-600">
                Kỳ lưu trữ: {formatMonthLabelVi(selectedMonth)}
              </span>
              <span className="font-bold">{DISTILLED_WATER_FULL_REF}</span>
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
