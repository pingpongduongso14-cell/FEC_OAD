import {
  AccessPolicy,
  AccessRole,
  CapaTicket,
  CatalogStandardItem,
  EffectivePermissions,
  FecBackupBundle,
  LabAreaConfig,
  LabEquipmentItem,
  LaboCode,
  LabPersonnelItem,
  MonitoringCategory,
  MonitoringLog,
  PermissionKey,
  PublishRecord,
  RolePermissionFlags,
  RolePermissionsMatrix,
  SavedReport,
} from './types';
import { CATEGORY_LABELS, LAB_TYPE_LABELS, sanitizeString } from './isoRules';
import {
  EQUIPMENT_KIND_LABELS,
  formatAreaCategoryLabels,
  formatPersonnelScopeLabel,
  PERSONNEL_ROLE_LABELS,
  sortAreasByCodeAsc,
} from './catalogData';

export const ALL_LABO_CODES: LaboCode[] = ['VSCĐ', 'SHPT', 'HCCĐ', 'PTTP'];

export const ALL_MONITORING_CATEGORIES: MonitoringCategory[] = [
  'temp_rh',
  'surface_micro',
  'air_micro',
  'uv_efficacy',
];

const VALID_MONITORING_CATEGORY_SET = new Set<string>(ALL_MONITORING_CATEGORIES);

export function emailToMemberKey(email: string): string {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return '';
  return normalized
    .replace(/@/g, '_at_')
    .replace(/\./g, '_dot_')
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 128);
}

export function sanitizeAssignedCategories(raw?: unknown): MonitoringCategory[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw
        .map((c) => String(c || '').trim())
        .filter((c): c is MonitoringCategory => VALID_MONITORING_CATEGORY_SET.has(c))
    )
  ).slice(0, 5);
}

export function sanitizeAssignedAreaIds(raw?: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw
        .map((id) => String(id || '').trim())
        .filter((id) => id.length >= 1 && id.length <= 64)
    )
  ).slice(0, 50);
}

export const ACCESS_ROLE_LABELS: Record<AccessRole, string> = {
  admin: 'Quản trị hệ thống (Admin)',
  lab_manager: 'Trưởng phòng',
  qa_manager: 'Phó trưởng phòng',
  labo_head: 'Trưởng Labo',
  analyst: 'Nhân viên',
  viewer: 'Đánh giá viên (Chỉ xem)',
};

export const ACCESS_ROLE_DESCRIPTIONS: Record<AccessRole, string> = {
  admin: 'Toàn quyền quản trị hệ thống, phân quyền đăng nhập, sao lưu/xuất bản, Google Sheets và mở khóa CAPA.',
  lab_manager: 'Quản lý toàn diện phòng thử nghiệm, Danh mục dữ liệu, ghi nhận/xóa bản ghi, phê duyệt & đóng CAPA và sao lưu hồ sơ.',
  qa_manager: 'Giám sát tuân thủ và chất lượng toàn phòng, quản lý Danh mục, phê duyệt đóng CAPA, xuất báo cáo và đồng bộ Google Sheets.',
  labo_head: 'Điều hành chuyên môn Labo được phân công, quản lý Danh mục, ghi nhận số liệu, xử lý & đóng CAPA và đồng bộ Google Sheets.',
  analyst: 'Thực hiện và điều chỉnh các hạng mục, khu vực được phân quyền; các hạng mục, khu vực và phân hệ khác ở chế độ chỉ xem.',
  viewer: 'Chỉ xem Dashboard, lịch sử quan trắc, báo cáo và quy trình phục vụ đánh giá nội bộ / ISO 17025.',
};

export const PUBLISH_CHANNEL_LABELS: Record<PublishRecord['targetChannel'], string> = {
  internal_web: 'Cổng nội bộ phòng thử nghiệm',
  iso_audit_pack: 'Hồ sơ đánh giá ISO 17025 / GLP',
  github_release: 'Phát hành chia sẻ GitHub',
};

export const DEFAULT_ACCESS_POLICIES: AccessPolicy[] = [
  {
    id: 'acc-admin-01',
    email: 'pingpongduongso14@gmail.com',
    displayName: 'Quản trị hệ thống FEC',
    personnelCode: 'QL-LAB-01',
    role: 'admin',
    allowedLabos: ['VSCĐ', 'SHPT', 'HCCĐ', 'PTTP'],
    active: true,
    notes: 'Tài khoản quản trị chính thức của hệ thống FEC.',
    updatedAtIso: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'acc-qa-01',
    email: 'qa.lan@fec-lab.vn',
    displayName: 'ThS. Đặng Ngọc Lan',
    personnelCode: 'QA-ISO-01',
    role: 'qa_manager',
    allowedLabos: ['VSCĐ', 'SHPT', 'HCCĐ', 'PTTP'],
    active: true,
    notes: 'Phụ trách phê duyệt CAPA và báo cáo đánh giá ISO/IEC 17025.',
    updatedAtIso: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'acc-mgr-01',
    email: 'truonglab.long@fec-lab.vn',
    displayName: 'TS. Vũ Đình Long',
    personnelCode: 'QL-LAB-01',
    role: 'lab_manager',
    allowedLabos: ['VSCĐ', 'SHPT', 'HCCĐ', 'PTTP'],
    active: true,
    notes: 'Trưởng Phòng Thử nghiệm — quản lý danh mục và xác nhận hiệu quả CAPA.',
    updatedAtIso: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'acc-vs-01',
    email: 'minhanh.vs@fec-lab.vn',
    displayName: 'KTV. Nguyễn Minh Anh',
    personnelCode: 'NV-VS-01',
    role: 'analyst',
    allowedLabos: ['VSCĐ'],
    active: true,
    notes: 'Phụ trách ghi nhận nhiệt ẩm và vi sinh phòng VSCĐ.',
    updatedAtIso: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'acc-shpt-01',
    email: 'thuha.shpt@fec-lab.vn',
    displayName: 'ThS. Lê Thu Hà',
    personnelCode: 'NV-VS-02',
    role: 'labo_head',
    allowedLabos: ['VSCĐ', 'SHPT'],
    active: true,
    notes: 'Trưởng Labo phụ trách phòng SHPT và tủ ATSH cấp II.',
    updatedAtIso: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'acc-hh-01',
    email: 'quocbao.hh@fec-lab.vn',
    displayName: 'KS. Trần Quốc Bảo',
    personnelCode: 'NV-HH-01',
    role: 'labo_head',
    allowedLabos: ['HCCĐ', 'PTTP'],
    active: true,
    notes: 'Trưởng Labo phụ trách phòng Cân/HPLC, tủ hút khí độc và kho CRM.',
    updatedAtIso: '2026-12-10T08:00:00.000Z',
  },
];

