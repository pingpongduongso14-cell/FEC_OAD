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
  buildMembraneFilterRecord,
  createEmptyMembraneRow,
  evaluateOverallMembraneStatus,
  evaluateRowProductivity,
  evaluateTextCriterion,
  filterMembraneFilterRecords,
  formatDateShortVi,
  formatPrVi,
  formatStatusLabelVi,
  generateMembraneFilterCsv,
  MEMBRANE_FILTER_FULL_REF,
  MembraneFilterRecord,
  MembraneFilterRowDraft,
  MembraneFilterStatus,
  SterilityOption,
} from '../domain/membraneFilterCheck';
import { MembraneFilterPrintModal } from './MembraneFilterPrintModal';

interface MembraneFilterCheckPanelProps {
  records: MembraneFilterRecord[];
  personnel?: LabPersonnelItem[];
  defaultAnalystName?: string;
  canRecord?: boolean;
  canDelete?: boolean;
  onSaveRecord: (record: MembraneFilterRecord) => void;
  onDeleteRecord: (recordId: string) => void;
}

function getTodayDateIso(): string {
  const d = new Date();
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 10);
}

const CRITERION_QUICK_OPTIONS = ['Đạt', 'Không đạt', 'Không mọc', 'Mọc điển hình'];

export function MembraneFilterCheckPanel({
  records,
  personnel = [],
  defaultAnalystName = '',
  canRecord = true,
  canDelete = true,
  onSaveRecord,
  onDeleteRecord,
}: MembraneFilterCheckPanelProps) {
  const todayIso = useMemo(() => getTodayDateIso(), []);

  // Header fields matching BHVS 019/1 - LBH:02
  const [filterLot, setFilterLot] = useState<string>('');
  const [manufacturer, setManufacturer] = useState<string>('');
  const [sterile, setSterile] = useState<SterilityOption>('yes');
  const [targetStrain, setTargetStrain] = useState<string>('');
  const [targetLot, setTargetLot] = useState<string>('');
  const [selectivityStrain, setSelectivityStrain] = useState<string>('');
  const [selectivityLot, setSelectivityLot] = useState<string>('');
  const [specificityStrain, setSpecificityStrain] = useState<string>('');
  const [specificityLot, setSpecificityLot] = useState<string>('');
  const [criteriaText, setCriteriaText] = useState<string>('');
  const [mediumName, setMediumName] = useState<string>('');

  // Rows (3 default rows matching paper form)
  const [rows, setRows] = useState<MembraneFilterRowDraft[]>(() => [
    createEmptyMembraneRow(todayIso),
    createEmptyMembraneRow(todayIso),
    createEmptyMembraneRow(todayIso),
  ]);

  // Footer table metadata
  const [mediaProductivity, setMediaProductivity] = useState<string>('');
  const [mediaSelectivity, setMediaSelectivity] = useState<string>('');
  const [mediaSpecificity, setMediaSpecificity] = useState<string>('');
  const [mediaNotes, setMediaNotes] = useState<string>('');
  const [prepDateProductivity, setPrepDateProductivity] = useState<string>('');
  const [prepDateSelectivity, setPrepDateSelectivity] = useState<string>('');
  const [prepDateSpecificity, setPrepDateSpecificity] = useState<string>('');
  const [prepDateNotes, setPrepDateNotes] = useState<string>('');
  const [analyst, setAnalyst] = useState<string>(defaultAnalystName);

  const [formError, setFormError] = useState<string>('');
  const [submitBanner, setSubmitBanner] = useState<{
    type: 'pass' | 'fail';
    text: string;
  } | null>(null);

  // Archive filters & print target
  const [statusFilter, setStatusFilter] = useState<'all' | MembraneFilterStatus>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [printTarget, setPrintTarget] = useState<{
    open: boolean;
    record: MembraneFilterRecord | null;
  }>({ open: false, record: null });

  const rowEvaluations = useMemo(
    () =>
      rows.map((r) => ({
        ...evaluateRowProductivity(r.noInput, r.nsInput),
        selectivityStatus: evaluateTextCriterion(r.selectivity),
        specificityStatus: evaluateTextCriterion(r.specificity),
      })),
    [rows]
  );

  const hasAnyFilledRow = useMemo(
    () =>
      rows.some(
        (r) =>
          r.noInput.trim() ||
          r.nsInput.trim() ||
          r.selectivity.trim() ||
          r.specificity.trim() ||
          r.notes.trim()
      ),
    [rows]
  );

  const liveOverallStatus: MembraneFilterStatus | null = useMemo(() => {
    if (!hasAnyFilledRow && sterile === 'yes') return null;
    return evaluateOverallMembraneStatus(sterile, rowEvaluations);
  }, [hasAnyFilledRow, sterile, rowEvaluations]);

  const filteredRecords = useMemo(
    () => filterMembraneFilterRecords(records, { statusFilter, searchQuery }),
    [records, statusFilter, searchQuery]
  );

  const stats = useMemo(() => {
    const passCount = filteredRecords.filter((r) => r.overallStatus === 'pass').length;
    return {
      total: filteredRecords.length,
      passCount,
      failCount: filteredRecords.length - passCount,
    };
  }, [filteredRecords]);

  const handleUpdateRow = (
    rowKey: string,
    patch: Partial<Omit<MembraneFilterRowDraft, 'rowKey'>>
  ) => {
    setRows((prev) => prev.map((r) => (r.rowKey === rowKey ? { ...r, ...patch } : r)));
    if (formError) setFormError('');
  };

  const handleAddRow = () => {
    setRows((prev) => [...prev, createEmptyMembraneRow(todayIso)]);
  };

  const handleRemoveRow = (rowKey: string) => {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.rowKey !== rowKey)));
  };

  const handleReset = () => {
    setFilterLot('');
    setManufacturer('');
    setSterile('yes');
    setTargetStrain('');
    setTargetLot('');
    setSelectivityStrain('');
    setSelectivityLot('');
    setSpecificityStrain('');
    setSpecificityLot('');
    setCriteriaText('');
    setMediumName('');
    setRows([
      createEmptyMembraneRow(todayIso),
      createEmptyMembraneRow(todayIso),
      createEmptyMembraneRow(todayIso),
    ]);
    setMediaProductivity('');
    setMediaSelectivity('');
    setMediaSpecificity('');
    setMediaNotes('');
    setPrepDateProductivity('');
    setPrepDateSelectivity('');
    setPrepDateSpecificity('');
    setPrepDateNotes('');
    setFormError('');
    setSubmitBanner(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRecord) return;
    setFormError('');
    setSubmitBanner(null);

    const res = buildMembraneFilterRecord({
      filterLot,
      manufacturer,
      sterile,
      targetStrain,
      targetLot,
      selectivityStrain,
      selectivityLot,
      specificityStrain,
      specificityLot,
      criteriaText,
      mediumName,
      rows,
      mediaProductivity,
      mediaSelectivity,
      mediaSpecificity,
      mediaNotes,
      prepDateProductivity,
      prepDateSelectivity,
      prepDateSpecificity,
      prepDateNotes,
      analyst,
    });

    if (!res.ok) {
      setFormError(res.error);
      return;
    }

    onSaveRecord(res.record);
    if (res.record.overallStatus === 'fail') {
      setSubmitBanner({
        type: 'fail',
        text: `Đã lưu phiếu kiểm tra lô ${res.record.filterLot} — KẾT LUẬN: KHÔNG ĐẠT (K). Vui lòng kiểm tra độ vô trùng, Pᵣ (0.7 < Pᵣ < 1.4), độ chọn lọc hoặc độ đặc hiệu.`,
      });
    } else {
      setSubmitBanner({
        type: 'pass',
        text: `Đã lưu thành công phiếu kiểm tra hiệu năng màng lọc lô ${res.record.filterLot} — KẾT LUẬN: ĐẠT (Đ).`,
      });
    }

    setRows([
      createEmptyMembraneRow(todayIso),
      createEmptyMembraneRow(todayIso),
      createEmptyMembraneRow(todayIso),
    ]);
    setFilterLot('');
  };

  const handleOpenDraftPrint = () => {
    const draftAttempt = buildMembraneFilterRecord({
      filterLot: filterLot || '—',
      manufacturer,
      sterile,
      targetStrain,
      targetLot,
      selectivityStrain,
      selectivityLot,
      specificityStrain,
      specificityLot,
      criteriaText,
      mediumName,
      rows,
      mediaProductivity,
      mediaSelectivity,
      mediaSpecificity,
      mediaNotes,
      prepDateProductivity,
      prepDateSelectivity,
      prepDateSpecificity,
      prepDateNotes,
      analyst: analyst || '—',
    });
    if (draftAttempt.ok && hasAnyFilledRow) {
      setPrintTarget({ open: true, record: draftAttempt.record });
    } else if (records.length > 0 && !filterLot.trim()) {
      setPrintTarget({ open: true, record: records[0] });
    } else {
      setPrintTarget({ open: true, record: draftAttempt.ok ? draftAttempt.record : null });
    }
  };

  const handleExportCsv = () => {
    if (filteredRecords.length === 0) return;
    const csv = generateMembraneFilterCsv(filteredRecords);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `BHVS-019-1-kiem-tra-mang-loc-${todayIso}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6" data-testid="membrane-filter-panel">
      {/* Main Form Card */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <form onSubmit={handleSubmit} noValidate className="p-5 sm:p-6 space-y-5">
          {/* Header */}
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-4 border-b border-slate-200">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">
                Phiếu kiểm tra hiệu năng màng lọc
              </h2>
              <p className="text-xs text-slate-500">
                Biểu mẫu:{' '}
                <span className="font-mono font-medium text-slate-700">
                  {MEMBRANE_FILTER_FULL_REF}
                </span>
                {' · '}
                Tiêu chí hiệu năng:{' '}
                <strong className="text-slate-800">
                  0.7 &lt; P<sub>R</sub> &lt; 1.4
                </strong>{' '}
                (P<sub>R</sub> = N<sub>S</sub> / No)
                {' · '}
                Đánh giá: Đạt (Đ) / Không đạt (K)
              </p>
            </div>
            <button
              type="button"
              data-testid="mf-open-print-btn"
              onClick={handleOpenDraftPrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              In phiếu A4 ({MEMBRANE_FILTER_FULL_REF.split(' - ')[0]})
            </button>
          </div>

          <datalist id="mf-personnel-list">
            {personnel
              .filter((p) => p.active)
              .map((p) => (
                <option key={p.id} value={p.fullName} />
              ))}
          </datalist>
          <datalist id="mf-criterion-list">
            {CRITERION_QUICK_OPTIONS.map((opt) => (
              <option key={opt} value={opt} />
            ))}
          </datalist>

          {/* Header Metadata Block */}
          <div className="space-y-3.5">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-4">
                <label htmlFor="mf-filter-lot" className="block text-xs font-medium text-slate-700 mb-1">
                  Lô màng lọc
                </label>
                <input
                  id="mf-filter-lot"
                  data-testid="mf-filter-lot"
                  type="text"
                  disabled={!canRecord}
                  value={filterLot}
                  onChange={(e) => {
                    setFilterLot(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="VD: MF-2026-08"
                  className="w-full px-3 py-2 text-xs bg-white disabled:bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
              <div className="md:col-span-4">
                <label htmlFor="mf-manufacturer" className="block text-xs font-medium text-slate-700 mb-1">
                  Hãng sản xuất
                </label>
                <input
                  id="mf-manufacturer"
                  data-testid="mf-manufacturer"
                  type="text"
                  disabled={!canRecord}
                  value={manufacturer}
                  onChange={(e) => setManufacturer(e.target.value)}
                  placeholder="VD: Millipore / Sartorius"
                  className="w-full px-3 py-2 text-xs bg-white disabled:bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
              <div className="md:col-span-4">
                <span className="block text-xs font-medium text-slate-700 mb-1">
                  Vô trùng
                </span>
                <div
                  className="inline-flex w-full p-0.5 bg-slate-100 border border-slate-200 rounded-md h-[34px]"
                  role="group"
                  aria-label="Trạng thái vô trùng của màng lọc"
                >
                  <button
                    type="button"
                    disabled={!canRecord}
                    data-testid="mf-sterile-yes"
                    onClick={() => setSterile('yes')}
                    className={`flex-1 text-xs font-medium rounded transition-colors ${
                      sterile === 'yes'
                        ? 'bg-white text-emerald-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Có (Đạt)
                  </button>
                  <button
                    type="button"
                    disabled={!canRecord}
                    data-testid="mf-sterile-no"
                    onClick={() => setSterile('no')}
                    className={`flex-1 text-xs font-medium rounded transition-colors ${
                      sterile === 'no'
                        ? 'bg-white text-rose-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Không (Không đạt)
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-8">
                <label htmlFor="mf-target-strain" className="block text-xs font-medium text-slate-700 mb-1">
                  Chủng vi sinh vật mục tiêu
                </label>
                <input
                  id="mf-target-strain"
                  data-testid="mf-target-strain"
                  type="text"
                  disabled={!canRecord}
                  value={targetStrain}
                  onChange={(e) => setTargetStrain(e.target.value)}
                  placeholder="VD: Escherichia coli ATCC 25922"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
              <div className="md:col-span-4">
                <label htmlFor="mf-target-lot" className="block text-xs font-medium text-slate-700 mb-1">
                  Lô chủng mục tiêu
                </label>
                <input
                  id="mf-target-lot"
                  data-testid="mf-target-lot"
                  type="text"
                  disabled={!canRecord}
                  value={targetLot}
                  onChange={(e) => setTargetLot(e.target.value)}
                  placeholder="VD: EC-01"
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>

              <div className="md:col-span-8">
                <label htmlFor="mf-sel-strain" className="block text-xs font-medium text-slate-700 mb-1">
                  Chủng vi sinh vật kiểm tra độ chọn lọc
                </label>
                <input
                  id="mf-sel-strain"
                  type="text"
                  disabled={!canRecord}
                  value={selectivityStrain}
                  onChange={(e) => setSelectivityStrain(e.target.value)}
                  placeholder="VD: Enterococcus faecalis / Bacillus subtilis..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
              <div className="md:col-span-4">
                <label htmlFor="mf-sel-lot" className="block text-xs font-medium text-slate-700 mb-1">
                  Lô chủng chọn lọc
                </label>
                <input
                  id="mf-sel-lot"
                  type="text"
                  disabled={!canRecord}
                  value={selectivityLot}
                  onChange={(e) => setSelectivityLot(e.target.value)}
                  placeholder="VD: BS-01"
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>

              <div className="md:col-span-8">
                <label htmlFor="mf-spec-strain" className="block text-xs font-medium text-slate-700 mb-1">
                  Chủng vi sinh vật kiểm tra độ đặc hiệu
                </label>
                <input
                  id="mf-spec-strain"
                  type="text"
                  disabled={!canRecord}
                  value={specificityStrain}
                  onChange={(e) => setSpecificityStrain(e.target.value)}
                  placeholder="VD: Enterobacter aerogenes ATCC 13048"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
              <div className="md:col-span-4">
                <label htmlFor="mf-spec-lot" className="block text-xs font-medium text-slate-700 mb-1">
                  Lô chủng đặc hiệu
                </label>
                <input
                  id="mf-spec-lot"
                  type="text"
                  disabled={!canRecord}
                  value={specificityLot}
                  onChange={(e) => setSpecificityLot(e.target.value)}
                  placeholder="VD: EA-01"
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>

              <div className="md:col-span-6">
                <label htmlFor="mf-criteria" className="block text-xs font-medium text-slate-700 mb-1">
                  Tiêu chí
                </label>
                <input
                  id="mf-criteria"
                  type="text"
                  disabled={!canRecord}
                  value={criteriaText}
                  onChange={(e) => setCriteriaText(e.target.value)}
                  placeholder="VD: ISO 7704 / ISO 11133"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
              <div className="md:col-span-6">
                <label htmlFor="mf-medium-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Tên môi trường
                </label>
                <input
                  id="mf-medium-name"
                  data-testid="mf-medium-name"
                  type="text"
                  disabled={!canRecord}
                  value={mediumName}
                  onChange={(e) => setMediumName(e.target.value)}
                  placeholder="VD: Chromogenic Coliform Agar (CCA)"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>
            </div>
          </div>

          {/* Interactive Table Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs font-semibold text-slate-800">
              Bảng ghi nhận kết quả kiểm tra màng lọc
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!canRecord || rows.length >= 12}
                data-testid="mf-add-row-btn"
                onClick={handleAddRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:border-teal-700 hover:text-teal-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Thêm dòng
              </button>
              <button
                type="button"
                disabled={!canRecord}
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Làm mới phiếu
              </button>
            </div>
          </div>

          {/* Main Interactive 8-column Table matching BHVS 019/1 - LBH:02 */}
          <div className="overflow-x-auto border border-slate-300 rounded-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-800 font-semibold text-center">
                  <th rowSpan={2} className="py-2 px-2 border-b border-r border-slate-300 w-36">
                    Ngày kiểm tra
                  </th>
                  <th rowSpan={2} className="py-2 px-2 border-b border-r border-slate-300 w-36">
                    Ngày đọc kết quả
                  </th>
                  <th colSpan={3} className="py-1.5 px-2 border-b border-r border-slate-300">
                    Hiệu năng (P<sub>R</sub> = N<sub>S</sub> / No)
                  </th>
                  <th rowSpan={2} className="py-2 px-2 border-b border-r border-slate-300 min-w-[125px]">
                    Độ chọn lọc
                  </th>
                  <th rowSpan={2} className="py-2 px-2 border-b border-r border-slate-300 min-w-[125px]">
                    Độ đặc hiệu
                  </th>
                  <th rowSpan={2} className="py-2 px-2 border-b border-r border-slate-300 min-w-[130px]">
                    Ghi chú
                  </th>
                  <th rowSpan={2} className="py-2 px-1.5 border-b border-slate-300 w-9">
                    <span className="sr-only">Xóa dòng</span>
                  </th>
                </tr>
                <tr className="bg-slate-50 text-slate-800 font-semibold text-center">
                  <th className="py-1.5 px-2 border-b border-r border-slate-300 w-24">No</th>
                  <th className="py-1.5 px-2 border-b border-r border-slate-300 w-24">
                    N<sub>S</sub>
                  </th>
                  <th className="py-1.5 px-2 border-b border-r border-slate-300 w-28">
                    P<sub>R</sub>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => {
                  const ev = rowEvaluations[idx];
                  const rowFail =
                    ev.prStatus === 'fail' ||
                    ev.selectivityStatus === 'fail' ||
                    ev.specificityStatus === 'fail';
                  const rowPass = !rowFail && ev.prStatus === 'pass';
                  return (
                    <tr
                      key={row.rowKey}
                      data-testid={`mf-row-${idx}`}
                      className={
                        rowFail ? 'bg-rose-50/50' : rowPass ? 'bg-emerald-50/25' : 'bg-white'
                      }
                    >
                      <td className="p-1.5 border-b border-r border-slate-200">
                        <input
                          type="date"
                          disabled={!canRecord}
                          data-testid={`mf-test-date-${idx}`}
                          aria-label={`Ngày kiểm tra dòng ${idx + 1}`}
                          value={row.testDate}
                          onChange={(e) => handleUpdateRow(row.rowKey, { testDate: e.target.value })}
                          className="w-full px-1.5 py-1.5 text-[11px] font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700"
                        />
                      </td>
                      <td className="p-1.5 border-b border-r border-slate-200">
                        <input
                          type="date"
                          disabled={!canRecord}
                          data-testid={`mf-read-date-${idx}`}
                          aria-label={`Ngày đọc kết quả dòng ${idx + 1}`}
                          value={row.readDate}
                          onChange={(e) => handleUpdateRow(row.rowKey, { readDate: e.target.value })}
                          className="w-full px-1.5 py-1.5 text-[11px] font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700"
                        />
                      </td>
                      <td className="p-1.5 border-b border-r border-slate-200">
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={!canRecord}
                          data-testid={`mf-no-${idx}`}
                          aria-label={`No dòng ${idx + 1}`}
                          value={row.noInput}
                          onChange={(e) => handleUpdateRow(row.rowKey, { noInput: e.target.value })}
                          placeholder="VD: 100"
                          className="w-full px-2 py-1.5 text-center font-mono tabular-nums text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700"
                        />
                      </td>
                      <td className="p-1.5 border-b border-r border-slate-200">
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={!canRecord}
                          data-testid={`mf-ns-${idx}`}
                          aria-label={`Ns dòng ${idx + 1}`}
                          value={row.nsInput}
                          onChange={(e) => handleUpdateRow(row.rowKey, { nsInput: e.target.value })}
                          placeholder="VD: 92"
                          className="w-full px-2 py-1.5 text-center font-mono tabular-nums text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700"
                        />
                      </td>
                      <td
                        data-testid={`mf-pr-${idx}`}
                        className={`px-2 py-1.5 border-b border-r border-slate-200 text-center font-mono tabular-nums font-semibold whitespace-nowrap ${
                          ev.prStatus === 'fail'
                            ? 'text-rose-700'
                            : ev.prStatus === 'pass'
                              ? 'text-emerald-700'
                              : 'text-slate-400'
                        }`}
                      >
                        {ev.pr !== null ? (
                          <span className="inline-flex items-center gap-1 justify-center">
                            {formatPrVi(ev.pr)}
                            {ev.prStatus === 'pass' && (
                              <CheckCircle2 className="w-3.5 h-3.5" aria-label="Đạt" />
                            )}
                            {ev.prStatus === 'fail' && (
                              <XCircle className="w-3.5 h-3.5" aria-label="Không đạt" />
                            )}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="p-1.5 border-b border-r border-slate-200">
                        <input
                          type="text"
                          list="mf-criterion-list"
                          disabled={!canRecord}
                          data-testid={`mf-selectivity-${idx}`}
                          aria-label={`Độ chọn lọc dòng ${idx + 1}`}
                          value={row.selectivity}
                          onChange={(e) =>
                            handleUpdateRow(row.rowKey, { selectivity: e.target.value })
                          }
                          placeholder="Đạt / K..."
                          className={`w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700 ${
                            ev.selectivityStatus === 'fail' ? 'text-rose-700 font-semibold' : ''
                          }`}
                        />
                      </td>
                      <td className="p-1.5 border-b border-r border-slate-200">
                        <input
                          type="text"
                          list="mf-criterion-list"
                          disabled={!canRecord}
                          data-testid={`mf-specificity-${idx}`}
                          aria-label={`Độ đặc hiệu dòng ${idx + 1}`}
                          value={row.specificity}
                          onChange={(e) =>
                            handleUpdateRow(row.rowKey, { specificity: e.target.value })
                          }
                          placeholder="Đạt / K..."
                          className={`w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700 ${
                            ev.specificityStatus === 'fail' ? 'text-rose-700 font-semibold' : ''
                          }`}
                        />
                      </td>
                      <td className="p-1.5 border-b border-r border-slate-200">
                        <input
                          type="text"
                          disabled={!canRecord}
                          aria-label={`Ghi chú dòng ${idx + 1}`}
                          value={row.notes}
                          onChange={(e) => handleUpdateRow(row.rowKey, { notes: e.target.value })}
                          placeholder="Ghi chú"
                          className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700"
                        />
                      </td>
                      <td className="p-1 border-b border-slate-200 text-center">
                        <button
                          type="button"
                          disabled={!canRecord || rows.length <= 1}
                          onClick={() => handleRemoveRow(row.rowKey)}
                          aria-label={`Xóa dòng ${idx + 1}`}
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

          {/* Criteria & Live Overall Evaluation Strip + Media / Prep Dates / Analyst */}
          <div className="border border-slate-200 rounded-md overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 bg-slate-50/70 text-xs">
              <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                <span className="font-semibold text-slate-800">Tiêu chí đánh giá:</span>
                <span className="font-mono font-bold text-slate-900">
                  0.7 &lt; P<sub>R</sub> &lt; 1.4
                </span>
              </div>
              <div
                data-testid="mf-live-overall"
                className="px-4 py-2.5 flex items-center justify-between gap-3"
              >
                <span className="font-semibold text-slate-800">Đánh giá chung:</span>
                {liveOverallStatus === 'pass' ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    Đạt (Đ)
                  </span>
                ) : liveOverallStatus === 'fail' ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-rose-700">
                    <XCircle className="w-4 h-4" aria-hidden="true" />
                    Không đạt (K)
                  </span>
                ) : (
                  <span className="text-slate-400">Chưa nhập dữ liệu</span>
                )}
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div>
                <label htmlFor="mf-media-prod" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Môi trường (Hiệu năng)
                </label>
                <input
                  id="mf-media-prod"
                  type="text"
                  disabled={!canRecord}
                  value={mediaProductivity}
                  onChange={(e) => setMediaProductivity(e.target.value)}
                  placeholder="VD: TSA"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
              <div>
                <label htmlFor="mf-media-sel" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Môi trường (Độ chọn lọc)
                </label>
                <input
                  id="mf-media-sel"
                  type="text"
                  disabled={!canRecord}
                  value={mediaSelectivity}
                  onChange={(e) => setMediaSelectivity(e.target.value)}
                  placeholder="VD: CCA"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
              <div>
                <label htmlFor="mf-media-spec" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Môi trường (Độ đặc hiệu)
                </label>
                <input
                  id="mf-media-spec"
                  type="text"
                  disabled={!canRecord}
                  value={mediaSpecificity}
                  onChange={(e) => setMediaSpecificity(e.target.value)}
                  placeholder="VD: CCA"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
              <div>
                <label htmlFor="mf-media-notes" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Ghi chú môi trường
                </label>
                <input
                  id="mf-media-notes"
                  type="text"
                  disabled={!canRecord}
                  value={mediaNotes}
                  onChange={(e) => setMediaNotes(e.target.value)}
                  placeholder="Ghi chú (nếu có)"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>

              <div>
                <label htmlFor="mf-prep-prod" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Ngày pha (Hiệu năng)
                </label>
                <input
                  id="mf-prep-prod"
                  type="date"
                  disabled={!canRecord}
                  value={prepDateProductivity}
                  onChange={(e) => setPrepDateProductivity(e.target.value)}
                  className="w-full px-2 py-1.5 text-[11px] font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
              <div>
                <label htmlFor="mf-prep-sel" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Ngày pha (Độ chọn lọc)
                </label>
                <input
                  id="mf-prep-sel"
                  type="date"
                  disabled={!canRecord}
                  value={prepDateSelectivity}
                  onChange={(e) => setPrepDateSelectivity(e.target.value)}
                  className="w-full px-2 py-1.5 text-[11px] font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
              <div>
                <label htmlFor="mf-prep-spec" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Ngày pha (Độ đặc hiệu)
                </label>
                <input
                  id="mf-prep-spec"
                  type="date"
                  disabled={!canRecord}
                  value={prepDateSpecificity}
                  onChange={(e) => setPrepDateSpecificity(e.target.value)}
                  className="w-full px-2 py-1.5 text-[11px] font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
              <div>
                <label htmlFor="mf-analyst" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Người thực hiện
                </label>
                <input
                  id="mf-analyst"
                  data-testid="mf-analyst"
                  type="text"
                  list="mf-personnel-list"
                  disabled={!canRecord}
                  value={analyst}
                  onChange={(e) => {
                    setAnalyst(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="Họ tên KTV"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
            </div>
          </div>

          {formError && (
            <div role="alert" className="text-xs text-rose-700 font-medium">
              {formError}
            </div>
          )}

          {submitBanner && (
            <div
              role="status"
              data-testid="mf-submit-banner"
              className={`p-3.5 rounded-md border text-xs ${
                submitBanner.type === 'pass'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {submitBanner.text}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <span className="text-xs text-slate-500">
              * Đánh giá: <strong className="text-slate-700">Đạt (Đ)</strong> /{' '}
              <strong className="text-slate-700">Không đạt (K)</strong>
            </span>
            <button
              type="submit"
              data-testid="mf-save-btn"
              disabled={!canRecord}
              className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
            >
              {canRecord
                ? 'Lưu phiếu kiểm tra màng lọc'
                : 'Chế độ chỉ xem (Không có quyền lưu)'}
            </button>
          </div>
        </form>
      </div>

      {/* Saved Archive Section */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Sổ lưu trữ kiểm tra màng lọc ({stats.total} phiếu)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              Đạt (Đ): <strong className="text-emerald-700">{stats.passCount}</strong>
              <span className="mx-1.5" aria-hidden="true">·</span>
              Không đạt (K):{' '}
              <strong className={stats.failCount > 0 ? 'text-rose-700' : 'text-slate-600'}>
                {stats.failCount}
              </strong>
              <span className="mx-1.5" aria-hidden="true">·</span>
              Biểu mẫu: <span className="font-mono">{MEMBRANE_FILTER_FULL_REF}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm lô màng, hãng, KTV..."
              aria-label="Tìm kiếm sổ kiểm tra màng lọc"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-48"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | MembraneFilterStatus)}
              aria-label="Lọc theo kết quả đạt hay không đạt"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="all">Tất cả kết quả</option>
              <option value="pass">Đạt (Đ)</option>
              <option value="fail">Không đạt (K)</option>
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
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-2.5 px-3 whitespace-nowrap">Lô màng lọc</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Hãng SX</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">Vô trùng</th>
                <th className="py-2.5 px-3 min-w-[140px]">Chủng mục tiêu / Môi trường</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Ngày kiểm</th>
                <th className="py-2.5 px-3 text-center whitespace-nowrap">
                  Dải P<sub>R</sub>
                </th>
                <th className="py-2.5 px-3 text-center whitespace-nowrap">Đánh giá</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Người thực hiện</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 px-4 text-center text-slate-500">
                    Chưa có phiếu kiểm tra màng lọc nào được lưu. Nhập thông tin ở biểu mẫu phía trên và bấm{' '}
                    <strong>Lưu phiếu kiểm tra màng lọc</strong>.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => {
                  const prValues = rec.rows.map((r) => r.pr).filter((v): v is number => v !== null);
                  const prSummary =
                    prValues.length === 0
                      ? '—'
                      : prValues.length === 1
                        ? formatPrVi(prValues[0])
                        : `${formatPrVi(Math.min(...prValues))} – ${formatPrVi(Math.max(...prValues))}`;
                  const firstDate = rec.rows[0]?.testDate;
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {rec.filterLot}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        {rec.manufacturer || '—'}
                      </td>
                      <td
                        className={`py-2.5 px-2 text-center font-medium whitespace-nowrap ${
                          rec.sterile === 'yes' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {rec.sterile === 'yes' ? 'Có' : 'Không'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        <div className="font-medium text-slate-900">
                          {rec.targetStrain || '—'}
                        </div>
                        {rec.mediumName && (
                          <div className="text-[11px] text-slate-500">{rec.mediumName}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {firstDate ? formatDateShortVi(firstDate) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono tabular-nums font-semibold text-slate-800 whitespace-nowrap">
                        {prSummary}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-center font-semibold whitespace-nowrap ${
                          rec.overallStatus === 'pass' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatStatusLabelVi(rec.overallStatus)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        {rec.analyst}
                      </td>
                      <td className="py-2.5 px-2 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPrintTarget({ open: true, record: rec })}
                            aria-label={`In phiếu màng lọc lô ${rec.filterLot}`}
                            className="p-1 text-slate-500 hover:text-teal-700 transition-colors"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteRecord(rec.id)}
                              aria-label={`Xóa phiếu màng lọc lô ${rec.filterLot}`}
                              className="p-1 text-slate-400 hover:text-rose-700 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {printTarget.open && (
        <MembraneFilterPrintModal
          record={printTarget.record}
          onClose={() => setPrintTarget({ open: false, record: null })}
        />
      )}
    </div>
  );
}
