import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAppDeepLink,
  buildBackupBundle,
  buildSheetsExportPayloads,
  DEFAULT_ACCESS_POLICIES,
  DEFAULT_PUBLISH_RECORDS,
  extractSpreadsheetId,
  resolveEffectivePermissions,
  resolvePolicyForEmail,
  validateAccessPolicyDraft,
  validateAndParseBackupJson,
} from './governanceData';
import { LAB_AREAS } from './isoRules';
import { DEFAULT_EQUIPMENT_CATALOG, DEFAULT_PERSONNEL_CATALOG } from './catalogData';
import { SEED_CAPA_TICKETS, SEED_MONITORING_LOGS, SEED_SAVED_REPORTS } from './seedData';

test('extractSpreadsheetId parses full Google Sheets URLs, raw IDs, and rejects invalid strings', () => {
  assert.equal(
    extractSpreadsheetId(
      'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0'
    ),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(
    extractSpreadsheetId('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(extractSpreadsheetId('not-a-valid-sheet'), null);
  assert.equal(extractSpreadsheetId(''), null);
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
    ['Quan_Trac', 'CAPA', 'Khu_Vuc', 'Thiet_Bi', 'Nhan_Su']
  );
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
      role: 'analyst',
      allowedLabos: ['VSCĐ', 'SHPT'],
      active: true,
      notes: 'Cán bộ mới thử việc',
    },
    DEFAULT_ACCESS_POLICIES
  );
  assert.equal(okPolicy.ok, true);
  if (okPolicy.ok) {
    assert.equal(okPolicy.policy.email, 'ktv.moi@fec-lab.vn');
    assert.equal(okPolicy.policy.personnelCode, 'NV-VS-04');
  }

  assert.equal(
    buildAppDeepLink('https://fec.example.com/', 'sheets'),
    'https://fec.example.com/?tab=sheets'
  );
});
