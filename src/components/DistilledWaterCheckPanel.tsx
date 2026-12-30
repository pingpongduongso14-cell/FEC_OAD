import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Droplets,
  FlaskConical,
  Printer,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { ACCESS_ROLE_LABELS } from '../domain/governanceData';
import {
  AccessPolicy,
  EffectivePermissions,
  LabPersonnelItem,
} from '../domain/types';
import {
  buildConductivityRecord,
  buildPeriodicRecord,
  DISTILLED_WATER_FULL_REF,
  DistilledWaterConductivityRecord,
  DistilledWaterPeriodicRecord,
  DistilledWaterStatus,
  DistilledWaterStore,
  DW_CRITERIA,
  evaluateChlorine,
  evaluateConductivity,
  evaluatePh,
  evaluateTpc,
  filterConductivityRecords,
  filterPeriodicRecords,
  formatDateShortVi,
  formatNumberVi,
  generateDistilledWaterCsv,
  loadDistilledWaterAnalystPrefs,
  saveDistilledWaterAnalystPrefs,
} from '../domain/distilledWaterCheck';
import { DistilledWaterPrintModal } from './DistilledWaterPrintModal';

interface DistilledWaterCheckPanelProps {
  store: DistilledWaterStore;
  personnel?: LabPersonnelItem[];
  accessPolicies?: AccessPolicy[];
  effectivePermissions?: EffectivePermissions;
  defaultAnalystName?: string;
  canRecord?: boolean;
  canDelete?: boolean;
  onSavePeriodic: (record: DistilledWaterPeriodicRecord) => void;
  onDeletePeriodic: (recordId: string) => void;
  onSaveConductivity: (record: DistilledWaterConductivityRecord) => void;
  onDeleteConductivity: (recordId: string) => void;
}

function getTodayDateIso(): string {
  const d = new Date();
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 10);
}

function StatusInlineBadge({ status }: { status: DistilledWaterStatus | null }) {
  if (!status) {
    return <span className="text-[11px] text-slate-400">Chưa nhập</span>;
  }
  if (status === 'pass') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Đạt
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700">
      <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      Không đạt
    </span>
  );
}

