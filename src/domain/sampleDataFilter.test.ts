import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_PUBLISH_RECORDS } from './governanceData';
import {
  isSampleSeedCapa,
  isSampleSeedLog,
  isSampleSeedPublishRecord,
  isSampleSeedReport,
  stripSampleSeedData,
} from './sampleDataFilter';
import {
  SEED_CAPA_TICKETS,
  SEED_MONITORING_LOGS,
  SEED_SAVED_REPORTS,
} from './seedData';

test('stripSampleSeedData removes bundled seed records even after ownerId was rewritten to a Firebase UID', () => {
  const uidLogs = SEED_MONITORING_LOGS.map((l) => ({ ...l, ownerId: 'firebase-uid-123' }));
  const uidCapas = SEED_CAPA_TICKETS.map((c) => ({ ...c, ownerId: 'firebase-uid-123' }));
  const uidReports = SEED_SAVED_REPORTS.map((r) => ({ ...r, ownerId: 'firebase-uid-123' }));

  const realLog = {
    ...SEED_MONITORING_LOGS[0],
    id: 'LOG-REAL-20261226-01',
    ownerId: 'firebase-uid-123',
    summaryText: '22.0 °C · 50.0 %RH (Ca sáng)',
    recordedAt: '2026-12-26T08:00',
  };
  const realCapa = {
    ...SEED_CAPA_TICKETS[0],
    id: 'CAPA-REAL-20261226-01',
    ownerId: 'firebase-uid-123',
    logId: realLog.id,
    deviationSummary: 'Nhiệt độ phòng thực tế vượt ngưỡng nhẹ',
  };
  const realReport = {
    ...SEED_SAVED_REPORTS[0],
    id: 'RPT-REAL-202612',
    ownerId: 'firebase-uid-123',
    title: 'Báo cáo thực tế tháng 12/2026',
  };
  const realPublish = {
    ...DEFAULT_PUBLISH_RECORDS[0],
    id: 'PUB-REAL-202612',
    version: 'v2.0.0',
    title: 'Phát hành thực tế nội bộ',
  };

  const result = stripSampleSeedData({
    logs: [...uidLogs, realLog],
    capas: [...uidCapas, realCapa],
    reports: [...uidReports, realReport],
    publishRecords: [...DEFAULT_PUBLISH_RECORDS, realPublish],
  });

  assert.equal(result.logs.length, 1);
  assert.equal(result.logs[0].id, realLog.id);
  assert.equal(result.capas.length, 1);
  assert.equal(result.capas[0].id, realCapa.id);
  assert.equal(result.reports.length, 1);
  assert.equal(result.reports[0].id, realReport.id);
  assert.equal(result.publishRecords.length, 1);
  assert.equal(result.publishRecords[0].id, realPublish.id);
  assert.equal(
    result.removedCount,
    SEED_MONITORING_LOGS.length +
      SEED_CAPA_TICKETS.length +
      SEED_SAVED_REPORTS.length +
      DEFAULT_PUBLISH_RECORDS.length
  );
});

test('predicate helpers keep user-modified records that happen to reuse a seed id with different content', () => {
  const modifiedLog = {
    ...SEED_MONITORING_LOGS[0],
    ownerId: 'firebase-uid-999',
    summaryText: '21.0 °C · 45.0 %RH (Số đo thực tế)',
  };
  const modifiedCapa = {
    ...SEED_CAPA_TICKETS[0],
    ownerId: 'firebase-uid-999',
    deviationSummary: 'Sai lệch thực tế khác dữ liệu mẫu',
  };
  const modifiedReport = {
    ...SEED_SAVED_REPORTS[0],
    ownerId: 'firebase-uid-999',
    title: 'Báo cáo đã chỉnh sửa thực tế',
  };
  const modifiedPublish = {
    ...DEFAULT_PUBLISH_RECORDS[0],
    title: 'Phát hành chính thức đã đổi tên',
  };

  assert.equal(isSampleSeedLog(modifiedLog), false);
  assert.equal(isSampleSeedCapa(modifiedCapa), false);
  assert.equal(isSampleSeedReport(modifiedReport), false);
  assert.equal(isSampleSeedPublishRecord(modifiedPublish), false);
});
