import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Edit3,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  Unlock,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  ACCESS_ROLE_DESCRIPTIONS,
  ACCESS_ROLE_LABELS,
  ALL_LABO_CODES,
  resolveEffectivePermissions,
  validateAccessPolicyDraft,
} from '../domain/governanceData';
import { resolvePersonnelLabScopes } from '../domain/catalogData';
import {
  AccessPolicy,
  AccessRole,
  AppTab,
  EffectivePermissions,
  LaboCode,
  LabPersonnelItem,
} from '../domain/types';

interface AccessControlViewProps {
  currentUserEmail: string | null;
  currentUserName: string | null;
  isCloudMode: boolean;
  accessPolicies: AccessPolicy[];
  personnel: LabPersonnelItem[];
  activeRoleOverride: AccessRole | null;
  effectivePermissions: EffectivePermissions;
  onSetRoleOverride: (role: AccessRole | null) => void;
  onUpsertPolicy: (policy: AccessPolicy) => Promise<void>;
  onDeletePolicy: (policyId: string) => Promise<void>;
  onSignInGoogle: () => Promise<unknown>;
  onNavigate: (tab: AppTab) => void;
  onNotify: (msg: string) => void;
}

const ROLE_ORDER: AccessRole[] = ['admin', 'qa_manager', 'lab_manager', 'analyst', 'viewer'];

