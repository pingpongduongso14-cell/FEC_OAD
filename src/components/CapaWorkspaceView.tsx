import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
} from 'lucide-react';
import {
  AIR_DISINFECTION_OPTIONS,
  CATEGORY_LABELS,
  CHEM_CORRECTION_OPTIONS,
  LAB_TYPE_LABELS,
  SURFACE_CORRECTION_OPTIONS,
  UV_CORRECTION_OPTIONS,
} from '../domain/isoRules';
import { canEditCapaForPermissions } from '../domain/governanceData';
import {
  CapaStatus,
  CapaTicket,
  EffectivePermissions,
  LabAreaConfig,
  MonitoringCategory,
} from '../domain/types';

interface CapaWorkspaceViewProps {
  capas: CapaTicket[];
  areas?: LabAreaConfig[];
  effectivePermissions?: EffectivePermissions;
  initialCapaId?: string;
  canUpdateCapa?: boolean;
  canCloseCapa?: boolean;
  onUpdateCapa: (
    capaId: string,
    patch: Partial<
      Pick<
        CapaTicket,
        | 'status'
        | 'selectedAction'
        | 'rootCause'
        | 'retestResult'
        | 'assignee'
        | 'verifiedBy'
        | 'dueDate'
        | 'closedAt'
      >
    >
  ) => Promise<void>;
}

const STATUS_LABELS: Record<CapaStatus, string> = {
  open: 'Mới phát hiện',
  in_progress: 'Đang khắc phục',
  retesting: 'Chờ tái kiểm',
  closed: 'Đã đóng (Đạt)',
};

function getPresetActions(category: MonitoringCategory, defaultRecommended: string): string[] {
  if (category === 'air_micro') return AIR_DISINFECTION_OPTIONS;
  if (category === 'surface_micro') return SURFACE_CORRECTION_OPTIONS;
  if (category === 'uv_efficacy') return UV_CORRECTION_OPTIONS;
  if (category === 'chem_comfort') return CHEM_CORRECTION_OPTIONS;
  return [
    defaultRecommended,
    'Kiểm tra hệ thống điều hòa HVAC / máy hút ẩm, ghi nhận tái kiểm sau 30 phút',
    'Đánh giá ảnh hưởng đến kết quả thử nghiệm và báo cáo Trưởng Labo theo ISO 17025 §7.10',
  ];
}