export const DEFAULT_PUBLISH_RECORDS: PublishRecord[] = [
  {
    id: 'PUB-202612-V100',
    version: 'v1.0.0',
    title: 'Phát hành chuẩn hóa FEC ISO 17025/GLP (4 Labo VSCĐ · SHPT · HCCĐ · PTTP)',
    targetChannel: 'internal_web',
    scope: 'all',
    publishedBy: 'TS. Vũ Đình Long',
    publishedAtIso: '2026-12-10T09:00:00.000Z',
    shareUrl: '?tab=dashboard',
    notes: 'Bản phát hành chuẩn hóa danh mục khu vực, thiết bị hiệu chuẩn và biểu mẫu HDVS 001 - LBH: 08.',
    snapshotCounts: {
      logs: 10,
      capas: 3,
      areas: 10,
      equipment: 8,
      personnel: 6,
    },
  },
];

export const PERMISSION_MATRIX_COLUMNS: { key: PermissionKey; label: string }[] = [
  { key: 'canRecordLogs', label: 'Ghi nhận đo' },
  { key: 'canDeleteLogs', label: 'Xóa bản ghi' },
  { key: 'canUpdateCapa', label: 'Cập nhật CAPA' },
  { key: 'canCloseCapa', label: 'Đóng CAPA' },
  { key: 'canManageCatalog', label: 'Danh mục' },
  { key: 'canExportReports', label: 'Báo cáo' },
  { key: 'canSyncSheets', label: 'Google Sheets' },
  { key: 'canBackupPublish', label: 'Sao lưu & Xuất bản' },
  { key: 'canManageAccess', label: 'Phân quyền' },
];

export const DEFAULT_ROLE_PERMISSIONS_MATRIX: RolePermissionsMatrix = {
  admin: {
    canRecordLogs: true,
    canDeleteLogs: true,
    canUpdateCapa: true,
    canCloseCapa: true,
    canManageCatalog: true,
    canExportReports: true,
    canSyncSheets: true,
    canBackupPublish: true,
    canManageAccess: true,
  },
  lab_manager: {
    canRecordLogs: true,
    canDeleteLogs: true,
    canUpdateCapa: true,
    canCloseCapa: true,
    canManageCatalog: true,
    canExportReports: true,
    canSyncSheets: true,
    canBackupPublish: true,
    canManageAccess: false,
  },
  qa_manager: {
    canRecordLogs: true,
    canDeleteLogs: false,
    canUpdateCapa: true,
    canCloseCapa: true,
    canManageCatalog: true,
    canExportReports: true,
    canSyncSheets: true,
    canBackupPublish: true,
    canManageAccess: false,
  },
  labo_head: {
    canRecordLogs: true,
    canDeleteLogs: false,
    canUpdateCapa: true,
    canCloseCapa: true,
    canManageCatalog: true,
    canExportReports: true,
    canSyncSheets: true,
    canBackupPublish: false,
    canManageAccess: false,
  },
  analyst: {
    canRecordLogs: true,
    canDeleteLogs: false,
    canUpdateCapa: true,
    canCloseCapa: false,
    canManageCatalog: false,
    canExportReports: true,
    canSyncSheets: false,
    canBackupPublish: false,
    canManageAccess: false,
  },
  viewer: {
    canRecordLogs: false,
    canDeleteLogs: false,
    canUpdateCapa: false,
    canCloseCapa: false,
    canManageCatalog: false,
    canExportReports: true,
    canSyncSheets: false,
    canBackupPublish: false,
    canManageAccess: false,
  },
};

const ALL_ACCESS_ROLES: AccessRole[] = [
  'admin',
  'lab_manager',
  'qa_manager',
  'labo_head',
  'analyst',
  'viewer',
];

export function sanitizeRolePermissionsMatrix(raw?: unknown): RolePermissionsMatrix {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const result = {} as RolePermissionsMatrix;

  for (const role of ALL_ACCESS_ROLES) {
    const defaults = DEFAULT_ROLE_PERMISSIONS_MATRIX[role];
    // Protect system Admin from accidental lockout by preserving full access
    if (role === 'admin') {
      result.admin = { ...defaults };
      continue;
    }
    const rawRole = source[role];
    const roleObj =
      rawRole && typeof rawRole === 'object' ? (rawRole as Record<string, unknown>) : {};
    const flags = {} as RolePermissionFlags;
    for (const col of PERMISSION_MATRIX_COLUMNS) {
      flags[col.key] =
        typeof roleObj[col.key] === 'boolean' ? (roleObj[col.key] as boolean) : defaults[col.key];
    }
    result[role] = flags;
  }

  return result;
}

export function toggleRoleMatrixPermission(
  matrix: RolePermissionsMatrix,
  role: AccessRole,
  key: PermissionKey
): RolePermissionsMatrix {
  if (role === 'admin') return matrix;
  const safe = sanitizeRolePermissionsMatrix(matrix);
  return {
    ...safe,
    [role]: {
      ...safe[role],
      [key]: !safe[role][key],
    },
  };
}

