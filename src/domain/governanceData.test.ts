import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ACCESS_ROLE_LABELS,
  buildAppDeepLink,
  buildBackupBundle,
  buildGitHubSharedBundle,
  buildSheetsExportPayloads,
  canEditAreaCategoryForPermissions,
  canEditCapaForPermissions,
  canEditLogForPermissions,
  DEFAULT_ACCESS_POLICIES,
  DEFAULT_PUBLISH_RECORDS,
  DEFAULT_ROLE_PERMISSIONS_MATRIX,
  emailToMemberKey,
  extractSpreadsheetGid,
  extractSpreadsheetId,
  filterAreasForPermissions,
  filterCapasForPermissions,
  filterCategoriesForPermissions,
  filterLogsForPermissions,
  formatSheetA1Range,
  hasRestrictedAssignmentScope,
  inferAssignedAreasFromPersonnel,
  inferAssignedCategoriesFromAreas,
  isCategoryAssignedForPermissions,
  isCustomRolePermissionsMatrix,
  normalizeSheetGrid,
  resolveEffectivePermissions,
  resolveGitHubRawJsonUrl,
  resolvePolicyForEmail,
  sanitizeRolePermissionsMatrix,
  setRoleMatrixAllPermissions,
  syncPoliciesFromAreaAssignments,
  toggleRoleMatrixPermission,
  validateAccessPolicyDraft,
  validateAndParseBackupJson,
} from './governanceData';
import {
  GoogleSheetsApiError,
  readAllSheetsFromSpreadsheet,
  readSheetWithAutoRecovery,
} from '../lib/googleSheetsApi';
import {
  applySheetsImportToDataset,
  matchSheetToFecModule,
  parseSpreadsheetToFecData,
} from './sheetsImporter';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  buildFirestoreSyncPlan,
  chunkArray,
  DELETED_DEFAULTS_DOC_ID,
  ExistingCloudRegistry,
  isFirestoreQuotaError,
  summarizeSyncPlan,
} from './firestoreSyncPayloads';
import {
  addDeletedDefaultId,
  appendCloudBackupHistory,
  computeDatasetFingerprint,
  computeDeletedDefaultIdsFromDataset,
  DEFAULT_CLOUD_AUTO_BACKUP_CONFIG,
  EMPTY_DELETED_DEFAULT_IDS,
  filterOutDeletedDefaults,
  hasAnyDeletedDefaultIds,
  mergeDeletedDefaultIds,
  parseCloudAutoBackupConfig,
  parseCloudBackupHistory,
  removeDeletedDefaultId,
  sanitizeDeletedDefaultIds,
} from './dataPersistence';
import { LAB_AREAS } from './isoRules';
import { DEFAULT_EQUIPMENT_CATALOG, DEFAULT_PERSONNEL_CATALOG, ISO_STANDARDS_CATALOG } from './catalogData';
import { SEED_CAPA_TICKETS, SEED_MONITORING_LOGS, SEED_SAVED_REPORTS } from './seedData';

