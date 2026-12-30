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
  ANAEROBIC_FULL_REF,
  AnaerobicCheckRecord,
  AnaerobicRowDraft,
  AnaerobicStatus,
  BioGrowthObs,
  buildAnaerobicCheckRecord,
  ChemicalObs,
  createEmptyAnaerobicRow,
  DEFAULT_NEG_CONTROL_STRAIN,
  DEFAULT_POS_CONTROL_STRAIN,
  evaluateAnaerobicConclusion,
  evaluateBiologicalIndicator,
  evaluateChemicalIndicator,
  filterAnaerobicRecords,
  formatAnaerobicStatusVi,
  formatBioObsShortVi,
  formatChemicalObsVi,
  formatDateOrDateTimeVi,
  generateAnaerobicCsv,
} from '../domain/anaerobicCheck';
import { AnaerobicPrintModal } from './AnaerobicPrintModal';

interface AnaerobicCheckPanelProps {
  records: AnaerobicCheckRecord[];
  personnel?: LabPersonnelItem[];
  defaultAnalystName?: string;
  canRecord?: boolean;
  canDelete?: boolean;
  onSaveRecord: (record: AnaerobicCheckRecord) => void;
  onDeleteRecord: (recordId: string) => void;
}

function getNowLocalInput(): string {
  const d = new Date();
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
}

function MiniStatus({ status }: { status: AnaerobicStatus | null }) {
  if (!status) return <span className="text-[11px] text-slate-400">—</span>;
  if (status === 'pass') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Đạt
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 whitespace-nowrap">
      <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      Không đạt
    </span>
  );
}