export function setRoleMatrixAllPermissions(
  matrix: RolePermissionsMatrix,
  role: AccessRole,
  enabled: boolean
): RolePermissionsMatrix {
  if (role === 'admin') return matrix;
  const safe = sanitizeRolePermissionsMatrix(matrix);
  const nextFlags = {} as RolePermissionFlags;
  for (const col of PERMISSION_MATRIX_COLUMNS) {
    nextFlags[col.key] = enabled;
  }
  return {
    ...safe,
    [role]: nextFlags,
  };
}

export function isCustomRolePermissionsMatrix(matrix: RolePermissionsMatrix): boolean {
  const safe = sanitizeRolePermissionsMatrix(matrix);
  for (const role of ALL_ACCESS_ROLES) {
    for (const col of PERMISSION_MATRIX_COLUMNS) {
      if (safe[role][col.key] !== DEFAULT_ROLE_PERMISSIONS_MATRIX[role][col.key]) {
        return true;
      }
    }
  }
  return false;
}

export interface PermissionAssignmentScope {
  assignedCategories?: MonitoringCategory[];
  assignedAreaIds?: string[];
  assignedEmail?: string;
  assignedDisplayName?: string;
}

export function resolveEffectivePermissions(
  role: AccessRole,
  allowedLabos: LaboCode[] = ALL_LABO_CODES,
  roleMatrix: RolePermissionsMatrix = DEFAULT_ROLE_PERMISSIONS_MATRIX,
  assignment?: PermissionAssignmentScope
): EffectivePermissions {
  const safeLabos = allowedLabos.length > 0 ? allowedLabos : ALL_LABO_CODES;
  const roleLabel = ACCESS_ROLE_LABELS[role];
  const safeMatrix = sanitizeRolePermissionsMatrix(roleMatrix);
  const flags = safeMatrix[role] || DEFAULT_ROLE_PERMISSIONS_MATRIX[role];
  const isAdminRole = role === 'admin';

  return {
    role,
    roleLabel,
    allowedLabos: isAdminRole ? ALL_LABO_CODES : safeLabos,
    assignedCategories: isAdminRole
      ? [...ALL_MONITORING_CATEGORIES]
      : sanitizeAssignedCategories(assignment?.assignedCategories),
    assignedAreaIds: isAdminRole
      ? []
      : sanitizeAssignedAreaIds(assignment?.assignedAreaIds),
    ...(assignment?.assignedEmail ? { assignedEmail: assignment.assignedEmail } : {}),
    ...(assignment?.assignedDisplayName
      ? { assignedDisplayName: assignment.assignedDisplayName }
      : {}),
    ...flags,
  };
}

export function resolvePolicyForEmail(
  email: string | null | undefined,
  policies: AccessPolicy[],
  roleMatrix: RolePermissionsMatrix = DEFAULT_ROLE_PERMISSIONS_MATRIX
): { policy: AccessPolicy | null; permissions: EffectivePermissions; isLocked: boolean } {
  if (!email) {
    return {
      policy: null,
      permissions: resolveEffectivePermissions('admin', ALL_LABO_CODES, roleMatrix),
      isLocked: false,
    };
  }
  const normalized = email.trim().toLowerCase();
  const matched = policies.find((p) => p.email.trim().toLowerCase() === normalized) || null;
  if (!matched) {
    if (normalized === 'pingpongduongso14@gmail.com') {
      return {
        policy: null,
        permissions: resolveEffectivePermissions('admin', ALL_LABO_CODES, roleMatrix),
        isLocked: false,
      };
    }
    return {
      policy: null,
      permissions: resolveEffectivePermissions('analyst', ALL_LABO_CODES, roleMatrix, {
        assignedEmail: normalized,
      }),
      isLocked: false,
    };
  }
  const assignmentScope: PermissionAssignmentScope = {
    assignedCategories: matched.assignedCategories,
    assignedAreaIds: matched.assignedAreaIds,
    assignedEmail: matched.email,
    assignedDisplayName: matched.displayName,
  };
  if (!matched.active) {
    return {
      policy: matched,
      permissions: resolveEffectivePermissions(
        'viewer',
        matched.allowedLabos,
        roleMatrix,
        assignmentScope
      ),
      isLocked: true,
    };
  }
  return {
    policy: matched,
    permissions: resolveEffectivePermissions(
      matched.role,
      matched.allowedLabos,
      roleMatrix,
      assignmentScope
    ),
    isLocked: false,
  };
}

export function isAreaAllowedForPermissions(
  area: LabAreaConfig,
  permissions: EffectivePermissions
): boolean {
  if (permissions.role === 'admin') return true;
  const areaLabo: LaboCode = area.laboCode || (area.labType === 'micro' ? 'VSCĐ' : 'HCCĐ');
  if (permissions.allowedLabos.length > 0 && !permissions.allowedLabos.includes(areaLabo)) {
    return false;
  }
  if (permissions.assignedAreaIds.length > 0 && !permissions.assignedAreaIds.includes(area.id)) {
    return false;
  }
  if (permissions.assignedCategories.length > 0) {
    const hasOverlap = area.categories.some((cat) =>
      permissions.assignedCategories.includes(cat)
    );
    if (!hasOverlap) return false;
  }
  return true;
}

export function filterAreasForPermissions(
  areas: LabAreaConfig[],
  permissions: EffectivePermissions
): LabAreaConfig[] {
  if (permissions.role === 'admin') return areas;
  return areas.filter((area) => isAreaAllowedForPermissions(area, permissions));
}

export function filterCategoriesForPermissions(
  permissions: EffectivePermissions,
  scopedAreas?: LabAreaConfig[]
): MonitoringCategory[] {
  if (permissions.role === 'admin') return [...ALL_MONITORING_CATEGORIES];
  const baseAllowed =
    permissions.assignedCategories.length > 0
      ? ALL_MONITORING_CATEGORIES.filter((cat) => permissions.assignedCategories.includes(cat))
      : [...ALL_MONITORING_CATEGORIES];

  if (!scopedAreas) return baseAllowed;
  if (permissions.assignedAreaIds.length === 0 && permissions.allowedLabos.length === ALL_LABO_CODES.length) {
    return baseAllowed;
  }
  // Keep categories explicitly assigned even if an area list is empty, or intersect with area categories when assigned areas exist
  if (scopedAreas.length === 0) return permissions.assignedCategories.length > 0 ? baseAllowed : [];
  const areaCats = new Set<MonitoringCategory>();
  for (const area of scopedAreas) {
    for (const cat of area.categories) {
      areaCats.add(cat);
    }
  }
  const intersected = baseAllowed.filter((cat) => areaCats.has(cat));
  return intersected.length > 0 ? intersected : baseAllowed;
}