export function CapaWorkspaceView({
  capas,
  areas = [],
  effectivePermissions,
  initialCapaId,
  canUpdateCapa = true,
  canCloseCapa = true,
  onUpdateCapa,
}: CapaWorkspaceViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | CapaStatus>('all');
  const [selectedId, setSelectedId] = useState<string>(
    initialCapaId || capas[0]?.id || ''
  );

  useEffect(() => {
    if (initialCapaId && capas.some((c) => c.id === initialCapaId)) {
      setSelectedId(initialCapaId);
      setStatusFilter('all');
    }
  }, [initialCapaId, capas]);

  const filteredCapas = useMemo(() => {
    if (statusFilter === 'all') return capas;
    return capas.filter((c) => c.status === statusFilter);
  }, [capas, statusFilter]);

  const activeCapa = useMemo(() => {
    return (
      capas.find((c) => c.id === selectedId) ||
      filteredCapas[0] ||
      capas[0] ||
      null
    );
  }, [capas, filteredCapas, selectedId]);

  // Editor state synced with selected ticket
  const [nextStatus, setNextStatus] = useState<CapaStatus>('open');
  const [selectedAction, setSelectedAction] = useState<string>('');
  const [rootCause, setRootCause] = useState<string>('');
  const [retestResult, setRetestResult] = useState<string>('');
  const [assignee, setAssignee] = useState<string>('');
  const [verifiedBy, setVerifiedBy] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    if (!activeCapa) return;
    setNextStatus(activeCapa.status);
    setSelectedAction(activeCapa.selectedAction || activeCapa.recommendedAction);
    setRootCause(activeCapa.rootCause);
    setRetestResult(activeCapa.retestResult);
    setAssignee(activeCapa.assignee);
    setVerifiedBy(activeCapa.verifiedBy);
    setDueDate(activeCapa.dueDate);
    setErrorMsg('');
    setSuccessMsg('');
  }, [activeCapa?.id, activeCapa?.status]);

  const presetOptions = useMemo(() => {
    if (!activeCapa) return [];
    return getPresetActions(activeCapa.category, activeCapa.recommendedAction);
  }, [activeCapa]);

  const canEditTicket = (capa: CapaTicket | null): boolean => {
    if (!capa || !canUpdateCapa || capa.status === 'closed') return false;
    if (!effectivePermissions) return true;
    return canEditCapaForPermissions(capa, areas, effectivePermissions);
  };

  const canEditActiveCapa = canEditTicket(activeCapa);
  const isScopeReadOnlyCapa = Boolean(
    activeCapa && canUpdateCapa && activeCapa.status !== 'closed' && !canEditActiveCapa
  );

  const handleSaveCapa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCapa) return;
    setErrorMsg('');
    setSuccessMsg('');

    if (!canUpdateCapa) {
      setErrorMsg('Vai trò hiện tại ở chế độ chỉ xem, không có quyền cập nhật phiếu CAPA.');
      return;
    }

    if (activeCapa.status === 'closed') {
      setErrorMsg('Phiếu CAPA đã đóng và khóa theo quy định ISO 17025.');
      return;
    }

    if (!canEditActiveCapa) {
      setErrorMsg('Phiếu CAPA này thuộc hạng mục/khu vực ngoài phạm vi phân quyền (chế độ chỉ xem).');
      return;
    }

    if (nextStatus === 'closed') {
      if (!canCloseCapa) {
        setErrorMsg('Chỉ Quản trị, QA hoặc Trưởng phòng mới có quyền phê duyệt đóng CAPA.');
        return;
      }
      if (!selectedAction.trim()) {
        setErrorMsg('Cần ghi rõ biện pháp khắc phục đã thực hiện trước khi đóng CAPA.');
        return;
      }
      if (!retestResult.trim()) {
        setErrorMsg('Cần nhập kết quả kiểm tra lại (xác minh hiệu lực) trước khi đóng CAPA.');
        return;
      }
    }

    setSaving(true);
    try {
      const closedAt =
        nextStatus === 'closed' ? new Date().toISOString().slice(0, 10) : '';
      await onUpdateCapa(activeCapa.id, {
        status: nextStatus,
        selectedAction: selectedAction.trim(),
        rootCause: rootCause.trim(),
        retestResult: retestResult.trim(),
        assignee: assignee.trim(),
        verifiedBy: verifiedBy.trim() || (nextStatus === 'closed' ? 'Trưởng Labo' : ''),
        dueDate: dueDate.trim(),
        ...(nextStatus === 'closed' ? { closedAt } : {}),
      });
      setSuccessMsg(
        nextStatus === 'closed'
          ? `Đã đóng phiếu ${activeCapa.id} và khóa hồ sơ xác minh hiệu lực.`
          : `Đã cập nhật tiến độ xử lý phiếu ${activeCapa.id}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể cập nhật phiếu CAPA.');
    } finally {
      setSaving(false);
    }
  };

  const counts = useMemo(
    () => ({
      all: capas.length,
      open: capas.filter((c) => c.status === 'open').length,
      in_progress: capas.filter((c) => c.status === 'in_progress').length,
      retesting: capas.filter((c) => c.status === 'retesting').length,
      closed: capas.filter((c) => c.status === 'closed').length,
    }),
    [capas]
  );

  return (
    <div className="space-y-6">
      {/* Status Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/80">
          {(
            [
              ['all', `Tất cả (${counts.all})`],
              ['open', `Mới phát hiện (${counts.open})`],
              ['in_progress', `Đang khắc phục (${counts.in_progress})`],
              ['retesting', `Chờ tái kiểm (${counts.retesting})`],
              ['closed', `Đã đóng (${counts.closed})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="text-xs text-slate-500">
          Chuẩn áp dụng: <span className="font-mono text-slate-700">ISO/IEC 17025 §7.10 &amp; §8.7 · HDVS 002</span>
        </div>
      </div>

      {/* Master-Detail Split CAPA Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <div
          className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden"
          data-testid="capa-ticket-list"
        >
          <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
            Danh sách cảnh báo &amp; phiếu khắc phục ({filteredCapas.length})
          </div>
          {filteredCapas.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Không có phiếu CAPA nào trong trạng thái này.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
              {filteredCapas.map((capa) => {
                const isSelected = activeCapa?.id === capa.id;
                return (
                  <button
                    key={capa.id}
                    type="button"
                    onClick={() => setSelectedId(capa.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors block ${
                      isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900">
                        {capa.id}
                      </span>
                      <span
                        className={`text-xs font-medium whitespace-nowrap ${
                          capa.status === 'closed'
                            ? 'text-emerald-700'
                            : capa.severity === 'critical'
                            ? 'text-rose-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {capa.status === 'closed'
                          ? '● Đã đóng'
                          : capa.severity === 'critical'
                          ? '✖ Khẩn cấp'
                          : '▲ Ưu tiên cao'}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-medium text-slate-900 truncate">
                      {capa.areaName}
                    </div>
                    <div className="mt-1 text-xs text-slate-600 line-clamp-2">
                      {capa.deviationSummary}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-mono">
                      <span>{capa.formCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>{STATUS_LABELS[capa.status]}</span>
                      <span aria-hidden="true">·</span>
                      <span>Hạn: {capa.dueDate || '—'}</span>
                      {canUpdateCapa && capa.status !== 'closed' && !canEditTicket(capa) && (
                        <span className="ml-auto inline-flex items-center gap-1 font-sans text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                          <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                          Chỉ xem
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Detail & Resolution Form */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
          {!activeCapa ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Chọn một phiếu CAPA ở cột bên trái để xem chi tiết và thực hiện khắc phục.
            </div>
          ) : (
            <form onSubmit={handleSaveCapa} className="space-y-5">
              {/* Ticket Header */}
              <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                    <span className="font-semibold text-slate-900">{activeCapa.id}</span>
                    <span aria-hidden="true">·</span>
                    <span>{LAB_TYPE_LABELS[activeCapa.labType]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeCapa.formCode}</span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 mt-1">
                    {activeCapa.areaName}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Hạng mục: {CATEGORY_LABELS[activeCapa.category]} · Bản ghi gốc:{' '}
                    <span className="font-mono">{activeCapa.logId}</span>
                  </p>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0">
                  {activeCapa.status === 'closed' ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700">
                      <CheckCircle2 className="w-4 h-4" />
                      Đã đóng &amp; xác minh
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-rose-700">
                      <AlertTriangle className="w-4 h-4" />
                      {STATUS_LABELS[activeCapa.status]}
                    </span>
                  )}
                </div>
              </div>

              {/* Deviation & SOP Recommendation Box */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-2 text-sm">
                <div>
                  <span className="text-xs font-semibold text-slate-500 block">
                    Nội dung vượt ngưỡng phát hiện
                  </span>
                  <p className="text-rose-800 font-medium mt-0.5">{activeCapa.deviationSummary}</p>
                </div>
                <div className="pt-2 border-t border-slate-200/80">
                  <span className="text-xs font-semibold text-slate-500 block">
                    Khuyến nghị chuẩn theo HDVS 001 / HDHH 001
                  </span>
                  <p className="text-slate-800 text-xs mt-0.5 leading-relaxed">
                    {activeCapa.recommendedAction}
                  </p>
                </div>
              </div>

              {activeCapa.status === 'closed' && (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-md flex items-center gap-2.5 text-xs text-emerald-900">
                  <Lock className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    Phiếu CAPA đã được đóng ngày <span className="font-mono font-semibold">{activeCapa.closedAt}</span>{' '}
                    và khóa chỉnh sửa để đảm bảo tính toàn vẹn hồ sơ đánh giá ISO/IEC 17025.
                  </span>
                </div>
              )}

              {isScopeReadOnlyCapa && (
                <div
                  data-testid="capa-readonly-banner"
                  className="p-3.5 bg-amber-50 border border-amber-200 rounded-md flex items-center gap-2.5 text-xs text-amber-900"
                >
                  <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>
                    Phiếu CAPA này thuộc hạng mục hoặc khu vực chưa được phân quyền — bạn chỉ có thể <strong>xem</strong> thông tin chi tiết, không thể điều chỉnh.
                  </span>
                </div>
              )}

              {/* SOP Quick-Pick Corrective Actions */}
              {canEditActiveCapa && (
                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-2">
                    Chọn nhanh phương án khắc phục theo quy trình SOP:
                  </span>
                  <div className="space-y-1.5">
                    {presetOptions.map((opt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedAction(opt)}
                        className={`w-full text-left px-3 py-2 text-xs rounded border transition-colors ${
                          selectedAction === opt
                            ? 'bg-teal-50 border-teal-600 text-teal-900 font-medium'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        {idx + 1}. {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Root Cause & Action Details */}
              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label htmlFor="capa-rootcause" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Phân tích nguyên nhân gốc rễ (Root Cause Analysis)
                  </label>
                  <textarea
                    id="capa-rootcause"
                    rows={2}
                    disabled={!canEditActiveCapa}
                    value={rootCause}
                    onChange={(e) => setRootCause(e.target.value)}
                    placeholder="Ghi nhận nguyên nhân gây vượt ngưỡng (thiết bị, quy trình vệ sinh, mật độ thao tác...)"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-600"
                  />
                </div>

                <div>
                  <label htmlFor="capa-action" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Biện pháp khắc phục đã triển khai
                  </label>
                  <textarea
                    id="capa-action"
                    rows={2}
                    disabled={!canEditActiveCapa}
                    value={selectedAction}
                    onChange={(e) => setSelectedAction(e.target.value)}
                    placeholder="Mô tả hành động khắc phục cụ thể đã thực hiện..."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-600"
                  />
                </div>

                <div>
                  <label htmlFor="capa-retest" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Kết quả đo kiểm tra lại &amp; Xác minh hiệu lực (Bắt buộc khi đóng CAPA)
                  </label>
                  <input
                    id="capa-retest"
                    type="text"
                    disabled={!canEditActiveCapa}
                    value={retestResult}
                    onChange={(e) => setRetestResult(e.target.value)}
                    placeholder="Ví dụ: Tái kiểm đạt 95.4% diệt khuẩn sau thay bóng UV mới / Độ ẩm kho giảm còn 54.0% RH"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-600"
                  />
                </div>
              </div>

              {/* Workflow & Ownership Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                <div>
                  <label htmlFor="capa-status" className="block text-xs font-medium text-slate-700 mb-1.5 whitespace-nowrap">
                    Trạng thái xử lý
                  </label>
                  <select
                    id="capa-status"
                    disabled={!canEditActiveCapa}
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as CapaStatus)}
                    className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-500"
                  >
                    <option value="open">Mới phát hiện</option>
                    <option value="in_progress">Đang khắc phục</option>
                    <option value="retesting">Chờ tái kiểm</option>
                    <option value="closed" disabled={!canCloseCapa}>
                      {canCloseCapa ? 'Đã đóng (Đạt)' : 'Đã đóng (Cần quyền QA/Trưởng phòng)'}
                    </option>
                  </select>
                </div>

                <div>
                  <label htmlFor="capa-assignee" className="block text-xs font-medium text-slate-700 mb-1.5 whitespace-nowrap">
                    Người phụ trách
                  </label>
                  <input
                    id="capa-assignee"
                    type="text"
                    disabled={!canEditActiveCapa}
                    value={assignee}
                    onChange={(e) => setAssignee(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>

                <div>
                  <label htmlFor="capa-verifier" className="block text-xs font-medium text-slate-700 mb-1.5 whitespace-nowrap">
                    Trưởng Labo phê duyệt
                  </label>
                  <input
                    id="capa-verifier"
                    type="text"
                    disabled={!canEditActiveCapa}
                    value={verifiedBy}
                    onChange={(e) => setVerifiedBy(e.target.value)}
                    placeholder="Nhập họ tên người xác nhận"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>

                <div>
                  <label htmlFor="capa-due" className="block text-xs font-medium text-slate-700 mb-1.5 whitespace-nowrap">
                    Hạn hoàn thành
                  </label>
                  <input
                    id="capa-due"
                    type="date"
                    disabled={!canEditActiveCapa}
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>
              </div>

              {errorMsg && (
                <div role="alert" className="text-xs font-medium text-rose-700">
                  {errorMsg}
                </div>
              )}
              {successMsg && (
                <div role="status" className="text-xs font-medium text-emerald-700">
                  {successMsg}
                </div>
              )}

              {activeCapa.status !== 'closed' && (
                <div className="pt-2 flex items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    Tạo lúc {activeCapa.createdAtIso.replace('T', ' ').slice(0, 16)}
                  </div>
                  <button
                    type="submit"
                    disabled={saving || !canEditActiveCapa}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
                  >
                    <ClipboardCheck className="w-4 h-4" />
                    {!canEditActiveCapa
                      ? isScopeReadOnlyCapa
                        ? 'Chỉ xem (Ngoài phạm vi)'
                        : 'Chế độ chỉ xem'
                      : saving
                      ? 'Đang lưu...'
                      : 'Cập nhật phiếu CAPA'}
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
