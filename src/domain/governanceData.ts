import {
  AccessPolicy,
  AccessRole,
  CapaTicket,
  EffectivePermissions,
  FecBackupBundle,
  LabAreaConfig,
  LabEquipmentItem,
  LaboCode,
  LabPersonnelItem,
  MonitoringLog,
  PublishRecord,
  SavedReport,
} from './types';
import { CATEGORY_LABELS, LAB_TYPE_LABELS, sanitizeString } from './isoRules';
import { EQUIPMENT_KIND_LABELS, PERSONNEL_ROLE_LABELS } from './catalogData';

export const ALL_LABO_CODES: LaboCode[] = ['VSCĐ', 'SHPT', 'HCCĐ', 'PTTP'];

export const ACCESS_ROLE_LABELS: Record<AccessRole, string> = {
  admin: 'Quản trị hệ thống (Admin)',
  qa_manager: 'Quản lý Chất lượng (QA)',
  lab_manager: 'Trưởng phòng Thử nghiệm',
  analyst: 'Kỹ thuật viên thử nghiệm',
  viewer: 'Đánh giá viên (Chỉ xem)',
};

export const ACCESS_ROLE_DESCRIPTIONS: Record<AccessRole, string> = {
  admin: 'Toàn quyền quản trị hệ thống, phân quyền đăng nhập, sao lưu/xuất bản, Google Sheets và mở khóa CAPA.',
  qa_manager: 'Giám sát tuân thủ toàn phòng, phê duyệt đóng CAPA, xuất báo cáo và đồng bộ Google Sheets.',
  lab_manager: 'Quản lý Danh mục dữ liệu, ghi nhận đo, xử lý & đóng CAPA và sao lưu hồ sơ định kỳ.',
  analyst: 'Ghi nhận số liệu quan trắc theo phạm vi Labo được phân công và cập nhật tiến độ xử lý CAPA.',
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
    role: 'analyst',
    allowedLabos: ['VSCĐ', 'SHPT'],
    active: true,
    notes: 'Phụ trách phòng SHPT và tủ ATSH cấp II.',
    updatedAtIso: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'acc-hh-01',
    email: 'quocbao.hh@fec-lab.vn',
    displayName: 'KS. Trần Quốc Bảo',
    personnelCode: 'NV-HH-01',
    role: 'analyst',
    allowedLabos: ['HCCĐ', 'PTTP'],
    active: true,
    notes: 'Phụ trách phòng Cân/HPLC, tủ hút khí độc và kho CRM.',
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

export function resolveEffectivePermissions(
  role: AccessRole,
  allowedLabos: LaboCode[] = ALL_LABO_CODES
): EffectivePermissions {
  const safeLabos = allowedLabos.length > 0 ? allowedLabos : ALL_LABO_CODES;
  const roleLabel = ACCESS_ROLE_LABELS[role];
  switch (role) {
    case 'admin':
      return {
        role,
        roleLabel,
        allowedLabos: ALL_LABO_CODES,
        canRecordLogs: true,
        canDeleteLogs: true,
        canUpdateCapa: true,
        canCloseCapa: true,
        canManageCatalog: true,
        canExportReports: true,
        canSyncSheets: true,
        canBackupPublish: true,
        canManageAccess: true,
      };
    case 'qa_manager':
      return {
        role,
        roleLabel,
        allowedLabos: safeLabos,
        canRecordLogs: true,
        canDeleteLogs: false,
        canUpdateCapa: true,
        canCloseCapa: true,
        canManageCatalog: true,
        canExportReports: true,
        canSyncSheets: true,
        canBackupPublish: true,
        canManageAccess: false,
      };
    case 'lab_manager':
      return {
        role,
        roleLabel,
        allowedLabos: safeLabos,
        canRecordLogs: true,
        canDeleteLogs: true,
        canUpdateCapa: true,
        canCloseCapa: true,
        canManageCatalog: true,
        canExportReports: true,
        canSyncSheets: true,
        canBackupPublish: true,
        canManageAccess: false,
      };
    case 'analyst':
      return {
        role,
        roleLabel,
        allowedLabos: safeLabos,
        canRecordLogs: true,
        canDeleteLogs: false,
        canUpdateCapa: true,
        canCloseCapa: false,
        canManageCatalog: false,
        canExportReports: true,
        canSyncSheets: false,
        canBackupPublish: false,
        canManageAccess: false,
      };
    case 'viewer':
      return {
        role,
        roleLabel,
        allowedLabos: safeLabos,
        canRecordLogs: false,
        canDeleteLogs: false,
        canUpdateCapa: false,
        canCloseCapa: false,
        canManageCatalog: false,
        canExportReports: true,
        canSyncSheets: false,
        canBackupPublish: false,
        canManageAccess: false,
      };
  }
}

export function resolvePolicyForEmail(
  email: string | null | undefined,
  policies: AccessPolicy[]
): { policy: AccessPolicy | null; permissions: EffectivePermissions; isLocked: boolean } {
  if (!email) {
    return {
      policy: null,
      permissions: resolveEffectivePermissions('admin', ALL_LABO_CODES),
      isLocked: false,
    };
  }
  const normalized = email.trim().toLowerCase();
  const matched = policies.find((p) => p.email.trim().toLowerCase() === normalized) || null;
  if (!matched) {
    if (normalized === 'pingpongduongso14@gmail.com') {
      return {
        policy: null,
        permissions: resolveEffectivePermissions('admin', ALL_LABO_CODES),
        isLocked: false,
      };
    }
    return {
      policy: null,
      permissions: resolveEffectivePermissions('analyst', ALL_LABO_CODES),
      isLocked: false,
    };
  }
  if (!matched.active) {
    return {
      policy: matched,
      permissions: resolveEffectivePermissions('viewer', matched.allowedLabos),
      isLocked: true,
    };
  }
  return {
    policy: matched,
    permissions: resolveEffectivePermissions(matched.role, matched.allowedLabos),
    isLocked: false,
  };
}

export interface AccessPolicyDraft {
  id?: string;
  email: string;
  displayName: string;
  personnelCode: string;
  role: AccessRole;
  allowedLabos: LaboCode[];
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

  return {
    ok: true,
    policy: {
      id: draft.id || `acc-${slug || Date.now()}`,
      email,
      displayName,
      personnelCode,
      role: draft.role,
      allowedLabos: Array.from(new Set(draft.allowedLabos)),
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
    ...areas.map((a) => [
      a.code,
      a.name,
      a.laboCode || (a.labType === 'micro' ? 'VSCĐ' : 'HCCĐ'),
      LAB_TYPE_LABELS[a.labType],
      a.categories.map((c) => CATEGORY_LABELS[c]).join(' | '),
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
    ['Mã nhân sự', 'Họ và tên', 'Vai trò', 'Phạm vi PTN', 'Năng lực / Chứng chỉ', 'Trạng thái'],
    ...personnel.map((p) => [
      p.code,
      p.fullName,
      PERSONNEL_ROLE_LABELS[p.role],
      p.labScope === 'all' ? 'Cả hai lĩnh vực (Vi sinh & Hóa)' : LAB_TYPE_LABELS[p.labScope],
      p.qualification,
      p.active ? 'Đang công tác' : 'Tạm ngưng',
    ]),
  ];

  return [
    { sheetName: 'Quan_Trac', values: logRows },
    { sheetName: 'CAPA', values: capaRows },
    { sheetName: 'Khu_Vuc', values: areaRows },
    { sheetName: 'Thiet_Bi', values: equipmentRows },
    { sheetName: 'Nhan_Su', values: personnelRows },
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
    return { ok: true, url: '/data/fec-shared-data.json' };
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

