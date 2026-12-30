import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FileDown, Printer, X } from 'lucide-react';
import {
  formatDateShortVi,
  formatDeviationPctVi,
  formatMeasurementVi,
  VOLUME_CHECK_FULL_REF,
  VOLUME_CHECK_TITLE,
  VolumeCheckRecord,
} from '../domain/volumeCheck';

export interface VolumeCheckPrintModalProps {
  records: VolumeCheckRecord[];
  lab?: string;
  mediumName?: string;
  onClose: () => void;
}

const MIN_PRINTED_ROWS = 14;

export function VolumeCheckPrintModal({
  records,
  lab,
  mediumName,
  onClose,
}: VolumeCheckPrintModalProps) {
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
    styleEl.setAttribute('data-print-page-orientation', 'volume-landscape');
    styleEl.textContent = `@media print { @page { size: A4 landscape; margin: 10mm; } }`;
    document.head.appendChild(styleEl);
    return () => {
      styleEl.remove();
    };
  }, []);

  const uniqueLabs = Array.from(
    new Set(records.map((r) => (r.lab || '').trim()).filter(Boolean))
  );
  const resolvedLabLabel =
    lab && lab !== 'all'
      ? lab
      : uniqueLabs.length === 1
        ? uniqueLabs[0]
        : uniqueLabs.length > 1
          ? uniqueLabs.join(' / ')
          : '';

  const uniqueMediums = Array.from(
    new Set(records.map((r) => r.mediumName.trim()).filter(Boolean))
  );
  const resolvedMediumLabel =
    mediumName && mediumName !== 'all'
      ? mediumName
      : uniqueMediums.length === 1
        ? uniqueMediums[0]
        : uniqueMediums.length > 1
          ? uniqueMediums.join(' · ')
          : '';

  const emptyRowCount = Math.max(0, MIN_PRINTED_ROWS - records.length);

  const handlePrint = () => {
    const prevTitle = document.title;
    document.title = 'BHVS-012-1-Phieu-kiem-tra-the-tich';
    window.print();
    window.setTimeout(() => {
      document.title = prevTitle;
    }, 300);
  };

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xem trước và in phiếu BHVS 012/1"
      data-testid="volume-print-modal"
      className="print-modal-root fixed inset-0 z-50 bg-slate-900/55 overflow-y-auto p-3 sm:p-6 flex justify-center items-start"
    >
      <div className="print-modal-dialog w-full max-w-6xl bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden my-auto">
        {/* Toolbar (hidden on print) */}
        <div className="no-print px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-medium text-slate-700">
            Xem trước bản in A4 Ngang — <span className="font-mono font-semibold">{VOLUME_CHECK_FULL_REF}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="volume-print-trigger-btn"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              In A4
            </button>
            <button
              type="button"
              data-testid="volume-print-pdf-btn"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
              Lưu PDF
            </button>
            <button
              type="button"
              data-testid="volume-print-close-btn"
              onClick={onClose}
              aria-label="Đóng cửa sổ in phiếu kiểm tra thể tích"
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              Đóng
            </button>
          </div>
        </div>

        {/* Printable A4 Landscape Sheet matching BHVS 012/1 – LBH: 00 */}
        <div className="print-a4-desk bg-slate-200/75 p-4 sm:p-6 overflow-x-auto">
          <article
            data-testid="volume-print-sheet"
            className="print-only-full mx-auto bg-white border border-slate-300 shadow-md p-6 sm:p-8 max-w-[297mm] min-h-[195mm] text-slate-900 font-serif"
          >
            {/* Title */}
            <h3 className="text-center text-sm sm:text-base font-bold tracking-tight text-slate-900 uppercase">
              {VOLUME_CHECK_TITLE}
            </h3>

            {/* Labo + Medium / Diluent Line */}
            <div className="mt-2.5 mb-3.5 flex flex-wrap items-baseline justify-center gap-x-8 gap-y-1 text-xs sm:text-sm font-bold text-slate-900">
              <div>
                Labo:{' '}
                <span className="font-normal underline decoration-dotted underline-offset-4">
                  {resolvedLabLabel || '..............'}
                </span>
              </div>
              <div>
                Tên môi trường/dung dịch pha loãng:{' '}
                <span className="font-normal underline decoration-dotted underline-offset-4">
                  {resolvedMediumLabel || '................................................................'}
                </span>
              </div>
            </div>

            {/* Exact 10-column Table matching attached form */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-slate-900 text-[11px] leading-tight">
                <thead>
                  <tr className="text-center font-bold text-slate-900">
                    <th rowSpan={2} className="border border-slate-900 px-1.5 py-2 w-[9%]">
                      Ngày
                    </th>
                    <th rowSpan={2} className="border border-slate-900 px-1.5 py-2 w-[9%]">
                      Tổng số ống nghiệm của đợt hấp
                    </th>
                    <th rowSpan={2} className="border border-slate-900 px-1.5 py-2 w-[9%]">
                      Số lượng ống nghiệm kiểm tra
                    </th>
                    <th rowSpan={2} className="border border-slate-900 px-1.5 py-2 w-[8%]">
                      STT ống
                      <br />
                      kiểm tra
                    </th>
                    <th rowSpan={2} className="border border-slate-900 px-1.5 py-2 w-[11%]">
                      Khối lượng (g)/ thể tích (ml) trước khi hấp
                    </th>
                    <th rowSpan={2} className="border border-slate-900 px-1.5 py-2 w-[11%]">
                      Khối lượng (g)/ thể tích (ml) sau khi hấp
                    </th>
                    <th rowSpan={2} className="border border-slate-900 px-1.5 py-2 w-[8%]">
                      Độ sai lệch (%)
                    </th>
                    <th colSpan={2} className="border border-slate-900 px-1.5 py-1.5 w-[13%]">
                      Đánh giá
                    </th>
                    <th rowSpan={2} className="border border-slate-900 px-1.5 py-2 w-[11%]">
                      Người kiểm tra
                    </th>
                    <th rowSpan={2} className="border border-slate-900 px-1.5 py-2 w-[11%]">
                      Ghi chú
                    </th>
                  </tr>
                  <tr className="text-center font-bold text-slate-900">
                    <th className="border border-slate-900 px-1.5 py-1 w-[6.5%]">Đạt</th>
                    <th className="border border-slate-900 px-1.5 py-1 w-[6.5%]">Không đạt</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((rec) => (
                    <tr key={rec.id} className="h-7 text-center align-middle">
                      <td className="border border-slate-900 px-1.5 py-1 whitespace-nowrap font-mono tabular-nums text-[10.5px]">
                        {formatDateShortVi(rec.date)}
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1 font-mono tabular-nums">
                        {rec.totalTubes}
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1 font-mono tabular-nums">
                        {rec.testedCount}
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1 font-mono tabular-nums">
                        {rec.tubeIndex}
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1 font-mono tabular-nums">
                        {formatMeasurementVi(rec.beforeValue)} {rec.unit}
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1 font-mono tabular-nums">
                        {formatMeasurementVi(rec.afterValue)} {rec.unit}
                      </td>
                      <td
                        className={`border border-slate-900 px-1.5 py-1 font-mono tabular-nums font-semibold ${
                          rec.status === 'fail' ? 'text-rose-800' : 'text-slate-900'
                        }`}
                      >
                        {formatDeviationPctVi(rec.deviationPct)}
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1 font-bold text-emerald-800">
                        {rec.status === 'pass' ? '✓' : ''}
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1 font-bold text-rose-800">
                        {rec.status === 'fail' ? '✓' : ''}
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1 text-left">
                        {rec.inspector}
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1 text-left text-[10px]">
                        {rec.notes}
                        {uniqueMediums.length > 1 && rec.mediumName
                          ? `${rec.notes ? ' · ' : ''}${rec.mediumName}`
                          : ''}
                      </td>
                    </tr>
                  ))}
                  {Array.from({ length: emptyRowCount }).map((_, idx) => (
                    <tr key={`empty-row-${idx}`} className="h-6">
                      <td className="border border-slate-900" />
                      <td className="border border-slate-900" />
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
                </tbody>
              </table>

              {/* Attached Footer Note & Formula Box matching image */}
              <div className="border-x border-b border-slate-900 px-3 py-3 text-xs space-y-2.5 text-slate-900">
                <div className="font-bold italic">Ghi chú:</div>
                <ul className="list-disc pl-6 space-y-2">
                  <li>
                    <div className="font-bold mb-1.5">Công thức tính:</div>
                    <div className="flex justify-center">
                      <div className="border border-slate-900 px-5 py-2 inline-flex items-center gap-3 text-xs">
                        <span>Độ sai lệch (%) = 100%</span>
                        <span>−</span>
                        <span className="inline-flex flex-col items-center leading-tight">
                          <span className="border-b border-slate-900 px-2 pb-0.5">
                            Lượng cân sau khi hấp
                          </span>
                          <span className="pt-0.5">Lượng cân ban đầu</span>
                        </span>
                        <span>× 100%</span>
                      </div>
                    </div>
                  </li>
                  <li>
                    <span className="font-bold">Tiêu chí chấp nhận:</span> độ sai lệch chấp nhận: ± 2%
                  </li>
                </ul>
              </div>
            </div>

            {/* Form Reference Code at bottom right */}
            <div className="mt-4 text-right text-xs font-bold text-slate-900">
              {VOLUME_CHECK_FULL_REF}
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
