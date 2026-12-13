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
  DEFAULT_ACCESS_POLICIES,
  DEFAULT_PUBLISH_RECORDS,
  DEFAULT_ROLE_PERMISSIONS_MATRIX,
  extractSpreadsheetGid,
  extractSpreadsheetId,
  formatSheetA1Range,
  isCustomRolePermissionsMatrix,
  normalizeSheetGrid,
  resolveEffectivePermissions,
  resolveGitHubRawJsonUrl,
  resolvePolicyForEmail,
  sanitizeRolePermissionsMatrix,
  setRoleMatrixAllPermissions,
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
  ExistingCloudRegistry,
  isFirestoreQuotaError,
} from './firestoreSyncPayloads';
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
    url: '/data/fec-shared-data.json',
  });
  assert.deepEqual(resolveGitHubRawJsonUrl('./data/fec-shared-data.json'), {
    ok: true,
    url: '/data/fec-shared-data.json',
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
    assert.equal(parsed.bundle.counts.logs, SEED_MONITORING_LOGS.length);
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