export function filterLogsForPermissions(
  logs: MonitoringLog[],
  areas: LabAreaConfig[],
  permissions: EffectivePermissions
): MonitoringLog[] {
  if (permissions.role === 'admin') return logs;
  const scopedAreaIds = new Set(filterAreasForPermissions(areas, permissions).map((a) => a.id));
  const areaById = new Map(areas.map((a) => [a.id, a]));
  const restrictedByArea = permissions.assignedAreaIds.length > 0;
  const restrictedByCat = permissions.assignedCategories.length > 0;

  return logs.filter((log) => {
    if (restrictedByCat && !permissions.assignedCategories.includes(log.category)) {
      return false;
    }
    if (restrictedByArea) {
      return scopedAreaIds.has(log.areaId);
    }
    const matchedArea = areaById.get(log.areaId);
    if (matchedArea) {
      return scopedAreaIds.has(matchedArea.id);
    }
    // Fallback for logs whose areaId was removed: check allowedLabos using labType
    if (permissions.allowedLabos.length < ALL_LABO_CODES.length) {
      const hasMicro = permissions.allowedLabos.some((l) => l === 'VSCĐ' || l === 'SHPT');
      const hasChem = permissions.allowedLabos.some((l) => l === 'HCCĐ' || l === 'PTTP');
      if (log.labType === 'micro' && !hasMicro) return false;
      if (log.labType === 'chem' && !hasChem) return false;
    }
    return true;
  });
}

export function filterCapasForPermissions(
  capas: CapaTicket[],
  areas: LabAreaConfig[],
  permissions: EffectivePermissions
): CapaTicket[] {
  if (permissions.role === 'admin') return capas;
  const scopedAreas = filterAreasForPermissions(areas, permissions);
  const scopedAreaNames = new Set(scopedAreas.map((a) => a.name.trim().toLowerCase()));
  const restrictedByArea = permissions.assignedAreaIds.length > 0;
  const restrictedByCat = permissions.assignedCategories.length > 0;

  return capas.filter((capa) => {
    if (restrictedByCat && !permissions.assignedCategories.includes(capa.category)) {
      return false;
    }
    if (restrictedByArea) {
      return scopedAreaNames.has(capa.areaName.trim().toLowerCase());
    }
    const matchedArea = areas.find(
      (a) => a.name.trim().toLowerCase() === capa.areaName.trim().toLowerCase()
    );
    if (matchedArea) {
      return scopedAreaNames.has(matchedArea.name.trim().toLowerCase());
    }
    if (permissions.allowedLabos.length < ALL_LABO_CODES.length) {
      const hasMicro = permissions.allowedLabos.some((l) => l === 'VSCĐ' || l === 'SHPT');
      const hasChem = permissions.allowedLabos.some((l) => l === 'HCCĐ' || l === 'PTTP');
      if (capa.labType === 'micro' && !hasMicro) return false;
      if (capa.labType === 'chem' && !hasChem) return false;
    }
    return true;
  });
}

export function hasRestrictedAssignmentScope(permissions: EffectivePermissions): boolean {
  if (permissions.role === 'admin') return false;
  return (
    permissions.assignedCategories.length > 0 ||
    permissions.assignedAreaIds.length > 0 ||
    permissions.allowedLabos.length < ALL_LABO_CODES.length
  );
}

export function isCategoryAssignedForPermissions(
  category: MonitoringCategory,
  permissions: EffectivePermissions
): boolean {
  if (permissions.role === 'admin') return true;
  if (permissions.assignedCategories.length === 0) return true;
  return permissions.assignedCategories.includes(category);
}

export function canEditAreaCategoryForPermissions(
  area: LabAreaConfig | null | undefined,
  category: MonitoringCategory,
  permissions: EffectivePermissions
): boolean {
  if (!permissions.canRecordLogs) return false;
  if (permissions.role === 'admin') return true;
  if (!isCategoryAssignedForPermissions(category, permissions)) return false;
  if (!area) return true;
  const areaLabo: LaboCode = area.laboCode || (area.labType === 'micro' ? 'VSCĐ' : 'HCCĐ');
  if (permissions.allowedLabos.length > 0 && !permissions.allowedLabos.includes(areaLabo)) {
    return false;
  }
  if (permissions.assignedAreaIds.length > 0 && !permissions.assignedAreaIds.includes(area.id)) {
    return false;
  }
  return true;
}

export function canEditLogForPermissions(
  log: MonitoringLog,
  areas: LabAreaConfig[],
  permissions: EffectivePermissions
): boolean {
  if (!permissions.canRecordLogs) return false;
  if (permissions.role === 'admin') return true;
  if (!isCategoryAssignedForPermissions(log.category, permissions)) return false;
  const matchedArea = areas.find((a) => a.id === log.areaId);
  if (matchedArea) {
    return canEditAreaCategoryForPermissions(matchedArea, log.category, permissions);
  }
  if (permissions.assignedAreaIds.length > 0) return false;
  if (permissions.allowedLabos.length < ALL_LABO_CODES.length) {
    const hasMicro = permissions.allowedLabos.some((l) => l === 'VSCĐ' || l === 'SHPT');
    const hasChem = permissions.allowedLabos.some((l) => l === 'HCCĐ' || l === 'PTTP');
    if (log.labType === 'micro' && !hasMicro) return false;
    if (log.labType === 'chem' && !hasChem) return false;
  }
  return true;
}