test('extractSpreadsheetId & extractSpreadsheetGid parse standard, multi-account /u/N/ URLs, and raw IDs', () => {
  assert.equal(
    extractSpreadsheetId(
      'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0'
    ),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(
    extractSpreadsheetId(
      'https://docs.google.com/spreadsheets/u/1/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit?gid=987654#gid=987654'
    ),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(
    extractSpreadsheetId('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(extractSpreadsheetId('not-a-valid-sheet'), null);
  assert.equal(extractSpreadsheetId(''), null);

  assert.equal(
    extractSpreadsheetGid(
      'https://docs.google.com/spreadsheets/u/0/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=123456'
    ),
    123456
  );
  assert.equal(
    extractSpreadsheetGid(
      'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit?usp=sharing&gid=0'
    ),
    0
  );
  assert.equal(
    extractSpreadsheetGid('https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit'),
    null
  );
});

test('formatSheetA1Range escapes quotes cleanly and normalizeSheetGrid preserves ragged columns', () => {
  assert.equal(formatSheetA1Range('Trang tính 1'), "'Trang tính 1'");
  assert.equal(formatSheetA1Range("Phòng 'Vi sinh' A", 'A1'), "'Phòng ''Vi sinh'' A'!A1");

  const empty = normalizeSheetGrid([]);
  assert.deepEqual(empty, { headers: [], rows: [], totalRows: 0, columnCount: 0 });

  // Ragged rows: header row has 1 cell, data row 2 has 4 cells
  const ragged = normalizeSheetGrid(
    [
      ['Báo cáo FEC'],
      ['Mã', 'Khu vực', 'Nhiệt độ', 'Độ ẩm'],
      ['LOG-1', 'Phòng VSCĐ', 23.5],
      ['LOG-2', 'Phòng SHPT', 22.1, 55],
    ],
    2
  );
  assert.equal(ragged.columnCount, 4);
  assert.equal(ragged.totalRows, 3);
  assert.equal(ragged.rows.length, 2);
  assert.deepEqual(ragged.headers, ['Báo cáo FEC', 'Cột 2', 'Cột 3', 'Cột 4']);
  assert.deepEqual(ragged.rows[1], ['LOG-1', 'Phòng VSCĐ', '23.5', '']);
});

test('readSheetWithAutoRecovery recovers from HTTP 400 stale sheet name and flags 401/403 reauth', async () => {
  const originalFetch = globalThis.fetch;
  try {
    let calls = 0;
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input);
      calls++;
      if (url.includes('/values/') && url.includes('Quan_Trac')) {
        return new Response(
          JSON.stringify({
            error: {
              code: 400,
              message: "Unable to parse range: 'Quan_Trac'",
              status: 'INVALID_ARGUMENT',
            },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('fields=spreadsheetId')) {
        return new Response(
          JSON.stringify({
            spreadsheetId: 'sheet-abc',
            spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/sheet-abc/edit',
            properties: { title: 'Sổ Nhiệt Ẩm PTN' },
            sheets: [
              { properties: { sheetId: 0, title: 'Trang tính1' } },
              { properties: { sheetId: 42, title: 'Dữ liệu Vi sinh' } },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          values: [
            ['Ngày', 'Khu vực', 'Nhiệt độ'],
            ['2026-12-11', 'VSCĐ-01', '24.2'],
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const recovered = await readSheetWithAutoRecovery('sheet-abc', 'Quan_Trac', 'tok-valid', {
      preferredGid: 42,
    });
    assert.equal(calls, 3);
    assert.equal(recovered.sheetName, 'Dữ liệu Vi sinh');
    assert.equal(recovered.refreshedMetadata?.title, 'Sổ Nhiệt Ẩm PTN');
    assert.deepEqual(recovered.headers, ['Ngày', 'Khu vực', 'Nhiệt độ']);
    assert.equal(recovered.totalRows, 1);

    // Verify 401 throws GoogleSheetsApiError with requiresReauth = true without retrying
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          error: { code: 401, message: 'Invalid Credentials', status: 'UNAUTHENTICATED' },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    await assert.rejects(
      () => readSheetWithAutoRecovery('sheet-abc', 'Trang tính1', 'tok-expired'),
      (err: unknown) =>
        err instanceof GoogleSheetsApiError && err.status === 401 && err.requiresReauth === true
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('buildSheetsExportPayloads produces 5 structured tabs linked to live FEC datasets', () => {
  const payloads = buildSheetsExportPayloads({
    logs: SEED_MONITORING_LOGS,
    capas: SEED_CAPA_TICKETS,
    areas: LAB_AREAS,
    equipment: DEFAULT_EQUIPMENT_CATALOG,
    personnel: DEFAULT_PERSONNEL_CATALOG,
  });

  assert.equal(payloads.length, 5);
  assert.deepEqual(
    payloads.map((p) => p.sheetName),
    ['Quan trắc', 'CAPA', 'Khu vực', 'Thiết bị', 'Nhân sự']
  );
  // Both new Vietnamese tab names and legacy ASCII underscore names map to the same FEC modules
  assert.equal(matchSheetToFecModule('Quan trắc', []), 'logs');
  assert.equal(matchSheetToFecModule('Quan_Trac', []), 'logs');
  assert.equal(matchSheetToFecModule('Khu vực', []), 'areas');
  assert.equal(matchSheetToFecModule('Khu_Vuc', []), 'areas');
  assert.equal(matchSheetToFecModule('Thiết bị', []), 'equipment');
  assert.equal(matchSheetToFecModule('Thiet_Bi', []), 'equipment');
  assert.equal(matchSheetToFecModule('Nhân sự', []), 'personnel');
  assert.equal(matchSheetToFecModule('Nhan_Su', []), 'personnel');
  assert.equal(payloads[0].values.length, SEED_MONITORING_LOGS.length + 1);
  assert.equal(payloads[1].values.length, SEED_CAPA_TICKETS.length + 1);
  assert.equal(payloads[2].values.length, LAB_AREAS.length + 1);
  assert.equal(payloads[3].values.length, DEFAULT_EQUIPMENT_CATALOG.length + 1);
  assert.equal(payloads[4].values.length, DEFAULT_PERSONNEL_CATALOG.length + 1);
});

test('buildBackupBundle and validateAndParseBackupJson round-trip cleanly and reject invalid JSON', () => {
  const bundle = buildBackupBundle({
    exportedBy: 'TS. Vũ Đình Long',
    logs: SEED_MONITORING_LOGS,
    capas: SEED_CAPA_TICKETS,
    reports: SEED_SAVED_REPORTS,
    areas: LAB_AREAS,
    equipment: DEFAULT_EQUIPMENT_CATALOG,
    personnel: DEFAULT_PERSONNEL_CATALOG,
    accessPolicies: DEFAULT_ACCESS_POLICIES,
    publishRecords: DEFAULT_PUBLISH_RECORDS,
  });

  const serialized = JSON.stringify(bundle);
  const parsed = validateAndParseBackupJson(serialized);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.bundle.counts.logs, SEED_MONITORING_LOGS.length);
    assert.equal(parsed.bundle.counts.areas, LAB_AREAS.length);
    assert.equal(parsed.bundle.counts.accessPolicies, DEFAULT_ACCESS_POLICIES.length);
  }

  const badVersion = validateAndParseBackupJson(JSON.stringify({ schemaVersion: 'old' }));
  assert.equal(badVersion.ok, false);

  const badJson = validateAndParseBackupJson('{invalid-json');
  assert.equal(badJson.ok, false);
});

test('RBAC access policy validation and effective permission resolution enforce strict roles', () => {
  const adminPerms = resolveEffectivePermissions('admin');
  assert.equal(adminPerms.canManageAccess, true);
  assert.equal(adminPerms.canSyncSheets, true);
  assert.equal(adminPerms.canCloseCapa, true);

  assert.deepEqual(
    [
      ACCESS_ROLE_LABELS.admin,
      ACCESS_ROLE_LABELS.lab_manager,
      ACCESS_ROLE_LABELS.qa_manager,
      ACCESS_ROLE_LABELS.labo_head,
      ACCESS_ROLE_LABELS.analyst,
    ],
    [
      'Quản trị hệ thống (Admin)',
      'Trưởng phòng',
      'Phó trưởng phòng',
      'Trưởng Labo',
      'Nhân viên',
    ]
  );

  const laboHeadPerms = resolveEffectivePermissions('labo_head', ['VSCĐ', 'SHPT']);
  assert.equal(laboHeadPerms.roleLabel, 'Trưởng Labo');
  assert.equal(laboHeadPerms.canRecordLogs, true);
  assert.equal(laboHeadPerms.canCloseCapa, true);
  assert.equal(laboHeadPerms.canManageCatalog, true);
  assert.equal(laboHeadPerms.canManageAccess, false);
  assert.equal(laboHeadPerms.canDeleteLogs, false);

  const viewerPerms = resolveEffectivePermissions('viewer', ['VSCĐ']);
  assert.equal(viewerPerms.canRecordLogs, false);
  assert.equal(viewerPerms.canManageCatalog, false);
  assert.equal(viewerPerms.canExportReports, true);

  const lockedResult = resolvePolicyForEmail('minhanh.vs@fec-lab.vn', [
    { ...DEFAULT_ACCESS_POLICIES[3], active: false },
  ]);
  assert.equal(lockedResult.isLocked, true);
  assert.equal(lockedResult.permissions.canRecordLogs, false);

  const badEmail = validateAccessPolicyDraft(
    {
      email: 'not-an-email',
      displayName: 'Test User',
      personnelCode: 'NV-99',
      role: 'analyst',
      allowedLabos: ['VSCĐ'],
      active: true,
      notes: '',
    },
    DEFAULT_ACCESS_POLICIES
  );
  assert.equal(badEmail.ok, false);

  const dupEmail = validateAccessPolicyDraft(
    {
      email: 'pingpongduongso14@gmail.com',
      displayName: 'Duplicate',
      personnelCode: 'QL-02',
      role: 'analyst',
      allowedLabos: ['VSCĐ'],
      active: true,
      notes: '',
    },
    DEFAULT_ACCESS_POLICIES
  );
  assert.equal(dupEmail.ok, false);

  const okPolicy = validateAccessPolicyDraft(
    {
      email: 'KTV.Moi@fec-lab.vn',
      displayName: 'KTV. Nguyễn Hoàng Nam',
      personnelCode: 'nv-vs-04',
      role: 'labo_head',
      allowedLabos: ['VSCĐ', 'SHPT'],
      active: true,
      notes: 'Trưởng Labo mới bổ nhiệm',
    },
    DEFAULT_ACCESS_POLICIES
  );
  assert.equal(okPolicy.ok, true);
  if (okPolicy.ok) {
    assert.equal(okPolicy.policy.email, 'ktv.moi@fec-lab.vn');
    assert.equal(okPolicy.policy.personnelCode, 'NV-VS-04');
    assert.equal(okPolicy.policy.role, 'labo_head');
  }

  assert.equal(
    buildAppDeepLink('https://fec.example.com/', 'sheets'),
    'https://fec.example.com/?tab=sheets'
  );
});

test('RolePermissionsMatrix helpers toggle non-admin roles, protect admin from lockout, and apply to effective permissions', () => {
  assert.equal(isCustomRolePermissionsMatrix(DEFAULT_ROLE_PERMISSIONS_MATRIX), false);

  // Admin cannot be stripped of permissions
  const attemptAdminToggle = toggleRoleMatrixPermission(
    DEFAULT_ROLE_PERMISSIONS_MATRIX,
    'admin',
    'canManageAccess'
  );
  assert.equal(attemptAdminToggle.admin.canManageAccess, true);
  assert.equal(isCustomRolePermissionsMatrix(attemptAdminToggle), false);

  // Toggling Trưởng Labo canBackupPublish works and flows into resolveEffectivePermissions
  const toggled = toggleRoleMatrixPermission(
    DEFAULT_ROLE_PERMISSIONS_MATRIX,
    'labo_head',
    'canBackupPublish'
  );
  assert.equal(toggled.labo_head.canBackupPublish, true);
  assert.equal(isCustomRolePermissionsMatrix(toggled), true);

  const customPerms = resolveEffectivePermissions('labo_head', ['VSCĐ', 'SHPT'], toggled);
  assert.equal(customPerms.canBackupPublish, true);
  assert.equal(customPerms.canManageAccess, false);

  // Bulk toggle for Nhân viên
  const analystAllOff = setRoleMatrixAllPermissions(toggled, 'analyst', false);
  assert.equal(analystAllOff.analyst.canRecordLogs, false);
  assert.equal(analystAllOff.analyst.canExportReports, false);

  // Sanitizer restores admin full access even from corrupted stored payload
  const sanitized = sanitizeRolePermissionsMatrix({
    admin: { canManageAccess: false, canRecordLogs: false },
    analyst: { canManageCatalog: true },
  });
  assert.equal(sanitized.admin.canManageAccess, true);
  assert.equal(sanitized.admin.canRecordLogs, true);
  assert.equal(sanitized.analyst.canManageCatalog, true);
  assert.equal(sanitized.analyst.canRecordLogs, true);
});

test('resolveGitHubRawJsonUrl converts GitHub blob URLs, allows repo path, and rejects unsafe hosts/schemes', () => {
  assert.deepEqual(resolveGitHubRawJsonUrl('/data/fec-shared-data.json'), {
    ok: true,
    url: './data/fec-shared-data.json',
  });
  assert.deepEqual(resolveGitHubRawJsonUrl('./data/fec-shared-data.json'), {
    ok: true,
    url: './data/fec-shared-data.json',
  });

  const fromBlob = resolveGitHubRawJsonUrl(
    'https://github.com/my-org/fec-lab/blob/main/public/data/fec-shared-data.json'
  );
  assert.deepEqual(fromBlob, {
    ok: true,
    url: 'https://raw.githubusercontent.com/my-org/fec-lab/main/public/data/fec-shared-data.json',
  });

  const fromRaw = resolveGitHubRawJsonUrl(
    'https://raw.githubusercontent.com/my-org/fec-lab/main/public/data/fec-shared-data.json'
  );
  assert.equal(fromRaw.ok, true);

  assert.equal(resolveGitHubRawJsonUrl('http://github.com/a/b/blob/main/data.json').ok, false);
  assert.equal(resolveGitHubRawJsonUrl('https://evil.example.com/data.json').ok, false);
  assert.equal(resolveGitHubRawJsonUrl('javascript:alert(1)').ok, false);
  assert.equal(
    resolveGitHubRawJsonUrl('https://github.com/my-org/fec-lab/blob/main/README.md').ok,
    false
  );
});

test('buildGitHubSharedBundle sanitizes personal Gmail addresses cleanly without duplicates', () => {
  const extraGmailPolicy = {
    ...DEFAULT_ACCESS_POLICIES[3],
    id: 'acc-extra-gmail',
    email: 'personal.analyst@gmail.com',
  };
  const shared = buildGitHubSharedBundle({
    exportedBy: 'TS. Vũ Đình Long',
    logs: SEED_MONITORING_LOGS,
    capas: SEED_CAPA_TICKETS,
    reports: SEED_SAVED_REPORTS,
    areas: LAB_AREAS,
    equipment: DEFAULT_EQUIPMENT_CATALOG,
    personnel: DEFAULT_PERSONNEL_CATALOG,
    accessPolicies: [...DEFAULT_ACCESS_POLICIES, extraGmailPolicy],
    publishRecords: DEFAULT_PUBLISH_RECORDS,
  });

  const serialized = JSON.stringify(shared);
  assert.equal(serialized.includes('@gmail.com'), false);
  const emails = shared.data.accessPolicies.map((p) => p.email);
  assert.equal(new Set(emails).size, emails.length);
  assert.equal(emails.includes('admin.fec@fec-lab.vn'), true);
  assert.equal(validateAndParseBackupJson(serialized).ok, true);
});

test('committed public/data/fec-shared-data.json is valid FEC v2 backup and contains no personal Gmail leaks', () => {
  const filePath = path.resolve(process.cwd(), 'public/data/fec-shared-data.json');
  const raw = fs.readFileSync(filePath, 'utf8');
  assert.equal(raw.includes('@gmail.com'), false);

  const parsed = validateAndParseBackupJson(raw);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.bundle.counts.areas, LAB_AREAS.length);
    assert.equal(parsed.bundle.counts.equipment, DEFAULT_EQUIPMENT_CATALOG.length);
    assert.equal(parsed.bundle.counts.personnel, DEFAULT_PERSONNEL_CATALOG.length);
    assert.equal(parsed.bundle.counts.logs, 0);
    assert.equal(parsed.bundle.counts.capas, 0);
    assert.equal(parsed.bundle.counts.reports, 0);
    assert.equal(parsed.bundle.counts.publishRecords, 0);
  }
});

test('parseSpreadsheetToFecData round-trips all 5 FEC sheets accurately and preserves Vietnamese codes + foreign keys', () => {
  const exported = buildSheetsExportPayloads({
    logs: SEED_MONITORING_LOGS,
    capas: SEED_CAPA_TICKETS,
    areas: LAB_AREAS,
    equipment: DEFAULT_EQUIPMENT_CATALOG,
    personnel: DEFAULT_PERSONNEL_CATALOG,
  });

  const tabs = exported.map((p) => ({
    sheetName: p.sheetName,
    grid: normalizeSheetGrid(p.values),
  }));

  // Add a custom-named sheet that should be matched by column headers (Phan_Quyen)
  tabs.push({
    sheetName: 'Danh sách phân quyền',
    grid: normalizeSheetGrid([
      ['Email', 'Họ và tên', 'Mã nhân sự', 'Vai trò', 'Phạm vi Labo', 'Trạng thái', 'Ghi chú'],
      ['qa.new@fec-lab.vn', 'ThS. Phạm Hồng Hà', 'QA-02', 'Quản lý Chất lượng (QA)', 'VSCĐ, SHPT', 'Hoạt động', 'Đánh giá viên mới'],
    ]),
  });

  const existing = {
    areas: LAB_AREAS,
    equipment: DEFAULT_EQUIPMENT_CATALOG,
    personnel: DEFAULT_PERSONNEL_CATALOG,
    logs: SEED_MONITORING_LOGS,
    capas: SEED_CAPA_TICKETS,
    accessPolicies: DEFAULT_ACCESS_POLICIES,
    ownerId: 'uid-test',
  };

  const parsed = parseSpreadsheetToFecData('FEC Master Sheet', tabs, existing);
  assert.equal(parsed.matchedTabs.length, 6);
  assert.equal(parsed.unmatchedSheets.length, 0);
  assert.equal(parsed.data.areas?.length, LAB_AREAS.length);
  assert.equal(parsed.data.equipment?.length, DEFAULT_EQUIPMENT_CATALOG.length);
  assert.equal(parsed.data.personnel?.length, DEFAULT_PERSONNEL_CATALOG.length);
  assert.equal(parsed.data.logs?.length, SEED_MONITORING_LOGS.length);
  assert.equal(parsed.data.capas?.length, SEED_CAPA_TICKETS.length);
  assert.equal(parsed.data.accessPolicies?.length, 1);

  // Test header-only detection on Sheet1 + Vietnamese area code + foreign key linking
  assert.equal(matchSheetToFecModule('Sheet1', ['Mã khu vực', 'Tên khu vực', 'Labo', 'Hạng mục']), 'areas');

  const customImport = parseSpreadsheetToFecData(
    'Custom Sheet',
    [
      {
        sheetName: 'Sheet1',
        grid: normalizeSheetGrid([
          ['Mã khu vực', 'Tên khu vực', 'Labo', 'Lĩnh vực', 'Hạng mục kiểm soát'],
          ['PHÒNG ĐỆM-09', 'Phòng Đệm Vô trùng SHPT', 'SHPT', 'Sinh học', 'Nhiệt độ & Độ ẩm | Vi sinh không khí'],
        ]),
      },
      {
        sheetName: 'Thiet_Bi',
        grid: normalizeSheetGrid([
          ['Mã thiết bị', 'Tên thiết bị', 'Phân loại', 'Lĩnh vực', 'Khu vực lắp đặt', 'Số GCN hiệu chuẩn', 'Hạn hiệu chuẩn', 'Ghi chú'],
          ['TH-SHPT-09', 'Nhiệt ẩm kế SHPT 09', 'Nhiệt ẩm kế', 'Sinh học', 'Phòng Đệm Vô trùng SHPT', 'HC-2026-999', '15/06/2027', 'Mới nhập'],
        ]),
      },
      {
        sheetName: 'Ghi chú nội bộ',
        grid: normalizeSheetGrid([['Ghi chú chung'], ['Không liên kết']]),
      },
    ],
    existing
  );

  assert.equal(customImport.matchedTabs.length, 2);
  assert.deepEqual(customImport.unmatchedSheets, ['Ghi chú nội bộ']);
  const importedArea = customImport.data.areas?.[0];
  const importedEq = customImport.data.equipment?.[0];
  assert.ok(importedArea);
  assert.ok(importedEq);
  assert.equal(importedArea.code, 'PHÒNG ĐỆM-09');
  assert.equal(importedArea.laboCode, 'SHPT');
  assert.match(importedArea.id, /^[a-zA-Z0-9_-]+$/);
  // Foreign key automatically linked to the newly imported area!
  assert.equal(importedEq.areaId, importedArea.id);
  assert.equal(importedEq.calibrationDueDate, '2027-06-15');

  const merged = applySheetsImportToDataset(existing, customImport, 'merge');
  assert.equal(merged.areas.length, LAB_AREAS.length + 1);
  assert.equal(merged.equipment.length, DEFAULT_EQUIPMENT_CATALOG.length + 1);
  assert.equal(merged.logs.length, SEED_MONITORING_LOGS.length);

  const replaced = applySheetsImportToDataset(existing, customImport, 'replace');
  assert.equal(replaced.areas.length, 1);
  assert.equal(replaced.equipment.length, 1);
  // Unmatched modules stay untouched even in replace mode
  assert.equal(replaced.logs.length, SEED_MONITORING_LOGS.length);
  assert.equal(replaced.personnel.length, DEFAULT_PERSONNEL_CATALOG.length);
});

test('readAllSheetsFromSpreadsheet fetches metadata and batch-reads every sheet tab', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input);
      if (url.includes('fields=spreadsheetId')) {
        return new Response(
          JSON.stringify({
            spreadsheetId: 'sheet-full',
            spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/sheet-full/edit',
            properties: { title: 'FEC Full Workbook' },
            sheets: [
              { properties: { sheetId: 0, title: 'Khu_Vuc' } },
              { properties: { sheetId: 1, title: 'Nhan_Su' } },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      assert.equal(url.includes('/values:batchGet'), true);
      return new Response(
        JSON.stringify({
          valueRanges: [
            {
              range: "'Khu_Vuc'!A1:E2",
              values: [
                ['Mã khu vực', 'Tên khu vực / Thiết bị', 'Labo', 'Lĩnh vực', 'Hạng mục kiểm soát'],
                ['PTN-VS-01', 'Phòng Vi sinh', 'VSCĐ', 'Sinh học', 'Nhiệt độ & Độ ẩm'],
              ],
            },
            {
              range: "'Nhan_Su'!A1:F2",
              values: [
                ['Mã nhân sự', 'Họ và tên', 'Vai trò', 'Phạm vi PTN', 'Năng lực / Chứng chỉ', 'Trạng thái'],
                ['NV-01', 'KTV. An', 'Kỹ thuật viên thử nghiệm', 'Sinh học', 'ISO 17025', 'Đang công tác'],
              ],
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const result = await readAllSheetsFromSpreadsheet('sheet-full', 'tok-123');
    assert.equal(result.metadata.title, 'FEC Full Workbook');
    assert.equal(result.tabs.length, 2);
    assert.equal(result.tabs[0].sheetName, 'Khu_Vuc');
    assert.equal(result.tabs[0].grid.totalRows, 1);
    assert.equal(result.tabs[1].sheetName, 'Nhan_Su');
    assert.equal(result.tabs[1].grid.totalRows, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('parseSpreadsheetToFecData guarantees non-empty Firestore-required strings even when sheet cells are blank', () => {
  const existing = {
    areas: LAB_AREAS,
    equipment: DEFAULT_EQUIPMENT_CATALOG,
    personnel: DEFAULT_PERSONNEL_CATALOG,
    logs: [],
    capas: [],
    accessPolicies: DEFAULT_ACCESS_POLICIES,
    ownerId: 'uid-admin',
  };

  const parsed = parseSpreadsheetToFecData(
    'Sparse Sheet',
    [
      {
        sheetName: 'Quan_Trac',
        grid: normalizeSheetGrid([
          ['Mã bản ghi', 'Khu vực / Phòng TN', 'Giá trị đo', 'Ngưỡng ISO 17025/GLP', 'Kết quả'],
          ['LOG-BLANK-1', 'Phòng Vi sinh', '', '', 'Đạt'],
        ]),
      },
      {
        sheetName: 'CAPA',
        grid: normalizeSheetGrid([
          ['Mã CAPA', 'Mã quan trắc', 'Khu vực', 'Mô tả vượt ngưỡng', 'Hành động khắc phục'],
          ['CAPA-BLANK-1', 'LOG-BLANK-1', 'Phòng Vi sinh', '', ''],
        ]),
      },
    ],
    existing
  );

  const log = parsed.data.logs?.[0];
  const capa = parsed.data.capas?.[0];
  assert.ok(log);
  assert.ok(capa);
  assert.equal(log.summaryText.length > 0, true);
  assert.equal(log.thresholdText.length > 0, true);
  assert.equal(log.formCode.length > 0, true);
  assert.equal(log.recordedAt.length > 0, true);
  assert.equal(log.recordedBy.length > 0, true);
  assert.equal(capa.deviationSummary.length > 0, true);
  assert.equal(capa.recommendedAction.length > 0, true);
});

test('buildFirestoreSyncPlan obeys firestore.rules for creates, idempotent re-sync updates, non-admin allowlists, and CAPA parent checks', () => {
  const emptyRegistry: ExistingCloudRegistry = {
    catalog: new Map(),
    logs: new Map(),
    capas: new Map(),
    accessPolicies: new Map(),
  };

  // 1. Fresh sync: creates logs in Phase 1 and valid CAPAs in Phase 2, skips orphan CAPA whose logId is absent
  const orphanCapa = {
    ...SEED_CAPA_TICKETS[0],
    id: 'CAPA-ORPHAN-99',
    logId: 'LOG-DOES-NOT-EXIST',
  };
  const blankSummaryLog = {
    ...SEED_MONITORING_LOGS[0],
    summaryText: '',
    thresholdText: '',
    metrics: Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`k${i}`, i])),
  };

  const freshPlan = buildFirestoreSyncPlan({
    uid: 'uid-admin',
    userEmail: ADMIN_BOOTSTRAP_EMAIL,
    registry: emptyRegistry,
    areas: LAB_AREAS.slice(0, 2),
    logs: [blankSummaryLog],
    capas: [SEED_CAPA_TICKETS[0], orphanCapa],
    accessPolicies: DEFAULT_ACCESS_POLICIES.slice(0, 1),
  });

  assert.equal(freshPlan.skippedCapasMissingLog, 1);
  assert.equal(freshPlan.phase2CapaOps.length, 1);
  assert.equal(freshPlan.phase2CapaOps[0].mode, 'create');
  assert.equal(freshPlan.phase2CapaOps[0].data.status, 'open');

  const logCreateOp = freshPlan.phase1Ops.find((o) => o.collection === 'monitoring_logs');
  assert.ok(logCreateOp);
  assert.equal(logCreateOp.mode, 'create');
  assert.equal(String(logCreateOp.data.summaryText).length > 0, true);
  assert.equal(String(logCreateOp.data.thresholdText).length > 0, true);
  assert.equal(Object.keys(logCreateOp.data.metrics as Record<string, unknown>).length <= 20, true);

  // 2. Re-sync when docs ALREADY exist in Firestore: MUST use mode='update' and NEVER include immutable createdAt/id/ownerId/itemType/logId
  const existingRegistry: ExistingCloudRegistry = {
    catalog: new Map([[LAB_AREAS[0].id, { ownerId: 'uid-user', itemType: 'area' }]]),
    logs: new Map([[SEED_MONITORING_LOGS[0].id, { ownerId: 'uid-user' }]]),
    capas: new Map([
      [
        SEED_CAPA_TICKETS[0].id,
        { ownerId: 'uid-user', logId: SEED_CAPA_TICKETS[0].logId, status: 'open' },
      ],
    ]),
    accessPolicies: new Map([[DEFAULT_ACCESS_POLICIES[0].id, { ownerId: 'uid-user' }]]),
  };

  const nonAdminResync = buildFirestoreSyncPlan({
    uid: 'uid-user',
    userEmail: 'analyst@fec-lab.vn',
    registry: existingRegistry,
    areas: [LAB_AREAS[0]],
    logs: [SEED_MONITORING_LOGS[0]],
    capas: [SEED_CAPA_TICKETS[0]],
    accessPolicies: [DEFAULT_ACCESS_POLICIES[0]],
  });

  const catUpdate = nonAdminResync.phase1Ops.find((o) => o.collection === 'catalog_items');
  const logUpdate = nonAdminResync.phase1Ops.find((o) => o.collection === 'monitoring_logs');
  const accUpdate = nonAdminResync.phase1Ops.find((o) => o.collection === 'access_policies');
  const capaUpdate = nonAdminResync.phase2CapaOps[0];

  assert.equal(catUpdate?.mode, 'update');
  assert.deepEqual(Object.keys(catUpdate?.data || {}).sort(), ['code', 'label', 'payload']);

  assert.equal(logUpdate?.mode, 'update');
  // Non-admin owner monitoring_logs update allowlist in firestore.rules L263: only ['notes', 'capaId'] (+ updatedAt)
  assert.deepEqual(Object.keys(logUpdate?.data || {}).sort(), ['capaId', 'notes']);

  assert.equal(accUpdate?.mode, 'update');
  assert.equal('createdAt' in (accUpdate?.data || {}), false);
  assert.equal('ownerId' in (accUpdate?.data || {}), false);

  assert.equal(capaUpdate?.mode, 'update');
  assert.equal('logId' in capaUpdate.data, false);
  assert.equal('createdAt' in capaUpdate.data, false);

  // 3. Chunking CAPA ops to <= 5 stays well below Firestore's 20-read rule limit per batch
  const chunks = chunkArray(Array.from({ length: 12 }, (_, i) => i), 5);
  assert.deepEqual(
    chunks.map((c) => c.length),
    [5, 5, 2]
  );
});

test('isFirestoreQuotaError detects resource-exhausted codes and free-tier daily quota messages without catching permission errors', () => {
  assert.equal(isFirestoreQuotaError({ code: 'resource-exhausted', message: 'Quota exceeded' }), true);
  assert.equal(
    isFirestoreQuotaError(
      new Error(
        "Quota limit exceeded. Retry after quota limits are reset or enable billing. Cause - Quota exceeded for quota metric 'Free daily read units per project (free tier database)'"
      )
    ),
    true
  );
  assert.equal(isFirestoreQuotaError('RESOURCE_EXHAUSTED: daily cap hit'), true);
  assert.equal(
    isFirestoreQuotaError({ code: 'permission-denied', message: 'Missing or insufficient permissions.' }),
    false
  );
  assert.equal(isFirestoreQuotaError(new Error('Network error')), false);
  assert.equal(isFirestoreQuotaError(null), false);
});

test('Sheets export/import preserves split Nhiệt độ / Độ ẩm flags and existing custom limits, and backups preserve standards', () => {
  const customArea = {
    ...LAB_AREAS[0],
    id: 'area-temp-only',
    code: 'TM-01',
    name: 'Tủ mát bảo quản VSCĐ',
    categories: ['temp_rh' as const],
    monitorTemperature: true,
    monitorHumidity: false,
    customTempRh: { minTempC: 2, maxTempC: 8, maxRhPct: 70 },
  };

  const exported = buildSheetsExportPayloads({
    logs: [],
    capas: [],
    areas: [customArea],
    equipment: [],
    personnel: [],
  });
  const areaSheet = exported.find((p) => p.sheetName === 'Khu vực')!;
  assert.equal(areaSheet.values[1][4], 'Nhiệt độ');

  const reimported = parseSpreadsheetToFecData(
    'Split Check',
    [{ sheetName: 'Khu vực', grid: normalizeSheetGrid(areaSheet.values) }],
    {
      areas: [customArea],
      equipment: [],
      personnel: [],
      logs: [],
      capas: [],
      accessPolicies: DEFAULT_ACCESS_POLICIES,
      ownerId: 'uid-admin',
    }
  );
  const parsedArea = reimported.data.areas?.[0];
  assert.ok(parsedArea);
  assert.equal(parsedArea.monitorTemperature, true);
  assert.equal(parsedArea.monitorHumidity, false);
  assert.deepEqual(parsedArea.customTempRh, { minTempC: 2, maxTempC: 8, maxRhPct: 70 });

  // Backup round-trip and Firestore sync plan preserve custom standards
  const customStandards = [
    ...ISO_STANDARDS_CATALOG.slice(0, 2),
    {
      ...ISO_STANDARDS_CATALOG[0],
      id: 'std-custom-test',
      formCode: 'BMCL 99/99',
      parameterName: 'Nhiệt độ tủ mẫu',
    },
  ];
  const bundle = buildBackupBundle({
    exportedBy: 'Admin',
    logs: [],
    capas: [],
    reports: [],
    areas: [customArea],
    equipment: [],
    personnel: [],
    standards: customStandards,
    accessPolicies: DEFAULT_ACCESS_POLICIES,
    publishRecords: DEFAULT_PUBLISH_RECORDS,
  });
  const parsedBundle = validateAndParseBackupJson(JSON.stringify(bundle));
  assert.equal(parsedBundle.ok, true);
  if (parsedBundle.ok) {
    assert.equal(parsedBundle.bundle.counts.standards, 3);
    assert.equal(parsedBundle.bundle.data.standards?.length, 3);
  }

  const plan = buildFirestoreSyncPlan({
    uid: 'uid-admin',
    userEmail: ADMIN_BOOTSTRAP_EMAIL,
    registry: {
      catalog: new Map(),
      logs: new Map(),
      capas: new Map(),
      accessPolicies: new Map(),
    },
    standards: customStandards,
  });
  const stdOps = plan.phase1Ops.filter(
    (o) => o.collection === 'catalog_items' && o.data.itemType === 'standard'
  );
  assert.equal(stdOps.length, 3);
});

test('buildFirestoreSyncPlan overwrite mode syncs full dataset, treats saved_reports as create/delete-only, and orders CAPA deletes before log deletes', () => {
  const existingReport = SEED_SAVED_REPORTS[0];
  const newReport = {
    ...SEED_SAVED_REPORTS[0],
    id: 'RPT-NEW-999',
    title: 'Báo cáo tháng mới',
  };

  const registry: ExistingCloudRegistry = {
    catalog: new Map([
      [LAB_AREAS[0].id, { ownerId: 'uid-user', itemType: 'area' }],
      ['area-stale-owned', { ownerId: 'uid-user', itemType: 'area' }],
      ['area-stale-other-owner', { ownerId: 'uid-someone-else', itemType: 'area' }],
      ['sheets-primary-link', { ownerId: 'uid-user', itemType: 'sheets_link' }],
    ]),
    logs: new Map([
      [SEED_MONITORING_LOGS[0].id, { ownerId: 'uid-user' }],
      ['LOG-STALE-1', { ownerId: 'uid-user' }],
    ]),
    capas: new Map([
      ['CAPA-STALE-1', { ownerId: 'uid-user', logId: 'LOG-STALE-1', status: 'open' }],
    ]),
    accessPolicies: new Map([
      ['acc-stale-1', { ownerId: 'uid-user' }],
    ]),
    reports: new Map([
      [existingReport.id, { ownerId: 'uid-user' }],
      ['RPT-STALE-1', { ownerId: 'uid-user' }],
    ]),
  };

  const plan = buildFirestoreSyncPlan({
    uid: 'uid-user',
    userEmail: 'analyst@fec-lab.vn',
    registry,
    areas: [LAB_AREAS[0]],
    publishRecords: DEFAULT_PUBLISH_RECORDS.slice(0, 1),
    rolePermissionsMatrix: DEFAULT_ROLE_PERMISSIONS_MATRIX,
    sheetsConfig: null,
    reports: [existingReport, newReport],
    logs: [SEED_MONITORING_LOGS[0]],
    capas: [],
    accessPolicies: DEFAULT_ACCESS_POLICIES.slice(0, 1),
    overwrite: true,
  });

  // saved_reports: existingReport MUST NOT be updated (allow update: if false); newReport MUST be created with omitUpdatedAt: true
  const reportOps = plan.phase1Ops.filter((o) => o.collection === 'saved_reports');
  assert.equal(reportOps.length, 1);
  assert.equal(reportOps[0].id, 'RPT-NEW-999');
  assert.equal(reportOps[0].mode, 'create');
  assert.equal(reportOps[0].omitUpdatedAt, true);
  assert.equal(reportOps[0].fallbackUpdateData, undefined);

  // role_matrix and publish_record included in phase1Ops
  assert.ok(plan.phase1Ops.some((o) => o.id === 'role-matrix-primary' && o.data.itemType === 'role_matrix'));
  assert.ok(plan.phase1Ops.some((o) => o.data.itemType === 'publish_record'));

  // Delete order: capa_tickets MUST appear before monitoring_logs
  const capaDeleteIdx = plan.deleteOps.findIndex(
    (d) => d.collection === 'capa_tickets' && d.id === 'CAPA-STALE-1'
  );
  const logDeleteIdx = plan.deleteOps.findIndex(
    (d) => d.collection === 'monitoring_logs' && d.id === 'LOG-STALE-1'
  );
  assert.ok(capaDeleteIdx >= 0);
  assert.ok(logDeleteIdx > capaDeleteIdx);

  // Stale owned docs deleted (report, area, sheets_link, access_policy), but NOT another user's doc when non-admin
  assert.ok(plan.deleteOps.some((d) => d.collection === 'saved_reports' && d.id === 'RPT-STALE-1'));
  assert.ok(plan.deleteOps.some((d) => d.collection === 'catalog_items' && d.id === 'area-stale-owned'));
  assert.ok(plan.deleteOps.some((d) => d.collection === 'catalog_items' && d.id === 'sheets-primary-link'));
  assert.ok(plan.deleteOps.some((d) => d.collection === 'access_policies' && d.id === 'acc-stale-1'));
  assert.equal(
    plan.deleteOps.some((d) => d.id === 'area-stale-other-owner'),
    false
  );

  // Summary totals match
  const summary = summarizeSyncPlan(plan);
  assert.equal(summary.deletes, plan.deleteOps.length);
  assert.equal(
    summary.totalOperations,
    summary.creates + summary.updates + summary.deletes
  );
});

test('Cloud auto-backup config and history helpers parse safely and enforce limits', () => {
  assert.deepEqual(parseCloudAutoBackupConfig(null), DEFAULT_CLOUD_AUTO_BACKUP_CONFIG);
  assert.deepEqual(parseCloudAutoBackupConfig('{bad json'), DEFAULT_CLOUD_AUTO_BACKUP_CONFIG);

  const parsed = parseCloudAutoBackupConfig(
    JSON.stringify({ enabled: false, overwriteOnSync: true, debounceSeconds: 30 })
  );
  assert.deepEqual(parsed, { enabled: false, overwriteOnSync: true, debounceSeconds: 30 });

  // Invalid debounce falls back to default
  const fallbackDebounce = parseCloudAutoBackupConfig(
    JSON.stringify({ enabled: true, overwriteOnSync: false, debounceSeconds: 999 })
  );
  assert.equal(fallbackDebounce.debounceSeconds, DEFAULT_CLOUD_AUTO_BACKUP_CONFIG.debounceSeconds);
  assert.equal(fallbackDebounce.overwriteOnSync, false);

  let history = parseCloudBackupHistory(null);
  for (let i = 0; i < 10; i++) {
    history = appendCloudBackupHistory(
      history,
      {
        id: `CB-${i}`,
        executedAtIso: new Date(2026, 0, 1, 0, 0, i).toISOString(),
        trigger: 'auto',
        mode: 'overwrite',
        status: 'success',
        creates: 1,
        updates: 2,
        deletes: 0,
        summary: `Lần ${i}`,
      },
      6
    );
  }
  assert.equal(history.length, 6);
  assert.equal(history[0].id, 'CB-9');
  assert.equal(parseCloudBackupHistory(JSON.stringify(history)).length, 6);
});

test('Deleted default tombstone helpers filter deleted defaults, compute diffs, and affect dataset fingerprint', () => {
  const firstAreaId = LAB_AREAS[0].id;
  const firstStdId = ISO_STANDARDS_CATALOG[0].id;

  assert.equal(hasAnyDeletedDefaultIds(EMPTY_DELETED_DEFAULT_IDS), false);

  let deleted = addDeletedDefaultId(EMPTY_DELETED_DEFAULT_IDS, 'areas', firstAreaId);
  deleted = addDeletedDefaultId(deleted, 'areas', firstAreaId); // idempotent
  deleted = addDeletedDefaultId(deleted, 'standards', firstStdId);
  assert.equal(hasAnyDeletedDefaultIds(deleted), true);
  assert.deepEqual(deleted.areas, [firstAreaId]);
  assert.deepEqual(deleted.standards, [firstStdId]);

  const remainingAreas = filterOutDeletedDefaults(LAB_AREAS, deleted.areas);
  assert.equal(remainingAreas.some((a) => a.id === firstAreaId), false);
  assert.equal(remainingAreas.length, LAB_AREAS.length - 1);

  const computed = computeDeletedDefaultIdsFromDataset(
    {
      areas: remainingAreas,
      equipment: [],
      personnel: DEFAULT_PERSONNEL_CATALOG,
      standards: ISO_STANDARDS_CATALOG.filter((s) => s.id !== firstStdId),
      publishRecords: DEFAULT_PUBLISH_RECORDS,
      accessPolicies: DEFAULT_ACCESS_POLICIES,
    },
    {
      areas: LAB_AREAS,
      equipment: DEFAULT_EQUIPMENT_CATALOG,
      personnel: DEFAULT_PERSONNEL_CATALOG,
      standards: ISO_STANDARDS_CATALOG,
      publishRecords: DEFAULT_PUBLISH_RECORDS,
      accessPolicies: DEFAULT_ACCESS_POLICIES,
    }
  );
  assert.deepEqual(computed.areas, [firstAreaId]);
  assert.equal(computed.equipment.length, DEFAULT_EQUIPMENT_CATALOG.length);
  assert.deepEqual(computed.standards, [firstStdId]);

  const unmarked = removeDeletedDefaultId(deleted, 'areas', firstAreaId);
  assert.deepEqual(unmarked.areas, []);
  assert.deepEqual(
    mergeDeletedDefaultIds(unmarked, sanitizeDeletedDefaultIds({ areas: [firstAreaId, '  '] })).areas,
    [firstAreaId]
  );

  const baseDataset = {
    logs: [],
    capas: [],
    reports: [],
    areas: remainingAreas,
    equipment: DEFAULT_EQUIPMENT_CATALOG,
    personnel: DEFAULT_PERSONNEL_CATALOG,
    standards: ISO_STANDARDS_CATALOG,
    accessPolicies: DEFAULT_ACCESS_POLICIES,
    publishRecords: DEFAULT_PUBLISH_RECORDS,
    sheetsConfig: null,
  };
  const fpWithout = computeDatasetFingerprint({ ...baseDataset, deletedDefaultIds: EMPTY_DELETED_DEFAULT_IDS });
  const fpWith = computeDatasetFingerprint({ ...baseDataset, deletedDefaultIds: deleted });
  assert.notEqual(fpWithout, fpWith);
});

test('buildFirestoreSyncPlan persists deletedDefaultIds tombstone doc and never deletes it during overwrite cleanup', () => {
  const deleted = addDeletedDefaultId(EMPTY_DELETED_DEFAULT_IDS, 'areas', LAB_AREAS[0].id);

  // Case 1: Tombstone does not yet exist on Cloud -> created in phase1Ops with valid catalog_items schema
  const createPlan = buildFirestoreSyncPlan({
    uid: 'uid-user',
    userEmail: 'analyst@fec-lab.vn',
    registry: {
      catalog: new Map([[LAB_AREAS[0].id, { ownerId: 'uid-user', itemType: 'area' }]]),
      logs: new Map(),
      capas: new Map(),
      accessPolicies: new Map(),
      reports: new Map(),
    },
    areas: LAB_AREAS.slice(1),
    deletedDefaultIds: deleted,
    overwrite: true,
  });

  const tombstoneCreateOp = createPlan.phase1Ops.find((o) => o.id === DELETED_DEFAULTS_DOC_ID);
  assert.ok(tombstoneCreateOp);
  assert.equal(tombstoneCreateOp.collection, 'catalog_items');
  assert.equal(tombstoneCreateOp.mode, 'create');
  assert.equal(tombstoneCreateOp.data.itemType, 'role_matrix');
  assert.equal(tombstoneCreateOp.data.code, 'DELETED-DEFAULTS');
  assert.deepEqual(
    (tombstoneCreateOp.data.payload as Record<string, unknown>).areas,
    [LAB_AREAS[0].id]
  );
  // Old deleted area IS removed in overwrite mode
  assert.ok(createPlan.deleteOps.some((d) => d.collection === 'catalog_items' && d.id === LAB_AREAS[0].id));
  // Tombstone doc is NEVER deleted in overwrite mode
  assert.equal(
    createPlan.deleteOps.some((d) => d.id === DELETED_DEFAULTS_DOC_ID),
    false
  );

  // Case 2: Tombstone already exists on Cloud -> updated in phase1Ops and still protected from deleteOps
  const updatePlan = buildFirestoreSyncPlan({
    uid: 'uid-user',
    userEmail: 'analyst@fec-lab.vn',
    registry: {
      catalog: new Map([
        [DELETED_DEFAULTS_DOC_ID, { ownerId: 'uid-user', itemType: 'role_matrix' }],
        ['stale-custom-area', { ownerId: 'uid-user', itemType: 'area' }],
      ]),
      logs: new Map(),
      capas: new Map(),
      accessPolicies: new Map(),
      reports: new Map(),
    },
    areas: [],
    deletedDefaultIds: deleted,
    overwrite: true,
  });

  const tombstoneUpdateOp = updatePlan.phase1Ops.find((o) => o.id === DELETED_DEFAULTS_DOC_ID);
  assert.ok(tombstoneUpdateOp);
  assert.equal(tombstoneUpdateOp.mode, 'update');
  assert.equal(
    updatePlan.deleteOps.some((d) => d.id === DELETED_DEFAULTS_DOC_ID),
    false
  );
  assert.ok(updatePlan.deleteOps.some((d) => d.id === 'stale-custom-area'));
});

test('emailToMemberKey produces Firestore-safe deterministic keys for shared membership lookup', () => {
  const key = emailToMemberKey('  KTV.MinhAnh+01@FEC-Lab.vn ');
  assert.equal(key, 'ktv_dot_minhanh_01_at_fec-lab_dot_vn');
  assert.match(key, /^[a-zA-Z0-9_-]+$/);
  assert.equal(key.length <= 128, true);
  assert.equal(emailToMemberKey(''), '');
});

test('assignment scoping filters restrict analysts strictly to assigned labos, areas, and categories while admin sees all', () => {
  const targetArea = LAB_AREAS.find((a) => (a.laboCode || 'VSCĐ') === 'VSCĐ')!;
  const otherArea = LAB_AREAS.find((a) => a.id !== targetArea.id)!;

  const analystPerms = resolveEffectivePermissions(
    'analyst',
    ['VSCĐ'],
    DEFAULT_ROLE_PERMISSIONS_MATRIX,
    {
      assignedAreaIds: [targetArea.id],
      assignedCategories: ['temp_rh', 'surface_micro'],
      assignedEmail: 'ktv.a@fec-lab.vn',
      assignedDisplayName: 'KTV. A',
    }
  );
  const adminPerms = resolveEffectivePermissions('admin');

  const scopedAreas = filterAreasForPermissions(LAB_AREAS, analystPerms);
  assert.deepEqual(scopedAreas.map((a) => a.id), [targetArea.id]);
  assert.equal(filterAreasForPermissions(LAB_AREAS, adminPerms).length, LAB_AREAS.length);

  const allowedCats = filterCategoriesForPermissions(analystPerms, scopedAreas);
  assert.equal(allowedCats.includes('uv_efficacy'), false);
  assert.equal(allowedCats.includes('air_micro'), false);
  assert.equal(allowedCats.includes('temp_rh'), true);

  const logs = [
    { ...SEED_MONITORING_LOGS[0], id: 'L1', areaId: targetArea.id, areaName: targetArea.name, category: 'temp_rh' as const },
    { ...SEED_MONITORING_LOGS[0], id: 'L2', areaId: targetArea.id, areaName: targetArea.name, category: 'uv_efficacy' as const },
    { ...SEED_MONITORING_LOGS[0], id: 'L3', areaId: otherArea.id, areaName: otherArea.name, category: 'temp_rh' as const },
  ];
  assert.deepEqual(
    filterLogsForPermissions(logs, LAB_AREAS, analystPerms).map((l) => l.id),
    ['L1']
  );
  assert.equal(filterLogsForPermissions(logs, LAB_AREAS, adminPerms).length, 3);

  const capas = [
    { ...SEED_CAPA_TICKETS[0], id: 'C1', areaName: targetArea.name, category: 'surface_micro' as const },
    { ...SEED_CAPA_TICKETS[0], id: 'C2', areaName: targetArea.name, category: 'air_micro' as const },
    { ...SEED_CAPA_TICKETS[0], id: 'C3', areaName: otherArea.name, category: 'temp_rh' as const },
  ];
  assert.deepEqual(
    filterCapasForPermissions(capas, LAB_AREAS, analystPerms).map((c) => c.id),
    ['C1']
  );
});

test('inferAssignedAreasFromPersonnel and syncPoliciesFromAreaAssignments derive staff scopes from area assignments', () => {
  const areaWithAssignments = {
    ...LAB_AREAS[0],
    id: 'area-assigned-1',
    laboCode: 'VSCĐ' as const,
    categories: ['temp_rh' as const, 'surface_micro' as const, 'uv_efficacy' as const],
    assignments: {
      tempRhPerformerName: 'KTV. Nguyễn Minh Anh',
      surfacePerformerName: 'KTV. Nguyễn Minh Anh',
      uvPerformerName: 'ThS. Lê Thu Hà',
    },
  };
  const inferredAreas = inferAssignedAreasFromPersonnel(
    { fullName: 'KTV. Nguyễn Minh Anh', code: 'NV-VS-01' },
    [areaWithAssignments, ...LAB_AREAS.slice(1)]
  );
  assert.deepEqual(inferredAreas, ['area-assigned-1']);

  const inferredCats = inferAssignedCategoriesFromAreas(inferredAreas, [areaWithAssignments], {
    fullName: 'KTV. Nguyễn Minh Anh',
  });
  assert.deepEqual(inferredCats, ['temp_rh', 'surface_micro']);

  const policy = {
    id: 'acc-test-sync',
    email: 'minhanh.vs@fec-lab.vn',
    displayName: 'KTV. Nguyễn Minh Anh',
    personnelCode: 'NV-VS-01',
    role: 'analyst' as const,
    allowedLabos: ['VSCĐ', 'SHPT'] as ('VSCĐ' | 'SHPT')[],
    active: true,
    notes: '',
    updatedAtIso: '2026-12-10T08:00:00.000Z',
  };
  const synced = syncPoliciesFromAreaAssignments([policy], [areaWithAssignments], DEFAULT_PERSONNEL_CATALOG);
  assert.equal(synced.changedCount, 1);
  assert.deepEqual(synced.updatedPolicies[0].assignedAreaIds, ['area-assigned-1']);
  assert.deepEqual(synced.updatedPolicies[0].assignedCategories, ['temp_rh', 'surface_micro']);
  assert.deepEqual(synced.updatedPolicies[0].allowedLabos, ['VSCĐ']);
});

test('editability helpers allow analyst to edit only assigned categories, areas, logs, and open CAPAs while keeping rest read-only', () => {
  const targetArea = LAB_AREAS.find((a) => (a.laboCode || 'VSCĐ') === 'VSCĐ')!;
  const otherArea = LAB_AREAS.find((a) => a.id !== targetArea.id)!;

  const analystPerms = resolveEffectivePermissions(
    'analyst',
    ['VSCĐ'],
    DEFAULT_ROLE_PERMISSIONS_MATRIX,
    {
      assignedAreaIds: [targetArea.id],
      assignedCategories: ['temp_rh', 'surface_micro'],
      assignedEmail: 'ktv.a@fec-lab.vn',
      assignedDisplayName: 'KTV. A',
    }
  );
  const viewerPerms = resolveEffectivePermissions('viewer', ['VSCĐ']);
  const adminPerms = resolveEffectivePermissions('admin');

  assert.equal(hasRestrictedAssignmentScope(analystPerms), true);
  assert.equal(hasRestrictedAssignmentScope(adminPerms), false);

  assert.equal(isCategoryAssignedForPermissions('temp_rh', analystPerms), true);
  assert.equal(isCategoryAssignedForPermissions('uv_efficacy', analystPerms), false);

  assert.equal(canEditAreaCategoryForPermissions(targetArea, 'temp_rh', analystPerms), true);
  assert.equal(canEditAreaCategoryForPermissions(targetArea, 'uv_efficacy', analystPerms), false);
  assert.equal(canEditAreaCategoryForPermissions(otherArea, 'temp_rh', analystPerms), false);
  assert.equal(canEditAreaCategoryForPermissions(targetArea, 'temp_rh', viewerPerms), false);
  assert.equal(canEditAreaCategoryForPermissions(otherArea, 'uv_efficacy', adminPerms), true);

  const assignedLog = {
    ...SEED_MONITORING_LOGS[0],
    id: 'LOG-A',
    areaId: targetArea.id,
    areaName: targetArea.name,
    category: 'surface_micro' as const,
  };
  const unassignedCatLog = {
    ...SEED_MONITORING_LOGS[0],
    id: 'LOG-B',
    areaId: targetArea.id,
    areaName: targetArea.name,
    category: 'air_micro' as const,
  };
  const unassignedAreaLog = {
    ...SEED_MONITORING_LOGS[0],
    id: 'LOG-C',
    areaId: otherArea.id,
    areaName: otherArea.name,
    category: 'temp_rh' as const,
  };
  assert.equal(canEditLogForPermissions(assignedLog, LAB_AREAS, analystPerms), true);
  assert.equal(canEditLogForPermissions(unassignedCatLog, LAB_AREAS, analystPerms), false);
  assert.equal(canEditLogForPermissions(unassignedAreaLog, LAB_AREAS, analystPerms), false);

  const openAssignedCapa = {
    ...SEED_CAPA_TICKETS[0],
    id: 'CAPA-A',
    areaName: targetArea.name,
    category: 'temp_rh' as const,
    status: 'open' as const,
  };
  const closedAssignedCapa = {
    ...openAssignedCapa,
    id: 'CAPA-CLOSED',
    status: 'closed' as const,
  };
  const openUnassignedCapa = {
    ...openAssignedCapa,
    id: 'CAPA-B',
    category: 'uv_efficacy' as const,
  };
  assert.equal(canEditCapaForPermissions(openAssignedCapa, LAB_AREAS, analystPerms), true);
  assert.equal(canEditCapaForPermissions(closedAssignedCapa, LAB_AREAS, analystPerms), false);
  assert.equal(canEditCapaForPermissions(openUnassignedCapa, LAB_AREAS, analystPerms), false);
});





