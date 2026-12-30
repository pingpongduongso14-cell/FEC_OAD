import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FileDown, Printer, X } from 'lucide-react';
import {
  ANAEROBIC_FULL_REF,
  ANAEROBIC_TITLE,
  AnaerobicCheckRecord,
  formatDateOrDateTimeVi,
} from '../domain/anaerobicCheck';

export interface AnaerobicPrintModalProps {
  record: AnaerobicCheckRecord | null;
  onClose: () => void;
}

const MIN_PRINTED_ROWS = 6;

function CheckBox({ checked }: { checked?: boolean }) {
  return (
    <span className="inline-flex items-center justify-center w-3 h-3 border border-slate-900 text-[9px] leading-none font-bold align-middle shrink-0">
      {checked ? '✓' : ''}
    </span>
  );
}

export function AnaerobicPrintModal({ record, onClose }: AnaerobicPrintModalProps) {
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
    styleEl.setAttribute('data-print-page-orientation', 'anaerobic-landscape');
    styleEl.textContent = `@media print { @page { size: A4 landscape; margin: 8mm; } }`;
    document.head.appendChild(styleEl);
    return () => {
      styleEl.remove();
    };
  }, []);

  const rows = record?.rows || [];
  const emptyRowCount = Math.max(0, MIN_PRINTED_ROWS - rows.length);

  const handlePrint = () => {
    const prevTitle = document.title;
    document.title = 'BMVS-021-18-Phieu-theo-doi-u-ky-khi';
    window.print();
    window.setTimeout(() => {
      document.title = prevTitle;
    }, 300);
  };

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xem trước và in phiếu BMVS 021/18"
      data-testid="ana-print-modal"
      className="print-modal-root fixed inset-0 z-50 bg-slate-900/55 overflow-y-auto p-3 sm:p-6 flex justify-center items-start"
    >
      <div className="print-modal-dialog w-full max-w-6xl bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden my-auto">
        {/* Toolbar (hidden on print) */}
        <div className="no-print px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-medium text-slate-700">
            Xem trước bản in A4 Ngang —{' '}
            <span className="font-mono font-semibold">{ANAEROBIC_FULL_REF}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="ana-print-trigger-btn"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              In A4
            </button>
            <button
              type="button"
              data-testid="ana-print-pdf-btn"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
              Lưu PDF
            </button>
            <button
              type="button"
              data-testid="ana-print-close-btn"
              onClick={onClose}
              aria-label="Đóng cửa sổ in phiếu theo dõi ủ kỵ khí"
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              Đóng
            </button>
          </div>
        </div>

        {/* Printable A4 Landscape Sheet matching BMVS 021/18 - LBH: 00 */}
        <div className="print-a4-desk bg-slate-200/75 p-4 sm:p-6 overflow-x-auto">
          <article
            data-testid="ana-print-sheet"
            className="print-only-full mx-auto bg-white border border-slate-300 shadow-md p-6 sm:p-8 max-w-[297mm] min-h-[192mm] text-slate-900 font-serif flex flex-col"
          >
            {/* Top Labo & Title */}
            <div className="relative mb-3">
              <div className="text-xs text-slate-900">
                Labo:{' '}
                <span className="font-sans font-medium">{record?.labo || ''}</span>
              </div>
              <h3 className="text-center text-sm sm:text-base font-bold tracking-tight text-slate-900 uppercase -mt-1">
                {ANAEROBIC_TITLE}
              </h3>
            </div>

            {/* 6 Header Metadata Lines matching image */}
            <div className="space-y-1.5 text-[11.5px] leading-snug text-slate-900 mb-3.5">
              {/* Line 1: Túi tạo kỵ khí */}
              <div className="grid grid-cols-12 gap-x-2 items-baseline">
                <div className="col-span-4 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">Túi tạo kỵ khí:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.gasPackName || '\u00A0'}
                  </span>
                </div>
                <div className="col-span-3 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">Hãng sản xuất:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.gasPackManufacturer || '\u00A0'}
                  </span>
                </div>
                <div className="col-span-3 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">Lot:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.gasPackLot || '\u00A0'}
                  </span>
                </div>
                <div className="col-span-2 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">HSD:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans text-[10.5px]">
                    {record?.gasPackExpiry ? formatDateOrDateTimeVi(record.gasPackExpiry) : '\u00A0'}
                  </span>
                </div>
              </div>

              {/* Line 2: Chỉ thị hóa học */}
              <div className="grid grid-cols-12 gap-x-2 items-baseline">
                <div className="col-span-4 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">Chỉ thị hóa học:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.chemIndicatorName || '\u00A0'}
                  </span>
                </div>
                <div className="col-span-3 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">Hãng sản xuất:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.chemIndicatorManufacturer || '\u00A0'}
                  </span>
                </div>
                <div className="col-span-3 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">Lot:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.chemIndicatorLot || '\u00A0'}
                  </span>
                </div>
                <div className="col-span-2 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">HSD:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans text-[10.5px]">
                    {record?.chemIndicatorExpiry
                      ? formatDateOrDateTimeVi(record.chemIndicatorExpiry)
                      : '\u00A0'}
                  </span>
                </div>
              </div>

              {/* Line 3: Chứng âm */}
              <div className="grid grid-cols-12 gap-x-2 items-baseline">
                <div className="col-span-7">
                  Chủng vi sinh chứng âm: <em>Pseudomonas aeruginosa</em> ATCC 9027
                </div>
                <div className="col-span-5 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">Lô chủng:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.negStrainLot || '\u00A0'}
                  </span>
                </div>
              </div>

              {/* Line 4: Chứng dương */}
              <div className="grid grid-cols-12 gap-x-2 items-baseline">
                <div className="col-span-7">
                  Chủng vi sinh chứng dương: <em>Clostridium sporogenes</em> ATCC 19404
                </div>
                <div className="col-span-5 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">Lô chủng:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.posStrainLot || '\u00A0'}
                  </span>
                </div>
              </div>

              {/* Line 5: Môi trường nuôi cấy */}
              <div className="grid grid-cols-12 gap-x-2 items-baseline">
                <div className="col-span-4 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">Môi trường nuôi cấy:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.mediaName || '\u00A0'}
                  </span>
                </div>
                <div className="col-span-3 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">Hãng sản xuất:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.mediaManufacturer || '\u00A0'}
                  </span>
                </div>
                <div className="col-span-2 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">Lot:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.mediaLot || '\u00A0'}
                  </span>
                </div>
                <div className="col-span-3 flex items-baseline gap-1">
                  <span className="whitespace-nowrap">Lô môi trường:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.mediaPrepLot || '\u00A0'}
                  </span>
                </div>
              </div>

              {/* Line 6: Bình ủ / Tủ ủ */}
              <div className="flex flex-wrap items-center gap-x-10 gap-y-1 pt-0.5">
                <div className="inline-flex items-center gap-1.5 min-w-[210px]">
                  <CheckBox checked={record?.useJar} />
                  <span>Bình ủ:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.useJar ? record.jarCode || '\u00A0' : '\u00A0'}
                  </span>
                </div>
                <div className="inline-flex items-center gap-1.5 min-w-[210px]">
                  <CheckBox checked={record?.useIncubator} />
                  <span>Tủ ủ:</span>
                  <span className="flex-1 border-b border-dotted border-slate-700 px-1 font-sans">
                    {record?.useIncubator ? record.incubatorCode || '\u00A0' : '\u00A0'}
                  </span>
                </div>
              </div>
            </div>

            {/* Exact 9-column Table matching BMVS 021/18 - LBH: 00 */}
            <div className="overflow-x-auto">
              <table className="w-full table-fixed border-collapse border border-slate-900 text-[10px] leading-tight">
                <colgroup>
                  <col className="w-[12%]" />
                  <col className="w-[13%]" />
                  <col className="w-[9%]" />
                  <col className="w-[10%]" />
                  <col className="w-[12%]" />
                  <col className="w-[13.5%]" />
                  <col className="w-[10%]" />
                  <col className="w-[10%]" />
                  <col className="w-[10.5%]" />
                </colgroup>
                <thead>
                  <tr className="text-center font-bold text-slate-900">
                    <th rowSpan={4} className="border border-slate-900 px-1.5 py-2 align-middle">
                      Thời gian
                      <br />
                      thử nghiệm
                    </th>
                    <th colSpan={3} className="border border-slate-900 px-1 py-1">
                      Chỉ thị hóa học
                    </th>
                    <th colSpan={3} className="border border-slate-900 px-1 py-1">
                      Chỉ thị sinh học
                    </th>
                    <th rowSpan={1} className="border border-slate-900 px-1 py-1">
                      Kết luận
                    </th>
                    <th rowSpan={4} className="border border-slate-900 px-1.5 py-2 align-middle">
                      Người thực hiện
                    </th>
                  </tr>
                  <tr className="text-center font-bold text-slate-900">
                    <th className="border border-slate-900 px-1 py-1">Tiêu chí</th>
                    <th className="border border-slate-900 px-1 py-1">Quan sát</th>
                    <th className="border border-slate-900 px-1 py-1">Đánh giá</th>
                    <th className="border border-slate-900 px-1 py-1">Tiêu chí</th>
                    <th className="border border-slate-900 px-1 py-1">Quan sát</th>
                    <th className="border border-slate-900 px-1 py-1">Đánh giá</th>
                    <th rowSpan={3} className="border border-slate-900 px-1.5 py-1.5 text-left align-middle font-bold">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1">
                          <CheckBox /> <span>Đạt</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <CheckBox /> <span>Không đạt</span>
                        </div>
                      </div>
                    </th>
                  </tr>
                  <tr className="text-slate-900">
                    <th
                      rowSpan={2}
                      className="border border-slate-900 px-1.5 py-1.5 text-center font-bold align-middle"
                    >
                      Chuyển màu
                      <br />
                      (từ xanh nhạt
                      <br />
                      sang không màu)
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-900 px-1.5 py-1.5 text-left font-bold align-middle"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-1">
                          <CheckBox /> <span>Có</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <CheckBox /> <span>Không</span>
                        </div>
                      </div>
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-900 px-1.5 py-1.5 text-left font-bold align-middle"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-1">
                          <CheckBox /> <span>Đạt</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <CheckBox /> <span>Không đạt</span>
                        </div>
                      </div>
                    </th>
                    <th className="border border-slate-900 px-1.5 py-1 text-left font-bold">
                      Chứng âm
                      <br />
                      (Âm tính/TSA)
                    </th>
                    <th className="border border-slate-900 px-1.5 py-1 text-left font-bold">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1">
                          <CheckBox /> <span>Phát triển</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <CheckBox /> <span>Không phát triển</span>
                        </div>
                      </div>
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-900 px-1.5 py-1.5 text-left font-bold align-middle"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-1">
                          <CheckBox /> <span>Đạt</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <CheckBox /> <span>Không đạt</span>
                        </div>
                      </div>
                    </th>
                  </tr>
                  <tr className="text-slate-900">
                    <th className="border border-slate-900 px-1.5 py-1 text-left font-bold">
                      Chứng dương
                      <br />
                      (Dương tính/TSA)
                    </th>
                    <th className="border border-slate-900 px-1.5 py-1 text-left font-bold">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1">
                          <CheckBox /> <span>Phát triển</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <CheckBox /> <span>Không phát triển</span>
                        </div>
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => (
                    <tr key={`ana-print-row-${idx}`} className="h-11 text-[9.5px] align-middle">
                      <td className="border border-slate-900 px-1 py-1 text-center tabular-nums">
                        {formatDateOrDateTimeVi(row.testDateTime)}
                      </td>
                      <td className="border border-slate-900 px-1 py-1 text-center text-[8.5px] text-slate-700">
                        Xanh → không màu
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1">
                            <CheckBox checked={row.chemicalObs === 'yes'} /> <span>Có</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <CheckBox checked={row.chemicalObs === 'no'} /> <span>Không</span>
                          </div>
                        </div>
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1">
                            <CheckBox checked={row.chemicalStatus === 'pass'} /> <span>Đạt</span>
                          </div>
                          <div
                            className={`flex items-center gap-1 ${
                              row.chemicalStatus === 'fail' ? 'font-bold text-rose-800' : ''
                            }`}
                          >
                            <CheckBox checked={row.chemicalStatus === 'fail'} />{' '}
                            <span>Không đạt</span>
                          </div>
                        </div>
                      </td>
                      <td className="border border-slate-900 px-1 py-1 text-[8.5px] leading-snug">
                        <div>Âm (TSA)</div>
                        <div className="border-t border-slate-300 mt-0.5 pt-0.5">Dương (TSA)</div>
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1 text-[8.5px] leading-snug">
                        <div className="flex items-center gap-1">
                          <CheckBox checked={row.negControlObs === 'no_growth'} />
                          <span>
                            {row.negControlObs === 'growth'
                              ? 'Phát triển (!)'
                              : 'Không phát triển'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 border-t border-slate-300 mt-0.5 pt-0.5">
                          <CheckBox checked={row.posControlObs === 'growth'} />
                          <span>
                            {row.posControlObs === 'no_growth'
                              ? 'Không PT (!)'
                              : 'Phát triển'}
                          </span>
                        </div>
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1">
                            <CheckBox checked={row.biologicalStatus === 'pass'} /> <span>Đạt</span>
                          </div>
                          <div
                            className={`flex items-center gap-1 ${
                              row.biologicalStatus === 'fail' ? 'font-bold text-rose-800' : ''
                            }`}
                          >
                            <CheckBox checked={row.biologicalStatus === 'fail'} />{' '}
                            <span>Không đạt</span>
                          </div>
                        </div>
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1 font-semibold">
                        <div className="space-y-0.5">
                          <div
                            className={`flex items-center gap-1 ${
                              row.conclusion === 'pass' ? 'text-emerald-800' : ''
                            }`}
                          >
                            <CheckBox checked={row.conclusion === 'pass'} /> <span>Đạt</span>
                          </div>
                          <div
                            className={`flex items-center gap-1 ${
                              row.conclusion === 'fail' ? 'text-rose-800' : ''
                            }`}
                          >
                            <CheckBox checked={row.conclusion === 'fail'} /> <span>Không đạt</span>
                          </div>
                        </div>
                      </td>
                      <td className="border border-slate-900 px-1.5 py-1 text-center font-sans text-[9.5px]">
                        {row.analyst}
                      </td>
                    </tr>
                  ))}
                  {Array.from({ length: emptyRowCount }).map((_, idx) => (
                    <tr key={`ana-empty-${idx}`} className="h-9">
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
            </div>

            {/* Trưởng phòng Signature right below table */}
            <div className="mt-2 pr-14 sm:pr-20 text-right text-xs font-bold text-slate-900">
              Trưởng phòng
              <div className="h-10" aria-hidden="true" />
            </div>

            {/* Form Reference Code bottom right */}
            <div className="mt-auto pt-2 text-right text-xs text-slate-900">
              {ANAEROBIC_FULL_REF}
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