export function AccessControlView({
  currentUserEmail,
  currentUserName,
  isCloudMode,
  accessPolicies,
  personnel,
  activeRoleOverride,
  effectivePermissions,
  onSetRoleOverride,
  onUpsertPolicy,
  onDeletePolicy,
  onSignInGoogle,
  onNavigate,
  onNotify,
}: AccessControlViewProps) {
  const [roleFilter, setRoleFilter] = useState<'all' | AccessRole>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [personnelCode, setPersonnelCode] = useState('');
  const [role, setRole] = useState<AccessRole>('analyst');
  const [allowedLabos, setAllowedLabos] = useState<LaboCode[]>(['VSCĐ']);
  const [active, setActive] = useState(true);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const filteredPolicies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accessPolicies.filter((p) => {
      if (roleFilter !== 'all' && p.role !== roleFilter) return false;
      if (!q) return true;
      return (
        p.email.toLowerCase().includes(q) ||
        p.displayName.toLowerCase().includes(q) ||
        p.personnelCode.toLowerCase().includes(q)
      );
    });
  }, [accessPolicies, roleFilter, searchQuery]);

  const activeCount = useMemo(
    () => accessPolicies.filter((p) => p.active).length,
    [accessPolicies]
  );

  const handlePickPersonnel = (personId: string) => {
    const found = personnel.find((p) => p.id === personId);
    if (!found) return;
    setDisplayName(found.fullName);
    setPersonnelCode(found.code);
    const scopeLabos = resolvePersonnelLabScopes(found);

    if (found.role === 'qa_manager' || found.role === 'deputy_head') {
      setRole('qa_manager');
      setAllowedLabos(scopeLabos);
    } else if (found.role === 'lab_manager' || found.role === 'head_of_dept') {
      setRole('lab_manager');
      setAllowedLabos(scopeLabos);
    } else if (found.role === 'labo_head') {
      setRole('lab_manager');
      setAllowedLabos(scopeLabos);
    } else {
      setRole('analyst');
      setAllowedLabos(scopeLabos);
    }
  };

  const toggleLabo = (code: LaboCode) => {
    setAllowedLabos((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const resetForm = () => {
    setEditingId(null);
    setEmail('');
    setDisplayName('');
    setPersonnelCode('');
    setRole('analyst');
    setAllowedLabos(['VSCĐ']);
    setActive(true);
    setNotes('');
    setFormError(null);
  };

  const handleEditPolicy = (policy: AccessPolicy) => {
    setEditingId(policy.id);
    setEmail(policy.email);
    setDisplayName(policy.displayName);
    setPersonnelCode(policy.personnelCode);
    setRole(policy.role);
    setAllowedLabos(policy.allowedLabos);
    setActive(policy.active);
    setNotes(policy.notes);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!effectivePermissions.canManageAccess) {
      setFormError('Chỉ Quản trị hệ thống (Admin) mới được phép thay đổi danh sách phân quyền.');
      return;
    }

    const res = validateAccessPolicyDraft(
      {
        id: editingId || undefined,
        email,
        displayName,
        personnelCode,
        role,
        allowedLabos,
        active,
        notes,
      },
      accessPolicies
    );

    if (!res.ok) {
      setFormError(res.error);
      return;
    }

    setSaving(true);
    try {
      await onUpsertPolicy(res.policy);
      onNotify(
        editingId
          ? `Đã cập nhật phân quyền cho ${res.policy.email}.`
          : `Đã cấp quyền đăng nhập cho ${res.policy.email} (${ACCESS_ROLE_LABELS[res.policy.role]}).`
      );
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (policy: AccessPolicy) => {
    if (!effectivePermissions.canManageAccess) return;
    await onUpsertPolicy({
      ...policy,
      active: !policy.active,
      updatedAtIso: new Date().toISOString(),
    });
    onNotify(
      policy.active
        ? `Đã tạm khóa quyền truy cập của ${policy.email}.`
        : `Đã kích hoạt lại quyền truy cập cho ${policy.email}.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Live Session Banner + Role Preview Linkage */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <ShieldCheck className="w-5 h-5 text-teal-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              Phân quyền đăng nhập & Liên kết vai trò ứng dụng FEC
            </h2>
          </div>
          <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              Phiên hiện tại:{' '}
              <strong className="text-slate-900">
                {isCloudMode
                  ? `${currentUserName || 'Google'} (${currentUserEmail})`
                  : 'Chế độ cục bộ (Quản trị mặc định)'}
              </strong>
            </span>
            <span className="text-slate-300">|</span>
            <span>
              Vai trò hiệu lực:{' '}
              <strong className="text-teal-800">{effectivePermissions.roleLabel}</strong>
            </span>
            <span className="text-slate-300">|</span>
            <span>
              Labo được phép:{' '}
              <strong className="font-mono text-slate-800">
                {effectivePermissions.allowedLabos.join(', ')}
              </strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2">
            <label htmlFor="role-preview-select" className="text-xs font-medium text-slate-600">
              Kiểm thử vai trò:
            </label>
            <select
              id="role-preview-select"
              value={activeRoleOverride || 'auto'}
              onChange={(e) => {
                const val = e.target.value;
                onSetRoleOverride(val === 'auto' ? null : (val as AccessRole));
              }}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
            >
              <option value="auto">Theo tài khoản đăng nhập</option>
              {ROLE_ORDER.map((r) => (
                <option key={r} value={r}>
                  {ACCESS_ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>

          {!isCloudMode && (
            <button
              type="button"
              onClick={() => void onSignInGoogle()}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md"
            >
              Đăng nhập Google
            </button>
          )}
        </div>
      </section>

      {/* Summary KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Tổng tài khoản phân quyền</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {accessPolicies.length}
          </div>
          <div className="mt-1 text-[11px] text-teal-700">{activeCount} đang hoạt động</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Quản trị & QA / Trưởng phòng</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {
              accessPolicies.filter((p) =>
                ['admin', 'qa_manager', 'lab_manager'].includes(p.role)
              ).length
            }
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Có quyền phê duyệt & đóng CAPA</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Kỹ thuật viên thử nghiệm</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {accessPolicies.filter((p) => p.role === 'analyst').length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Phân phạm vi theo 4 Labo chuẩn</div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('catalog')}
          className="text-left bg-white border border-slate-200 hover:border-teal-600 rounded-lg p-4 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Nhân sự phòng TN liên kết</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-teal-700" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {personnel.length}
          </div>
          <div className="mt-1 text-[11px] text-teal-700">Mở Danh mục Nhân sự</div>
        </button>
      </section>

      {/* Authorized Accounts Table — Full Width so Status & Actions never clip */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-teal-700" />
            Danh sách tài khoản được phép truy cập ({filteredPolicies.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm email hoặc họ tên..."
              aria-label="Tìm tài khoản phân quyền"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-48 focus:outline-none focus:border-teal-700"
            />
            <select
              aria-label="Lọc theo vai trò"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | AccessRole)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
            >
              <option value="all">Tất cả vai trò</option>
              {ROLE_ORDER.map((r) => (
                <option key={r} value={r}>
                  {ACCESS_ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">Tài khoản & Cán bộ</th>
                <th className="py-2 px-3 font-medium">Vai trò</th>
                <th className="py-2 px-3 font-medium">Phạm vi Labo</th>
                <th className="py-2 px-3 font-medium">Trạng thái</th>
                <th className="py-2 pl-3 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPolicies.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-slate-900">{p.displayName}</div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] text-slate-500">{p.email}</span>
                      {p.personnelCode && (
                        <span className="font-mono text-[10px] text-teal-700">· {p.personnelCode}</span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-800 font-medium whitespace-nowrap">
                    {ACCESS_ROLE_LABELS[p.role]}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                    {p.allowedLabos.join(', ')}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                        p.active ? 'text-teal-700' : 'text-rose-700'
                      }`}
                    >
                      {p.active ? 'Hoạt động' : 'Tạm khóa'}
                    </span>
                  </td>
                  <td className="py-2.5 pl-3 text-right whitespace-nowrap space-x-1">
                    <button
                      type="button"
                      onClick={() => handleEditPolicy(p)}
                      disabled={!effectivePermissions.canManageAccess}
                      aria-label={`Sửa quyền ${p.email}`}
                      className="p-1.5 text-slate-500 hover:text-teal-700 disabled:opacity-40"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(p)}
                      disabled={!effectivePermissions.canManageAccess}
                      aria-label={p.active ? `Khóa ${p.email}` : `Mở khóa ${p.email}`}
                      className="p-1.5 text-slate-500 hover:text-amber-700 disabled:opacity-40"
                    >
                      {p.active ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeletePolicy(p.id)}
                      disabled={
                        !effectivePermissions.canManageAccess ||
                        p.email.toLowerCase() === 'pingpongduongso14@gmail.com'
                      }
                      aria-label={`Xóa ${p.email}`}
                      className="p-1.5 text-slate-400 hover:text-rose-700 disabled:opacity-30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Form: Add / Edit Authorized Login Policy */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <UserCheck className="w-4 h-4 text-teal-700" />
            {editingId ? 'Cập nhật phân quyền tài khoản' : 'Cấp quyền đăng nhập mới'}
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              Hủy sửa
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="acc-pick-staff"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Chọn nhanh từ Danh mục Nhân sự FEC (tùy chọn)
                </label>
                <select
                  id="acc-pick-staff"
                  defaultValue=""
                  onChange={(e) => handlePickPersonnel(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
                >
                  <option value="">-- Liên kết hồ sơ nhân sự phòng thử nghiệm --</option>
                  {personnel.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} · {p.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="acc-email" className="block text-xs font-medium text-slate-700 mb-1">
                  Email đăng nhập Google
                </label>
                <input
                  id="acc-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ktv.vi-sinh@fec-lab.vn"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="acc-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Họ và tên cán bộ
                  </label>
                  <input
                    id="acc-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="KTV. Nguyễn Văn A"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label htmlFor="acc-code" className="block text-xs font-medium text-slate-700 mb-1">
                    Mã nhân sự
                  </label>
                  <input
                    id="acc-code"
                    type="text"
                    value={personnelCode}
                    onChange={(e) => setPersonnelCode(e.target.value)}
                    placeholder="NV-VS-04"
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="acc-role" className="block text-xs font-medium text-slate-700 mb-1">
                  Vai trò phân quyền
                </label>
                <select
                  id="acc-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as AccessRole)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                >
                  {ROLE_ORDER.map((r) => (
                    <option key={r} value={r}>
                      {ACCESS_ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">{ACCESS_ROLE_DESCRIPTIONS[role]}</p>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  Phạm vi Labo được phép thao tác
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {ALL_LABO_CODES.map((code) => {
                    const checked = allowedLabos.includes(code);
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => toggleLabo(code)}
                        className={`px-2.5 py-1.5 text-xs font-mono font-semibold rounded-md border transition-colors ${
                          checked
                            ? 'bg-teal-50 border-teal-600 text-teal-900'
                            : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                        }`}
                      >
                        {code}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="acc-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Ghi chú phân công
                </label>
                <input
                  id="acc-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ví dụ: Phụ trách ghi nhận ca sáng phòng VSCĐ..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>
          </div>

          {formError && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">
              {formError}
            </p>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-100">
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
              />
              Kích hoạt quyền đăng nhập ngay
            </label>

            <button
              type="submit"
              disabled={saving || !effectivePermissions.canManageAccess}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              {saving
                ? 'Đang lưu...'
                : editingId
                ? 'Lưu thay đổi phân quyền'
                : 'Thêm tài khoản được phân quyền'}
            </button>
          </div>
        </form>
      </section>

      {/* RBAC Matrix Table Linked to FEC Modules */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Ma trận phân quyền chức năng trên ứng dụng FEC (ISO/IEC 17025)
            </h3>
            <p className="text-xs text-slate-500">
              Quy định rõ quyền hạn từng vai trò trên toàn bộ các phân hệ của ứng dụng.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('monitoring')}
              className="text-teal-700 hover:underline font-medium"
            >
              Mở Ghi nhận đo
            </button>
            <button
              type="button"
              onClick={() => onNavigate('sheets')}
              className="text-teal-700 hover:underline font-medium"
            >
              Mở Google Sheets
            </button>
            <button
              type="button"
              onClick={() => onNavigate('backup')}
              className="text-teal-700 hover:underline font-medium"
            >
              Mở Sao lưu & Xuất bản
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">Vai trò</th>
                <th className="py-2 px-2 text-center font-medium">Ghi nhận đo</th>
                <th className="py-2 px-2 text-center font-medium">Xóa bản ghi</th>
                <th className="py-2 px-2 text-center font-medium">Cập nhật CAPA</th>
                <th className="py-2 px-2 text-center font-medium">Đóng CAPA</th>
                <th className="py-2 px-2 text-center font-medium">Danh mục</th>
                <th className="py-2 px-2 text-center font-medium">Báo cáo</th>
                <th className="py-2 px-2 text-center font-medium">Google Sheets</th>
                <th className="py-2 px-2 text-center font-medium">Sao lưu & Xuất bản</th>
                <th className="py-2 pl-2 text-center font-medium">Phân quyền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ROLE_ORDER.map((r) => {
                const perms = resolveEffectivePermissions(r);
                const isCurrent = effectivePermissions.role === r;
                const cells = [
                  perms.canRecordLogs,
                  perms.canDeleteLogs,
                  perms.canUpdateCapa,
                  perms.canCloseCapa,
                  perms.canManageCatalog,
                  perms.canExportReports,
                  perms.canSyncSheets,
                  perms.canBackupPublish,
                  perms.canManageAccess,
                ];
                return (
                  <tr
                    key={r}
                    className={isCurrent ? 'bg-teal-50/60' : 'hover:bg-slate-50'}
                  >
                    <td className="py-2.5 pr-3 font-semibold text-slate-900 whitespace-nowrap">
                      {ACCESS_ROLE_LABELS[r]}
                      {isCurrent && (
                        <span className="ml-2 text-[10px] font-mono text-teal-800 uppercase">
                          (Đang áp dụng)
                        </span>
                      )}
                    </td>
                    {cells.map((allowed, idx) => (
                      <td key={idx} className="py-2.5 px-2 text-center">
                        {allowed ? (
                          <Check
                            className="w-4 h-4 text-teal-700 inline-block"
                            aria-label="Được phép"
                          />
                        ) : (
                          <span className="text-slate-300" aria-label="Không được phép">
                            —
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
