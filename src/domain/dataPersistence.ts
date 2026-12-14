import {
  AccessPolicy,
  CapaTicket,
  CatalogStandardItem,
  LabAreaConfig,
  LabEquipmentItem,
  LabPersonnelItem,
  MonitoringLog,
  PublishRecord,
  RolePermissionsMatrix,
  SavedReport,
  SheetsLinkConfig,
} from './types';

export interface DeletedDefaultIds {
  areas: string[];
  equipment: string[];
  personnel: string[];
  standards: string[];
  publishRecords: string[];
  accessPolicies: string[];
}

export type DeletedDefaultBucket = keyof DeletedDefaultIds;

export interface PersistedLabDataset {
  logs: MonitoringLog[];
  capas: CapaTicket[];
  reports: SavedReport[];
  areas: LabAreaConfig[];
  equipment: LabEquipmentItem[];
  personnel: LabPersonnelItem[];
  standards: CatalogStandardItem[];
  accessPolicies: AccessPolicy[];
  rolePermissionsMatrix?: RolePermissionsMatrix;
  publishRecords: PublishRecord[];
  sheetsConfig: SheetsLinkConfig | null;
  deletedDefaultIds?: DeletedDefaultIds;
}

export interface DatasetCounts {
  logs: number;
  capas: number;
  reports: number;
  areas: number;
  equipment: number;
  personnel: number;
  standards: number;
  accessPolicies: number;
  publishRecords: number;
}

export type SaveStorageTarget = 'local' | 'cloud';
export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'error';

export interface PersistedMeta {
  version: number;
  savedAtIso: string;
  fingerprint: string;
  target: SaveStorageTarget;
  label?: string;
}

export interface PersistedStorageEnvelope extends PersistedLabDataset {
  _meta?: PersistedMeta;
}

export interface SaveCheckpoint {
  id: string;
  savedAtIso: string;
  label: string;
  target: SaveStorageTarget;
  fingerprint: string;
  counts: DatasetCounts;
  data: PersistedLabDataset;
}

export interface SaveCheckpointMetadata {
  id: string;
  savedAtIso: string;
  label: string;
  target: SaveStorageTarget;
  fingerprint: string;
  counts: DatasetCounts;
}

export const PERSISTENCE_SCHEMA_VERSION = 3;
export const DEFAULT_MAX_CHECKPOINTS = 5;
export const DEFAULT_MAX_CHECKPOINT_BYTES = 1_500_000;

