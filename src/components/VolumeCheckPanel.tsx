import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { LabPersonnelItem } from '../domain/types';
import {
  buildVolumeCheckRecordsFromBatch,
  COMMON_DILUENT_SUGGESTIONS,
  createEmptyDraftRow,
  evaluateVolumeDeviation,
  filterVolumeCheckRecords,
  formatDateShortVi,
  formatDeviationPctVi,
  formatMeasurementVi,
  generateVolumeChecksCsv,
  VOLUME_CHECK_FULL_REF,
  VOLUME_CHECK_LAB_OPTIONS,
  VolumeCheckDraftRow,
  VolumeCheckRecord,
  VolumeCheckStatus,
  VolumeCheckUnit,
} from '../domain/volumeCheck';
import { VolumeCheckPrintModal } from './VolumeCheckPrintModal';

interface VolumeCheckPanelProps {
  records: VolumeCheckRecord[];
  personnel?: LabPersonnelItem[];
  defaultAnalystName?: string;
  canRecord?: boolean;
  canDelete?: boolean;
  onSaveRecords: (newRecords: VolumeCheckRecord[]) => void;
  onDeleteRecord: (recordId: string) => void;
}

function getTodayDateIso(): string {
  const d = new Date();
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 10);
}

export function VolumeCheckPanel({
  records,
  personnel = [],
  defaultAnalystName = '',
  canRecord = true,
  canDelete = true,
  onSaveRecords,
  onDeleteRecord,
}: VolumeCheckPanelProps) {
  const [lab, setLab] = useState<string>(VOLUME_CHECK_LAB_OPTIONS[0]);
  const [mediumName, setMediumName] = useState<string>('');
  const [date, setDate] = useState<string>(() => getTodayDateIso());
  const [totalTubesRaw, setTotalTubesRaw] = useState<string>('');
  const [testedCountRaw, setTestedCountRaw] = useState<string>('3');
  const [unit, setUnit] = useState<VolumeCheckUnit>('g');
  const [inspector, setInspector] = useState<string>(defaultAnalystName);
  const [rows, setRows] = useState<VolumeCheckDraftRow[]>(() => [
    createEmptyDraftRow(1),
    createEmptyDraftRow(2),
    createEmptyDraftRow(3),
  ]);
  const [formError, setFormError] = useState<string>('');
  const [submitBanner, setSubmitBanner] = useState<{
    type: 'pass' | 'fail';
    text: string;
  } | null>(null);

  // Archive filters
  const [labFilter, setLabFilter] = useState<string>('all');
  const [mediumFilter, setMediumFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | VolumeCheckStatus>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [printTarget, setPrintTarget] = useState<{
    records: VolumeCheckRecord[];
    lab?: string;
    mediumName?: string;
  } | null>(null);

  const uniqueMediumOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of records) {
      if (r.mediumName.trim()) set.add(r.mediumName.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [records]);

  const filteredRecords = useMemo(
    () =>
      filterVolumeCheckRecords(records, {
        labFilter,
        mediumFilter,
        statusFilter,
        searchQuery,
      }),
    [records, labFilter, mediumFilter, statusFilter, searchQuery]
  );

  const stats = useMemo(() => {
    const passCount = filteredRecords.filter((r) => r.status === 'pass').length;
    const failCount = filteredRecords.length - passCount;
    return { total: filteredRecords.length, passCount, failCount };
  }, [filteredRecords]);

  const draftEvaluations = useMemo(
    () => rows.map((row) => evaluateVolumeDeviation(row.beforeInput, row.afterInput)),
    [rows]
  );

  const handleTestedCountChange = (rawVal: string) => {
    setTestedCountRaw(rawVal);
    const parsed = Number(rawVal.trim());
    if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 20) return;
    setRows((prev) => {
      if (parsed === prev.length) return prev;
      if (parsed > prev.length) {
        const extra = Array.from({ length: parsed - prev.length }, (_, i) =>
          createEmptyDraftRow(prev.length + i + 1)
        );
        return [...prev, ...extra];
      }
      return prev.slice(0, parsed);
    });
  };

  const handleUpdateRow = (
    rowKey: string,
    patch: Partial<Pick<VolumeCheckDraftRow, 'tubeIndex' | 'beforeInput' | 'afterInput' | 'notes'>>
  ) => {
    setRows((prev) => prev.map((r) => (r.rowKey === rowKey ? { ...r, ...patch } : r)));
    if (formError) setFormError('');
  };

  const handleAddRow = () => {
    setRows((prev) => {
      const next = [...prev, createEmptyDraftRow(prev.length + 1)];
      setTestedCountRaw(String(next.length));
      return next;
    });
  };

  const handleRemoveRow = (rowKey: string) => {
    setRows((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((r) => r.rowKey !== rowKey);
      setTestedCountRaw(String(next.length));
      return next;
    });
  };

  const handleResetDraft = () => {
    setTotalTubesRaw('');
    setTestedCountRaw('3');
    setRows([createEmptyDraftRow(1), createEmptyDraftRow(2), createEmptyDraftRow(3)]);
    setFormError('');
    setSubmitBanner(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRecord) return;
    setFormError('');
    setSubmitBanner(null);

    const result = buildVolumeCheckRecordsFromBatch({
      lab,
      mediumName,
      date,
      totalTubesRaw,
      testedCountRaw,
      unit,
      inspector,
      rows,
    });

    if (!result.ok) {
      setFormError(result.error);
      return;
    }

    onSaveRecords(result.records);
    const failCount = result.records.filter((r) => r.status === 'fail').length;
    const passCount = result.records.length - failCount;

    if (failCount > 0) {
      setSubmitBanner({
        type: 'fail',
        text: `Đã lưu ${result.records.length} dòng kiểm tra (${passCount} Đạt · ${failCount} Không đạt vượt ± 2%). Vui lòng kiểm tra lại mẻ hấp / hiệu chuẩn pipet chia dung dịch.`,
      });
    } else {
      setSubmitBanner({
        type: 'pass',
        text: `Đã lưu thành công ${result.records.length} dòng kiểm tra thể tích — tất cả đều ĐẠT trong phạm vi ± 2%.`,
      });
    }

    // Prepare fresh rows while keeping medium name, date, and inspector handy
    const keepCount = Math.max(1, Math.min(20, rows.length));
    setRows(Array.from({ length: keepCount }, (_, i) => createEmptyDraftRow(i + 1)));
  };

  const handleExportCsv = () => {
    if (filteredRecords.length === 0) return;
    const csv = generateVolumeChecksCsv(filteredRecords);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `BHVS-012-1-kiem-tra-the-tich-${getTodayDateIso()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrintDraft = () => {
    const filled = buildVolumeCheckRecordsFromBatch({
      lab,
      mediumName: mediumName || 'Chưa đặt tên',
      date,
      totalTubesRaw: totalTubesRaw || String(rows.length),
      testedCountRaw: testedCountRaw || String(rows.length),
      unit,
      inspector: inspector || '—',
      rows,
    });
    if (filled.ok) {
      setPrintTarget({
        records: filled.records,
        lab,
        mediumName: mediumName || undefined,
      });
    } else {
      setPrintTarget({
        records: filteredRecords,
        lab: labFilter !== 'all' ? labFilter : lab,
        mediumName: mediumFilter !== 'all' ? mediumFilter : mediumName || undefined,
      });
    }
  };

  const draftPassCount = draftEvaluations.filter((e) => e.status === 'pass').length;
  const draftFailCount = draftEvaluations.filter((e) => e.status === 'fail').length;

  return (
    <div className="space-y-6" data-testid="volume-check-panel">
      {/* Main Form Card */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <form onSubmit={handleSubmit} noValidate className="p-5 sm:p-6 space-y-5">
          {/* Header */}
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-4 border-b border-slate-200">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">
                Phiếu ghi nhận kiểm soát - Thể tích sau khi hấp vô trùng
              </h2>
              <p className="text-xs text-slate-500">
                Biểu mẫu: <span className="font-mono font-medium text-slate-700">{VOLUME_CHECK_FULL_REF}</span>
                {' · '}
                Tiêu chí chấp nhận: <strong className="text-slate-800">độ sai lệch chấp nhận: ± 2%</strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="volume-open-print-btn"
                onClick={handlePrintDraft}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                In phiếu A4 ({VOLUME_CHECK_FULL_REF.split(' – ')[0]})
              </button>
            </div>
          </div>

          {/* Batch Metadata */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-2">
              <label
                htmlFor="vc-lab"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Labo
              </label>
              <select
                id="vc-lab"
                data-testid="vc-lab"
                disabled={!canRecord}
                value={lab}
                onChange={(e) => setLab(e.target.value)}
                className="w-full px-3 py-2 text-sm font-medium bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              >
                {VOLUME_CHECK_LAB_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-5">
              <label
                htmlFor="vc-medium-name"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Tên môi trường/dung dịch pha loãng
              </label>
              <input
                id="vc-medium-name"
                data-testid="vc-medium-name"
                type="text"
                disabled={!canRecord}
                list="vc-diluent-suggestions"
                value={mediumName}
                onChange={(e) => {
                  setMediumName(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="VD: Peptone Water 0,1% (BPW)"
                className="w-full px-3 py-2 text-sm bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
              <datalist id="vc-diluent-suggestions">
                {COMMON_DILUENT_SUGGESTIONS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="vc-date"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Ngày
              </label>
              <input
                id="vc-date"
                data-testid="vc-date"
                type="date"
                disabled={!canRecord}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-2.5 py-2 text-sm font-mono tabular-nums bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="vc-inspector"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Người kiểm tra
              </label>
              <input
                id="vc-inspector"
                data-testid="vc-inspector"
                type="text"
                disabled={!canRecord}
                list="vc-personnel-list"
                value={inspector}
                onChange={(e) => setInspector(e.target.value)}
                placeholder="Nhập họ tên KTV"
                className="w-full px-3 py-2 text-sm bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
              <datalist id="vc-personnel-list">
                {personnel
                  .filter((p) => p.active)
                  .map((p) => (
                    <option key={p.id} value={p.fullName} />
                  ))}
              </datalist>
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="vc-total-tubes"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Tổng số ống nghiệm của đợt hấp
              </label>
              <input
                id="vc-total-tubes"
                data-testid="vc-total-tubes"
                type="number"
                min={1}
                step={1}
                disabled={!canRecord}
                value={totalTubesRaw}
                onChange={(e) => {
                  setTotalTubesRaw(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="VD: 100"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="vc-tested-count"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Số lượng ống nghiệm kiểm tra
              </label>
              <input
                id="vc-tested-count"
                data-testid="vc-tested-count"
                type="number"
                min={1}
                max={20}
                step={1}
                disabled={!canRecord}
                value={testedCountRaw}
                onChange={(e) => handleTestedCountChange(e.target.value)}
                placeholder="VD: 3"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white disabled:bg-slate-50 disabled:text-slate-500 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
            </div>

            <div className="md:col-span-2">
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Đơn vị đo
              </span>
              <div
                className="inline-flex w-full p-0.5 bg-slate-100 border border-slate-200 rounded-md h-[38px]"
                role="group"
                aria-label="Chọn đơn vị đo g hoặc ml"
              >
                {(
                  [
                    ['g', 'Khối lượng (g)'],
                    ['ml', 'Thể tích (ml)'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    disabled={!canRecord}
                    data-testid={`vc-unit-${val}`}
                    onClick={() => setUnit(val)}
                    title={label}
                    className={`flex-1 text-xs font-medium rounded transition-colors ${
                      unit === val
                        ? 'bg-white text-teal-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-4 flex items-end justify-start md:justify-end gap-2">
              <button
                type="button"
                disabled={!canRecord || rows.length >= 20}
                data-testid="vc-add-row-btn"
                onClick={handleAddRow}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:border-teal-700 hover:text-teal-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Thêm dòng ống
              </button>
              <button
                type="button"
                disabled={!canRecord}
                onClick={handleResetDraft}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Làm mới bảng
              </button>
            </div>
          </div>

          {/* Interactive Entry Table matching BHVS 012/1 columns */}
          <div className="overflow-x-auto border border-slate-300 rounded-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-800 font-semibold text-center">
                  <th rowSpan={2} className="py-2 px-2 border-b border-r border-slate-300 w-28">
                    STT ống
                    <br />
                    kiểm tra
                  </th>
                  <th rowSpan={2} className="py-2 px-2 border-b border-r border-slate-300 min-w-[145px]">
                    {unit === 'g' ? 'Khối lượng' : 'Thể tích'} trước khi hấp ({unit})
                  </th>
                  <th rowSpan={2} className="py-2 px-2 border-b border-r border-slate-300 min-w-[145px]">
                    {unit === 'g' ? 'Khối lượng' : 'Thể tích'} sau khi hấp ({unit})
                  </th>
                  <th rowSpan={2} className="py-2 px-2 border-b border-r border-slate-300 w-28">
                    Độ sai lệch (%)
                  </th>
                  <th colSpan={2} className="py-1.5 px-2 border-b border-r border-slate-300 w-36">
                    Đánh giá
                  </th>
                  <th rowSpan={2} className="py-2 px-2 border-b border-r border-slate-300 min-w-[150px]">
                    Ghi chú
                  </th>
                  <th rowSpan={2} className="py-2 px-2 border-b border-slate-300 w-10">
                    <span className="sr-only">Xóa dòng</span>
                  </th>
                </tr>
                <tr className="bg-slate-50 text-slate-800 font-semibold text-center">
                  <th className="py-1 px-2 border-b border-r border-slate-300 w-18 text-emerald-800">
                    Đạt
                  </th>
                  <th className="py-1 px-2 border-b border-r border-slate-300 w-20 text-rose-800">
                    Không đạt
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => {
                  const ev = draftEvaluations[idx];
                  const isPass = ev.status === 'pass';
                  const isFail = ev.status === 'fail';
                  return (
                    <tr
                      key={row.rowKey}
                      data-testid={`vc-draft-row-${idx}`}
                      className={
                        isFail
                          ? 'bg-rose-50/50'
                          : isPass
                            ? 'bg-emerald-50/25'
                            : 'bg-white'
                      }
                    >
                      <td className="p-1.5 border-b border-r border-slate-200">
                        <input
                          type="text"
                          disabled={!canRecord}
                          aria-label={`STT ống kiểm tra dòng ${idx + 1}`}
                          value={row.tubeIndex}
                          onChange={(e) => handleUpdateRow(row.rowKey, { tubeIndex: e.target.value })}
                          className="w-full px-2 py-1.5 text-center font-mono tabular-nums text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700"
                        />
                      </td>
                      <td className="p-1.5 border-b border-r border-slate-200">
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={!canRecord}
                          data-testid={`vc-before-${idx}`}
                          aria-label={`Trước khi hấp ống ${row.tubeIndex || idx + 1}`}
                          value={row.beforeInput}
                          onChange={(e) => handleUpdateRow(row.rowKey, { beforeInput: e.target.value })}
                          placeholder={`VD: 9,00`}
                          className="w-full px-2 py-1.5 text-right font-mono tabular-nums text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700"
                        />
                      </td>
                      <td className="p-1.5 border-b border-r border-slate-200">
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={!canRecord}
                          data-testid={`vc-after-${idx}`}
                          aria-label={`Sau khi hấp ống ${row.tubeIndex || idx + 1}`}
                          value={row.afterInput}
                          onChange={(e) => handleUpdateRow(row.rowKey, { afterInput: e.target.value })}
                          placeholder={`VD: 8,90`}
                          className="w-full px-2 py-1.5 text-right font-mono tabular-nums text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700"
                        />
                      </td>
                      <td
                        data-testid={`vc-deviation-${idx}`}
                        className={`px-2 py-1.5 border-b border-r border-slate-200 text-center font-mono tabular-nums font-semibold whitespace-nowrap ${
                          isFail
                            ? 'text-rose-700'
                            : isPass
                              ? 'text-emerald-700'
                              : 'text-slate-400'
                        }`}
                      >
                        {formatDeviationPctVi(ev.deviationPct)}
                      </td>
                      <td
                        data-testid={`vc-pass-${idx}`}
                        className="px-2 py-1.5 border-b border-r border-slate-200 text-center"
                      >
                        {isPass && (
                          <CheckCircle2
                            className="w-4 h-4 text-emerald-700 mx-auto"
                            aria-label="Đạt"
                          />
                        )}
                      </td>
                      <td
                        data-testid={`vc-fail-${idx}`}
                        className="px-2 py-1.5 border-b border-r border-slate-200 text-center"
                      >
                        {isFail && (
                          <XCircle
                            className="w-4 h-4 text-rose-700 mx-auto"
                            aria-label="Không đạt"
                          />
                        )}
                      </td>
                      <td className="p-1.5 border-b border-r border-slate-200">
                        <input
                          type="text"
                          disabled={!canRecord}
                          aria-label={`Ghi chú ống ${row.tubeIndex || idx + 1}`}
                          value={row.notes}
                          onChange={(e) => handleUpdateRow(row.rowKey, { notes: e.target.value })}
                          placeholder="Ghi chú (nếu có)"
                          className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700"
                        />
                      </td>
                      <td className="p-1 border-b border-slate-200 text-center">
                        <button
                          type="button"
                          disabled={!canRecord || rows.length <= 1}
                          onClick={() => handleRemoveRow(row.rowKey)}
                          aria-label={`Xóa dòng ống ${row.tubeIndex || idx + 1}`}
                          className="p-1 text-slate-400 hover:text-rose-700 disabled:opacity-30 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Exact Formula & Acceptance Criteria Box matching BHVS 012/1 */}
          <div className="p-4 rounded-md border border-slate-200 bg-slate-50/70 flex flex-col md:flex-row md:items-center md:justify-between gap-4 text-xs text-slate-700">
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-900 italic">Ghi chú &amp; Công thức tính:</div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] bg-white border border-slate-300 rounded px-3 py-2 text-slate-900">
                <span>Độ sai lệch (%) = 100% −</span>
                <span className="inline-flex flex-col items-center leading-tight">
                  <span className="border-b border-slate-800 px-1.5 pb-0.5">
                    Lượng cân sau khi hấp
                  </span>
                  <span className="pt-0.5">Lượng cân ban đầu</span>
                </span>
                <span>× 100%</span>
              </div>
              <div>
                <strong className="text-slate-900">Tiêu chí chấp nhận:</strong> độ sai lệch chấp nhận:{' '}
                <span className="font-mono font-semibold text-teal-800">± 2%</span>
              </div>
            </div>

            {(draftPassCount > 0 || draftFailCount > 0) && (
              <div className="flex items-center gap-4 shrink-0 text-xs font-mono tabular-nums">
                <span className="text-emerald-700 font-semibold">Đạt: {draftPassCount}</span>
                <span
                  className={
                    draftFailCount > 0 ? 'text-rose-700 font-semibold' : 'text-slate-400'
                  }
                >
                  Không đạt: {draftFailCount}
                </span>
              </div>
            )}
          </div>

          {formError && (
            <div role="alert" className="text-sm text-rose-700 font-medium">
              {formError}
            </div>
          )}

          {submitBanner && (
            <div
              role="status"
              data-testid="vc-submit-banner"
              className={`p-3.5 rounded-md border text-sm ${
                submitBanner.type === 'pass'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {submitBanner.text}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="submit"
              data-testid="vc-save-btn"
              disabled={!canRecord}
              className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
            >
              {canRecord
                ? 'Lưu phiếu kiểm tra thể tích'
                : 'Chế độ chỉ xem (Không có quyền lưu)'}
            </button>
          </div>
        </form>
      </div>

      {/* Saved Logbook Card */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Sổ lưu trữ kiểm tra thể tích ({stats.total} bản ghi)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              Đạt: <strong className="text-emerald-700">{stats.passCount}</strong>
              <span className="mx-1.5" aria-hidden="true">·</span>
              Không đạt: <strong className={stats.failCount > 0 ? 'text-rose-700' : 'text-slate-600'}>{stats.failCount}</strong>
              <span className="mx-1.5" aria-hidden="true">·</span>
              Biểu mẫu: <span className="font-mono">{VOLUME_CHECK_FULL_REF}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm môi trường, người kiểm..."
              aria-label="Tìm kiếm phiếu kiểm tra thể tích"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-48"
            />
            <select
              value={labFilter}
              onChange={(e) => setLabFilter(e.target.value)}
              aria-label="Lọc theo Labo"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="all">Tất cả Labo</option>
              {VOLUME_CHECK_LAB_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <select
              value={mediumFilter}
              onChange={(e) => setMediumFilter(e.target.value)}
              aria-label="Lọc theo môi trường dung dịch pha loãng"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md max-w-[200px]"
            >
              <option value="all">Tất cả dung dịch</option>
              {uniqueMediumOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | VolumeCheckStatus)}
              aria-label="Lọc theo kết quả đạt hay không đạt"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="all">Tất cả kết quả</option>
              <option value="pass">Đạt</option>
              <option value="fail">Không đạt</option>
            </select>
            <button
              type="button"
              disabled={filteredRecords.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:border-teal-700 hover:text-teal-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Xuất Excel
            </button>
            <button
              type="button"
              onClick={() =>
                setPrintTarget({
                  records: filteredRecords,
                  lab: labFilter !== 'all' ? labFilter : undefined,
                  mediumName: mediumFilter !== 'all' ? mediumFilter : undefined,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              In sổ A4
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-2.5 px-3 whitespace-nowrap">Ngày</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Labo</th>
                <th className="py-2.5 px-3 min-w-[160px]">Môi trường / Dung dịch</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">Tổng / KT</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">STT ống</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Trước hấp</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Sau hấp</th>
                <th className="py-2.5 px-3 text-center whitespace-nowrap">Độ sai lệch</th>
                <th className="py-2.5 px-3 text-center whitespace-nowrap">Đánh giá</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Người kiểm tra</th>
                <th className="py-2.5 px-3 min-w-[120px]">Ghi chú</th>
                {canDelete && <th className="py-2.5 px-2 w-10" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td
                    colSpan={canDelete ? 12 : 11}
                    className="py-8 px-4 text-center text-slate-500"
                  >
                    Chưa có phiếu kiểm tra thể tích nào được lưu. Nhập số liệu ở biểu mẫu phía trên và bấm{' '}
                    <strong>Lưu phiếu kiểm tra thể tích</strong>.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {formatDateShortVi(rec.date)}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-medium whitespace-nowrap text-slate-700">
                      {rec.lab || '—'}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900">
                      {rec.mediumName}
                    </td>
                    <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {rec.totalTubes} / {rec.testedCount}
                    </td>
                    <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-700">
                      {rec.tubeIndex}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-800">
                      {formatMeasurementVi(rec.beforeValue)} {rec.unit}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-800">
                      {formatMeasurementVi(rec.afterValue)} {rec.unit}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-center font-mono tabular-nums font-semibold whitespace-nowrap ${
                        rec.status === 'pass' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {formatDeviationPctVi(rec.deviationPct)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-center font-semibold whitespace-nowrap ${
                        rec.status === 'pass' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {rec.status === 'pass' ? 'Đạt' : 'Không đạt'}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">
                      {rec.inspector}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{rec.notes || '—'}</td>
                    {canDelete && (
                      <td className="py-2.5 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => onDeleteRecord(rec.id)}
                          aria-label={`Xóa bản ghi ${rec.id}`}
                          className="p-1 text-slate-400 hover:text-rose-700 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {printTarget && (
        <VolumeCheckPrintModal
          records={printTarget.records}
          lab={printTarget.lab}
          mediumName={printTarget.mediumName}
          onClose={() => setPrintTarget(null)}
        />
      )}
    </div>
  );
}