export function DistilledWaterCheckPanel({
  store,
  personnel = [],
  accessPolicies = [],
  effectivePermissions,
  defaultAnalystName = '',
  canRecord = true,
  canDelete = true,
  onSavePeriodic,
  onDeletePeriodic,
  onSaveConductivity,
  onDeleteConductivity,
}: DistilledWaterCheckPanelProps) {
  const initialAnalystPrefs = useMemo(() => loadDistilledWaterAnalystPrefs(), []);

  // Section 1: Periodic (pH, Chlorine, TPC 22°C, TPC 36°C)
  const [pDate, setPDate] = useState<string>(() => getTodayDateIso());
  const [phResult, setPhResult] = useState<string>('');
  const [phAnalyst, setPhAnalyst] = useState<string>(
    () =>
      initialAnalystPrefs.phAnalyst ||
      effectivePermissions?.assignedDisplayName ||
      defaultAnalystName
  );
  const [chlorineResult, setChlorineResult] = useState<string>('');
  const [chlorineAnalyst, setChlorineAnalyst] = useState<string>(
    () =>
      initialAnalystPrefs.chlorineAnalyst ||
      effectivePermissions?.assignedDisplayName ||
      defaultAnalystName
  );
  const [tpc22Result, setTpc22Result] = useState<string>('');
  const [tpc22ReadInfo, setTpc22ReadInfo] = useState<string>('');
  const [tpc36Result, setTpc36Result] = useState<string>('');
  const [tpc36ReadInfo, setTpc36ReadInfo] = useState<string>('');
  const [pNotes, setPNotes] = useState<string>('');
  const [pError, setPError] = useState<string>('');
  const [pBanner, setPBanner] = useState<{ type: 'pass' | 'fail'; text: string } | null>(null);

  // Section 2: Daily Conductivity
  const [cDate, setCDate] = useState<string>(() => getTodayDateIso());
  const [cValue, setCValue] = useState<string>('');
  const [cAnalyst, setCAnalyst] = useState<string>(defaultAnalystName);
  const [cNotes, setCNotes] = useState<string>('');
  const [cError, setCError] = useState<string>('');
  const [cBanner, setCBanner] = useState<{ type: 'pass' | 'fail'; text: string } | null>(null);

  // Archive Controls
  const [archiveTab, setArchiveTab] = useState<'periodic' | 'conductivity'>('periodic');
  const [statusFilter, setStatusFilter] = useState<'all' | DistilledWaterStatus>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showPrintModal, setShowPrintModal] = useState<boolean>(false);

  const authorizedAnalystOptions = useMemo(() => {
    const map = new Map<string, { value: string; label: string }>();
    const addOption = (rawName: string | undefined, label: string) => {
      const name = (rawName || '').trim();
      if (!name) return;
      const key = name.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { value: name, label });
      }
    };

    // 1. Prioritize active accounts from Phân quyền đăng nhập
    for (const policy of accessPolicies) {
      if (!policy.active) continue;
      const roleText = ACCESS_ROLE_LABELS[policy.role] || policy.role;
      addOption(policy.displayName, `${roleText} (Phân quyền)`);
    }

    // 2. Current signed-in / previewed role assignment
    if (effectivePermissions?.assignedDisplayName) {
      addOption(
        effectivePermissions.assignedDisplayName,
        `${effectivePermissions.roleLabel} (Đang đăng nhập)`
      );
    }

    // 3. Active lab personnel catalog
    for (const person of personnel) {
      if (!person.active) continue;
      addOption(person.fullName, 'Nhân sự PTN');
    }

    // 4. Default analyst fallback
    if (defaultAnalystName) {
      addOption(defaultAnalystName, 'Phân công mặc định');
    }

    return Array.from(map.values());
  }, [accessPolicies, effectivePermissions, personnel, defaultAnalystName]);

  const handlePhAnalystChange = (value: string) => {
    setPhAnalyst(value);
    saveDistilledWaterAnalystPrefs({
      phAnalyst: value,
      chlorineAnalyst,
    });
  };

  const handleChlorineAnalystChange = (value: string) => {
    setChlorineAnalyst(value);
    saveDistilledWaterAnalystPrefs({
      phAnalyst,
      chlorineAnalyst: value,
    });
  };

  const livePh = useMemo(() => evaluatePh(phResult), [phResult]);
  const liveCl = useMemo(() => evaluateChlorine(chlorineResult), [chlorineResult]);
  const liveTpc22 = useMemo(() => evaluateTpc(tpc22Result), [tpc22Result]);
  const liveTpc36 = useMemo(() => evaluateTpc(tpc36Result), [tpc36Result]);
  const liveCond = useMemo(() => evaluateConductivity(cValue), [cValue]);

  const filteredPeriodic = useMemo(
    () => filterPeriodicRecords(store.periodic, { statusFilter, searchQuery }),
    [store.periodic, statusFilter, searchQuery]
  );

  const filteredConductivity = useMemo(
    () => filterConductivityRecords(store.conductivity, { statusFilter, searchQuery }),
    [store.conductivity, statusFilter, searchQuery]
  );

  const activeStats = useMemo(() => {
    if (archiveTab === 'periodic') {
      const passCount = filteredPeriodic.filter((r) => r.overallStatus === 'pass').length;
      return {
        total: filteredPeriodic.length,
        passCount,
        failCount: filteredPeriodic.length - passCount,
      };
    }
    const passCount = filteredConductivity.filter((r) => r.status === 'pass').length;
    return {
      total: filteredConductivity.length,
      passCount,
      failCount: filteredConductivity.length - passCount,
    };
  }, [archiveTab, filteredPeriodic, filteredConductivity]);

  const handleResetPeriodic = () => {
    setPhResult('');
    setChlorineResult('');
    setTpc22Result('');
    setTpc22ReadInfo('');
    setTpc36Result('');
    setTpc36ReadInfo('');
    setPNotes('');
    setPError('');
    setPBanner(null);
  };

  const handleSubmitPeriodic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRecord) return;
    setPError('');
    setPBanner(null);

    const res = buildPeriodicRecord({
      date: pDate,
      phResult,
      phAnalyst,
      chlorineResult,
      chlorineAnalyst,
      tpc22Result,
      tpc22ReadInfo,
      tpc36Result,
      tpc36ReadInfo,
      notes: pNotes,
    });

    if (!res.ok) {
      setPError(res.error);
      return;
    }

    saveDistilledWaterAnalystPrefs({
      phAnalyst: phAnalyst.trim(),
      chlorineAnalyst: chlorineAnalyst.trim(),
    });
    onSavePeriodic(res.record);
    setArchiveTab('periodic');
    if (res.record.overallStatus === 'fail') {
      setPBanner({
        type: 'fail',
        text: 'Đã lưu kết quả kiểm tra nước cất — CÓ CHỈ TIÊU KHÔNG ĐẠT mức chấp nhận. Vui lòng kiểm tra hệ thống cất nước và xử lý khắc phục.',
      });
    } else {
      setPBanner({
        type: 'pass',
        text: 'Đã lưu kết quả kiểm tra định kỳ nước cất — tất cả chỉ tiêu đã nhập đều ĐẠT.',
      });
    }

    setPhResult('');
    setChlorineResult('');
    setTpc22Result('');
    setTpc22ReadInfo('');
    setTpc36Result('');
    setTpc36ReadInfo('');
    setPNotes('');
  };

  const handleSubmitConductivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRecord) return;
    setCError('');
    setCBanner(null);

    const res = buildConductivityRecord({
      date: cDate,
      valueRaw: cValue,
      analyst: cAnalyst,
      notes: cNotes,
    });

    if (!res.ok) {
      setCError(res.error);
      return;
    }

    onSaveConductivity(res.record);
    setArchiveTab('conductivity');
    if (res.record.status === 'fail') {
      setCBanner({
        type: 'fail',
        text: `Đã lưu độ dẫn điện ${formatNumberVi(res.record.value)} µS/cm — KHÔNG ĐẠT (vượt mức ≤ 25 µS/cm ở 25°C).`,
      });
    } else {
      setCBanner({
        type: 'pass',
        text: `Đã lưu độ dẫn điện ${formatNumberVi(res.record.value)} µS/cm — ĐẠT tiêu chí ≤ 25 µS/cm ở 25°C.`,
      });
    }
    setCValue('');
    setCNotes('');
  };

  const handleExportCsv = () => {
    if (store.periodic.length === 0 && store.conductivity.length === 0) return;
    const csv = generateDistilledWaterCsv(store);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `BHVS-003-1-kiem-tra-nuoc-cat-${getTodayDateIso()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const totalSaved = store.periodic.length + store.conductivity.length;

  return (
    <div className="space-y-6" data-testid="distilled-water-panel">
      {/* Unified Header Card */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900">
            Phiếu ghi nhận kiểm soát - Nước dùng cho thử nghiệm vi sinh
          </h2>
          <p className="text-xs text-slate-500">
            Biểu mẫu:{' '}
            <span className="font-mono font-medium text-slate-700">
              {DISTILLED_WATER_FULL_REF}
            </span>
            {' · '}
            Gồm bảng kiểm tra định kỳ (pH, Chlorine, TPC) và nhật ký độ dẫn điện hàng ngày.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="dw-open-print-btn"
            onClick={() => setShowPrintModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            In phiếu A4 ({DISTILLED_WATER_FULL_REF.split(' – ')[0]})
          </button>
        </div>
      </div>

      {/* Section 1: Periodic Check (pH, Chlorine, TPC 22°C, TPC 36°C) */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <form onSubmit={handleSubmitPeriodic} noValidate className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  1. Chỉ tiêu định kỳ (Tuần / Tháng)
                </h3>
                <p className="text-xs text-slate-500">
                  Có thể nhập riêng từng nhóm chỉ tiêu theo lịch thực tế (VD: chỉ pH &amp; Chlorine hàng tuần, hoặc TPC hàng tháng).
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="dw-p-date" className="text-xs font-medium text-slate-700 whitespace-nowrap">
                Ngày kiểm tra
              </label>
              <input
                id="dw-p-date"
                data-testid="dw-p-date"
                type="date"
                disabled={!canRecord}
                value={pDate}
                onChange={(e) => setPDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white disabled:bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
            </div>
          </div>

          <datalist id="dw-personnel-list">
            {authorizedAnalystOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </datalist>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* pH Card */}
            <div className="border border-slate-200 rounded-md p-3.5 space-y-2.5 bg-slate-50/40 flex flex-col">
              <div className="pb-2 border-b border-slate-200/80 space-y-1">
                <div className="text-xs font-semibold text-slate-900">pH</div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    Mức: <strong className="text-slate-700">{DW_CRITERIA.ph.acceptanceText}</strong>
                  </span>
                  <span className="whitespace-nowrap">{DW_CRITERIA.ph.frequencyText}</span>
                </div>
              </div>
              <div>
                <label htmlFor="dw-ph-result" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Kết quả
                </label>
                <input
                  id="dw-ph-result"
                  data-testid="dw-ph-result"
                  type="text"
                  inputMode="decimal"
                  disabled={!canRecord}
                  value={phResult}
                  onChange={(e) => {
                    setPhResult(e.target.value);
                    if (pError) setPError('');
                  }}
                  placeholder="VD: 6,5"
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700"
                />
              </div>
              <div>
                <label htmlFor="dw-ph-analyst" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Người thực hiện
                </label>
                <input
                  id="dw-ph-analyst"
                  type="text"
                  list="dw-personnel-list"
                  disabled={!canRecord}
                  value={phAnalyst}
                  onChange={(e) => handlePhAnalystChange(e.target.value)}
                  placeholder="Chọn từ Phân quyền / nhập tên KTV"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700"
                />
              </div>
              <div data-testid="dw-ph-status" className="pt-0.5 mt-auto flex items-center justify-between">
                <span className="text-[11px] text-slate-500">Đánh giá:</span>
                <StatusInlineBadge status={livePh} />
              </div>
            </div>

            {/* Chlorine Card */}
            <div className="border border-slate-200 rounded-md p-3.5 space-y-2.5 bg-slate-50/40 flex flex-col">
              <div className="pb-2 border-b border-slate-200/80 space-y-1">
                <div className="text-xs font-semibold text-slate-900">Chlorine (ppm)</div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    Mức: <strong className="text-slate-700">{DW_CRITERIA.chlorine.acceptanceText}</strong>
                  </span>
                  <span className="whitespace-nowrap">{DW_CRITERIA.chlorine.frequencyText}</span>
                </div>
              </div>
              <div>
                <label htmlFor="dw-cl-result" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Kết quả
                </label>
                <input
                  id="dw-cl-result"
                  data-testid="dw-cl-result"
                  type="text"
                  disabled={!canRecord}
                  value={chlorineResult}
                  onChange={(e) => {
                    setChlorineResult(e.target.value);
                    if (pError) setPError('');
                  }}
                  placeholder="VD: < 0,1 hoặc 0,05"
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700"
                />
              </div>
              <div>
                <label htmlFor="dw-cl-analyst" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Người thực hiện
                </label>
                <input
                  id="dw-cl-analyst"
                  type="text"
                  list="dw-personnel-list"
                  disabled={!canRecord}
                  value={chlorineAnalyst}
                  onChange={(e) => handleChlorineAnalystChange(e.target.value)}
                  placeholder="Chọn từ Phân quyền / nhập tên KTV"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700"
                />
              </div>
              <div data-testid="dw-cl-status" className="pt-0.5 mt-auto flex items-center justify-between">
                <span className="text-[11px] text-slate-500">Đánh giá:</span>
                <StatusInlineBadge status={liveCl} />
              </div>
            </div>

            {/* TPC 22°C Card */}
            <div className="border border-slate-200 rounded-md p-3.5 space-y-2.5 bg-slate-50/40 flex flex-col">
              <div className="pb-2 border-b border-slate-200/80 space-y-1">
                <div className="text-xs font-semibold text-slate-900">TPC (22 ±2)°C /(68 ± 4) giờ</div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    Mức: <strong className="text-slate-700">{DW_CRITERIA.tpc22.acceptanceText}</strong>
                  </span>
                  <span className="whitespace-nowrap">{DW_CRITERIA.tpc22.frequencyText}</span>
                </div>
              </div>
              <div>
                <label htmlFor="dw-tpc22-result" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Kết quả (CFU/ml)
                </label>
                <input
                  id="dw-tpc22-result"
                  data-testid="dw-tpc22-result"
                  type="text"
                  disabled={!canRecord}
                  value={tpc22Result}
                  onChange={(e) => {
                    setTpc22Result(e.target.value);
                    if (pError) setPError('');
                  }}
                  placeholder="VD: 12, < 1 hoặc KPH"
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700"
                />
              </div>
              <div>
                <label htmlFor="dw-tpc22-read" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Ngày đọc / Người đọc
                </label>
                <input
                  id="dw-tpc22-read"
                  data-testid="dw-tpc22-read"
                  type="text"
                  disabled={!canRecord}
                  value={tpc22ReadInfo}
                  onChange={(e) => setTpc22ReadInfo(e.target.value)}
                  placeholder="VD: 18/12 - An"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700"
                />
              </div>
              <div data-testid="dw-tpc22-status" className="pt-0.5 mt-auto flex items-center justify-between">
                <span className="text-[11px] text-slate-500">Đánh giá:</span>
                <StatusInlineBadge status={liveTpc22} />
              </div>
            </div>

            {/* TPC 36°C Card */}
            <div className="border border-slate-200 rounded-md p-3.5 space-y-2.5 bg-slate-50/40 flex flex-col">
              <div className="pb-2 border-b border-slate-200/80 space-y-1">
                <div className="text-xs font-semibold text-slate-900">TPC (36±2)°C /(44 ± 4) giờ</div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    Mức: <strong className="text-slate-700">{DW_CRITERIA.tpc36.acceptanceText}</strong>
                  </span>
                  <span className="whitespace-nowrap">{DW_CRITERIA.tpc36.frequencyText}</span>
                </div>
              </div>
              <div>
                <label htmlFor="dw-tpc36-result" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Kết quả (CFU/ml)
                </label>
                <input
                  id="dw-tpc36-result"
                  data-testid="dw-tpc36-result"
                  type="text"
                  disabled={!canRecord}
                  value={tpc36Result}
                  onChange={(e) => {
                    setTpc36Result(e.target.value);
                    if (pError) setPError('');
                  }}
                  placeholder="VD: 8, < 1 hoặc KPH"
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700"
                />
              </div>
              <div>
                <label htmlFor="dw-tpc36-read" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Ngày đọc / Người đọc
                </label>
                <input
                  id="dw-tpc36-read"
                  data-testid="dw-tpc36-read"
                  type="text"
                  disabled={!canRecord}
                  value={tpc36ReadInfo}
                  onChange={(e) => setTpc36ReadInfo(e.target.value)}
                  placeholder="VD: 17/12 - An"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-teal-600 focus:border-teal-700"
                />
              </div>
              <div data-testid="dw-tpc36-status" className="pt-0.5 mt-auto flex items-center justify-between">
                <span className="text-[11px] text-slate-500">Đánh giá:</span>
                <StatusInlineBadge status={liveTpc36} />
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-1">
            <div className="flex-1 max-w-xl">
              <label htmlFor="dw-p-notes" className="block text-xs font-medium text-slate-700 mb-1">
                Ghi chú
              </label>
              <input
                id="dw-p-notes"
                type="text"
                disabled={!canRecord}
                value={pNotes}
                onChange={(e) => setPNotes(e.target.value)}
                placeholder="Ghi chú thêm về mẫu nước cất hoặc hành động khắc phục (nếu có)"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={!canRecord}
                onClick={handleResetPeriodic}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Làm mới
              </button>
              <button
                type="submit"
                data-testid="dw-p-save-btn"
                disabled={!canRecord}
                className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
              >
                {canRecord ? 'Lưu kết quả định kỳ' : 'Chỉ xem'}
              </button>
            </div>
          </div>

          {pError && (
            <div role="alert" className="text-xs text-rose-700 font-medium">
              {pError}
            </div>
          )}
          {pBanner && (
            <div
              role="status"
              data-testid="dw-p-banner"
              className={`p-3 rounded-md border text-xs ${
                pBanner.type === 'pass'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {pBanner.text}
            </div>
          )}
        </form>
      </div>

      {/* Section 2: Daily Conductivity Entry */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <form onSubmit={handleSubmitConductivity} noValidate className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <Droplets className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  2. Độ dẫn điện hàng ngày (µS/cm)
                </h3>
                <p className="text-xs text-slate-500">
                  Mức chấp nhận: <strong className="text-slate-800">{DW_CRITERIA.conductivity.acceptanceText}</strong>
                  {' · '}
                  Định kỳ: <strong className="text-slate-700">{DW_CRITERIA.conductivity.frequencyText}</strong>
                </p>
              </div>
            </div>
            <div data-testid="dw-c-live-status" className="shrink-0">
              <StatusInlineBadge status={liveCond.status} />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
            <div className="md:col-span-2">
              <label htmlFor="dw-c-date" className="block text-xs font-medium text-slate-700 mb-1">
                Ngày
              </label>
              <input
                id="dw-c-date"
                data-testid="dw-c-date"
                type="date"
                disabled={!canRecord}
                value={cDate}
                onChange={(e) => setCDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="dw-c-value" className="block text-xs font-medium text-slate-700 mb-1">
                Độ dẫn điện (µS/cm)
              </label>
              <input
                id="dw-c-value"
                data-testid="dw-c-value"
                type="text"
                inputMode="decimal"
                disabled={!canRecord}
                value={cValue}
                onChange={(e) => {
                  setCValue(e.target.value);
                  if (cError) setCError('');
                }}
                placeholder="VD: 12,5 (≤ 25)"
                className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="dw-c-analyst" className="block text-xs font-medium text-slate-700 mb-1">
                Người thực hiện
              </label>
              <input
                id="dw-c-analyst"
                data-testid="dw-c-analyst"
                type="text"
                list="dw-personnel-list"
                disabled={!canRecord}
                value={cAnalyst}
                onChange={(e) => {
                  setCAnalyst(e.target.value);
                  if (cError) setCError('');
                }}
                placeholder="Họ tên KTV"
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="dw-c-notes" className="block text-xs font-medium text-slate-700 mb-1">
                Ghi chú
              </label>
              <input
                id="dw-c-notes"
                data-testid="dw-c-notes"
                type="text"
                disabled={!canRecord}
                value={cNotes}
                onChange={(e) => setCNotes(e.target.value)}
                placeholder="Ghi chú (nếu có)"
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
            </div>

            <div className="md:col-span-2 flex justify-end">
              <button
                type="submit"
                data-testid="dw-c-save-btn"
                disabled={!canRecord}
                className="w-full md:w-auto px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
              >
                {canRecord ? 'Lưu độ dẫn điện' : 'Chỉ xem'}
              </button>
            </div>
          </div>

          {cError && (
            <div role="alert" className="text-xs text-rose-700 font-medium">
              {cError}
            </div>
          )}
          {cBanner && (
            <div
              role="status"
              data-testid="dw-c-banner"
              className={`p-3 rounded-md border text-xs ${
                cBanner.type === 'pass'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {cBanner.text}
            </div>
          )}
        </form>
      </div>

      {/* Saved Archive Section */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Sổ lưu trữ kiểm tra nước cất ({totalSaved} bản ghi)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Đạt: <strong className="text-emerald-700">{activeStats.passCount}</strong>
                <span className="mx-1.5" aria-hidden="true">·</span>
                Không đạt:{' '}
                <strong className={activeStats.failCount > 0 ? 'text-rose-700' : 'text-slate-600'}>
                  {activeStats.failCount}
                </strong>
                <span className="mx-1.5" aria-hidden="true">·</span>
                Biểu mẫu: <span className="font-mono">{DISTILLED_WATER_FULL_REF}</span>
              </p>
            </div>

            <div className="inline-flex p-0.5 bg-slate-100 rounded-md border border-slate-200">
              <button
                type="button"
                data-testid="dw-archive-tab-periodic"
                onClick={() => setArchiveTab('periodic')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  archiveTab === 'periodic'
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Định kỳ ({store.periodic.length})
              </button>
              <button
                type="button"
                data-testid="dw-archive-tab-conductivity"
                onClick={() => setArchiveTab('conductivity')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  archiveTab === 'conductivity'
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Độ dẫn điện ({store.conductivity.length})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm ngày, người thực hiện..."
              aria-label="Tìm kiếm sổ kiểm tra nước cất"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-48"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | DistilledWaterStatus)}
              aria-label="Lọc theo kết quả đạt hay không đạt"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="all">Tất cả kết quả</option>
              <option value="pass">Đạt</option>
              <option value="fail">Không đạt</option>
            </select>
            <button
              type="button"
              disabled={totalSaved === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:border-teal-700 hover:text-teal-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Xuất Excel
            </button>
            <button
              type="button"
              onClick={() => setShowPrintModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              In sổ A4
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {archiveTab === 'periodic' ? (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-3 whitespace-nowrap">Ngày</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">pH (5,0–7,5)</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Chlorine (&lt;0,1 ppm)</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">TPC 22°C/68h</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">TPC 36°C/44h</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap">Kết luận</th>
                  <th className="py-2.5 px-3 min-w-[140px]">Ghi chú</th>
                  {canDelete && <th className="py-2.5 px-2 w-10" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPeriodic.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canDelete ? 8 : 7}
                      className="py-8 px-4 text-center text-slate-500"
                    >
                      Chưa có kết quả định kỳ nào được lưu. Nhập số liệu pH, Chlorine hoặc TPC ở mục 1 phía trên.
                    </td>
                  </tr>
                ) : (
                  filteredPeriodic.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                        {formatDateShortVi(rec.date)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {rec.phResult ? (
                          <div>
                            <span
                              className={`font-mono font-semibold ${
                                rec.phStatus === 'fail' ? 'text-rose-700' : 'text-emerald-700'
                              }`}
                            >
                              {rec.phResult}
                            </span>
                            {rec.phAnalyst && (
                              <div className="text-[11px] text-slate-500">{rec.phAnalyst}</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {rec.chlorineResult ? (
                          <div>
                            <span
                              className={`font-mono font-semibold ${
                                rec.chlorineStatus === 'fail' ? 'text-rose-700' : 'text-emerald-700'
                              }`}
                            >
                              {rec.chlorineResult}
                            </span>
                            {rec.chlorineAnalyst && (
                              <div className="text-[11px] text-slate-500">{rec.chlorineAnalyst}</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {rec.tpc22Result ? (
                          <div>
                            <span
                              className={`font-mono font-semibold ${
                                rec.tpc22Status === 'fail' ? 'text-rose-700' : 'text-emerald-700'
                              }`}
                            >
                              {rec.tpc22Result} CFU/ml
                            </span>
                            {rec.tpc22ReadInfo && (
                              <div className="text-[11px] text-slate-500">{rec.tpc22ReadInfo}</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {rec.tpc36Result ? (
                          <div>
                            <span
                              className={`font-mono font-semibold ${
                                rec.tpc36Status === 'fail' ? 'text-rose-700' : 'text-emerald-700'
                              }`}
                            >
                              {rec.tpc36Result} CFU/ml
                            </span>
                            {rec.tpc36ReadInfo && (
                              <div className="text-[11px] text-slate-500">{rec.tpc36ReadInfo}</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-center font-semibold whitespace-nowrap ${
                          rec.overallStatus === 'pass' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {rec.overallStatus === 'pass' ? 'Đạt' : 'Không đạt'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{rec.notes || '—'}</td>
                      {canDelete && (
                        <td className="py-2.5 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => onDeletePeriodic(rec.id)}
                            aria-label={`Xóa bản ghi định kỳ ngày ${formatDateShortVi(rec.date)}`}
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
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-3 whitespace-nowrap">Ngày</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Độ dẫn điện (µS/cm)
                  </th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap">
                    Đánh giá (≤ 25)
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Người thực hiện</th>
                  <th className="py-2.5 px-3 min-w-[160px]">Ghi chú</th>
                  {canDelete && <th className="py-2.5 px-2 w-10" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredConductivity.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canDelete ? 6 : 5}
                      className="py-8 px-4 text-center text-slate-500"
                    >
                      Chưa có số đo độ dẫn điện nào được lưu. Nhập số liệu ở mục 2 phía trên.
                    </td>
                  </tr>
                ) : (
                  filteredConductivity.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                        {formatDateShortVi(rec.date)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                          rec.status === 'pass' ? 'text-slate-900' : 'text-rose-700'
                        }`}
                      >
                        {formatNumberVi(rec.value, 2)} µS/cm
                      </td>
                      <td
                        className={`py-2.5 px-3 text-center font-semibold whitespace-nowrap ${
                          rec.status === 'pass' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {rec.status === 'pass' ? 'Đạt' : 'Không đạt'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">
                        {rec.analyst}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{rec.notes || '—'}</td>
                      {canDelete && (
                        <td className="py-2.5 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => onDeleteConductivity(rec.id)}
                            aria-label={`Xóa bản ghi độ dẫn điện ngày ${formatDateShortVi(rec.date)}`}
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
          )}
        </div>
      </section>

      {showPrintModal && (
        <DistilledWaterPrintModal
          store={store}
          onClose={() => setShowPrintModal(false)}
        />
      )}
    </div>
  );
}