export function canEditCapaForPermissions(
  capa: CapaTicket,
  areas: LabAreaConfig[],
  permissions: EffectivePermissions
): boolean {
  if (!permissions.canUpdateCapa) return false;
  if (capa.status === 'closed') return false;
  if (permissions.role === 'admin') return true;
  if (!isCategoryAssignedForPermissions(capa.category, permissions)) return false;
  const matchedArea = areas.find(
    (a) => a.name.trim().toLowerCase() === capa.areaName.trim().toLowerCase()
  );
  if (matchedArea) {
    const areaLabo: LaboCode =
      matchedArea.laboCode || (matchedArea.labType === 'micro' ? 'VSCĐ' : 'HCCĐ');
    if (permissions.allowedLabos.length > 0 && !permissions.allowedLabos.includes(areaLabo)) {
      return false;
    }
    if (
      permissions.assignedAreaIds.length > 0 &&
      !permissions.assignedAreaIds.includes(matchedArea.id)
    ) {
      return false;
    }
    return true;
  }
  if (permissions.assignedAreaIds.length > 0) return false;
  if (permissions.allowedLabos.length < ALL_LABO_CODES.length) {
    const hasMicro = permissions.allowedLabos.some((l) => l === 'VSCĐ' || l === 'SHPT');
    const hasChem = permissions.allowedLabos.some((l) => l === 'HCCĐ' || l === 'PTTP');
    if (capa.labType === 'micro' && !hasMicro) return false;
    if (capa.labType === 'chem' && !hasChem) return false;
  }
  return true;
}

function normalizeMatchText(value?: string): string {
  return (value || '').trim().toLowerCase();
}

export function inferAssignedAreasFromPersonnel(
  person: { id?: string; code?: string; fullName?: string },
  areas: LabAreaConfig[]
): string[] {
  const personId = normalizeMatchText(person.id);
  const personName = normalizeMatchText(person.fullName);
  const personCode = normalizeMatchText(person.code);
  if (!personId && !personName && !personCode) return [];

  const matchedIds: string[] = [];
  for (const area of areas) {
    const a = area.assignments;
    if (!a) continue;
    const candidateIds = [
      a.performerId,
      a.supervisorId,
      a.approverId,
      a.tempRhPerformerId,
      a.tempRhApproverId,
      a.surfacePerformerId,
      a.surfaceApproverId,
      a.airPerformerId,
      a.airApproverId,
      a.uvPerformerId,
      a.uvApproverId,
    ].map(normalizeMatchText);

    const candidateNames = [
      a.performerName,
      a.supervisorName,
      a.approverName,
      a.tempRhPerformerName,
      a.tempRhApproverName,
      a.surfacePerformerName,
      a.surfaceApproverName,
      a.airPerformerName,
      a.airApproverName,
      a.uvPerformerName,
      a.uvApproverName,
    ].map(normalizeMatchText);

    const matchedById = Boolean(personId && candidateIds.includes(personId));
    const matchedByName = Boolean(
      personName && candidateNames.some((n) => n && (n === personName || n.includes(personName)))
    );
    const matchedByCode = Boolean(
      personCode && candidateNames.some((n) => n && n.includes(personCode))
    );

    if (matchedById || matchedByName || matchedByCode) {
      matchedIds.push(area.id);
    }
  }
  return Array.from(new Set(matchedIds));
}

export function inferAssignedCategoriesFromAreas(
  areaIds: string[],
  areas: LabAreaConfig[],
  person?: { id?: string; fullName?: string }
): MonitoringCategory[] {
  const idSet = new Set(areaIds);
  const personId = normalizeMatchText(person?.id);
  const personName = normalizeMatchText(person?.fullName);
  const explicitCats = new Set<MonitoringCategory>();
  const areaCats = new Set<MonitoringCategory>();

  for (const area of areas) {
    if (!idSet.has(area.id)) continue;
    for (const cat of area.categories) {
      if (VALID_MONITORING_CATEGORY_SET.has(cat)) {
        areaCats.add(cat);
      }
    }
    const a = area.assignments;
    if (!a || (!personId && !personName)) continue;

    const matchesCategory = (pId?: string, pName?: string) =>
      Boolean(
        (personId && normalizeMatchText(pId) === personId) ||
          (personName && normalizeMatchText(pName) === personName)
      );

    if (matchesCategory(a.tempRhPerformerId, a.tempRhPerformerName) || matchesCategory(a.tempRhApproverId, a.tempRhApproverName)) {
      explicitCats.add('temp_rh');
    }
    if (matchesCategory(a.surfacePerformerId, a.surfacePerformerName) || matchesCategory(a.surfaceApproverId, a.surfaceApproverName)) {
      explicitCats.add('surface_micro');
    }
    if (matchesCategory(a.airPerformerId, a.airPerformerName) || matchesCategory(a.airApproverId, a.airApproverName)) {
      explicitCats.add('air_micro');
    }
    if (matchesCategory(a.uvPerformerId, a.uvPerformerName) || matchesCategory(a.uvApproverId, a.uvApproverName)) {
      explicitCats.add('uv_efficacy');
    }
  }

  const chosen = explicitCats.size > 0 ? explicitCats : areaCats;
  return ALL_MONITORING_CATEGORIES.filter((cat) => chosen.has(cat));
}

