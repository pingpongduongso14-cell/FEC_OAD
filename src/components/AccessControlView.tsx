import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Edit3,
  Eye,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  ACCESS_ROLE_DESCRIPTIONS,
  ACCESS_ROLE_LABELS,
  ALL_LABO_CODES,
  ALL_MONITORING_CATEGORIES,
  DEFAULT_ROLE_PERMISSIONS_MATRIX,
  inferAssignedAreasFromPersonnel,
  inferAssignedCategoriesFromAreas,
  isCustomRolePermissionsMatrix,
  PERMISSION_MATRIX_COLUMNS,
  resolveEffectivePermissions,
  setRoleMatrixAllPermissions,
  syncPoliciesFromAreaAssignments,
  toggleRoleMatrixPermission,
  validateAccessPolicyDraft,
} from '../domain/governanceData';
import { CATEGORY_LABELS } from '../domain/isoRules';
import { resolvePersonnelLabScopes } from '../domain/catalogData';
import {
  AccessPolicy,
  AccessRole,
  AppTab,
  EffectivePermissions,
  LabAreaConfig,
  LaboCode,
  LabPersonnelItem,
  MonitoringCategory,
  PermissionKey,
  RolePermissionsMatrix,
} from '../domain/types';

interface AccessControlViewProps {
  currentUserEmail: string | null;
  currentUserName: string | null;
  isCloudMode: boolean;
  accessPolicies: AccessPolicy[];
  rolePermissionsMatrix: RolePermissionsMatrix;
  areas?: LabAreaConfig[];
  personnel: LabPersonnelItem[];
  activeRoleOverride: AccessRole | null;
  previewPolicyId?: string | null;
  effectivePermissions: EffectivePermissions;
  onSetRoleOverride: (role: AccessRole | null) => void;
  onPreviewPolicy?: (policyId: string | null) => void;
  onUpsertPolicy: (policy: AccessPolicy) => Promise<void>;
  onDeletePolicy: (policyId: string) => Promise<void>;
  onUpdateRoleMatrix: (matrix: RolePermissionsMatrix) => Promise<void>;
  onResetRoleMatrix: () => Promise<void>;
  onSignInGoogle: () => Promise<unknown>;
  onOpenAuthModal?: (tab?: 'login' | 'register') => void;
  onNavigate: (tab: AppTab) => void;
  onNotify: (msg: string) => void;
}

const ROLE_ORDER: AccessRole[] = ['admin', 'lab_manager', 'qa_manager', 'labo_head', 'analyst'];

