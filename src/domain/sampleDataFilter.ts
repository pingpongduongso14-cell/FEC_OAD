import { DEFAULT_PUBLISH_RECORDS } from './governanceData';
import {
  SEED_CAPA_TICKETS,
  SEED_MONITORING_LOGS,
  SEED_SAVED_REPORTS,
} from './seedData';
import { CapaTicket, MonitoringLog, PublishRecord, SavedReport } from './types';

const SEED_LOG_BY_ID = new Map(SEED_MONITORING_LOGS.map((l) => [l.id, l]));
const SEED_CAPA_BY_ID = new Map(SEED_CAPA_TICKETS.map((c) => [c.id, c]));
const SEED_REPORT_BY_ID = new Map(SEED_SAVED_REPORTS.map((r) => [r.id, r]));
const SEED_PUBLISH_BY_ID = new Map(DEFAULT_PUBLISH_RECORDS.map((r) => [r.id, r]));

export interface SampleSeedFilterResult {
  logs: MonitoringLog[];
  capas: CapaTicket[];
  reports: SavedReport[];
  publishRecords: PublishRecord[];
  removedLogIds: string[];
  removedCapaIds: string[];
  removedReportIds: string[];
  removedPublishIds: string[];
  removedCount: number;
}

/**
 * Matches exact bundled demo MonitoringLog records, even if an earlier cloud sync
 * or backup restore replaced ownerId from 'demo-local' to a Firebase user UID.
 */
export function isSampleSeedLog(log: MonitoringLog): boolean {
  const seed = SEED_LOG_BY_ID.get(log.id);
  if (!seed) return false;
  if (!log.ownerId || log.ownerId === 'demo-local') return true;
  return (
    log.summaryText === seed.summaryText &&
    log.areaId === seed.areaId &&
    log.recordedAt === seed.recordedAt
  );
}

/**
 * Matches exact bundled demo CapaTicket records or tickets referencing a removed demo log.
 */
export function isSampleSeedCapa(
  capa: CapaTicket,
  removedLogIdSet: Set<string> = new Set()
): boolean {
  const seed = SEED_CAPA_BY_ID.get(capa.id);
  if (seed) {
    if (!capa.ownerId || capa.ownerId === 'demo-local') return true;
    if (
      capa.logId === seed.logId &&
      capa.deviationSummary === seed.deviationSummary
    ) {
      return true;
    }
  }
  return (
    removedLogIdSet.has(capa.logId) &&
    (!capa.ownerId || capa.ownerId === 'demo-local')
  );
}

/**
 * Matches exact bundled demo SavedReport records regardless of ownerId rewriting.
 */
export function isSampleSeedReport(report: SavedReport): boolean {
  const seed = SEED_REPORT_BY_ID.get(report.id);
  if (!seed) return false;
  if (!report.ownerId || report.ownerId === 'demo-local') return true;
  return (
    report.title === seed.title && report.periodLabel === seed.periodLabel
  );
}

/**
 * Matches exact bundled demo PublishRecord entries.
 */
export function isSampleSeedPublishRecord(record: PublishRecord): boolean {
  const seed = SEED_PUBLISH_BY_ID.get(record.id);
  if (!seed) return false;
  return record.title === seed.title && record.version === seed.version;
}

/**
 * Strips all known sample/seed operational records from a dataset while preserving
 * every real user-entered record and leaving configured Master Data untouched.
 */
export function stripSampleSeedData(input: {
  logs: MonitoringLog[];
  capas: CapaTicket[];
  reports: SavedReport[];
  publishRecords: PublishRecord[];
}): SampleSeedFilterResult {
  const removedLogIds: string[] = [];
  const removedLogIdSet = new Set<string>();
  const logs = input.logs.filter((log) => {
    if (isSampleSeedLog(log)) {
      removedLogIds.push(log.id);
      removedLogIdSet.add(log.id);
      return false;
    }
    return true;
  });

  const removedCapaIds: string[] = [];
  const capas = input.capas.filter((capa) => {
    if (isSampleSeedCapa(capa, removedLogIdSet)) {
      removedCapaIds.push(capa.id);
      return false;
    }
    return true;
  });

  const removedReportIds: string[] = [];
  const reports = input.reports.filter((report) => {
    if (isSampleSeedReport(report)) {
      removedReportIds.push(report.id);
      return false;
    }
    return true;
  });

  const removedPublishIds: string[] = [];
  const publishRecords = input.publishRecords.filter((record) => {
    if (isSampleSeedPublishRecord(record)) {
      removedPublishIds.push(record.id);
      return false;
    }
    return true;
  });

  return {
    logs,
    capas,
    reports,
    publishRecords,
    removedLogIds,
    removedCapaIds,
    removedReportIds,
    removedPublishIds,
    removedCount:
      removedLogIds.length +
      removedCapaIds.length +
      removedReportIds.length +
      removedPublishIds.length,
  };
}