export function syncPoliciesFromAreaAssignments(
  policies: AccessPolicy[],
  areas: LabAreaConfig[],
  personnel: LabPersonnelItem[]
): { updatedPolicies: AccessPolicy[]; changedCount: number } {
  const nowIso = new Date().toISOString();
  let changedCount = 0;

  const updatedPolicies = policies.map((policy) => {
    if (policy.role === 'admin') return policy;
    const matchedPerson = personnel.find(
      (person) =>
        (policy.personnelCode &&
          normalizeMatchText(person.code) === normalizeMatchText(policy.personnelCode)) ||
        normalizeMatchText(person.fullName) === normalizeMatchText(policy.displayName)
    );
    const inferredAreaIds = inferAssignedAreasFromPersonnel(
      {
        id: matchedPerson?.id,
        code: policy.personnelCode || matchedPerson?.code,
        fullName: matchedPerson?.fullName || policy.displayName,
      },
      areas
    );
    if (inferredAreaIds.length === 0) return policy;

    const inferredCategories = inferAssignedCategoriesFromAreas(
      inferredAreaIds,
      areas,
      matchedPerson || { fullName: policy.displayName }
    );
    const inferredLabos = Array.from(
      new Set(
        areas
          .filter((a) => inferredAreaIds.includes(a.id))
          .map((a) => a.laboCode || (a.labType === 'micro' ? 'VSCĐ' : 'HCCĐ'))
      )
    ) as LaboCode[];

    const prevAreaIds = sanitizeAssignedAreaIds(policy.assignedAreaIds).sort().join(',');
    const nextAreaIds = [...inferredAreaIds].sort().join(',');
    const prevCats = sanitizeAssignedCategories(policy.assignedCategories).sort().join(',');
    const nextCats = [...inferredCategories].sort().join(',');
    const nextLabos = inferredLabos.length > 0 ? inferredLabos : policy.allowedLabos;
    const prevLabos = [...policy.allowedLabos].sort().join(',');
    const nextLabosKey = [...nextLabos].sort().join(',');

    if (prevAreaIds === nextAreaIds && prevCats === nextCats && prevLabos === nextLabosKey) {
      return policy;
    }

    changedCount += 1;
    return {
      ...policy,
      allowedLabos: nextLabos,
      assignedAreaIds: inferredAreaIds,
      assignedCategories: inferredCategories,
      updatedAtIso: nowIso,
    };
  });

  return { updatedPolicies, changedCount };
}

export interface AccessPolicyDraft {
  id?: string;
  email: string;
  displayName: string;
  personnelCode: string;
  role: AccessRole;
  allowedLabos: LaboCode[];
  assignedCategories?: MonitoringCategory[];
  assignedAreaIds?: string[];
  active: boolean;
  notes: string;
}