export function AnaerobicCheckPanel({
  records,
  personnel = [],
  defaultAnalystName = '',
  canRecord = true,
  canDelete = true,
  onSaveRecord,
  onDeleteRecord,
}: AnaerobicCheckPanelProps) {
  const nowInput = useMemo(() => getNowLocalInput(), []);

  // Header fields matching BMVS 021/18 - LBH: 00
  const [labo, setLabo] = useState<string>('VSCĐ');
  const [gasPackName, setGasPackName] = useState<string>('');
  const [gasPackManufacturer, setGasPackManufacturer] = useState<string>('');
  const [gasPackLot, setGasPackLot] = useState<string>('');
  const [gasPackExpiry, setGasPackExpiry] = useState<string>('');

  const [chemIndicatorName, setChemIndicatorName] = useState<string>('');
  const [chemIndicatorManufacturer, setChemIndicatorManufacturer] = useState<string>('');
  const [chemIndicatorLot, setChemIndicatorLot] = useState<string>('');
  const [chemIndicatorExpiry, setChemIndicatorExpiry] = useState<string>('');

  const [negStrainLot, setNegStrainLot] = useState<string>('');
  const [posStrainLot, setPosStrainLot] = useState<string>('');

  const [mediaName, setMediaName] = useState<string>('');
  const [mediaManufacturer, setMediaManufacturer] = useState<string>('');
  const [mediaLot, setMediaLot] = useState<string>('');
  const [mediaPrepLot, setMediaPrepLot] = useState<string>('');

  const [useJar, setUseJar] = useState<boolean>(true);
  const [jarCode, setJarCode] = useState<string>('');
  const [useIncubator, setUseIncubator] = useState<boolean>(false);
  const [incubatorCode, setIncubatorCode] = useState<string>('');

  const [rows, setRows] = useState<AnaerobicRowDraft[]>(() => [
    createEmptyAnaerobicRow(nowInput, defaultAnalystName),
  ]);

  const [formError, setFormError] = useState<string>('');
  const [submitBanner, setSubmitBanner] = useState<{
    type: 'pass' | 'fail';
    text: string;
  } | null>(null);

  const [statusFilter, setStatusFilter] = useState<'all' | AnaerobicStatus>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [printTarget, setPrintTarget] = useState<{
    open: boolean;
    record: AnaerobicCheckRecord | null;
  }>({ open: false, record: null });

  const rowEvaluations = useMemo(
    () =>
      rows.map((r) => {
        const chemicalStatus = evaluateChemicalIndicator(r.chemicalObs);
        const biologicalStatus = evaluateBiologicalIndicator(r.negControlObs, r.posControlObs);
        const conclusion = evaluateAnaerobicConclusion(chemicalStatus, biologicalStatus);
        return { chemicalStatus, biologicalStatus, conclusion };
      }),
    [rows]
  );

  const filteredRecords = useMemo(
    () => filterAnaerobicRecords(records, { statusFilter, searchQuery }),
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
    patch: Partial<Omit<AnaerobicRowDraft, 'rowKey'>>
  ) => {
    setRows((prev) => prev.map((r) => (r.rowKey === rowKey ? { ...r, ...patch } : r)));
    if (formError) setFormError('');
  };

  const handleAddRow = () => {
    setRows((prev) => [...prev, createEmptyAnaerobicRow(getNowLocalInput(), defaultAnalystName)]);
  };

  const handleRemoveRow = (rowKey: string) => {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.rowKey !== rowKey)));
  };

  const handleReset = () => {
    setRows([createEmptyAnaerobicRow(getNowLocalInput(), defaultAnalystName)]);
    setFormError('');
    setSubmitBanner(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRecord) return;
    setFormError('');
    setSubmitBanner(null);

    const res = buildAnaerobicCheckRecord({
      labo,
      gasPackName,
      gasPackManufacturer,
      gasPackLot,
      gasPackExpiry,
      chemIndicatorName,
      chemIndicatorManufacturer,
      chemIndicatorLot,
      chemIndicatorExpiry,
      negStrainLot,
      posStrainLot,
      mediaName,
      mediaManufacturer,
      mediaLot,
      mediaPrepLot,
      useJar,
      jarCode,
      useIncubator,
      incubatorCode,
      rows,
    });

    if (!res.ok) {
      setFormError(res.error);
      return;
    }

    onSaveRecord(res.record);
    if (res.record.overallStatus === 'fail') {
      setSubmitBanner({
        type: 'fail',
        text: `Đã lưu ${res.record.rows.length} dòng theo dõi ủ kỵ khí — KẾT LUẬN: KHÔNG ĐẠT. Vui lòng kiểm tra độ kín bình ủ, túi tạo kỵ khí và chủng đối chứng.`,
      });
    } else {
      setSubmitBanner({
        type: 'pass',
        text: `Đã lưu thành công ${res.record.rows.length} dòng theo dõi điều kiện ủ kỵ khí — tất cả đều ĐẠT.`,
      });
    }

    setRows([createEmptyAnaerobicRow(getNowLocalInput(), defaultAnalystName)]);
  };

  const handleOpenPrint = () => {
    const draftAttempt = buildAnaerobicCheckRecord({
      labo,
      gasPackName,
      gasPackManufacturer,
      gasPackLot,
      gasPackExpiry,
      chemIndicatorName,
      chemIndicatorManufacturer,
      chemIndicatorLot,
      chemIndicatorExpiry,
      negStrainLot,
      posStrainLot,
      mediaName,
      mediaManufacturer,
      mediaLot,
      mediaPrepLot,
      useJar,
      jarCode,
      useIncubator,
      incubatorCode,
      rows,
    });
    if (draftAttempt.ok) {
      setPrintTarget({ open: true, record: draftAttempt.record });
    } else if (records.length > 0) {
      setPrintTarget({ open: true, record: records[0] });
    } else {
      setPrintTarget({ open: true, record: null });
    }
  };

  const handleExportCsv = () => {
    if (filteredRecords.length === 0) return;
    const csv = generateAnaerobicCsv(filteredRecords);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `BMVS-021-18-theo-doi-u-ky-khi-${getNowLocalInput().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6" data-testid="anaerobic-check-panel">
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <form onSubmit={handleSubmit} noValidate className="p-5 sm:p-6 space-y-5">
          {/* Header */}
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-4 border-b border-slate-200">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">
                Phiếu theo dõi điều kiện ủ kỵ khí
              </h2>
              <p className="text-xs text-slate-500">
                Biểu mẫu:{' '}
                <span className="font-mono font-medium text-slate-700">
                  {ANAEROBIC_FULL_REF}
                </span>
                {' · '}
                Chỉ thị hóa học chuyển màu (xanh nhạt → không màu) và đối chứng sinh học trên TSA.
              </p>
            </div>
            <button
              type="button"
              data-testid="ana-open-print-btn"
              onClick={handleOpenPrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              In phiếu A4 ({ANAEROBIC_FULL_REF.split(' - ')[0]})
            </button>
          </div>

          <datalist id="ana-personnel-list">
            {personnel
              .filter((p) => p.active)
              .map((p) => (
                <option key={p.id} value={p.fullName} />
              ))}
          </datalist>

          {/* Header Metadata Block */}
          <div className="space-y-3.5 text-xs">
            {/* Labo & Equipment row */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-2">
                <label htmlFor="ana-labo" className="block font-medium text-slate-700 mb-1">
                  Labo
                </label>
                <input
                  id="ana-labo"
                  data-testid="ana-labo"
                  type="text"
                  disabled={!canRecord}
                  value={labo}
                  onChange={(e) => setLabo(e.target.value)}
                  placeholder="VSCĐ"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
              </div>

              <div className="md:col-span-5 flex items-center gap-2 pt-4 md:pt-0">
                <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 shrink-0 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canRecord}
                    checked={useJar}
                    onChange={(e) => setUseJar(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  Bình ủ:
                </label>
                <input
                  type="text"
                  disabled={!canRecord || !useJar}
                  data-testid="ana-jar-code"
                  aria-label="Mã bình ủ"
                  value={jarCode}
                  onChange={(e) => setJarCode(e.target.value)}
                  placeholder="VD: BU-01"
                  className="flex-1 px-2.5 py-1.5 bg-white disabled:bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>

              <div className="md:col-span-5 flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 shrink-0 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canRecord}
                    checked={useIncubator}
                    onChange={(e) => setUseIncubator(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  Tủ ủ:
                </label>
                <input
                  type="text"
                  disabled={!canRecord || !useIncubator}
                  data-testid="ana-incubator-code"
                  aria-label="Mã tủ ủ"
                  value={incubatorCode}
                  onChange={(e) => setIncubatorCode(e.target.value)}
                  placeholder="VD: TU-37-01"
                  className="flex-1 px-2.5 py-1.5 bg-white disabled:bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
            </div>

            {/* Gas pack */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 p-3 rounded-md bg-slate-50/60 border border-slate-200/80">
              <div className="md:col-span-4">
                <label htmlFor="ana-gas-name" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Túi tạo kỵ khí
                </label>
                <input
                  id="ana-gas-name"
                  data-testid="ana-gas-name"
                  type="text"
                  disabled={!canRecord}
                  value={gasPackName}
                  onChange={(e) => setGasPackName(e.target.value)}
                  placeholder="VD: AnaeroGen 2.5L"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
              <div className="md:col-span-3">
                <label htmlFor="ana-gas-mfr" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Hãng sản xuất
                </label>
                <input
                  id="ana-gas-mfr"
                  type="text"
                  disabled={!canRecord}
                  value={gasPackManufacturer}
                  onChange={(e) => setGasPackManufacturer(e.target.value)}
                  placeholder="VD: Oxoid"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
              <div className="md:col-span-3">
                <label htmlFor="ana-gas-lot" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Lot
                </label>
                <input
                  id="ana-gas-lot"
                  data-testid="ana-gas-lot"
                  type="text"
                  disabled={!canRecord}
                  value={gasPackLot}
                  onChange={(e) => setGasPackLot(e.target.value)}
                  placeholder="VD: AG-2612"
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="ana-gas-exp" className="block text-[11px] font-medium text-slate-700 mb-1">
                  HSD
                </label>
                <input
                  id="ana-gas-exp"
                  type="date"
                  disabled={!canRecord}
                  value={gasPackExpiry}
                  onChange={(e) => setGasPackExpiry(e.target.value)}
                  className="w-full px-2 py-1.5 text-[11px] font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
            </div>

            {/* Chemical indicator */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 p-3 rounded-md bg-slate-50/60 border border-slate-200/80">
              <div className="md:col-span-4">
                <label htmlFor="ana-ci-name" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Chỉ thị hóa học
                </label>
                <input
                  id="ana-ci-name"
                  type="text"
                  disabled={!canRecord}
                  value={chemIndicatorName}
                  onChange={(e) => setChemIndicatorName(e.target.value)}
                  placeholder="VD: Anaerobic Indicator BR0055B"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
              <div className="md:col-span-3">
                <label htmlFor="ana-ci-mfr" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Hãng sản xuất
                </label>
                <input
                  id="ana-ci-mfr"
                  type="text"
                  disabled={!canRecord}
                  value={chemIndicatorManufacturer}
                  onChange={(e) => setChemIndicatorManufacturer(e.target.value)}
                  placeholder="VD: Oxoid"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
              <div className="md:col-span-3">
                <label htmlFor="ana-ci-lot" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Lot
                </label>
                <input
                  id="ana-ci-lot"
                  type="text"
                  disabled={!canRecord}
                  value={chemIndicatorLot}
                  onChange={(e) => setChemIndicatorLot(e.target.value)}
                  placeholder="VD: CI-2605"
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="ana-ci-exp" className="block text-[11px] font-medium text-slate-700 mb-1">
                  HSD
                </label>
                <input
                  id="ana-ci-exp"
                  type="date"
                  disabled={!canRecord}
                  value={chemIndicatorExpiry}
                  onChange={(e) => setChemIndicatorExpiry(e.target.value)}
                  className="w-full px-2 py-1.5 text-[11px] font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
            </div>

            {/* Biological control strains + Media */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-6 p-3 rounded-md border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-500">Chủng vi sinh chứng âm (kỳ vọng: Không phát triển)</div>
                  <div className="font-medium text-slate-900">
                    <em>Pseudomonas aeruginosa</em> ATCC 9027
                  </div>
                </div>
                <input
                  type="text"
                  disabled={!canRecord}
                  aria-label={`Lô chủng ${DEFAULT_NEG_CONTROL_STRAIN}`}
                  value={negStrainLot}
                  onChange={(e) => setNegStrainLot(e.target.value)}
                  placeholder="Lô chủng"
                  className="w-full sm:w-36 px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 shrink-0"
                />
              </div>

              <div className="md:col-span-6 p-3 rounded-md border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-500">Chủng vi sinh chứng dương (kỳ vọng: Phát triển)</div>
                  <div className="font-medium text-slate-900">
                    <em>Clostridium sporogenes</em> ATCC 19404
                  </div>
                </div>
                <input
                  type="text"
                  disabled={!canRecord}
                  aria-label={`Lô chủng ${DEFAULT_POS_CONTROL_STRAIN}`}
                  value={posStrainLot}
                  onChange={(e) => setPosStrainLot(e.target.value)}
                  placeholder="Lô chủng"
                  className="w-full sm:w-36 px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 shrink-0"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 p-3 rounded-md bg-slate-50/60 border border-slate-200/80">
              <div className="md:col-span-4">
                <label htmlFor="ana-media-name" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Môi trường nuôi cấy
                </label>
                <input
                  id="ana-media-name"
                  type="text"
                  disabled={!canRecord}
                  value={mediaName}
                  onChange={(e) => setMediaName(e.target.value)}
                  placeholder="VD: Tryptic Soy Agar (TSA)"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
              <div className="md:col-span-3">
                <label htmlFor="ana-media-mfr" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Hãng sản xuất
                </label>
                <input
                  id="ana-media-mfr"
                  type="text"
                  disabled={!canRecord}
                  value={mediaManufacturer}
                  onChange={(e) => setMediaManufacturer(e.target.value)}
                  placeholder="VD: Merck"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="ana-media-lot" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Lot
                </label>
                <input
                  id="ana-media-lot"
                  type="text"
                  disabled={!canRecord}
                  value={mediaLot}
                  onChange={(e) => setMediaLot(e.target.value)}
                  placeholder="VD: MK-991"
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
              <div className="md:col-span-3">
                <label htmlFor="ana-media-prep" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Lô môi trường
                </label>
                <input
                  id="ana-media-prep"
                  type="text"
                  disabled={!canRecord}
                  value={mediaPrepLot}
                  onChange={(e) => setMediaPrepLot(e.target.value)}
                  placeholder="VD: TSA-191226"
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
            </div>
          </div>

          {/* Interactive Table Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs font-semibold text-slate-800">
              Bảng ghi nhận kết quả theo dõi điều kiện ủ kỵ khí
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!canRecord || rows.length >= 12}
                data-testid="ana-add-row-btn"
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
                Làm mới bảng
              </button>
            </div>
          </div>

          {/* Interactive Entry Table matching BMVS 021/18 columns */}
          <div className="overflow-x-auto border border-slate-300 rounded-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-800 font-semibold text-center">
                  <th rowSpan={2} className="py-2 px-2 border-b border-r border-slate-300 w-44">
                    Thời gian thử nghiệm
                  </th>
                  <th colSpan={2} className="py-1.5 px-2 border-b border-r border-slate-300">
                    Chỉ thị hóa học (Xanh nhạt → không màu)
                  </th>
                  <th colSpan={3} className="py-1.5 px-2 border-b border-r border-slate-300">
                    Chỉ thị sinh học (TSA)
                  </th>
                  <th rowSpan={2} className="py-2 px-2 border-b border-r border-slate-300 w-24">
                    Kết luận
                  </th>
                  <th rowSpan={2} className="py-2 px-2 border-b border-r border-slate-300 min-w-[168px]">
                    Người thực hiện
                  </th>
                  <th rowSpan={2} className="py-2 px-1 border-b border-slate-300 w-9">
                    <span className="sr-only">Xóa dòng</span>
                  </th>
                </tr>
                <tr className="bg-slate-50 text-slate-700 font-semibold text-center text-[11px]">
                  <th className="py-1.5 px-2 border-b border-r border-slate-300 w-28">Quan sát</th>
                  <th className="py-1.5 px-2 border-b border-r border-slate-300 w-24">Đánh giá</th>
                  <th className="py-1.5 px-2 border-b border-r border-slate-300 w-36">
                    Chứng âm (Âm/TSA)
                  </th>
                  <th className="py-1.5 px-2 border-b border-r border-slate-300 w-36">
                    Chứng dương (Dương/TSA)
                  </th>
                  <th className="py-1.5 px-2 border-b border-r border-slate-300 w-24">Đánh giá</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => {
                  const ev = rowEvaluations[idx];
                  return (
                    <tr
                      key={row.rowKey}
                      data-testid={`ana-row-${idx}`}
                      className={
                        ev.conclusion === 'fail'
                          ? 'bg-rose-50/50'
                          : ev.conclusion === 'pass'
                            ? 'bg-emerald-50/25'
                            : 'bg-white'
                      }
                    >
                      <td className="p-1.5 border-b border-r border-slate-200">
                        <input
                          type="datetime-local"
                          disabled={!canRecord}
                          data-testid={`ana-datetime-${idx}`}
                          aria-label={`Thời gian thử nghiệm dòng ${idx + 1}`}
                          value={row.testDateTime}
                          onChange={(e) =>
                            handleUpdateRow(row.rowKey, { testDateTime: e.target.value })
                          }
                          className="w-full px-1.5 py-1.5 text-[11px] font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                        />
                      </td>
                      <td className="p-1.5 border-b border-r border-slate-200">
                        <select
                          disabled={!canRecord}
                          data-testid={`ana-chem-${idx}`}
                          aria-label={`Chỉ thị hóa học dòng ${idx + 1}`}
                          value={row.chemicalObs}
                          onChange={(e) =>
                            handleUpdateRow(row.rowKey, {
                              chemicalObs: e.target.value as ChemicalObs,
                            })
                          }
                          className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                        >
                          <option value="">— Chọn —</option>
                          <option value="yes">Có</option>
                          <option value="no">Không</option>
                        </select>
                      </td>
                      <td
                        data-testid={`ana-chem-status-${idx}`}
                        className="px-2 py-1.5 border-b border-r border-slate-200 text-center"
                      >
                        <MiniStatus status={ev.chemicalStatus} />
                      </td>
                      <td className="p-1.5 border-b border-r border-slate-200">
                        <select
                          disabled={!canRecord}
                          data-testid={`ana-neg-${idx}`}
                          aria-label={`Chứng âm dòng ${idx + 1}`}
                          value={row.negControlObs}
                          onChange={(e) =>
                            handleUpdateRow(row.rowKey, {
                              negControlObs: e.target.value as BioGrowthObs,
                            })
                          }
                          className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                        >
                          <option value="">— Chọn —</option>
                          <option value="no_growth">Không phát triển</option>
                          <option value="growth">Phát triển</option>
                        </select>
                      </td>
                      <td className="p-1.5 border-b border-r border-slate-200">
                        <select
                          disabled={!canRecord}
                          data-testid={`ana-pos-${idx}`}
                          aria-label={`Chứng dương dòng ${idx + 1}`}
                          value={row.posControlObs}
                          onChange={(e) =>
                            handleUpdateRow(row.rowKey, {
                              posControlObs: e.target.value as BioGrowthObs,
                            })
                          }
                          className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
                        >
                          <option value="">— Chọn —</option>
                          <option value="growth">Phát triển</option>
                          <option value="no_growth">Không phát triển</option>
                        </select>
                      </td>
                      <td
                        data-testid={`ana-bio-status-${idx}`}
                        className="px-2 py-1.5 border-b border-r border-slate-200 text-center"
                      >
                        <MiniStatus status={ev.biologicalStatus} />
                      </td>
                      <td
                        data-testid={`ana-conclusion-${idx}`}
                        className="px-2 py-1.5 border-b border-r border-slate-200 text-center"
                      >
                        <MiniStatus status={ev.conclusion} />
                      </td>
                      <td className="p-1.5 border-b border-r border-slate-200">
                        <input
                          type="text"
                          list="ana-personnel-list"
                          disabled={!canRecord}
                          data-testid={`ana-analyst-${idx}`}
                          aria-label={`Người thực hiện dòng ${idx + 1}`}
                          value={row.analyst}
                          onChange={(e) => handleUpdateRow(row.rowKey, { analyst: e.target.value })}
                          placeholder="Họ tên KTV"
                          className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600"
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

          {formError && (
            <div role="alert" className="text-xs text-rose-700 font-medium">
              {formError}
            </div>
          )}

          {submitBanner && (
            <div
              role="status"
              data-testid="ana-submit-banner"
              className={`p-3.5 rounded-md border text-xs ${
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
              data-testid="ana-save-btn"
              disabled={!canRecord}
              className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
            >
              {canRecord
                ? 'Lưu phiếu theo dõi ủ kỵ khí'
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
              Sổ lưu trữ theo dõi điều kiện ủ kỵ khí ({stats.total} phiếu)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              Đạt: <strong className="text-emerald-700">{stats.passCount}</strong>
              <span className="mx-1.5" aria-hidden="true">·</span>
              Không đạt:{' '}
              <strong className={stats.failCount > 0 ? 'text-rose-700' : 'text-slate-600'}>
                {stats.failCount}
              </strong>
              <span className="mx-1.5" aria-hidden="true">·</span>
              Biểu mẫu: <span className="font-mono">{ANAEROBIC_FULL_REF}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm Lot, bình/tủ ủ, KTV..."
              aria-label="Tìm kiếm sổ theo dõi ủ kỵ khí"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-48"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | AnaerobicStatus)}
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
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-2.5 px-3 whitespace-nowrap">Thời gian</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Labo / Thiết bị</th>
                <th className="py-2.5 px-3 min-w-[140px]">Túi kỵ khí / Chỉ thị HH</th>
                <th className="py-2.5 px-3 text-center whitespace-nowrap">CTHH</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Chứng âm / Dương</th>
                <th className="py-2.5 px-3 text-center whitespace-nowrap">Kết luận</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Người thực hiện</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 px-4 text-center text-slate-500">
                    Chưa có phiếu theo dõi điều kiện ủ kỵ khí nào được lưu. Nhập số liệu ở biểu mẫu phía trên và bấm{' '}
                    <strong>Lưu phiếu theo dõi ủ kỵ khí</strong>.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => {
                  const first = rec.rows[0];
                  const equip = [
                    rec.useJar ? `Bình ủ: ${rec.jarCode || '—'}` : '',
                    rec.useIncubator ? `Tủ ủ: ${rec.incubatorCode || '—'}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                        <div>{first ? formatDateOrDateTimeVi(first.testDateTime) : '—'}</div>
                        {rec.rows.length > 1 && (
                          <div className="text-[11px] text-slate-400">
                            +{rec.rows.length - 1} dòng khác
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        <div className="font-medium text-slate-900">{rec.labo || '—'}</div>
                        {equip && <div className="text-[11px] text-slate-500">{equip}</div>}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        <div className="font-medium text-slate-900">
                          {rec.gasPackName || '—'} {rec.gasPackLot ? `(${rec.gasPackLot})` : ''}
                        </div>
                        {rec.chemIndicatorLot && (
                          <div className="text-[11px] text-slate-500">
                            CTHH Lot: {rec.chemIndicatorLot}
                          </div>
                        )}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-center font-medium whitespace-nowrap ${
                          first?.chemicalStatus === 'pass' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {first ? `${formatChemicalObsVi(first.chemicalObs)} (${formatAnaerobicStatusVi(first.chemicalStatus)})` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-slate-700 whitespace-nowrap">
                        {first ? (
                          <div>
                            <div>Âm: {formatBioObsShortVi(first.negControlObs)}</div>
                            <div>Dương: {formatBioObsShortVi(first.posControlObs)}</div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-center font-semibold whitespace-nowrap ${
                          rec.overallStatus === 'pass' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatAnaerobicStatusVi(rec.overallStatus)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">
                        {first?.analyst || '—'}
                      </td>
                      <td className="py-2.5 px-2 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPrintTarget({ open: true, record: rec })}
                            aria-label={`In phiếu ủ kỵ khí ${rec.gasPackLot || rec.id}`}
                            className="p-1 text-slate-500 hover:text-teal-700 transition-colors"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteRecord(rec.id)}
                              aria-label={`Xóa phiếu ủ kỵ khí ${rec.gasPackLot || rec.id}`}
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
        <AnaerobicPrintModal
          record={printTarget.record}
          onClose={() => setPrintTarget({ open: false, record: null })}
        />
      )}
    </div>
  );
}