export function computeDatasetCounts(data: PersistedLabDataset): DatasetCounts {
  return {
    logs: data.logs.length,
    capas: data.capas.length,
    reports: data.reports.length,
    areas: data.areas.length,
    equipment: data.equipment.length,
    personnel: data.personnel.length,
    standards: data.standards.length,
    accessPolicies: data.accessPolicies.length,
    publishRecords: data.publishRecords.length,
  };
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

/**
 * Computes a fast, deterministic dual-32-bit FNV-1a fingerprint over the canonical
 * representation of the full dataset so real edits are detected reliably and
 * identical no-op writes are skipped.
 */
export function computeDatasetFingerprint(data: PersistedLabDataset): string {
  const serialized = stableStringify({
    logs: data.logs,
    capas: data.capas,
    reports: data.reports,
    areas: data.areas,
    equipment: data.equipment,
    personnel: data.personnel,
    standards: data.standards,
    accessPolicies: data.accessPolicies,
    rolePermissionsMatrix: data.rolePermissionsMatrix,
    publishRecords: data.publishRecords,
    sheetsConfig: data.sheetsConfig,
    ...(data.deletedDefaultIds ? { deletedDefaultIds: data.deletedDefaultIds } : {}),
  });

  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < serialized.length; i++) {
    const ch = serialized.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i & 0xff) << 1);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}-${serialized.length.toString(36)}`;
}

export function describeDatasetChange(
  prev: DatasetCounts | null,
  next: DatasetCounts
): string {
  if (!prev) {
    return 'Lưu dữ liệu ban đầu';
  }
  const parts: string[] = [];
  const compare = (label: string, before: number, after: number) => {
    const diff = after - before;
    if (diff > 0) parts.push(`+${diff} ${label}`);
    else if (diff < 0) parts.push(`${diff} ${label}`);
  };

  compare('quan trắc', prev.logs, next.logs);
  compare('CAPA', prev.capas, next.capas);
  compare('khu vực', prev.areas, next.areas);
  compare('thiết bị', prev.equipment, next.equipment);
  compare('nhân sự', prev.personnel, next.personnel);
  compare('ngưỡng chuẩn', prev.standards, next.standards);
  compare('báo cáo', prev.reports, next.reports);
  compare('phân quyền', prev.accessPolicies, next.accessPolicies);
  compare('xuất bản', prev.publishRecords, next.publishRecords);

  if (parts.length === 0) {
    return 'Cập nhật điều chỉnh dữ liệu';
  }
  return parts.slice(0, 3).join(', ');
}

export function serializePersistedPayload(
  data: PersistedLabDataset,
  meta: Omit<PersistedMeta, 'version'>
): string {
  const envelope: PersistedStorageEnvelope = {
    ...data,
    _meta: {
      version: PERSISTENCE_SCHEMA_VERSION,
      ...meta,
    },
  };
  return JSON.stringify(envelope);
}

export function parsePersistedPayload(raw: string | null): {
  data: Partial<PersistedLabDataset>;
  meta: PersistedMeta | null;
} | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedStorageEnvelope>;
    if (!parsed || typeof parsed !== 'object') return null;
    const rawMeta = parsed._meta;
    const meta: PersistedMeta | null =
      rawMeta &&
      typeof rawMeta === 'object' &&
      typeof rawMeta.savedAtIso === 'string' &&
      typeof rawMeta.fingerprint === 'string'
        ? {
            version: typeof rawMeta.version === 'number' ? rawMeta.version : 2,
            savedAtIso: rawMeta.savedAtIso,
            fingerprint: rawMeta.fingerprint,
            target: rawMeta.target === 'cloud' ? 'cloud' : 'local',
            label: typeof rawMeta.label === 'string' ? rawMeta.label : undefined,
          }
        : null;
    return {
      data: parsed,
      meta,
    };
  } catch {
    return null;
  }
}

export function appendSaveCheckpoint(
  existing: SaveCheckpoint[],
  next: SaveCheckpoint,
  options?: { maxCount?: number; maxBytes?: number }
): SaveCheckpoint[] {
  const maxCount = options?.maxCount ?? DEFAULT_MAX_CHECKPOINTS;
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_CHECKPOINT_BYTES;

  const deduped = existing.filter((item) => item.fingerprint !== next.fingerprint);
  const combined = [next, ...deduped].slice(0, Math.max(1, maxCount));

  // Trim oldest checkpoints if serialized size exceeds safe localStorage budget
  while (combined.length > 1) {
    try {
      const size = JSON.stringify(combined).length;
      if (size <= maxBytes) break;
      combined.pop();
    } catch {
      combined.pop();
    }
  }
  return combined;
}

export function parseCheckpointsJson(raw: string | null): SaveCheckpoint[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SaveCheckpoint =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.savedAtIso === 'string' &&
        typeof item.fingerprint === 'string' &&
        Boolean(item.data) &&
        typeof item.data === 'object'
    );
  } catch {
    return [];
  }
}

export function formatSavedTimeVi(isoString: string | null, includeSeconds = false): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  if (!includeSeconds) return `${hh}:${mm}`;
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function formatSavedDateTimeVi(isoString: string | null): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${dd}/${mo} ${hh}:${mm}:${ss}`;
}

export type CloudAutoBackupDebounceSeconds = 5 | 15 | 30 | 60;

export interface CloudAutoBackupConfig {
  enabled: boolean;
  overwriteOnSync: boolean;
  debounceSeconds: CloudAutoBackupDebounceSeconds;
}

export type CloudBackupTrigger = 'auto' | 'manual_overwrite' | 'signin_push';

export interface CloudBackupHistoryEntry {
  id: string;
  executedAtIso: string;
  trigger: CloudBackupTrigger;
  mode: 'overwrite' | 'merge';
  status: 'success' | 'error';
  creates: number;
  updates: number;
  deletes: number;
  summary: string;
}

export const DEFAULT_CLOUD_AUTO_BACKUP_CONFIG: CloudAutoBackupConfig = {
  enabled: true,
  overwriteOnSync: true,
  debounceSeconds: 15,
};

const VALID_DEBOUNCE_SECONDS = new Set<CloudAutoBackupDebounceSeconds>([5, 15, 30, 60]);

export function parseCloudAutoBackupConfig(raw: string | null): CloudAutoBackupConfig {
  if (!raw) return { ...DEFAULT_CLOUD_AUTO_BACKUP_CONFIG };
  try {
    const parsed = JSON.parse(raw) as Partial<CloudAutoBackupConfig>;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_CLOUD_AUTO_BACKUP_CONFIG };
    }
    const rawDebounce = Number(parsed.debounceSeconds) as CloudAutoBackupDebounceSeconds;
    return {
      enabled:
        typeof parsed.enabled === 'boolean'
          ? parsed.enabled
          : DEFAULT_CLOUD_AUTO_BACKUP_CONFIG.enabled,
      overwriteOnSync:
        typeof parsed.overwriteOnSync === 'boolean'
          ? parsed.overwriteOnSync
          : DEFAULT_CLOUD_AUTO_BACKUP_CONFIG.overwriteOnSync,
      debounceSeconds: VALID_DEBOUNCE_SECONDS.has(rawDebounce)
        ? rawDebounce
        : DEFAULT_CLOUD_AUTO_BACKUP_CONFIG.debounceSeconds,
    };
  } catch {
    return { ...DEFAULT_CLOUD_AUTO_BACKUP_CONFIG };
  }
}