export function validateAccessPolicyDraft(
  draft: AccessPolicyDraft,
  existingPolicies: AccessPolicy[]
): { ok: true; policy: AccessPolicy } | { ok: false; error: string } {
  const email = sanitizeString(draft.email.toLowerCase(), 120);
  const displayName = sanitizeString(draft.displayName, 120);
  const personnelCode = sanitizeString(draft.personnelCode.toUpperCase(), 32);

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Email đăng nhập không hợp lệ (ví dụ: ten.cb@fec-lab.vn).' };
  }
  if (!displayName || displayName.length < 3) {
    return { ok: false, error: 'Vui lòng nhập họ và tên cán bộ tối thiểu 3 ký tự.' };
  }
  if (!draft.allowedLabos || draft.allowedLabos.length === 0) {
    return { ok: false, error: 'Vui lòng chọn ít nhất một Labo được phép truy cập.' };
  }

  const duplicate = existingPolicies.find(
    (p) => p.email.toLowerCase() === email && p.id !== draft.id
  );
  if (duplicate) {
    return { ok: false, error: `Email "${email}" đã được cấu hình trong danh sách phân quyền.` };
  }

  const slug = email
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  const assignedCategories = sanitizeAssignedCategories(draft.assignedCategories);
  const assignedAreaIds = sanitizeAssignedAreaIds(draft.assignedAreaIds);

  return {
    ok: true,
    policy: {
      id: draft.id || `acc-${slug || Date.now()}`,
      email,
      displayName,
      personnelCode,
      role: draft.role,
      allowedLabos: Array.from(new Set(draft.allowedLabos)),
      ...(assignedCategories.length > 0 ? { assignedCategories } : {}),
      ...(assignedAreaIds.length > 0 ? { assignedAreaIds } : {}),
      active: draft.active,
      notes: sanitizeString(draft.notes || '', 300),
      updatedAtIso: new Date().toISOString(),
    },
  };
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets(?:\/u\/\d+)?\/d\/([a-zA-Z0-9-_]{15,120})/);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1];
  }

  if (/^[a-zA-Z0-9-_]{20,120}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export function extractSpreadsheetGid(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const gidMatch = trimmed.match(/[?&#]gid=(\d+)/);
  if (!gidMatch) return null;
  const parsed = Number(gidMatch[1]);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function formatSheetA1Range(sheetName: string, cellRange?: string): string {
  const escaped = sheetName.replace(/'/g, "''");
  const quotedTitle = `'${escaped}'`;
  return cellRange ? `${quotedTitle}!${cellRange}` : quotedTitle;
}

export interface NormalizedSheetGrid {
  headers: string[];
  rows: string[][];
  totalRows: number;
  columnCount: number;
}

/**
 * Normalizes Google Sheets API v4 ragged 2D cell arrays (which strip trailing empty cells)
 * so every row has uniform column width and columns beyond row 0 are never truncated.
 */
export function normalizeSheetGrid(
  rawValues: unknown[][] | undefined | null,
  maxDataRows?: number
): NormalizedSheetGrid {
  if (!Array.isArray(rawValues) || rawValues.length === 0) {
    return { headers: [], rows: [], totalRows: 0, columnCount: 0 };
  }

  const stringRows = rawValues.map((row) =>
    Array.isArray(row) ? row.map((cell) => (cell === null || cell === undefined ? '' : String(cell))) : []
  );

  const columnCount = stringRows.reduce((max, row) => Math.max(max, row.length), 0);
  if (columnCount === 0) {
    return { headers: [], rows: [], totalRows: 0, columnCount: 0 };
  }

  const padded = stringRows.map((row) => {
    if (row.length >= columnCount) return row;
    return [...row, ...Array<string>(columnCount - row.length).fill('')];
  });

  const headers = padded[0].map((cell, idx) => (cell.trim() ? cell : `Cột ${idx + 1}`));
  const allDataRows = padded.slice(1);
  const rows =
    typeof maxDataRows === 'number' && maxDataRows > 0
      ? allDataRows.slice(0, maxDataRows)
      : allDataRows;

  return {
    headers,
    rows,
    totalRows: allDataRows.length,
    columnCount,
  };
}

export interface SheetsSyncPayload {
  sheetName: string;
  values: (string | number | boolean)[][];
}

export function buildSheetsExportPayloads(params: {
  logs: MonitoringLog[];
  capas: CapaTicket[];
  areas: LabAreaConfig[];
  equipment: LabEquipmentItem[];
  personnel: LabPersonnelItem[];
}): SheetsSyncPayload[] {
  const { logs, capas, areas, equipment, personnel } = params;

  const logRows: (string | number | boolean)[][] = [
    [
      'Mã bản ghi',
      'Thời gian đo',
      'Lĩnh vực',
      'Hạng mục',
      'Biểu mẫu',
      'Khu vực / Phòng TN',
      'Người thực hiện',
      'Kết quả',
      'Giá trị đo',
      'Ngưỡng ISO 17025/GLP',
      'Chi tiết vượt ngưỡng',
      'Mã CAPA',
      'Ghi chú',
    ],
    ...logs.map((l) => [
      l.id,
      l.recordedAt,
      LAB_TYPE_LABELS[l.labType],
      CATEGORY_LABELS[l.category],
      l.formCode,
      l.areaName,
      l.recordedBy,
      l.status === 'pass' ? 'Đạt' : 'Không đạt',
      l.summaryText,
      l.thresholdText,
      l.violationDetails,
      l.capaId,
      l.notes,
    ]),
  ];

  const capaRows: (string | number | boolean)[][] = [
    [
      'Mã CAPA',
      'Mã quan trắc',
      'Khu vực',
      'Biểu mẫu',
      'Mức độ',
      'Trạng thái',
      'Mô tả vượt ngưỡng',
      'Nguyên nhân gốc',
      'Hành động khắc phục',
      'Kết quả tái kiểm',
      'Người phụ trách',
      'Người phê duyệt',
      'Hạn xử lý',
      'Ngày đóng',
    ],
    ...capas.map((c) => [
      c.id,
      c.logId,
      c.areaName,
      c.formCode,
      c.severity === 'critical' ? 'Nghiêm trọng' : 'Cao',
      c.status,
      c.deviationSummary,
      c.rootCause,
      c.selectedAction || c.recommendedAction,
      c.retestResult,
      c.assignee,
      c.verifiedBy,
      c.dueDate,
      c.closedAt,
    ]),
  ];

  const areaRows: (string | number | boolean)[][] = [
    ['Mã khu vực', 'Tên khu vực / Thiết bị', 'Labo', 'Lĩnh vực', 'Hạng mục kiểm soát'],
    ...sortAreasByCodeAsc(areas).map((a) => [
      a.code,
      a.name,
      a.laboCode || (a.labType === 'micro' ? 'VSCĐ' : 'HCCĐ'),
      LAB_TYPE_LABELS[a.labType],
      formatAreaCategoryLabels(a).join(' | '),
    ]),
  ];

  const equipmentRows: (string | number | boolean)[][] = [
    [
      'Mã thiết bị',
      'Tên thiết bị',
      'Phân loại',
      'Lĩnh vực',
      'Khu vực lắp đặt',
      'Số GCN hiệu chuẩn',
      'Hạn hiệu chuẩn',
      'Ghi chú',
    ],
    ...equipment.map((e) => [
      e.code,
      e.name,
      EQUIPMENT_KIND_LABELS[e.equipmentKind],
      LAB_TYPE_LABELS[e.labType],
      e.areaName,
      e.calibrationCert,
      e.calibrationDueDate,
      e.notes,
    ]),
  ];

  const personnelRows: (string | number | boolean)[][] = [
    ['Mã nhân sự', 'Họ và tên', 'Vai trò', 'Phạm vi', 'Trách nhiệm', 'Trạng thái'],
    ...personnel.map((p) => [
      p.code,
      p.fullName,
      PERSONNEL_ROLE_LABELS[p.role] || p.role,
      formatPersonnelScopeLabel(p),
      p.qualification,
      p.active ? 'Đang công tác' : 'Tạm ngưng',
    ]),
  ];

  return [
    { sheetName: 'Quan trắc', values: logRows },
    { sheetName: 'CAPA', values: capaRows },
    { sheetName: 'Khu vực', values: areaRows },
    { sheetName: 'Thiết bị', values: equipmentRows },
    { sheetName: 'Nhân sự', values: personnelRows },
  ];
}

export function buildBackupBundle(params: {
  exportedBy: string;
  logs: MonitoringLog[];
  capas: CapaTicket[];
  reports: SavedReport[];
  areas: LabAreaConfig[];
  equipment: LabEquipmentItem[];
  personnel: LabPersonnelItem[];
  standards?: CatalogStandardItem[];
  accessPolicies: AccessPolicy[];
  publishRecords: PublishRecord[];
}): FecBackupBundle {
  return {
    schemaVersion: 'fec.v2',
    exportedAtIso: new Date().toISOString(),
    exportedBy: sanitizeString(params.exportedBy || 'Cán bộ FEC', 100),
    appName: 'FEC',
    counts: {
      logs: params.logs.length,
      capas: params.capas.length,
      reports: params.reports.length,
      areas: params.areas.length,
      equipment: params.equipment.length,
      personnel: params.personnel.length,
      ...(params.standards ? { standards: params.standards.length } : {}),
      accessPolicies: params.accessPolicies.length,
      publishRecords: params.publishRecords.length,
    },
    data: {
      logs: params.logs,
      capas: params.capas,
      reports: params.reports,
      areas: params.areas,
      equipment: params.equipment,
      personnel: params.personnel,
      ...(params.standards ? { standards: params.standards } : {}),
      accessPolicies: params.accessPolicies,
      publishRecords: params.publishRecords,
    },
  };
}

export function validateAndParseBackupJson(
  rawText: string
): { ok: true; bundle: FecBackupBundle } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawText) as Partial<FecBackupBundle>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Tệp sao lưu không đúng định dạng JSON đối tượng.' };
    }
    if (parsed.schemaVersion !== 'fec.v2' || parsed.appName !== 'FEC') {
      return {
        ok: false,
        error: 'Tệp sao lưu không thuộc chuẩn FEC (yêu cầu schemaVersion: "fec.v2").',
      };
    }
    const d = parsed.data;
    if (
      !d ||
      !Array.isArray(d.logs) ||
      !Array.isArray(d.capas) ||
      !Array.isArray(d.reports) ||
      !Array.isArray(d.areas) ||
      !Array.isArray(d.equipment) ||
      !Array.isArray(d.personnel)
    ) {
      return {
        ok: false,
        error: 'Tệp sao lưu thiếu các bảng dữ liệu cốt lõi (logs, capas, reports, areas, equipment, personnel).',
      };
    }

    const accessPolicies = Array.isArray(d.accessPolicies)
      ? d.accessPolicies
      : DEFAULT_ACCESS_POLICIES;
    const publishRecords = Array.isArray(d.publishRecords)
      ? d.publishRecords
      : DEFAULT_PUBLISH_RECORDS;
    const standards = Array.isArray(d.standards) ? d.standards : undefined;

    return {
      ok: true,
      bundle: {
        schemaVersion: 'fec.v2',
        exportedAtIso:
          typeof parsed.exportedAtIso === 'string'
            ? parsed.exportedAtIso
            : new Date().toISOString(),
        exportedBy: typeof parsed.exportedBy === 'string' ? parsed.exportedBy : 'FEC Backup',
        appName: 'FEC',
        counts: {
          logs: d.logs.length,
          capas: d.capas.length,
          reports: d.reports.length,
          areas: d.areas.length,
          equipment: d.equipment.length,
          personnel: d.personnel.length,
          ...(standards ? { standards: standards.length } : {}),
          accessPolicies: accessPolicies.length,
          publishRecords: publishRecords.length,
        },
        data: {
          logs: d.logs,
          capas: d.capas,
          reports: d.reports,
          areas: d.areas,
          equipment: d.equipment,
          personnel: d.personnel,
          ...(standards ? { standards } : {}),
          accessPolicies,
          publishRecords,
        },
      },
    };
  } catch {
    return { ok: false, error: 'Không thể phân tích tệp JSON sao lưu. Vui lòng kiểm tra lại nội dung tệp.' };
  }
}

export function buildAppDeepLink(origin: string, tab: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?tab=${encodeURIComponent(tab)}`;
}

/**
 * Safely resolves a relative repo data path or GitHub blob/raw HTTPS URL into a fetchable raw JSON URL.
 * Rejects non-GitHub external hosts and unsafe URL schemes.
 */
export function resolveGitHubRawJsonUrl(
  input: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: 'Vui lòng nhập đường dẫn tệp JSON trên GitHub.' };
  }

  if (trimmed === './data/fec-shared-data.json' || trimmed === '/data/fec-shared-data.json') {
    return { ok: true, url: './data/fec-shared-data.json' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error:
        'Đường dẫn không hợp lệ. Dùng link GitHub dạng https://github.com/<user>/<repo>/blob/main/public/data/fec-shared-data.json hoặc https://raw.githubusercontent.com/...',
    };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Chỉ hỗ trợ liên kết HTTPS an toàn từ GitHub.' };
  }

  if (parsed.hostname === 'raw.githubusercontent.com') {
    if (!parsed.pathname.toLowerCase().endsWith('.json')) {
      return { ok: false, error: 'Tệp đồng bộ GitHub phải có định dạng .json.' };
    }
    return { ok: true, url: parsed.toString() };
  }

  if (parsed.hostname === 'github.com') {
    const match = parsed.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+\.json)$/i);
    if (!match) {
      return {
        ok: false,
        error:
          'Link GitHub cần trỏ tới tệp .json cụ thể (ví dụ: https://github.com/user/repo/blob/main/public/data/fec-shared-data.json).',
      };
    }
    const [, owner, repo, branchAndPath] = match;
    return {
      ok: true,
      url: `https://raw.githubusercontent.com/${owner}/${repo}/${branchAndPath}`,
    };
  }

  return {
    ok: false,
    error: 'Chỉ chấp nhận đường dẫn từ github.com hoặc raw.githubusercontent.com.',
  };
}

