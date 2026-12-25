import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Printer, X } from 'lucide-react';
import {
  buildRecordPrintModel,
  RecordPrintUvRow,
} from '../domain/recordPrintForm';
import { UvPointEvaluation } from '../domain/monitoringSync';
import { CapaTicket, LabAreaConfig, MonitoringLog } from '../domain/types';

export interface RecordPrintFormModalProps {
  log: MonitoringLog;
  capa?: CapaTicket | null;
  area?: LabAreaConfig | null;
  isDraft?: boolean;
  uvEvaluatedItems?: UvPointEvaluation[];
  uvLimitsText?: string;
  onClose: () => void;
}

export function RecordPrintFormModal({
  log,
  capa = null,
  area = null,
  isDraft = false,
  uvEvaluatedItems,
  uvLimitsText,
  onClose,
}: RecordPrintFormModalProps) {
  const model = useMemo(
    () =>
      buildRecordPrintModel(log, {
        capa,
        area,
        isDraft,
        uvEvaluatedItems,
        uvLimitsText,
      }),
    [log, capa, area, isDraft, uvEvaluatedItems, uvLimitsText]
  );

  const [recordedByText, setRecordedByText] = useState(model.recordedBy);
  const [approverText, setApproverText] = useState(model.approver);
  const [qaReviewerText, setQaReviewerText] = useState('');
  const [extraNoteText, setExtraNoteText] = useState(model.notes);
  const [showCapaSection, setShowCapaSection] = useState(Boolean(model.capaSummary));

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

  const handlePrint = () => {
    window.print();
  };

  const renderUvSubTable = (title: string, colHeader: string, rows: RecordPrintUvRow[]) => {
    if (rows.length === 0) return null;
    return (
      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-slate-900 flex items-center justify-between gap-2">
          <span>{title}</span>
          <span className="font-mono text-[11px] font-normal text-slate-600">
            Ngưỡng: {model.uvLimitsText}
          </span>
        </div>
        <table className="w-full border-collapse border border-slate-300 text-[11px]">
          <thead>
            <tr className="bg-slate-100 text-slate-800 font-semibold">
              <th className="border border-slate-300 py-1.5 px-2 text-left min-w-[140px]">
                {colHeader}
              </th>
              <th className="border border-slate-300 py-1.5 px-1.5 text-center whitespace-nowrap">
                Giờ đèn (h)
              </th>
              <th className="border border-slate-300 py-1.5 px-1.5 text-center whitespace-nowrap">
                Đ/C A1
              </th>
              <th className="border border-slate-300 py-1.5 px-1.5 text-center whitespace-nowrap">
                Đ/C A2
              </th>
              <th className="border border-slate-300 py-1.5 px-1.5 text-center whitespace-nowrap">
                TB (A)
              </th>
              <th className="border border-slate-300 py-1.5 px-1.5 text-center whitespace-nowrap">
                UV B1
              </th>
              <th className="border border-slate-300 py-1.5 px-1.5 text-center whitespace-nowrap">
                UV B2
              </th>
              <th className="border border-slate-300 py-1.5 px-1.5 text-center whitespace-nowrap">
                TB (B)
              </th>
              <th className="border border-slate-300 py-1.5 px-1.5 text-center whitespace-nowrap">
                Hiệu suất
              </th>
              <th className="border border-slate-300 py-1.5 px-2 text-center whitespace-nowrap">
                Đánh giá
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${title}-${row.code}`}>
                <td className="border border-slate-300 py-1.5 px-2 align-top">
                  <div className="font-mono font-semibold text-slate-900">{row.code}</div>
                  {row.description && (
                    <div className="text-[10px] text-slate-600 whitespace-pre-line leading-snug mt-0.5">
                      {row.description}
                    </div>
                  )}
                </td>
                <td className="border border-slate-300 py-1.5 px-1.5 text-center font-mono tabular-nums align-middle">
                  {row.hours}
                </td>
                <td className="border border-slate-300 py-1.5 px-1.5 text-center font-mono tabular-nums align-middle">
                  {row.a1}
                </td>
                <td className="border border-slate-300 py-1.5 px-1.5 text-center font-mono tabular-nums align-middle">
                  {row.a2}
                </td>
                <td className="border border-slate-300 py-1.5 px-1.5 text-center font-mono tabular-nums align-middle">
                  {row.meanA}
                </td>
                <td className="border border-slate-300 py-1.5 px-1.5 text-center font-mono tabular-nums align-middle">
                  {row.b1}
                </td>
                <td className="border border-slate-300 py-1.5 px-1.5 text-center font-mono tabular-nums align-middle">
                  {row.b2}
                </td>
                <td className="border border-slate-300 py-1.5 px-1.5 text-center font-mono tabular-nums align-middle">
                  {row.meanB}
                </td>
                <td className="border border-slate-300 py-1.5 px-1.5 text-center font-mono font-semibold tabular-nums align-middle">
                  {row.reductionPct}
                </td>
                <td
                  className={`border border-slate-300 py-1.5 px-2 text-center font-semibold whitespace-nowrap align-middle ${
                    row.status === 'pass'
                      ? 'text-emerald-700'
                      : row.status === 'fail'
                      ? 'text-rose-700'
                      : 'text-slate-400 font-normal'
                  }`}
                >
                  {row.status === 'pass'
                    ? 'ĐẠT'
                    : row.status === 'fail'
                    ? 'KHÔNG ĐẠT'
                    : 'Chưa nhập'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const hasUvSplitTables =
    model.uvControlRows.length > 0 || model.uvBscRows.length > 0;

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-print-modal-title"
      data-testid="record-print-modal"
      className="print-modal-root fixed inset-0 z-50 bg-slate-900/55 overflow-y-auto p-3 sm:p-6 flex justify-center items-start"
    >
      <div className="print-modal-dialog w-full max-w-4xl bg-white rounded-lg border border-slate-200 shadow-2xl overflow-hidden my-auto">
        {/* Toolbar (hidden when printing) */}
        <div className="no-print px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="record-print-modal-title"
              className="text-sm sm:text-base font-semibold text-slate-900"
            >
              In phiếu kết quả — {model.formCode}
              {model.isDraft ? ' (Bản xem trước)' : ` (${model.recordId})`}
            </h2>
            <p className="text-xs text-slate-500">
              Biểu mẫu chuẩn A4 theo ISO/IEC 17025 · Kiểm tra thông tin và bấm In phiếu / Lưu PDF
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="record-print-trigger-btn"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              In phiếu / Lưu PDF
            </button>
            <button
              type="button"
              data-testid="record-print-close-btn"
              onClick={onClose}
              aria-label="Đóng cửa sổ in phiếu"
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              Đóng
            </button>
          </div>
        </div>

        {/* Editable print-sheet fields (hidden when printing) */}
        <div className="no-print px-5 py-3 border-b border-slate-200 bg-white grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label htmlFor="rp-recorded-by" className="block text-[11px] font-medium text-slate-600 mb-1">
              Người thực hiện
            </label>
            <input
              id="rp-recorded-by"
              type="text"
              value={recordedByText}
              onChange={(e) => setRecordedByText(e.target.value)}
              placeholder="Tên người thực hiện..."
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
            />
          </div>
          <div>
            <label htmlFor="rp-approver" className="block text-[11px] font-medium text-slate-600 mb-1">
              Người kiểm tra / Phê duyệt
            </label>
            <input
              id="rp-approver"
              type="text"
              value={approverText}
              onChange={(e) => setApproverText(e.target.value)}
              placeholder="Trưởng Labo..."
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
            />
          </div>
          <div>
            <label htmlFor="rp-qa" className="block text-[11px] font-medium text-slate-600 mb-1">
              Quản lý Chất lượng (QA)
            </label>
            <input
              id="rp-qa"
              type="text"
              value={qaReviewerText}
              onChange={(e) => setQaReviewerText(e.target.value)}
              placeholder="Họ tên QA (nếu có)..."
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
            />
          </div>
          <div>
            <label htmlFor="rp-note" className="block text-[11px] font-medium text-slate-600 mb-1">
              Ghi chú in trên phiếu
            </label>
            <input
              id="rp-note"
              type="text"
              value={extraNoteText}
              onChange={(e) => setExtraNoteText(e.target.value)}
              placeholder="Ghi chú bổ sung..."
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
            />
          </div>
          {model.capaSummary && (
            <label className="sm:col-span-2 lg:col-span-4 inline-flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showCapaSection}
                onChange={(e) => setShowCapaSection(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700"
              />
              <span>In kèm thông tin sự cố &amp; hành động khắc phục CAPA ({model.capaSummary.id})</span>
            </label>
          )}
        </div>

        {/* Printable A4 Sheet */}
        <article
          data-testid="record-print-sheet"
          className="print-only-full bg-white p-6 sm:p-8 space-y-5 text-slate-900"
        >
          {/* Formal ISO/IEC 17025 Header Box */}
          <div className="border border-slate-800 grid grid-cols-1 sm:grid-cols-[1fr_210px]">
            <div className="p-3.5 sm:border-r border-b sm:border-b-0 border-slate-800">
              <div className="text-[11px] font-semibold text-slate-600 tracking-wide">
                PHÒNG THỬ NGHIỆM VI SINH – HÓA HỌC · HỆ THỐNG ISO/IEC 17025 &amp; GLP
              </div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 mt-1 leading-snug">
                {model.documentTitle}
              </h3>
              <div className="mt-1 text-[11px] text-slate-600">
                Hạng mục: <strong className="text-slate-900">{model.categoryLabel}</strong>
                {model.isDraft && (
                  <span className="ml-2 text-amber-800 font-semibold">(Bản nháp trước khi lưu)</span>
                )}
              </div>
            </div>
            <div className="p-3 text-[11px] font-mono text-slate-800 flex flex-col justify-center space-y-1">
              <div>
                <span className="text-slate-500">Biểu mẫu:</span>{' '}
                <strong>{model.formCode}</strong>
              </div>
              <div>
                <span className="text-slate-500">Lần BH:</span> {model.formRevision}
              </div>
              <div>
                <span className="text-slate-500">Mã phiếu:</span>{' '}
                <strong>{model.isDraft ? 'BẢN NHÁP' : model.recordId}</strong>
              </div>
              <div>
                <span className="text-slate-500">Ngày in:</span> {model.printedDateDisplay}
              </div>
            </div>
          </div>

          {/* Reference SOP bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 border-b border-slate-300 pb-2">
            <span>
              Tài liệu viện dẫn: <strong className="text-slate-900">{model.sopReference}</strong>
            </span>
            <span>
              Ngày ghi nhận:{' '}
              <strong className="font-mono text-slate-900">{model.recordedAtDisplay}</strong>
            </span>
          </div>

          {/* Section 1: General Info Grid */}
          <section className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-900">
              1. Thông tin chung
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 border-t border-l border-slate-300 text-xs">
              {model.metaFields.map((field) => (
                <div
                  key={field.label}
                  className="px-3 py-1.5 border-r border-b border-slate-300 flex items-baseline justify-between gap-3"
                >
                  <span className="text-slate-500 shrink-0">{field.label}:</span>
                  <span
                    className={`text-right font-medium text-slate-900 break-words whitespace-pre-line ${
                      field.mono ? 'font-mono text-[11px]' : ''
                    }`}
                  >
                    {field.value}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Section 2: Measurement Results */}
          <section className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-900">
              2. Kết quả thực đo &amp; đối chiếu ngưỡng cho phép
            </h4>

            {hasUvSplitTables ? (
              <div className="space-y-3.5">
                {renderUvSubTable('2a. Khu vực kiểm tra', 'Khu vực kiểm tra', model.uvControlRows)}
                {renderUvSubTable('2b. Tủ an toàn sinh học', 'Mã Tủ ATSH', model.uvBscRows)}
              </div>
            ) : (
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-800 font-semibold">
                    <th className="border border-slate-300 py-2 px-2 text-center w-10">STT</th>
                    <th className="border border-slate-300 py-2 px-2.5 text-left">Chỉ tiêu / Thông số</th>
                    <th className="border border-slate-300 py-2 px-2.5 text-center whitespace-nowrap">
                      Kết quả thực đo
                    </th>
                    <th className="border border-slate-300 py-2 px-2 text-center whitespace-nowrap">
                      Đơn vị
                    </th>
                    <th className="border border-slate-300 py-2 px-2.5 text-left">
                      Ngưỡng chấp nhận / Tham chiếu
                    </th>
                    <th className="border border-slate-300 py-2 px-2 text-center whitespace-nowrap">
                      Đánh giá
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {model.detailRows.map((row) => (
                    <tr key={row.stt}>
                      <td className="border border-slate-300 py-2 px-2 text-center font-mono tabular-nums text-slate-500">
                        {row.stt}
                      </td>
                      <td className="border border-slate-300 py-2 px-2.5 font-medium text-slate-900">
                        {row.label}
                      </td>
                      <td className="border border-slate-300 py-2 px-2.5 text-center font-mono font-semibold tabular-nums text-slate-900">
                        {row.value}
                      </td>
                      <td className="border border-slate-300 py-2 px-2 text-center text-slate-600 whitespace-nowrap">
                        {row.unit || '—'}
                      </td>
                      <td className="border border-slate-300 py-2 px-2.5 text-slate-700 text-[11px]">
                        {row.limitNote || '—'}
                      </td>
                      <td
                        className={`border border-slate-300 py-2 px-2 text-center font-semibold whitespace-nowrap text-[11px] ${
                          row.status === 'pass'
                            ? 'text-emerald-700'
                            : row.status === 'fail'
                            ? 'text-rose-700'
                            : 'text-slate-500 font-normal'
                        }`}
                      >
                        {row.status === 'pass'
                          ? 'ĐẠT'
                          : row.status === 'fail'
                          ? 'KHÔNG ĐẠT'
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {/* Section 3: Final Conclusion & Notes */}
          <section className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-900">
              3. Kết luận &amp; nhận xét
            </h4>
            <div
              className={`border p-3.5 text-xs space-y-1.5 ${
                model.status === 'pass'
                  ? 'border-emerald-300 bg-emerald-50/50'
                  : 'border-rose-300 bg-rose-50/50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 font-bold text-sm">
                  {model.status === 'pass' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-700" aria-hidden="true" />
                  )}
                  <span className={model.status === 'pass' ? 'text-emerald-900' : 'text-rose-900'}>
                    KẾT LUẬN: {model.status === 'pass' ? 'ĐẠT YÊU CẦU' : 'KHÔNG ĐẠT YÊU CẦU'}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-slate-700">
                  Ngưỡng: {model.thresholdText}
                </span>
              </div>
              <div className="font-mono text-[11px] text-slate-800">{model.summaryText}</div>
              {model.violationDetails && (
                <div className="text-[11px] text-rose-800 font-medium">
                  Nội dung vượt ngưỡng: {model.violationDetails}
                </div>
              )}
              {extraNoteText.trim() && (
                <div className="pt-1 border-t border-slate-200/80 text-slate-700 whitespace-pre-line">
                  <strong className="text-slate-900">Ghi chú:</strong> {extraNoteText.trim()}
                </div>
              )}
            </div>
          </section>

          {/* Optional Section 4: Linked CAPA */}
          {showCapaSection && model.capaSummary && (
            <section className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                4. Thông tin sự cố &amp; hành động khắc phục (CAPA)
              </h4>
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <tbody>
                  <tr>
                    <td className="border border-slate-300 bg-slate-50 py-1.5 px-2.5 font-medium text-slate-600 w-44">
                      Mã phiếu CAPA
                    </td>
                    <td className="border border-slate-300 py-1.5 px-2.5 font-mono font-semibold">
                      {model.capaSummary.id} ({model.capaSummary.statusLabel})
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 bg-slate-50 py-1.5 px-2.5 font-medium text-slate-600">
                      Nội dung vượt ngưỡng
                    </td>
                    <td className="border border-slate-300 py-1.5 px-2.5 text-rose-800">
                      {model.capaSummary.deviationSummary}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 bg-slate-50 py-1.5 px-2.5 font-medium text-slate-600">
                      Biện pháp khắc phục
                    </td>
                    <td className="border border-slate-300 py-1.5 px-2.5">
                      {model.capaSummary.action}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 bg-slate-50 py-1.5 px-2.5 font-medium text-slate-600">
                      Kết quả tái kiểm
                    </td>
                    <td className="border border-slate-300 py-1.5 px-2.5">
                      {model.capaSummary.retestResult}
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>
          )}

          {/* Official Signature Block */}
          <div className="pt-5 border-t border-slate-300 grid grid-cols-3 gap-4 text-center text-xs">
            <div>
              <div className="font-semibold text-slate-900">Người thực hiện</div>
              <div className="text-[11px] text-slate-500 mt-0.5">(Ký và ghi rõ họ tên)</div>
              <div className="h-14" />
              <div className="font-medium text-slate-900">
                {recordedByText.trim() || '..............................'}
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">Người kiểm tra / Phê duyệt</div>
              <div className="text-[11px] text-slate-500 mt-0.5">(Trưởng Labo)</div>
              <div className="h-14" />
              <div className="font-medium text-slate-900">
                {approverText.trim() || '..............................'}
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">Quản lý Chất lượng (QA)</div>
              <div className="text-[11px] text-slate-500 mt-0.5">(Xem xét tuân thủ)</div>
              <div className="h-14" />
              <div className="font-medium text-slate-900">
                {qaReviewerText.trim() || '..............................'}
              </div>
            </div>
          </div>

          <div className="text-[10px] text-slate-400 flex items-center justify-between pt-2 border-t border-slate-200">
            <span>Biểu mẫu kiểm soát chất lượng điện tử — {model.formCode} ({model.formRevision})</span>
            <span>Trang 1 / 1</span>
          </div>
        </article>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(content, document.body);
}