export function parseCloudBackupHistory(raw: string | null): CloudBackupHistoryEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is CloudBackupHistoryEntry =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.executedAtIso === 'string' &&
          typeof item.summary === 'string'
      )
      .slice(0, 12);
  } catch {
    return [];
  }
}

export function appendCloudBackupHistory(
  existing: CloudBackupHistoryEntry[],
  next: CloudBackupHistoryEntry,
  maxCount = 8
): CloudBackupHistoryEntry[] {
  const safeMax = Math.max(1, maxCount);
  return [next, ...existing.filter((item) => item.id !== next.id)].slice(0, safeMax);
}

export const EMPTY_DELETED_DEFAULT_IDS: DeletedDefaultIds = {
  areas: [],
  equipment: [],
  personnel: [],
  standards: [],
  publishRecords: [],
  accessPolicies: [],
};

const DELETED_BUCKETS: DeletedDefaultBucket[] = [
  'areas',
  'equipment',
  'personnel',
  'standards',
  'publishRecords',
  'accessPolicies',
];

function sanitizeIdList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= 100) break;
  }
  return out.sort();
}

export function sanitizeDeletedDefaultIds(raw: unknown): DeletedDefaultIds {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...EMPTY_DELETED_DEFAULT_IDS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    areas: sanitizeIdList(obj.areas),
    equipment: sanitizeIdList(obj.equipment),
    personnel: sanitizeIdList(obj.personnel),
    standards: sanitizeIdList(obj.standards),
    publishRecords: sanitizeIdList(obj.publishRecords),
    accessPolicies: sanitizeIdList(obj.accessPolicies),
  };
}

export function hasAnyDeletedDefaultIds(ids: DeletedDefaultIds): boolean {
  return DELETED_BUCKETS.some((bucket) => ids[bucket].length > 0);
}

export function addDeletedDefaultId(
  current: DeletedDefaultIds,
  bucket: DeletedDefaultBucket,
  id: string
): DeletedDefaultIds {
  const trimmed = id.trim();
  if (!trimmed || current[bucket].includes(trimmed)) return current;
  return {
    ...current,
    [bucket]: [...current[bucket], trimmed].sort(),
  };
}

export function removeDeletedDefaultId(
  current: DeletedDefaultIds,
  bucket: DeletedDefaultBucket,
  id: string
): DeletedDefaultIds {
  if (!current[bucket].includes(id)) return current;
  return {
    ...current,
    [bucket]: current[bucket].filter((item) => item !== id),
  };
}

export function mergeDeletedDefaultIds(
  a: DeletedDefaultIds,
  b: DeletedDefaultIds
): DeletedDefaultIds {
  return {
    areas: sanitizeIdList([...a.areas, ...b.areas]),
    equipment: sanitizeIdList([...a.equipment, ...b.equipment]),
    personnel: sanitizeIdList([...a.personnel, ...b.personnel]),
    standards: sanitizeIdList([...a.standards, ...b.standards]),
    publishRecords: sanitizeIdList([...a.publishRecords, ...b.publishRecords]),
    accessPolicies: sanitizeIdList([...a.accessPolicies, ...b.accessPolicies]),
  };
}

export function filterOutDeletedDefaults<T extends { id: string }>(
  defaults: T[],
  deletedIds: string[]
): T[] {
  if (!deletedIds || deletedIds.length === 0) return defaults;
  const blocked = new Set(deletedIds);
  return defaults.filter((item) => !blocked.has(item.id));
}

export function computeDeletedDefaultIdsFromDataset(
  dataset: Pick<
    PersistedLabDataset,
    'areas' | 'equipment' | 'personnel' | 'standards' | 'publishRecords' | 'accessPolicies'
  >,
  defaults: Pick<
    PersistedLabDataset,
    'areas' | 'equipment' | 'personnel' | 'standards' | 'publishRecords' | 'accessPolicies'
  >
): DeletedDefaultIds {
  const diffMissing = <T extends { id: string }>(defList: T[], curList: T[]): string[] => {
    const present = new Set(curList.map((item) => item.id));
    return defList
      .map((item) => item.id)
      .filter((id) => !present.has(id))
      .sort();
  };

  return {
    areas: diffMissing(defaults.areas, dataset.areas),
    equipment: diffMissing(defaults.equipment, dataset.equipment),
    personnel: diffMissing(defaults.personnel, dataset.personnel),
    standards: diffMissing(defaults.standards, dataset.standards),
    publishRecords: diffMissing(defaults.publishRecords, dataset.publishRecords),
    accessPolicies: diffMissing(defaults.accessPolicies, dataset.accessPolicies),
  };
}