/**
 * Builds a sanitized shared FEC bundle safe for committing to a shared GitHub repository.
 * Strips personal Gmail addresses from accessPolicies so private user emails are not published.
 */
export function buildGitHubSharedBundle(params: {
  exportedBy: string;
  logs: MonitoringLog[];
  capas: CapaTicket[];
  reports: SavedReport[];
  areas: LabAreaConfig[];
  equipment: LabEquipmentItem[];
  personnel: LabPersonnelItem[];
  standards?: CatalogStandardItem[];
  accessPolicies: AccessPolicy[];
  publishRecords: PublishRecord[];
}): FecBackupBundle {
  const usedEmails = new Set<string>(
    params.accessPolicies
      .filter((p) => !p.email.toLowerCase().endsWith('@gmail.com'))
      .map((p) => p.email.toLowerCase())
  );
  let fallbackIndex = 1;
  const sanitizedPolicies = params.accessPolicies.map((p) => {
    if (!p.email.toLowerCase().endsWith('@gmail.com')) return p;
    let replacement =
      p.role === 'admin' && !usedEmails.has('admin.fec@fec-lab.vn')
        ? 'admin.fec@fec-lab.vn'
        : `member${fallbackIndex++}.fec@fec-lab.vn`;
    while (usedEmails.has(replacement)) {
      replacement = `member${fallbackIndex++}.fec@fec-lab.vn`;
    }
    usedEmails.add(replacement);
    return {
      ...p,
      email: replacement,
      notes: 'Tài khoản mẫu cho kho GitHub dùng chung (thay bằng email nội bộ đơn vị).',
    };
  });
  return buildBackupBundle({
    ...params,
    accessPolicies: sanitizedPolicies,
  });
}