export function AccessControlView({
  currentUserEmail,
  currentUserName,
  isCloudMode,
  accessPolicies,
  rolePermissionsMatrix,
  areas = [],
  personnel,
  activeRoleOverride,
  previewPolicyId = null,
  effectivePermissions,
  onSetRoleOverride,
  onPreviewPolicy,
  onUpsertPolicy,
  onDeletePolicy,
  onUpdateRoleMatrix,
  onResetRoleMatrix,
  onSignInGoogle,
  onOpenAuthModal,
  onNavigate,
  onNotify,
}: AccessControlViewProps) {
  const [roleFilter, setRoleFilter] = useState<'all' | AccessRole>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [syncingAssignments, setSyncingAssignments] = useState(false);

  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [personnelCode, setPersonnelCode] = useState('');
  const [role, setRole] = useState<AccessRole>('analyst');
  const [allowedLabos, setAllowedLabos] = useState<LaboCode[]>(['VSCĐ']);
  const [assignedCategories, setAssignedCategories] = useState<MonitoringCategory[]>([]);
  const [assignedAreaIds, setAssignedAreaIds] = useState<string[]>([]);
  const [active, setActive] = useState(true);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Interactive RBAC Matrix editing state
  const [isEditingMatrix, setIsEditingMatrix] = useState(false);
  const [focusedEditRole, setFocusedEditRole] = useState<AccessRole | null>(null);
  const [draftMatrix, setDraftMatrix] = useState<RolePermissionsMatrix>(rolePermissionsMatrix);
  const [savingMatrix, setSavingMatrix] = useState(false);

  const isCustomMatrix = useMemo(
    () => isCustomRolePermissionsMatrix(rolePermissionsMatrix),
    [rolePermissionsMatrix]
  );

  const startEditingMatrix = (focusRole?: AccessRole) => {
    if (!effectivePermissions.canManageAccess) {
      onNotify('Chỉ Quản trị hệ thống mới có quyền điều chỉnh ma trận phân quyền.');
      return;
    }
    setDraftMatrix(rolePermissionsMatrix);
    setFocusedEditRole(focusRole ?? null);
    setIsEditingMatrix(true);
  };

  const cancelEditingMatrix = () => {
    setIsEditingMatrix(false);
    setFocusedEditRole(null);
    setDraftMatrix(rolePermissionsMatrix);
  };

  const handleToggleDraftPermission = (targetRole: AccessRole, key: PermissionKey) => {
    if (targetRole === 'admin') return;
    setDraftMatrix((prev) => toggleRoleMatrixPermission(prev, targetRole, key));
  };

  const handleToggleRowAll = (targetRole: AccessRole) => {
    if (targetRole === 'admin') return;
    const currentFlags = draftMatrix[targetRole];
    const allEnabled = PERMISSION_MATRIX_COLUMNS.every((col) => currentFlags[col.key]);
    setDraftMatrix((prev) => setRoleMatrixAllPermissions(prev, targetRole, !allEnabled));
  };

  const handleSaveMatrix = async () => {
    setSavingMatrix(true);
    try {
      await onUpdateRoleMatrix(draftMatrix);
      setIsEditingMatrix(false);
      setFocusedEditRole(null);
      onNotify('Đã lưu thay đổi Ma trận phân quyền chức năng.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Không thể lưu ma trận phân quyền.');
    } finally {
      setSavingMatrix(false);
    }
  };

  const handleResetMatrix = async () => {
    if (isEditingMatrix) {
      setDraftMatrix(DEFAULT_ROLE_PERMISSIONS_MATRIX);
      onNotify('Đã nạp lại cấu hình mặc định trong bản nháp — nhấn Lưu phân quyền để áp dụng.');
      return;
    }
    setSavingMatrix(true);
    try {
      await onResetRoleMatrix();
      setDraftMatrix(DEFAULT_ROLE_PERMISSIONS_MATRIX);
      onNotify('Đã khôi phục Ma trận phân quyền chức năng về cấu hình mặc định.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Không thể khôi phục ma trận phân quyền.');
    } finally {
      setSavingMatrix(false);
    }
  };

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

  const areasInAllowedLabos = useMemo(() => {
    return areas.filter((a) => {
      const labo: LaboCode = a.laboCode || (a.labType === 'micro' ? 'VSCĐ' : 'HCCĐ');
      return allowedLabos.length === 0 || allowedLabos.includes(labo);
    });
  }, [areas, allowedLabos]);

  const handleCopyShareLink = async () => {
    const cleanPath = (window.location.pathname || '').replace(/\/index\.html$/i, '').replace(/\/+$/, '');
    const shareUrl = `${window.location.origin}${cleanPath}/?tab=monitoring`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      onNotify(
        'Đã sao chép link chia sẻ FEC. Gửi cho nhân viên đăng nhập/đăng ký đúng email đã cấp quyền (email công ty, Yahoo, Gmail...).'
      );
    } catch {
      onNotify(`Link chia sẻ FEC: ${shareUrl}`);
    }
  };

  const handleSyncFromAreaAssignments = async () => {
    if (!effectivePermissions.canManageAccess) {
      onNotify('Chỉ Quản trị hệ thống mới có quyền đồng bộ phân công.');
      return;
    }
    setSyncingAssignments(true);
    try {
      const { updatedPolicies, changedCount } = syncPoliciesFromAreaAssignments(
        accessPolicies,
        areas,
        personnel
      );
      if (changedCount === 0) {
        onNotify('Tất cả tài khoản đã khớp với phân công khu vực hiện tại.');
        return;
      }
      for (const nextPolicy of updatedPolicies) {
        const prev = accessPolicies.find((p) => p.id === nextPolicy.id);
        if (prev && prev.updatedAtIso !== nextPolicy.updatedAtIso) {
          await onUpsertPolicy(nextPolicy);
        }
      }
      onNotify(`Đã đồng bộ phạm vi khu vực & hạng mục cho ${changedCount} tài khoản từ phân công.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể đồng bộ phân công từ khu vực.');
    } finally {
      setSyncingAssignments(false);
    }
  };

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
      setRole('labo_head');
      setAllowedLabos(scopeLabos);
    } else {
      setRole('analyst');
      setAllowedLabos(scopeLabos);
    }

    const inferredAreas = inferAssignedAreasFromPersonnel(found, areas);
    if (inferredAreas.length > 0) {
      setAssignedAreaIds(inferredAreas);
      const inferredCats = inferAssignedCategoriesFromAreas(inferredAreas, areas, found);
      setAssignedCategories(inferredCats);
      const inferredLabos = Array.from(
        new Set(
          areas
            .filter((a) => inferredAreas.includes(a.id))
            .map((a) => a.laboCode || (a.labType === 'micro' ? 'VSCĐ' : 'HCCĐ'))
        )
      ) as LaboCode[];
      if (inferredLabos.length > 0) {
        setAllowedLabos(inferredLabos);
      }
    } else {
      setAssignedAreaIds([]);
      setAssignedCategories([]);
    }
  };

  const toggleLabo = (code: LaboCode) => {
    setAllowedLabos((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const toggleCategory = (cat: MonitoringCategory) => {
    setAssignedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const toggleAreaId = (areaId: string) => {
    setAssignedAreaIds((prev) =>
      prev.includes(areaId) ? prev.filter((id) => id !== areaId) : [...prev, areaId]
    );
  };

  const resetForm = () => {
    setEditingId(null);
    setEmail('');
    setDisplayName('');
    setPersonnelCode('');
    setRole('analyst');
    setAllowedLabos(['VSCĐ']);
    setAssignedCategories([]);
    setAssignedAreaIds([]);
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
    setAssignedCategories(policy.assignedCategories || []);
    setAssignedAreaIds(policy.assignedAreaIds || []);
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
        assignedCategories: role === 'admin' ? [] : assignedCategories,
        assignedAreaIds: role === 'admin' ? [] : assignedAreaIds,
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
      <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col gap-3.5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-900">
              Phân quyền đăng nhập &amp; Liên kết vai trò ứng dụng FEC
            </h2>
          </div>
          <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              Phiên hiện tại:{' '}
              <strong className="text-slate-900">
                {isCloudMode
                  ? `${currentUserName || 'Tài khoản'} (${currentUserEmail})`
                  : currentUserEmail
                    ? `${currentUserName || currentUserEmail} (Chờ xác minh email)`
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

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <label htmlFor="role-preview-select" className="text-xs font-medium text-slate-600 whitespace-nowrap">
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="copy-share-link-btn"
              onClick={() => void handleCopyShareLink()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-md whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              Sao chép link chia sẻ
            </button>

            <button
              type="button"
              data-testid="sync-area-assignments-btn"
              disabled={syncingAssignments || !effectivePermissions.canManageAccess}
              onClick={() => void handleSyncFromAreaAssignments()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingAssignments ? 'animate-spin' : ''}`} />
              Đồng bộ phân công
            </button>

            {!isCloudMode && !currentUserEmail && (
              <button
                type="button"
                onClick={() => {
                  if (onOpenAuthModal) {
                    onOpenAuthModal('login');
                  } else {
                    void onSignInGoogle();
                  }
                }}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md whitespace-nowrap"
              >
                Đăng nhập / Đăng ký
              </button>
            )}
          </div>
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
          <div className="text-xs font-medium text-slate-500">Quản trị & Lãnh đạo / Trưởng Labo</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {
              accessPolicies.filter((p) =>
                ['admin', 'lab_manager', 'qa_manager', 'labo_head'].includes(p.role)
              ).length
            }
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Có quyền phê duyệt & đóng CAPA</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Nhân viên thử nghiệm</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {accessPolicies.filter((p) => p.role === 'analyst').length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Phân phạm vi theo 4 Labo chuẩn</div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('monitoring')}
          className="text-left bg-white border border-slate-200 hover:border-teal-600 rounded-lg p-4 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Nhân sự phòng TN liên kết</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-teal-700" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {personnel.length}
          </div>
          <div className="mt-1 text-[11px] text-teal-700">Mở Ghi nhận &amp; Danh mục</div>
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
                <th className="py-2 pr-3 font-medium whitespace-nowrap">Tài khoản &amp; Cán bộ</th>
                <th className="py-2 px-3 font-medium whitespace-nowrap">Vai trò</th>
                <th className="py-2 px-3 font-medium whitespace-nowrap">Phạm vi Labo</th>
                <th className="py-2 px-3 font-medium whitespace-nowrap">Nội dung phân công</th>
                <th className="py-2 px-3 font-medium whitespace-nowrap">Trạng thái</th>
                <th className="py-2 pl-3 font-medium text-right whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPolicies.map((p) => {
                const isPreviewing = previewPolicyId === p.id;
                const assignedCatsText =
                  p.role === 'admin'
                    ? 'Tất cả hạng mục'
                    : p.assignedCategories && p.assignedCategories.length > 0
                      ? p.assignedCategories.map((c) => CATEGORY_LABELS[c]).join(', ')
                      : 'Tất cả hạng mục';
                const assignedAreaNames = (p.assignedAreaIds || [])
                  .map((id) => areas.find((a) => a.id === id)?.name)
                  .filter((n): n is string => Boolean(n));
                const assignedAreasText =
                  p.role === 'admin'
                    ? 'Toàn bộ khu vực'
                    : p.assignedAreaIds && p.assignedAreaIds.length > 0
                      ? `${p.assignedAreaIds.length} khu vực`
                      : 'Toàn bộ khu vực thuộc Labo';

                return (
                <tr
                  key={p.id}
                  className={isPreviewing ? 'bg-amber-50/70' : 'hover:bg-slate-50'}
                >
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
                  <td className="py-2.5 px-3 text-[11px] text-slate-600 max-w-[240px]">
                    <div className="text-slate-800 font-medium truncate" title={assignedCatsText}>
                      {assignedCatsText}
                    </div>
                    <div
                      className="text-[11px] text-slate-500 truncate"
                      title={assignedAreaNames.join(', ') || assignedAreasText}
                    >
                      {assignedAreasText}
                    </div>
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
                    {onPreviewPolicy && (
                      <button
                        type="button"
                        data-testid={`preview-policy-btn-${p.id}`}
                        onClick={() => onPreviewPolicy(isPreviewing ? null : p.id)}
                        title={isPreviewing ? 'Thoát xem thử tài khoản này' : `Xem thử giao diện của ${p.displayName}`}
                        aria-label={`Xem thử ${p.email}`}
                        className={`p-1.5 rounded ${
                          isPreviewing
                            ? 'text-amber-800 bg-amber-100'
                            : 'text-slate-500 hover:text-teal-700'
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    )}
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
                );
              })}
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
                  Email đăng nhập (công ty, Yahoo, Gmail...)
                </label>
                <input
                  id="acc-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ktv@congty.vn hoặc ktv@yahoo.com"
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
                  Phạm vi thao tác Labo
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

          {/* Fine-grained assignment scope pickers */}
          {role !== 'admin' ? (
            <div className="pt-3 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700">
                    Hạng mục kiểm soát được phân công
                  </span>
                  {assignedCategories.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setAssignedCategories([])}
                      className="text-[11px] text-teal-700 hover:underline"
                    >
                      Mở tất cả
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ALL_MONITORING_CATEGORIES.map((cat) => {
                    const checked = assignedCategories.includes(cat);
                    return (
                      <label
                        key={cat}
                        className={`flex items-center gap-2 px-2.5 py-2 text-xs rounded-md border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-teal-50 border-teal-600 text-teal-900 font-medium'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          data-testid={`assign-cat-${cat}`}
                          checked={checked}
                          onChange={() => toggleCategory(cat)}
                          className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                        />
                        <span>{CATEGORY_LABELS[cat]}</span>
                      </label>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-500">
                  Không chọn mục nào đồng nghĩa thực hiện &amp; điều chỉnh cả 4 hạng mục; các mục không được chọn sẽ ở chế độ Chỉ xem.
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700">
                    Khu vực cụ thể được phân công ({assignedAreaIds.length > 0 ? `${assignedAreaIds.length} đã chọn` : 'Tất cả trong Labo'})
                  </span>
                  <div className="flex items-center gap-2">
                    {areasInAllowedLabos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setAssignedAreaIds(areasInAllowedLabos.map((a) => a.id))}
                        className="text-[11px] text-teal-700 hover:underline"
                      >
                        Chọn tất cả
                      </button>
                    )}
                    {assignedAreaIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setAssignedAreaIds([])}
                        className="text-[11px] text-slate-500 hover:text-slate-800 hover:underline"
                      >
                        Bỏ lọc
                      </button>
                    )}
                  </div>
                </div>
                <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-md divide-y divide-slate-100 bg-white">
                  {areasInAllowedLabos.length === 0 ? (
                    <div className="px-3 py-3 text-[11px] text-slate-500">
                      Chưa có khu vực nào thuộc Labo đã chọn.
                    </div>
                  ) : (
                    areasInAllowedLabos.map((area) => {
                      const checked = assignedAreaIds.includes(area.id);
                      const labo = area.laboCode || (area.labType === 'micro' ? 'VSCĐ' : 'HCCĐ');
                      return (
                        <label
                          key={area.id}
                          className={`flex items-center gap-2 px-2.5 py-1.5 text-xs cursor-pointer hover:bg-slate-50 ${
                            checked ? 'bg-teal-50/70 text-teal-950 font-medium' : 'text-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            data-testid={`assign-area-${area.id}`}
                            checked={checked}
                            onChange={() => toggleAreaId(area.id)}
                            className="rounded border-slate-300 text-teal-700 focus:ring-teal-700 shrink-0"
                          />
                          <span className="font-mono text-[10px] text-slate-500 shrink-0">
                            [{labo}] {area.code}
                          </span>
                          <span className="truncate">{area.name}</span>
                        </label>
                      );
                    })
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  Không chọn khu vực cụ thể đồng nghĩa được thực hiện/điều chỉnh toàn bộ khu vực thuộc Labo đã chọn. Các khu vực ngoài phạm vi vẫn hiển thị ở chế độ Chỉ xem.
                </p>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
              Vai trò Quản trị hệ thống luôn có toàn quyền trên tất cả Labo, khu vực và hạng mục kiểm soát.
            </p>
          )}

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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-slate-900">
                Ma trận phân quyền chức năng trên ứng dụng FEC
              </h3>
              {isCustomMatrix && !isEditingMatrix && (
                <span className="text-[11px] font-medium text-teal-700 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded">
                  Đã tùy chỉnh
                </span>
              )}
              {isEditingMatrix && (
                <span className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                  Đang chỉnh sửa
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEditingMatrix
                ? 'Nhấp vào từng ô chức năng để bật/tắt quyền cho từng vai trò, sau đó nhấn Lưu phân quyền.'
                : 'Quy định rõ quyền hạn từng vai trò trên toàn bộ các phân hệ của ứng dụng.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isEditingMatrix ? (
              <>
                {isCustomMatrix && effectivePermissions.canManageAccess && (
                  <button
                    type="button"
                    data-testid="reset-role-matrix-btn"
                    disabled={savingMatrix}
                    onClick={() => void handleResetMatrix()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Khôi phục mặc định
                  </button>
                )}
                <button
                  type="button"
                  data-testid="edit-role-matrix-btn"
                  disabled={!effectivePermissions.canManageAccess}
                  title={
                    effectivePermissions.canManageAccess
                      ? 'Mở chế độ chỉnh sửa ma trận phân quyền chức năng'
                      : 'Chỉ Quản trị hệ thống mới có quyền điều chỉnh phân quyền'
                  }
                  onClick={() => startEditingMatrix()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-50 transition-colors"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Thay đổi phân quyền
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="reset-role-matrix-btn"
                  disabled={savingMatrix}
                  onClick={() => void handleResetMatrix()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Mặc định
                </button>
                <button
                  type="button"
                  data-testid="cancel-role-matrix-btn"
                  disabled={savingMatrix}
                  onClick={cancelEditingMatrix}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md disabled:opacity-50"
                >
                  <X className="w-3.5 h-3.5" />
                  Hủy
                </button>
                <button
                  type="button"
                  data-testid="save-role-matrix-btn"
                  disabled={savingMatrix}
                  onClick={() => void handleSaveMatrix()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-50 transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  {savingMatrix ? 'Đang lưu...' : 'Lưu phân quyền'}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">Vai trò</th>
                {PERMISSION_MATRIX_COLUMNS.map((col) => (
                  <th key={col.key} className="py-2 px-2 text-center font-medium">
                    {col.label}
                  </th>
                ))}
                <th className="py-2 pl-2 text-right font-medium whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ROLE_ORDER.map((r) => {
                const displayMatrix = isEditingMatrix ? draftMatrix : rolePermissionsMatrix;
                const perms = resolveEffectivePermissions(r, ALL_LABO_CODES, displayMatrix);
                const savedPerms = resolveEffectivePermissions(
                  r,
                  ALL_LABO_CODES,
                  rolePermissionsMatrix
                );
                const isCurrent = effectivePermissions.role === r;
                const isAdminRow = r === 'admin';
                const isFocused = isEditingMatrix && focusedEditRole === r;
                const allRowEnabled = PERMISSION_MATRIX_COLUMNS.every((col) => perms[col.key]);

                return (
                  <tr
                    key={r}
                    className={
                      isFocused
                        ? 'bg-amber-50/70'
                        : isCurrent
                        ? 'bg-teal-50/60'
                        : 'hover:bg-slate-50'
                    }
                  >
                    <td className="py-2.5 pr-3 font-semibold text-slate-900 whitespace-nowrap">
                      {ACCESS_ROLE_LABELS[r]}
                      {isCurrent && (
                        <span className="ml-2 text-[10px] font-mono text-teal-800 uppercase">
                          (Đang áp dụng)
                        </span>
                      )}
                    </td>
                    {PERMISSION_MATRIX_COLUMNS.map((col) => {
                      const allowed = perms[col.key];
                      const changed = isEditingMatrix && allowed !== savedPerms[col.key];
                      return (
                        <td key={col.key} className="py-2.5 px-2 text-center">
                          {isEditingMatrix && !isAdminRow ? (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={allowed}
                              data-testid={`matrix-cell-${r}-${col.key}`}
                              aria-label={`${ACCESS_ROLE_LABELS[r]} — ${col.label}: ${
                                allowed ? 'Đang bật, nhấp để tắt' : 'Đang tắt, nhấp để bật'
                              }`}
                              onClick={() => handleToggleDraftPermission(r, col.key)}
                              className={`w-7 h-7 rounded-md inline-flex items-center justify-center transition-colors ${
                                allowed
                                  ? 'bg-teal-700 text-white hover:bg-teal-800'
                                  : 'bg-white border border-slate-300 text-slate-400 hover:border-teal-600 hover:text-teal-700'
                              } ${changed ? 'ring-2 ring-amber-400 ring-offset-1' : ''}`}
                            >
                              {allowed ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <span className="text-xs leading-none">—</span>
                              )}
                            </button>
                          ) : allowed ? (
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
                      );
                    })}
                    <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                      {isAdminRow ? (
                        <span
                          className="inline-flex items-center gap-1 text-[11px] text-slate-400"
                          title="Vai trò Quản trị hệ thống luôn giữ toàn quyền để tránh khóa hệ thống"
                        >
                          <Lock className="w-3 h-3" />
                          Toàn quyền
                        </span>
                      ) : isEditingMatrix ? (
                        <button
                          type="button"
                          data-testid={`matrix-row-toggle-${r}`}
                          onClick={() => handleToggleRowAll(r)}
                          className="px-2 py-1 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded transition-colors"
                        >
                          {allRowEnabled ? 'Bỏ chọn hết' : 'Chọn tất cả'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-testid={`edit-role-row-${r}`}
                          disabled={!effectivePermissions.canManageAccess}
                          onClick={() => startEditingMatrix(r)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 hover:text-teal-800 hover:bg-teal-50 border border-slate-200 hover:border-teal-200 rounded transition-colors disabled:opacity-40"
                        >
                          <Edit3 className="w-3 h-3" />
                          Điều chỉnh
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <span className="text-[11px] text-slate-500">
            Vai trò Quản trị hệ thống (Admin) luôn giữ toàn quyền để đảm bảo không khóa hệ thống.
          </span>
          <div className="flex items-center gap-3 shrink-0">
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
      </section>
    </div>
  );
}
