import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  createSheetsReauthProvider,
  db,
  getSheetsAccessToken,
  googleProvider,
  handleFirestoreError,
  isFirestoreQuotaError,
  OperationType,
  setSheetsAccessToken,
} from './firebase';
import {
  buildCapaFromLog,
  CATEGORY_LABELS,
  LAB_AREAS,
  sanitizeString,
} from '../domain/isoRules';
import {
  mapFirebaseAuthErrorVi,
  normalizeAuthEmail,
  sanitizeDisplayName,
} from '../domain/authValidation';
import {
  DEFAULT_EQUIPMENT_CATALOG,
  DEFAULT_PERSONNEL_CATALOG,
  findAreaCodeConflict,
  findEquipmentCodeConflict,
  findPersonnelCodeConflict,
  ISO_STANDARDS_CATALOG,
  sortAreasByCodeAsc,
} from '../domain/catalogData';
import {
  ALL_LABO_CODES,
  canEditAreaCategoryForPermissions,
  canEditCapaForPermissions,
  canEditLogForPermissions,
  DEFAULT_ACCESS_POLICIES,
  DEFAULT_PUBLISH_RECORDS,
  DEFAULT_ROLE_PERMISSIONS_MATRIX,
  emailToMemberKey,
  resolveEffectivePermissions,
  resolvePolicyForEmail,
  sanitizeAssignedAreaIds,
  sanitizeAssignedCategories,
  sanitizeRolePermissionsMatrix,
  validateAndParseBackupJson,
} from '../domain/governanceData';
import {
  applySheetsImportToDataset,
  SheetsImportParseResult,
  SheetsSyncMergeMode,
} from '../domain/sheetsImporter';
import {
  buildDeletedDefaultsCatalogPayload,
  buildFirestoreSyncPlan,
  CatalogItemType,
  chunkArray,
  DELETED_DEFAULTS_DOC_ID,
  ExistingCloudRegistry,
  FirestoreDeleteOp,
  FirestoreSyncOp,
  FirestoreSyncPlan,
  FirestoreSyncPlanSummary,
  nonEmptyString,
  sanitizeCatalogPayload,
  sanitizeMetricsMap,
  summarizeSyncPlan,
  validString,
} from '../domain/firestoreSyncPayloads';
import { stripSampleSeedData } from '../domain/sampleDataFilter';
import { clearMonitoringPreferences } from '../domain/monitoringPreferences';
import {
  addDeletedDefaultId,
  appendCloudBackupHistory,
  appendSaveCheckpoint,
  CloudAutoBackupConfig,
  CloudBackupHistoryEntry,
  CloudBackupTrigger,
  computeDatasetCounts,
  computeDatasetFingerprint,
  computeDeletedDefaultIdsFromDataset,
  DatasetCounts,
  DeletedDefaultBucket,
  DeletedDefaultIds,
  describeDatasetChange,
  EMPTY_DELETED_DEFAULT_IDS,
  filterOutDeletedDefaults,
  formatSavedTimeVi,
  hasAnyDeletedDefaultIds,
  mergeDeletedDefaultIds,
  parseCheckpointsJson,
  parseCloudAutoBackupConfig,
  parseCloudBackupHistory,
  parsePersistedPayload,
  PersistedLabDataset,
  PersistedMeta,
  removeDeletedDefaultId,
  sanitizeDeletedDefaultIds,
  SaveCheckpoint,
  SaveCheckpointMetadata,
  SaveStatus,
  SaveStorageTarget,
  serializePersistedPayload,
} from '../domain/dataPersistence';
import {
  AccessPolicy,
  AccessRole,
  CapaTicket,
  CatalogStandardItem,
  EffectivePermissions,
  EvaluationResult,
  FecBackupBundle,
  LabAreaConfig,
  LabEquipmentItem,
  LaboCode,
  LabPersonnelItem,
  MonitoringCategory,
  MonitoringLog,
  PublishRecord,
  RolePermissionsMatrix,
  SavedReport,
  SheetsLinkConfig,
} from '../domain/types';

const LOCAL_STORAGE_KEY = 'fec_iso17025_v2';
const LEGACY_STORAGE_KEY = 'labcomfort_iso17025_v1';
const SAVE_CHECKPOINTS_STORAGE_KEY = 'fec_save_checkpoints_v1';
const CLOUD_AUTO_BACKUP_CONFIG_KEY = 'fec_cloud_autobackup_prefs_v1';
const CLOUD_BACKUP_HISTORY_KEY = 'fec_cloud_backup_history_v1';
const LOCAL_CHEM_COMFORT_CLEANUP_KEY = 'fec_cleared_chem_comfort_v1';
const LOCAL_SEED_SAMPLES_CLEANUP_KEY = 'fec_cleared_seed_samples_v2';
const CLOUD_CHEM_COMFORT_CLEANUP_PREFIX = 'fec_cloud_cleared_chem_comfort_v1_';
const USER_PROFILE_READY_PREFIX = 'fec_profile_ready_v1_';

const DEFAULT_BUCKET_IDS: Record<DeletedDefaultBucket, Set<string>> = {
  areas: new Set(LAB_AREAS.map((a) => a.id)),
  equipment: new Set(DEFAULT_EQUIPMENT_CATALOG.map((e) => e.id)),
  personnel: new Set(DEFAULT_PERSONNEL_CATALOG.map((p) => p.id)),
  standards: new Set(ISO_STANDARDS_CATALOG.map((s) => s.id)),
  publishRecords: new Set(),
  accessPolicies: new Set(DEFAULT_ACCESS_POLICIES.map((p) => p.id)),
};

export type CloudBackupStatus =
  | 'idle'
  | 'scheduled'
  | 'backing_up'
  | 'synced'
  | 'error'
  | 'offline';

export interface PendingLocalSnapshotMeta {
  savedAtIso: string;
  counts: DatasetCounts;
}

type LocalStateSnapshot = PersistedLabDataset;

interface LoadedLocalBundle {
  data: LocalStateSnapshot;
  meta: PersistedMeta | null;
  hasStoredData: boolean;
}

function normalizeAreas(rawAreas: LabAreaConfig[]): LabAreaConfig[] {
  const defaultById = new Map(LAB_AREAS.map((a) => [a.id, a]));
  return rawAreas
    .filter((area) => area.id !== 'hh-fumehood-1')
    .map((area) => {
      const fallback = defaultById.get(area.id);
      const filteredCategories = area.categories.filter((c) => c !== 'chem_comfort');
      return {
        ...area,
        laboCode: area.laboCode || fallback?.laboCode || (area.labType === 'micro' ? 'VSCĐ' : 'HCCĐ'),
        categories: filteredCategories.length > 0 ? filteredCategories : ['temp_rh'],
      };
    });
}

function getDefaultLocalSnapshot(): LocalStateSnapshot {
  return {
    logs: [],
    capas: [],
    reports: [],
    areas: LAB_AREAS,
    equipment: DEFAULT_EQUIPMENT_CATALOG,
    personnel: DEFAULT_PERSONNEL_CATALOG,
    standards: ISO_STANDARDS_CATALOG,
    accessPolicies: DEFAULT_ACCESS_POLICIES,
    rolePermissionsMatrix: DEFAULT_ROLE_PERMISSIONS_MATRIX,
    publishRecords: [],
    sheetsConfig: null,
    deletedDefaultIds: EMPTY_DELETED_DEFAULT_IDS,
  };
}

function loadLocalStateWithMeta(): LoadedLocalBundle {
  try {
    const raw =
      window.localStorage.getItem(LOCAL_STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    const parsedEnvelope = parsePersistedPayload(raw);
    if (!parsedEnvelope) {
      return {
        data: getDefaultLocalSnapshot(),
        meta: null,
        hasStoredData: false,
      };
    }
    const parsed = parsedEnvelope.data;
    let loadedLogs = Array.isArray(parsed.logs) ? parsed.logs : [];
    let loadedCapas = Array.isArray(parsed.capas) ? parsed.capas : [];
    let loadedReports = Array.isArray(parsed.reports) ? parsed.reports : [];
    let loadedPublishRecords = Array.isArray(parsed.publishRecords)
      ? parsed.publishRecords
      : [];

    // One-time cleanup of cached chem_comfort records requested by user
    try {
      if (!window.localStorage.getItem(LOCAL_CHEM_COMFORT_CLEANUP_KEY)) {
        const removedLogIds = new Set(
          loadedLogs.filter((l) => l.category === 'chem_comfort').map((l) => l.id)
        );
        loadedLogs = loadedLogs.filter((l) => l.category !== 'chem_comfort');
        loadedCapas = loadedCapas.filter(
          (c) => c.category !== 'chem_comfort' && !removedLogIds.has(c.logId)
        );
        window.localStorage.setItem(LOCAL_CHEM_COMFORT_CLEANUP_KEY, 'done');
      }
    } catch {
      // Ignore storage access errors in restricted frames
    }

    // Always strip known sample/demo operational records (even if ownerId was rewritten to a Firebase UID)
    // while preserving all real user records and configured Master Data.
    const cleanedSamples = stripSampleSeedData({
      logs: loadedLogs,
      capas: loadedCapas,
      reports: loadedReports,
      publishRecords: loadedPublishRecords,
    });
    loadedLogs = cleanedSamples.logs;
    loadedCapas = cleanedSamples.capas;
    loadedReports = cleanedSamples.reports;
    loadedPublishRecords = cleanedSamples.publishRecords;
    try {
      if (!window.localStorage.getItem(LOCAL_SEED_SAMPLES_CLEANUP_KEY)) {
        window.localStorage.setItem(LOCAL_SEED_SAMPLES_CLEANUP_KEY, 'done');
      }
    } catch {
      // Ignore storage access errors in restricted frames
    }

    const loadedAreas = Array.isArray(parsed.areas) ? normalizeAreas(parsed.areas) : LAB_AREAS;
    const loadedEquipment = Array.isArray(parsed.equipment)
      ? parsed.equipment
      : DEFAULT_EQUIPMENT_CATALOG;
    const loadedPersonnel = Array.isArray(parsed.personnel)
      ? parsed.personnel
      : DEFAULT_PERSONNEL_CATALOG;
    const loadedStandards = Array.isArray(parsed.standards)
      ? parsed.standards
      : ISO_STANDARDS_CATALOG;
    const loadedAccessPolicies = Array.isArray(parsed.accessPolicies)
      ? parsed.accessPolicies
      : DEFAULT_ACCESS_POLICIES;

    const computedDeletedDefaults = computeDeletedDefaultIdsFromDataset(
      {
        areas: loadedAreas,
        equipment: loadedEquipment,
        personnel: loadedPersonnel,
        standards: loadedStandards,
        publishRecords: loadedPublishRecords,
        accessPolicies: loadedAccessPolicies,
      },
      getDefaultLocalSnapshot()
    );
    const loadedDeletedDefaultIds = mergeDeletedDefaultIds(
      sanitizeDeletedDefaultIds(parsed.deletedDefaultIds),
      computedDeletedDefaults
    );

    return {
      data: {
        logs: loadedLogs,
        capas: loadedCapas,
        reports: loadedReports,
        areas: loadedAreas,
        equipment: loadedEquipment,
        personnel: loadedPersonnel,
        standards: loadedStandards,
        accessPolicies: loadedAccessPolicies,
        rolePermissionsMatrix: sanitizeRolePermissionsMatrix(parsed.rolePermissionsMatrix),
        publishRecords: loadedPublishRecords,
        sheetsConfig:
          parsed.sheetsConfig && typeof parsed.sheetsConfig === 'object'
            ? parsed.sheetsConfig
            : null,
        deletedDefaultIds: loadedDeletedDefaultIds,
      },
      meta: parsedEnvelope.meta,
      hasStoredData: true,
    };
  } catch {
    return {
      data: getDefaultLocalSnapshot(),
      meta: null,
      hasStoredData: false,
    };
  }
}

function loadLocalState(): LocalStateSnapshot {
  return loadLocalStateWithMeta().data;
}

function loadLocalCheckpoints(): SaveCheckpoint[] {
  try {
    const rawCheckpoints = parseCheckpointsJson(
      window.localStorage.getItem(SAVE_CHECKPOINTS_STORAGE_KEY)
    );
    return rawCheckpoints.map((cp) => {
      const cleaned = stripSampleSeedData({
        logs: cp.data.logs,
        capas: cp.data.capas,
        reports: cp.data.reports,
        publishRecords: cp.data.publishRecords,
      });
      if (cleaned.removedCount === 0) return cp;
      const nextData = {
        ...cp.data,
        logs: cleaned.logs,
        capas: cleaned.capas,
        reports: cleaned.reports,
        publishRecords: cleaned.publishRecords,
      };
      return {
        ...cp,
        data: nextData,
        counts: computeDatasetCounts(nextData),
      };
    });
  } catch {
    return [];
  }
}

function persistLocalCheckpoints(checkpoints: SaveCheckpoint[]): boolean {
  try {
    window.localStorage.setItem(SAVE_CHECKPOINTS_STORAGE_KEY, JSON.stringify(checkpoints));
    return true;
  } catch {
    // Retry with only the most recent checkpoint if storage is tight
    try {
      if (checkpoints.length > 1) {
        window.localStorage.setItem(
          SAVE_CHECKPOINTS_STORAGE_KEY,
          JSON.stringify(checkpoints.slice(0, 1))
        );
        return true;
      }
    } catch {
      // Ignore secondary failure
    }
    return false;
  }
}

function saveLocalStateSafe(
  state: LocalStateSnapshot,
  meta: Omit<PersistedMeta, 'version'>
): { ok: boolean; error?: string } {
  const serialized = serializePersistedPayload(state, meta);
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, serialized);
    return { ok: true };
  } catch {
    // Free checkpoint history space and retry primary state write once
    try {
      window.localStorage.removeItem(SAVE_CHECKPOINTS_STORAGE_KEY);
      window.localStorage.setItem(LOCAL_STORAGE_KEY, serialized);
      return { ok: true };
    } catch (retryErr) {
      return {
        ok: false,
        error:
          retryErr instanceof Error
            ? retryErr.message
            : 'Bộ nhớ cục bộ trình duyệt đã đầy hoặc bị giới hạn.',
      };
    }
  }
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 12);
  return `${prefix}-${stamp}-${rand}`;
}

function timestampToIso(val: unknown, fallback: string): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) {
    return val;
  }
  return fallback;
}

interface LabStoreContextValue {
  user: User | null;
  authReady: boolean;
  isCloudMode: boolean;
  needsEmailVerification: boolean;
  quotaExceeded: boolean;
  loadingData: boolean;
  syncNotice: string | null;
  sheetsAccessToken: string | null;
  logs: MonitoringLog[];
  capas: CapaTicket[];
  reports: SavedReport[];
  areas: LabAreaConfig[];
  equipment: LabEquipmentItem[];
  personnel: LabPersonnelItem[];
  standards: CatalogStandardItem[];
  accessPolicies: AccessPolicy[];
  rolePermissionsMatrix: RolePermissionsMatrix;
  publishRecords: PublishRecord[];
  sheetsConfig: SheetsLinkConfig | null;
  activeRoleOverride: AccessRole | null;
  previewPolicyId: string | null;
  previewPolicy: AccessPolicy | null;
  effectivePermissions: EffectivePermissions;
  isAccountLocked: boolean;
  setActiveRoleOverride: (role: AccessRole | null) => void;
  setPreviewPolicyId: (policyId: string | null) => void;
  signInWithGoogle: () => Promise<{ user: User; accessToken: string | null } | null>;
  signInWithEmail: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; needsVerification?: boolean }>;
  registerWithEmail: (
    displayName: string,
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; needsVerification?: boolean }>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  resendVerificationEmail: () => Promise<{ ok: boolean; error?: string }>;
  refreshEmailVerification: () => Promise<{ ok: boolean; verified: boolean; error?: string }>;
  reauthorizeGoogleSheets: () => Promise<{ user: User; accessToken: string | null } | null>;
  invalidateSheetsToken: () => void;
  signOutUser: () => Promise<void>;
  recordMonitoringLog: (
    draft: Omit<MonitoringLog, 'id' | 'ownerId' | 'capaId'>,
    evaluation: EvaluationResult
  ) => Promise<{ log: MonitoringLog; capa: CapaTicket | null }>;
  updateMonitoringLog: (
    logId: string,
    patch: Partial<Pick<MonitoringLog, 'notes' | 'recordedBy' | 'recordedAt'>>
  ) => Promise<void>;
  updateCapaTicket: (
    capaId: string,
    patch: Partial<
      Pick<
        CapaTicket,
        | 'status'
        | 'selectedAction'
        | 'rootCause'
        | 'retestResult'
        | 'assignee'
        | 'verifiedBy'
        | 'dueDate'
        | 'closedAt'
      >
    >
  ) => Promise<void>;
  saveComplianceReport: (
    draft: Omit<SavedReport, 'id' | 'ownerId' | 'createdAtIso'>
  ) => Promise<SavedReport>;
  deleteLog: (logId: string) => Promise<void>;
  deleteLogsByCategory: (
    category: MonitoringCategory
  ) => Promise<{ deletedLogs: number; deletedCapas: number }>;
  upsertArea: (area: LabAreaConfig) => Promise<void>;
  deleteArea: (areaId: string) => Promise<void>;
  upsertEquipment: (item: LabEquipmentItem) => Promise<void>;
  deleteEquipment: (itemId: string) => Promise<void>;
  upsertPersonnel: (person: LabPersonnelItem) => Promise<void>;
  deletePersonnel: (personId: string) => Promise<void>;
  upsertStandard: (standard: CatalogStandardItem) => Promise<void>;
  deleteStandard: (standardId: string) => Promise<void>;
  resetStandardsToDefault: () => Promise<void>;
  upsertAccessPolicy: (policy: AccessPolicy) => Promise<void>;
  deleteAccessPolicy: (policyId: string) => Promise<void>;
  updateRolePermissionsMatrix: (matrix: RolePermissionsMatrix) => Promise<void>;
  resetRolePermissionsMatrix: () => Promise<void>;
  addPublishRecord: (record: Omit<PublishRecord, 'id' | 'publishedAtIso'>) => Promise<PublishRecord>;
  deletePublishRecord: (recordId: string) => Promise<void>;
  updateSheetsConfig: (config: SheetsLinkConfig | null) => Promise<void>;
  applySheetsImport: (
    parsed: SheetsImportParseResult,
    mode: SheetsSyncMergeMode
  ) => Promise<void>;
  restoreFromBackupBundle: (bundle: FecBackupBundle) => Promise<void>;
  seedCloudDemoData: () => Promise<void>;
  retryCloudSync: () => void;
  resetLocalDemoData: () => void;
  clearSyncNotice: () => void;
  showNotice: (message: string) => void;
  // Auto-save & manual save state + checkpoints
  saveStatus: SaveStatus;
  lastSavedAtIso: string | null;
  lastSavedTarget: SaveStorageTarget;
  lastChangeSummary: string;
  saveError: string | null;
  hasPendingCloudChanges: boolean;
  saveCheckpoints: SaveCheckpointMetadata[];
  saveAllChangesNow: (customLabel?: string) => Promise<{
    ok: boolean;
    savedAtIso: string;
    target: SaveStorageTarget;
    summary: string;
  }>;
  restoreFromCheckpoint: (checkpointId: string) => Promise<void>;
  deleteCheckpoint: (checkpointId: string) => void;
  // Google Cloud auto-backup & overwrite controls
  cloudAutoBackupConfig: CloudAutoBackupConfig;
  updateCloudAutoBackupConfig: (patch: Partial<CloudAutoBackupConfig>) => void;
  cloudBackupStatus: CloudBackupStatus;
  lastCloudBackupAtIso: string | null;
  cloudBackupError: string | null;
  cloudBackupHistory: CloudBackupHistoryEntry[];
  pendingLocalSnapshotMeta: PendingLocalSnapshotMeta | null;
  dismissPendingLocalSnapshot: () => void;
  getCloudOverwritePreview: (options?: {
    overwrite?: boolean;
    usePreSignInLocal?: boolean;
  }) => FirestoreSyncPlanSummary | null;
  overwriteCloudNow: (options?: {
    overwrite?: boolean;
    usePreSignInLocal?: boolean;
    customLabel?: string;
  }) => Promise<{ ok: boolean; summary: string; stats: FirestoreSyncPlanSummary }>;
}

const LabStoreContext = createContext<LabStoreContextValue | null>(null);

export function LabStoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [sheetsAccessToken, setSheetsTokenState] = useState<string | null>(
    () => getSheetsAccessToken()
  );
  const [activeRoleOverride, setActiveRoleOverrideState] = useState<AccessRole | null>(null);
  const [previewPolicyId, setPreviewPolicyIdState] = useState<string | null>(null);

  const setActiveRoleOverride = (nextRole: AccessRole | null) => {
    setPreviewPolicyIdState(null);
    setActiveRoleOverrideState(nextRole);
  };

  const setPreviewPolicyId = (nextPolicyId: string | null) => {
    setActiveRoleOverrideState(null);
    setPreviewPolicyIdState(nextPolicyId);
  };

  const initialBundleRef = useRef<LoadedLocalBundle | null>(null);
  if (!initialBundleRef.current) {
    initialBundleRef.current = loadLocalStateWithMeta();
  }
  const initialLocal = initialBundleRef.current.data;
  const initialMeta = initialBundleRef.current.meta;

  const [logs, setLogs] = useState<MonitoringLog[]>(initialLocal.logs);
  const [capas, setCapas] = useState<CapaTicket[]>(initialLocal.capas);
  const [reports, setReports] = useState<SavedReport[]>(initialLocal.reports);
  const [areas, setAreas] = useState<LabAreaConfig[]>(initialLocal.areas);
  const [equipment, setEquipment] = useState<LabEquipmentItem[]>(initialLocal.equipment);
  const [personnel, setPersonnel] = useState<LabPersonnelItem[]>(initialLocal.personnel);
  const [standards, setStandards] = useState<CatalogStandardItem[]>(initialLocal.standards);
  const [accessPolicies, setAccessPolicies] = useState<AccessPolicy[]>(
    initialLocal.accessPolicies
  );
  const [rolePermissionsMatrix, setRolePermissionsMatrix] = useState<RolePermissionsMatrix>(() =>
    sanitizeRolePermissionsMatrix(initialLocal.rolePermissionsMatrix)
  );
  const [publishRecords, setPublishRecords] = useState<PublishRecord[]>(
    initialLocal.publishRecords
  );
  const [sheetsConfig, setSheetsConfig] = useState<SheetsLinkConfig | null>(
    initialLocal.sheetsConfig
  );
  const [deletedDefaultIds, setDeletedDefaultIds] = useState<DeletedDefaultIds>(() =>
    sanitizeDeletedDefaultIds(initialLocal.deletedDefaultIds)
  );
  const deletedDefaultIdsRef = useRef<DeletedDefaultIds>(deletedDefaultIds);
  deletedDefaultIdsRef.current = deletedDefaultIds;
  const [cloudHydrated, setCloudHydrated] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [cloudRefreshTick, setCloudRefreshTick] = useState(0);

  // Auto-save tracking & checkpoint history
  const initialFingerprint = useRef<string>(
    initialMeta?.fingerprint || computeDatasetFingerprint(initialLocal)
  );
  const initialHasStoredData = initialBundleRef.current.hasStoredData;
  const sharedJsonAttemptedRef = useRef<boolean>(false);
  const lastPersistedFingerprintRef = useRef<string>(
    initialHasStoredData ? initialFingerprint.current : ''
  );
  const lastCloudSyncedFingerprintRef = useRef<string | null>(null);
  const lastSavedCountsRef = useRef<DatasetCounts | null>(computeDatasetCounts(initialLocal));
  const checkpointsRef = useRef<SaveCheckpoint[]>(loadLocalCheckpoints());

  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [lastSavedAtIso, setLastSavedAtIso] = useState<string | null>(
    initialMeta?.savedAtIso || null
  );
  const [lastSavedTarget, setLastSavedTarget] = useState<SaveStorageTarget>(
    initialMeta?.target || 'local'
  );
  const [lastChangeSummary, setLastChangeSummary] = useState<string>(
    initialMeta?.label || 'Dữ liệu sẵn sàng'
  );
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hasPendingCloudChanges, setHasPendingCloudChanges] = useState<boolean>(false);
  const [saveCheckpoints, setSaveCheckpoints] = useState<SaveCheckpointMetadata[]>(() =>
    checkpointsRef.current.map(({ data: _data, ...meta }) => meta)
  );

  // Google Cloud automatic backup & overwrite state
  const [cloudAutoBackupConfig, setCloudAutoBackupConfig] = useState<CloudAutoBackupConfig>(() => {
    try {
      return parseCloudAutoBackupConfig(window.localStorage.getItem(CLOUD_AUTO_BACKUP_CONFIG_KEY));
    } catch {
      return parseCloudAutoBackupConfig(null);
    }
  });
  const cloudAutoBackupConfigRef = useRef<CloudAutoBackupConfig>(cloudAutoBackupConfig);
  cloudAutoBackupConfigRef.current = cloudAutoBackupConfig;

  const [cloudBackupHistory, setCloudBackupHistory] = useState<CloudBackupHistoryEntry[]>(() => {
    try {
      return parseCloudBackupHistory(window.localStorage.getItem(CLOUD_BACKUP_HISTORY_KEY));
    } catch {
      return [];
    }
  });
  const cloudBackupHistoryRef = useRef<CloudBackupHistoryEntry[]>(cloudBackupHistory);
  cloudBackupHistoryRef.current = cloudBackupHistory;

  const [cloudBackupStatus, setCloudBackupStatus] = useState<CloudBackupStatus>('offline');
  const [lastCloudBackupAtIso, setLastCloudBackupAtIso] = useState<string | null>(
    () => cloudBackupHistory[0]?.executedAtIso || null
  );
  const [cloudBackupError, setCloudBackupError] = useState<string | null>(null);
  const [pendingLocalSnapshotMeta, setPendingLocalSnapshotMeta] =
    useState<PendingLocalSnapshotMeta | null>(null);
  const pendingLocalBackupRef = useRef<LocalStateSnapshot | null>(null);
  const cloudBackupInFlightRef = useRef<boolean>(false);
  const autoCloudTimerRef = useRef<number | null>(null);

  const appendCloudHistorySafe = (entry: CloudBackupHistoryEntry) => {
    const next = appendCloudBackupHistory(cloudBackupHistoryRef.current, entry, 8);
    cloudBackupHistoryRef.current = next;
    setCloudBackupHistory(next);
    try {
      window.localStorage.setItem(CLOUD_BACKUP_HISTORY_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors for optional history
    }
  };

  const updateCloudAutoBackupConfig = (patch: Partial<CloudAutoBackupConfig>) => {
    setCloudAutoBackupConfig((prev) => {
      const next: CloudAutoBackupConfig = {
        ...prev,
        ...patch,
      };
      cloudAutoBackupConfigRef.current = next;
      try {
        window.localStorage.setItem(CLOUD_AUTO_BACKUP_CONFIG_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const dismissPendingLocalSnapshot = () => {
    pendingLocalBackupRef.current = null;
    setPendingLocalSnapshotMeta(null);
  };

  const recordLocalCheckpoint = (
    dataset: LocalStateSnapshot,
    label: string,
    target: SaveStorageTarget,
    savedAtIso: string,
    fingerprint: string
  ) => {
    const nextCp: SaveCheckpoint = {
      id: makeDocId('CHK'),
      savedAtIso,
      label,
      target,
      fingerprint,
      counts: computeDatasetCounts(dataset),
      data: dataset,
    };
    const updated = appendSaveCheckpoint(checkpointsRef.current, nextCp);
    checkpointsRef.current = updated;
    persistLocalCheckpoints(updated);
    setSaveCheckpoints(updated.map(({ data: _data, ...meta }) => meta));
  };

  // Registry of documents actually persisted in Firestore for the signed-in user.
  // Used to choose updateDoc vs setDoc safely without violating immutable `createdAt` or `resource == null` rules.
  const cloudRegistryRef = useRef<ExistingCloudRegistry>({
    catalog: new Map(),
    logs: new Map(),
    capas: new Map(),
    accessPolicies: new Map(),
    reports: new Map(),
  });

  const clearCloudRegistry = () => {
    cloudRegistryRef.current.catalog.clear();
    cloudRegistryRef.current.logs.clear();
    cloudRegistryRef.current.capas.clear();
    cloudRegistryRef.current.accessPolicies.clear();
    cloudRegistryRef.current.reports?.clear();
  };

  const activateQuotaFallback = (notice?: string) => {
    setQuotaExceeded(true);
    setLoadingData(false);
    clearCloudRegistry();
    if (notice) {
      setSyncNotice(notice);
    }
  };

  const handleCloudMutationError = (
    error: unknown,
    operationType: OperationType,
    path: string
  ): void => {
    if (isFirestoreQuotaError(error)) {
      activateQuotaFallback(
        'Hạn mức đọc/ghi miễn phí hàng ngày của Firestore đã đạt giới hạn. Thay đổi đã được lưu an toàn ở chế độ cục bộ.'
      );
      return;
    }
    handleFirestoreError(error, operationType, path);
  };

  const userUid = user?.uid ?? null;
  const userEmailLower = (user?.email || '').trim().toLowerCase();
  const userVerified = Boolean(user?.emailVerified);
  const needsEmailVerification = Boolean(authReady && user && !user.emailVerified);
  const isCloudMode = Boolean(authReady && user && user.emailVerified && !quotaExceeded);

  const previewPolicy = useMemo(() => {
    if (!previewPolicyId) return null;
    return accessPolicies.find((p) => p.id === previewPolicyId) || null;
  }, [previewPolicyId, accessPolicies]);

  const { effectivePermissions, isAccountLocked } = useMemo(() => {
    if (previewPolicy) {
      return {
        effectivePermissions: resolveEffectivePermissions(
          previewPolicy.active ? previewPolicy.role : 'viewer',
          previewPolicy.allowedLabos,
          rolePermissionsMatrix,
          {
            assignedCategories: previewPolicy.assignedCategories,
            assignedAreaIds: previewPolicy.assignedAreaIds,
            assignedEmail: previewPolicy.email,
            assignedDisplayName: previewPolicy.displayName,
          }
        ),
        isAccountLocked: !previewPolicy.active,
      };
    }
    if (user && !user.emailVerified && !activeRoleOverride) {
      return {
        effectivePermissions: resolveEffectivePermissions('viewer', ['VSCĐ', 'SHPT', 'HCCĐ', 'PTTP'], rolePermissionsMatrix, {
          assignedEmail: user.email || undefined,
          assignedDisplayName: user.displayName || undefined,
        }),
        isAccountLocked: false,
      };
    }
    const resolved = resolvePolicyForEmail(user?.email, accessPolicies, rolePermissionsMatrix);
    if (activeRoleOverride) {
      return {
        effectivePermissions: resolveEffectivePermissions(
          activeRoleOverride,
          resolved.permissions.allowedLabos,
          rolePermissionsMatrix,
          {
            assignedCategories: resolved.permissions.assignedCategories,
            assignedAreaIds: resolved.permissions.assignedAreaIds,
            assignedEmail: resolved.permissions.assignedEmail,
            assignedDisplayName: resolved.permissions.assignedDisplayName,
          }
        ),
        isAccountLocked: false,
      };
    }
    return {
      effectivePermissions: resolved.permissions,
      isAccountLocked: resolved.isLocked,
    };
  }, [user, activeRoleOverride, previewPolicy, accessPolicies, rolePermissionsMatrix]);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        if (!nextUser.emailVerified) {
          setCloudHydrated(false);
          setLoadingData(false);
          setCloudBackupStatus('offline');
          return;
        }
        // Guard profile bootstrap with a local sentinel so we don't burn a getDoc read on every reload
        const profileMarker = `${USER_PROFILE_READY_PREFIX}${nextUser.uid}`;
        let alreadyBootstrapped = false;
        try {
          alreadyBootstrapped = window.localStorage.getItem(profileMarker) === '1';
        } catch {
          alreadyBootstrapped = false;
        }
        if (!alreadyBootstrapped) {
          try {
            const userRef = doc(db, 'users', nextUser.uid);
            const snap = await getDoc(userRef);
            if (!snap.exists()) {
              await setDoc(userRef, {
                uid: nextUser.uid,
                displayName: sanitizeString(nextUser.displayName || 'Cán bộ PTN', 120),
                role: 'analyst',
                labScope: 'all',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            try {
              window.localStorage.setItem(profileMarker, '1');
            } catch {
              // Ignore storage quota errors
            }
          } catch (err) {
            if (isFirestoreQuotaError(err)) {
              activateQuotaFallback(
                'Hạn mức đọc miễn phí hàng ngày của Firestore đã đạt giới hạn. Ứng dụng đã chuyển sang dữ liệu cục bộ để bạn tiếp tục làm việc bình thường.'
              );
            } else {
              // Non-fatal profile sync error (e.g., unverified email or offline)
              console.error('User profile initialization skipped:', err);
            }
          }
        }
      } else {
        setQuotaExceeded(false);
        setCloudHydrated(false);
        setLoadingData(false);
        setCloudBackupStatus('offline');
        setCloudBackupError(null);
        dismissPendingLocalSnapshot();
        clearCloudRegistry();
        setSheetsAccessToken(null);
        setSheetsTokenState(null);
        const local = loadLocalState();
        setLogs(local.logs);
        setCapas(local.capas);
        setReports(local.reports);
        setAreas(local.areas);
        setEquipment(local.equipment);
        setPersonnel(local.personnel);
        setStandards(local.standards);
        setAccessPolicies(local.accessPolicies);
        setRolePermissionsMatrix(sanitizeRolePermissionsMatrix(local.rolePermissionsMatrix));
        setPublishRecords(local.publishRecords);
        setSheetsConfig(local.sheetsConfig);
        const localDeleted = sanitizeDeletedDefaultIds(local.deletedDefaultIds);
        deletedDefaultIdsRef.current = localDeleted;
        setDeletedDefaultIds(localDeleted);
      }
    });
    return unsub;
  }, []);

  // Auto-load standardized ./data/fec-shared-data.json on fresh browsers (GitHub Pages / Vercel)
  // when there is no local edits stored and no signed-in Cloud session.
  useEffect(() => {
    if (!authReady || userUid || initialHasStoredData || sharedJsonAttemptedRef.current) return;
    sharedJsonAttemptedRef.current = true;
    let cancelled = false;

    const loadSharedRepoDataset = async () => {
      try {
        const response = await fetch('./data/fec-shared-data.json', { cache: 'no-store' });
        if (!response.ok || cancelled) return;
        const rawText = await response.text();
        if (cancelled) return;
        const parsed = validateAndParseBackupJson(rawText);
        if (!parsed.ok || cancelled) return;

        const cleaned = stripSampleSeedData({
          logs: parsed.bundle.data.logs,
          capas: parsed.bundle.data.capas,
          reports: parsed.bundle.data.reports,
          publishRecords: parsed.bundle.data.publishRecords,
        });
        const nextAreas = normalizeAreas(parsed.bundle.data.areas);
        const nextStandards = Array.isArray(parsed.bundle.data.standards)
          ? parsed.bundle.data.standards
          : ISO_STANDARDS_CATALOG;
        const nextDataset: LocalStateSnapshot = {
          logs: cleaned.logs,
          capas: cleaned.capas,
          reports: cleaned.reports,
          areas: nextAreas,
          equipment: parsed.bundle.data.equipment,
          personnel: parsed.bundle.data.personnel,
          standards: nextStandards,
          accessPolicies: parsed.bundle.data.accessPolicies,
          rolePermissionsMatrix: DEFAULT_ROLE_PERMISSIONS_MATRIX,
          publishRecords: cleaned.publishRecords,
          sheetsConfig: null,
          deletedDefaultIds: computeDeletedDefaultIdsFromDataset(
            {
              areas: nextAreas,
              equipment: parsed.bundle.data.equipment,
              personnel: parsed.bundle.data.personnel,
              standards: nextStandards,
              publishRecords: cleaned.publishRecords,
              accessPolicies: parsed.bundle.data.accessPolicies,
            },
            getDefaultLocalSnapshot()
          ),
        };
        const nextFp = computeDatasetFingerprint(nextDataset);
        if (cancelled) return;

        setLogs(nextDataset.logs);
        setCapas(nextDataset.capas);
        setReports(nextDataset.reports);
        setAreas(nextDataset.areas);
        setEquipment(nextDataset.equipment);
        setPersonnel(nextDataset.personnel);
        setStandards(nextDataset.standards);
        setAccessPolicies(nextDataset.accessPolicies);
        setPublishRecords(nextDataset.publishRecords);
        deletedDefaultIdsRef.current = nextDataset.deletedDefaultIds || EMPTY_DELETED_DEFAULT_IDS;
        setDeletedDefaultIds(nextDataset.deletedDefaultIds || EMPTY_DELETED_DEFAULT_IDS);
        lastPersistedFingerprintRef.current = nextFp;
        lastSavedCountsRef.current = computeDatasetCounts(nextDataset);
        setLastChangeSummary('Đã nạp dữ liệu cấu hình chuẩn từ kho chia sẻ');
      } catch {
        // Offline or missing static dataset — keep configured baseline snapshot
      }
    };

    void loadSharedRepoDataset();
    return () => {
      cancelled = true;
    };
  }, [authReady, userUid, initialHasStoredData]);

  // Quota-efficient one-time bounded Cloud fetch keyed strictly on primitive userUid.
  // Eliminates 5 permanent real-time onSnapshot listeners that exhaust Spark free-tier daily read units.
  useEffect(() => {
    if (!authReady || !userUid || !userVerified || quotaExceeded) return;
    let cancelled = false;
    setLoadingData(true);
    setCloudHydrated(false);

    const isCloudAdmin = userEmailLower === 'pingpongduongso14@gmail.com';

    const loadCloudCollections = async () => {
      try {
        let workspaceOwnerId = userUid;
        let isManagementMember = isCloudAdmin;

        if (!isCloudAdmin && userEmailLower) {
          const memberKey = emailToMemberKey(userEmailLower);
          if (memberKey) {
            try {
              const memberSnap = await getDoc(doc(db, 'shared_members', memberKey));
              if (memberSnap.exists()) {
                const mData = memberSnap.data();
                if (mData.active === true && typeof mData.workspaceOwnerId === 'string' && mData.workspaceOwnerId) {
                  workspaceOwnerId = mData.workspaceOwnerId;
                  isManagementMember = ['admin', 'lab_manager', 'qa_manager', 'labo_head'].includes(
                    String(mData.role || '')
                  );
                }
              }
            } catch {
              // Non-fatal fallback: keep user-scoped queries if membership doc does not exist yet
            }
          }
        }

        const mergeDocsById = <T extends { id: string }>(lists: T[][]): T[] => {
          const map = new Map<string, T>();
          lists.forEach((list) => list.forEach((docItem) => map.set(docItem.id, docItem)));
          return Array.from(map.values());
        };

        const hasSharedWorkspace = !isManagementMember && workspaceOwnerId !== userUid;

        const logsQuery = isManagementMember
          ? query(collection(db, 'monitoring_logs'), limit(150))
          : query(collection(db, 'monitoring_logs'), where('ownerId', '==', userUid), limit(100));
        const capasQuery = isManagementMember
          ? query(collection(db, 'capa_tickets'), limit(120))
          : query(collection(db, 'capa_tickets'), where('ownerId', '==', userUid), limit(80));
        const reportsQuery = isManagementMember
          ? query(collection(db, 'saved_reports'), limit(50))
          : query(collection(db, 'saved_reports'), where('ownerId', '==', userUid), limit(30));
        const catalogQuery = isCloudAdmin
          ? query(collection(db, 'catalog_items'), limit(300))
          : query(collection(db, 'catalog_items'), where('ownerId', '==', workspaceOwnerId), limit(250));
        const accessQuery = isCloudAdmin
          ? query(collection(db, 'access_policies'), limit(100))
          : userEmailLower
            ? query(collection(db, 'access_policies'), where('email', '==', userEmailLower), limit(10))
            : query(collection(db, 'access_policies'), where('ownerId', '==', userUid), limit(10));

        const [
          logsSnap,
          capasSnap,
          reportsSnap,
          catalogSnap,
          accessSnap,
          sharedLogsSnap,
          sharedCapasSnap,
          sharedReportsSnap,
        ] = await Promise.all([
          getDocs(logsQuery),
          getDocs(capasQuery),
          getDocs(reportsQuery),
          getDocs(catalogQuery),
          getDocs(accessQuery),
          hasSharedWorkspace
            ? getDocs(query(collection(db, 'monitoring_logs'), where('ownerId', '==', workspaceOwnerId), limit(150)))
            : Promise.resolve(null),
          hasSharedWorkspace
            ? getDocs(query(collection(db, 'capa_tickets'), where('ownerId', '==', workspaceOwnerId), limit(120)))
            : Promise.resolve(null),
          hasSharedWorkspace
            ? getDocs(query(collection(db, 'saved_reports'), where('ownerId', '==', workspaceOwnerId), limit(50)))
            : Promise.resolve(null),
        ]);

        if (cancelled) return;

        // 1. Monitoring logs
        const nextLogRegistry = new Map<string, { ownerId: string }>();
        const allLogDocs = mergeDocsById([
          logsSnap.docs,
          sharedLogsSnap ? sharedLogsSnap.docs : [],
        ]);
        const loadedLogs: MonitoringLog[] = allLogDocs
          .map((d): MonitoringLog => {
            const data = d.data();
            const ownerId = String(data.ownerId || userUid);
            nextLogRegistry.set(d.id, { ownerId });
            return {
              id: d.id,
              ownerId,
              labType: data.labType === 'chem' ? 'chem' : 'micro',
              category: data.category,
              formCode: String(data.formCode || ''),
              areaId: String(data.areaId || ''),
              areaName: String(data.areaName || ''),
              recordedAt: String(data.recordedAt || ''),
              recordedBy: String(data.recordedBy || ''),
              status: data.status === 'fail' ? 'fail' : 'pass',
              summaryText: String(data.summaryText || ''),
              thresholdText: String(data.thresholdText || ''),
              violationDetails: String(data.violationDetails || ''),
              notes: String(data.notes || ''),
              metrics: (data.metrics as Record<string, number | string | boolean>) || {},
              capaId: String(data.capaId || ''),
            };
          })
          .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));

        // 2. CAPA tickets
        const nextCapaRegistry = new Map<
          string,
          { ownerId: string; logId: string; status: CapaTicket['status'] }
        >();
        const allCapaDocs = mergeDocsById([
          capasSnap.docs,
          sharedCapasSnap ? sharedCapasSnap.docs : [],
        ]);
        const loadedCapas: CapaTicket[] = allCapaDocs
          .map((d): CapaTicket => {
            const data = d.data();
            const ownerId = String(data.ownerId || userUid);
            const logId = String(data.logId || '');
            nextCapaRegistry.set(d.id, {
              ownerId,
              logId,
              status: data.status || 'open',
            });
            return {
              id: d.id,
              ownerId,
              logId,
              labType: data.labType === 'chem' ? 'chem' : 'micro',
              category: data.category,
              formCode: String(data.formCode || ''),
              areaName: String(data.areaName || ''),
              severity: data.severity === 'critical' ? 'critical' : 'high',
              status: data.status,
              deviationSummary: String(data.deviationSummary || ''),
              recommendedAction: String(data.recommendedAction || ''),
              selectedAction: String(data.selectedAction || ''),
              rootCause: String(data.rootCause || ''),
              retestResult: String(data.retestResult || ''),
              assignee: String(data.assignee || ''),
              verifiedBy: String(data.verifiedBy || ''),
              dueDate: String(data.dueDate || ''),
              closedAt: String(data.closedAt || ''),
              createdAtIso: timestampToIso(data.createdAt, new Date().toISOString()),
            };
          })
          .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

        // 3. Saved reports
        const nextReportRegistry = new Map<string, { ownerId: string }>();
        const allReportDocs = mergeDocsById([
          reportsSnap.docs,
          sharedReportsSnap ? sharedReportsSnap.docs : [],
        ]);
        const loadedReports: SavedReport[] = allReportDocs
          .map((d) => {
            const data = d.data();
            const ownerId = String(data.ownerId || userUid);
            nextReportRegistry.set(d.id, { ownerId });
            return {
              id: d.id,
              ownerId,
              title: String(data.title || ''),
              periodLabel: String(data.periodLabel || ''),
              labScope: data.labScope || 'all',
              totalRecords: Number(data.totalRecords || 0),
              passRecords: Number(data.passRecords || 0),
              failRecords: Number(data.failRecords || 0),
              openCapas: Number(data.openCapas || 0),
              complianceRate: Number(data.complianceRate || 0),
              preparedBy: String(data.preparedBy || ''),
              createdAtIso: timestampToIso(data.createdAt, new Date().toISOString()),
            };
          })
          .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

        // 4. Catalog items
        const nextCatalogRegistry = new Map<
          string,
          { ownerId: string; itemType: CatalogItemType }
        >();
        const customAreas: LabAreaConfig[] = [];
        const customEquipment: LabEquipmentItem[] = [];
        const customPersonnel: LabPersonnelItem[] = [];
        const customStandards: CatalogStandardItem[] = [];
        const customPublishes: PublishRecord[] = [];
        let loadedSheetsConfig: SheetsLinkConfig | null = null;
        let loadedRoleMatrix: RolePermissionsMatrix | null = null;
        let loadedDeletedDefaults: DeletedDefaultIds = { ...EMPTY_DELETED_DEFAULT_IDS };

        catalogSnap.docs.forEach((d) => {
          const data = d.data();
          if (typeof data.itemType === 'string') {
            nextCatalogRegistry.set(d.id, {
              ownerId: String(data.ownerId || userUid),
              itemType: data.itemType as CatalogItemType,
            });
          }
          const payload = (data.payload || {}) as Record<string, unknown>;
          if (d.id === DELETED_DEFAULTS_DOC_ID) {
            loadedDeletedDefaults = sanitizeDeletedDefaultIds(payload);
            return;
          }
          if (data.itemType === 'area') {
            customAreas.push({
              id: d.id,
              code: String(data.code || ''),
              name: String(data.label || ''),
              labType: payload.labType === 'chem' ? 'chem' : 'micro',
              laboCode: payload.laboCode as LabAreaConfig['laboCode'],
              categories: Array.isArray(payload.categories)
                ? (payload.categories as LabAreaConfig['categories'])
                : ['temp_rh'],
              ...(typeof payload.monitorTemperature === 'boolean'
                ? { monitorTemperature: payload.monitorTemperature }
                : {}),
              ...(typeof payload.monitorHumidity === 'boolean'
                ? { monitorHumidity: payload.monitorHumidity }
                : {}),
              ...(typeof payload.monitorMass === 'boolean'
                ? { monitorMass: payload.monitorMass }
                : {}),
              ...(typeof payload.monitorOvenTemp === 'boolean'
                ? { monitorOvenTemp: payload.monitorOvenTemp }
                : {}),
              tempRhZone: payload.tempRhZone as LabAreaConfig['tempRhZone'],
              surfaceZone: payload.surfaceZone as LabAreaConfig['surfaceZone'],
              airZone: payload.airZone as LabAreaConfig['airZone'],
              ...(payload.uvZone ? { uvZone: payload.uvZone as LabAreaConfig['uvZone'] } : {}),
              ...(payload.massZone
                ? { massZone: payload.massZone as LabAreaConfig['massZone'] }
                : {}),
              ...(payload.ovenTempZone
                ? { ovenTempZone: payload.ovenTempZone as LabAreaConfig['ovenTempZone'] }
                : {}),
              chemPressureZone: payload.chemPressureZone as LabAreaConfig['chemPressureZone'],
              ...(payload.customTempRh
                ? { customTempRh: payload.customTempRh as LabAreaConfig['customTempRh'] }
                : {}),
              ...(payload.customSurface
                ? { customSurface: payload.customSurface as LabAreaConfig['customSurface'] }
                : {}),
              ...(payload.customAir
                ? { customAir: payload.customAir as LabAreaConfig['customAir'] }
                : {}),
              ...(payload.customUv
                ? { customUv: payload.customUv as LabAreaConfig['customUv'] }
                : {}),
              ...(payload.customMass
                ? { customMass: payload.customMass as LabAreaConfig['customMass'] }
                : {}),
              ...(payload.customOvenTemp
                ? { customOvenTemp: payload.customOvenTemp as LabAreaConfig['customOvenTemp'] }
                : {}),
              ...(payload.assignments
                ? { assignments: payload.assignments as LabAreaConfig['assignments'] }
                : {}),
            });
          } else if (data.itemType === 'equipment') {
            customEquipment.push({
              id: d.id,
              code: String(data.code || ''),
              name: String(data.label || ''),
              labType: payload.labType === 'chem' ? 'chem' : 'micro',
              equipmentKind:
                (payload.equipmentKind as LabEquipmentItem['equipmentKind']) ||
                'thermo_hygrometer',
              areaId: String(payload.areaId || ''),
              areaName: String(payload.areaName || ''),
              calibrationCert: String(payload.calibrationCert || ''),
              calibrationDueDate: String(payload.calibrationDueDate || ''),
              notes: String(payload.notes || ''),
            });
          } else if (data.itemType === 'personnel') {
            const rawScopes = Array.isArray(payload.labScopes)
              ? (payload.labScopes as LabPersonnelItem['labScopes'])
              : undefined;
            customPersonnel.push({
              id: d.id,
              code: String(data.code || ''),
              fullName: String(data.label || ''),
              role: (payload.role as LabPersonnelItem['role']) || 'staff',
              labScope: (payload.labScope as LabPersonnelItem['labScope']) || 'VSCĐ',
              ...(rawScopes && rawScopes.length > 0 ? { labScopes: rawScopes } : {}),
              qualification: String(payload.qualification || ''),
              active: payload.active !== false,
            });
          } else if (data.itemType === 'standard') {
            customStandards.push({
              id: d.id,
              labType: payload.labType === 'chem' ? 'chem' : 'micro',
              ...(typeof payload.laboCode === 'string' &&
              ALL_LABO_CODES.includes(payload.laboCode as LaboCode)
                ? { laboCode: payload.laboCode as LaboCode }
                : {}),
              category: (payload.category as MonitoringCategory) || 'temp_rh',
              ...(Array.isArray(payload.categories)
                ? {
                    categories: payload.categories
                      .map((c) => String(c) as MonitoringCategory)
                      .filter((c) =>
                        ['temp_rh', 'surface_micro', 'air_micro', 'uv_efficacy', 'chem_comfort'].includes(c)
                      ),
                  }
                : {}),
              formCode: String(payload.formCode || data.code || ''),
              sopRef: String(payload.sopRef || ''),
              parameterName: String(payload.parameterName || data.label || ''),
              ...(Array.isArray(payload.parameters)
                ? { parameters: payload.parameters.map((p) => String(p)).filter(Boolean) }
                : {}),
              zoneScope: String(payload.zoneScope || ''),
              ...(Array.isArray(payload.areaIds)
                ? { areaIds: payload.areaIds.map((id) => String(id)).filter(Boolean) }
                : {}),
              acceptanceCriteria: String(payload.acceptanceCriteria || ''),
              frequency: String(payload.frequency || ''),
              exceedanceAction: String(payload.exceedanceAction || ''),
            });
          } else if (data.itemType === 'publish_record') {
            customPublishes.push({
              id: d.id,
              version: String(data.code || 'v1.0.0'),
              title: String(data.label || ''),
              targetChannel:
                (payload.targetChannel as PublishRecord['targetChannel']) || 'internal_web',
              scope: (payload.scope as PublishRecord['scope']) || 'all',
              publishedBy: String(payload.publishedBy || ''),
              publishedAtIso: String(
                payload.publishedAtIso || timestampToIso(data.createdAt, new Date().toISOString())
              ),
              shareUrl: String(payload.shareUrl || '?tab=dashboard'),
              notes: String(payload.notes || ''),
              snapshotCounts: {
                logs: Number(payload.logsCount || 0),
                capas: Number(payload.capasCount || 0),
                areas: Number(payload.areasCount || 0),
                equipment: Number(payload.equipmentCount || 0),
                personnel: Number(payload.personnelCount || 0),
              },
            });
          } else if (data.itemType === 'sheets_link') {
            loadedSheetsConfig = {
              spreadsheetId: String(payload.spreadsheetId || ''),
              spreadsheetTitle: String(data.label || ''),
              spreadsheetUrl: String(payload.spreadsheetUrl || ''),
              selectedSheetName: String(payload.selectedSheetName || ''),
              availableSheets: Array.isArray(payload.availableSheets)
                ? payload.availableSheets.map(String)
                : [],
              lastSyncedAtIso: String(payload.lastSyncedAtIso || ''),
              lastSyncSummary: String(payload.lastSyncSummary || ''),
            };
          } else if (data.itemType === 'role_matrix') {
            loadedRoleMatrix = sanitizeRolePermissionsMatrix(payload);
          }
        });

        const mergeById = <T extends { id: string }>(defaults: T[], custom: T[]): T[] => {
          const map = new Map<string, T>();
          defaults.forEach((item) => map.set(item.id, item));
          custom.forEach((item) => map.set(item.id, item));
          return Array.from(map.values());
        };

        const mergedAreas = normalizeAreas(
          mergeById(
            filterOutDeletedDefaults(LAB_AREAS, loadedDeletedDefaults.areas),
            customAreas
          )
        );
        const mergedEquipment = mergeById(
          filterOutDeletedDefaults(DEFAULT_EQUIPMENT_CATALOG, loadedDeletedDefaults.equipment),
          customEquipment
        );
        const mergedPersonnel = mergeById(
          filterOutDeletedDefaults(DEFAULT_PERSONNEL_CATALOG, loadedDeletedDefaults.personnel),
          customPersonnel
        );
        const mergedStandards = mergeById(
          filterOutDeletedDefaults(ISO_STANDARDS_CATALOG, loadedDeletedDefaults.standards),
          customStandards
        );
        const mergedPublishes = [...customPublishes].sort((a, b) =>
          b.publishedAtIso.localeCompare(a.publishedAtIso)
        );

        // 5. Access policies
        const nextAccessRegistry = new Map<string, { ownerId: string }>();
        const customPolicies: AccessPolicy[] = accessSnap.docs.map((d) => {
          const data = d.data();
          nextAccessRegistry.set(d.id, { ownerId: String(data.ownerId || userUid) });
          const rawLabos = Array.isArray(data.allowedLabos)
            ? (data.allowedLabos.filter((x): x is LaboCode =>
                ALL_LABO_CODES.includes(x as LaboCode)
              ) as LaboCode[])
            : ALL_LABO_CODES;
          const assignedCategories = sanitizeAssignedCategories(data.assignedCategories);
          const assignedAreaIds = sanitizeAssignedAreaIds(data.assignedAreaIds);
          return {
            id: d.id,
            email: String(data.email || ''),
            displayName: String(data.displayName || ''),
            personnelCode: String(data.personnelCode || ''),
            role: (data.role as AccessRole) || 'analyst',
            allowedLabos: rawLabos.length > 0 ? rawLabos : ALL_LABO_CODES,
            ...(assignedCategories.length > 0 ? { assignedCategories } : {}),
            ...(assignedAreaIds.length > 0 ? { assignedAreaIds } : {}),
            active: data.active !== false,
            notes: String(data.notes || ''),
            updatedAtIso: timestampToIso(data.updatedAt, new Date().toISOString()),
          };
        });
        const mergedPolicies = mergeById(
          filterOutDeletedDefaults(DEFAULT_ACCESS_POLICIES, loadedDeletedDefaults.accessPolicies),
          customPolicies
        );

        cloudRegistryRef.current.logs = nextLogRegistry;
        cloudRegistryRef.current.capas = nextCapaRegistry;
        cloudRegistryRef.current.catalog = nextCatalogRegistry;
        cloudRegistryRef.current.accessPolicies = nextAccessRegistry;
        cloudRegistryRef.current.reports = nextReportRegistry;

        // Strip any leftover sample/demo operational records synced from older builds
        const cleanedCloudSamples = stripSampleSeedData({
          logs: loadedLogs,
          capas: loadedCapas,
          reports: loadedReports,
          publishRecords: mergedPublishes,
        });
        const cleanLoadedLogs = cleanedCloudSamples.logs;
        const cleanLoadedCapas = cleanedCloudSamples.capas;
        const cleanLoadedReports = cleanedCloudSamples.reports;
        const cleanMergedPublishes = cleanedCloudSamples.publishRecords;
        if (cleanedCloudSamples.removedCount > 0) {
          setSyncNotice(
            `Đã tự động ẩn ${cleanedCloudSamples.removedCount} bản ghi dữ liệu mẫu còn sót trên Cloud Firestore. Vào Sao lưu & Xuất bản → Sao lưu & Ghi đè lên Google Cloud để xóa vĩnh viễn.`
          );
        }

        const isCloudEmpty =
          cleanLoadedLogs.length === 0 &&
          cleanLoadedCapas.length === 0 &&
          cleanLoadedReports.length === 0 &&
          customAreas.length === 0 &&
          customEquipment.length === 0 &&
          customPersonnel.length === 0 &&
          customStandards.length === 0 &&
          cleanMergedPublishes.length === 0 &&
          customPolicies.length === 0 &&
          !loadedSheetsConfig &&
          !loadedRoleMatrix &&
          !hasAnyDeletedDefaultIds(loadedDeletedDefaults);

        // Protect any locally adjusted data before hydrating Cloud collections
        const prevLocal = loadLocalStateWithMeta();
        let shouldAutoPushLocalToEmptyCloud = false;
        const nextCloudDataset: LocalStateSnapshot = {
          logs: cleanLoadedLogs,
          capas: cleanLoadedCapas,
          reports: cleanLoadedReports,
          areas: mergedAreas,
          equipment: mergedEquipment,
          personnel: mergedPersonnel,
          standards: mergedStandards,
          accessPolicies: mergedPolicies,
          rolePermissionsMatrix: loadedRoleMatrix ?? rolePermissionsMatrix,
          publishRecords: cleanMergedPublishes,
          sheetsConfig: loadedSheetsConfig ?? sheetsConfig,
          deletedDefaultIds: loadedDeletedDefaults,
        };

        if (prevLocal.hasStoredData) {
          const prevFp = computeDatasetFingerprint(prevLocal.data);
          const defaultFp = computeDatasetFingerprint(getDefaultLocalSnapshot());
          const nextCloudFp = computeDatasetFingerprint(nextCloudDataset);
          if (prevFp !== defaultFp && prevFp !== nextCloudFp) {
            recordLocalCheckpoint(
              prevLocal.data,
              'Bản lưu cục bộ trước khi đồng bộ Cloud',
              'local',
              new Date().toISOString(),
              prevFp
            );
            if (isCloudEmpty && cloudAutoBackupConfigRef.current.enabled) {
              shouldAutoPushLocalToEmptyCloud = true;
            } else {
              pendingLocalBackupRef.current = prevLocal.data;
              setPendingLocalSnapshotMeta({
                savedAtIso: prevLocal.meta?.savedAtIso || new Date().toISOString(),
                counts: computeDatasetCounts(prevLocal.data),
              });
            }
          }
        }

        const hydratedAtIso = new Date().toISOString();
        if (shouldAutoPushLocalToEmptyCloud) {
          // Keep user's local edits on screen and mark them pending so auto-backup pushes them to the empty Cloud workspace
          const localDataset = prevLocal.data;
          const localDeleted = sanitizeDeletedDefaultIds(localDataset.deletedDefaultIds);
          lastCloudSyncedFingerprintRef.current = '__empty_cloud__';
          lastSavedCountsRef.current = computeDatasetCounts(localDataset);
          setHasPendingCloudChanges(true);
          setCloudBackupStatus('scheduled');
          setLastSavedAtIso(hydratedAtIso);
          setLastSavedTarget('local');
          setLastChangeSummary('Đang chuẩn bị đẩy dữ liệu cục bộ lên Google Cloud...');
          setSaveStatus('saved');

          setLogs(localDataset.logs);
          setCapas(localDataset.capas);
          setReports(localDataset.reports);
          setAreas(normalizeAreas(localDataset.areas));
          setEquipment(localDataset.equipment);
          setPersonnel(localDataset.personnel);
          setStandards(localDataset.standards);
          setPublishRecords(localDataset.publishRecords);
          setAccessPolicies(localDataset.accessPolicies);
          setRolePermissionsMatrix(sanitizeRolePermissionsMatrix(localDataset.rolePermissionsMatrix));
          setSheetsConfig(localDataset.sheetsConfig);
          deletedDefaultIdsRef.current = localDeleted;
          setDeletedDefaultIds(localDeleted);
          setLoadingData(false);
          setCloudHydrated(true);
          return;
        }

        const hydratedFp = computeDatasetFingerprint(nextCloudDataset);
        lastCloudSyncedFingerprintRef.current = hydratedFp;
        lastSavedCountsRef.current = computeDatasetCounts(nextCloudDataset);
        setHasPendingCloudChanges(false);
        setCloudBackupStatus('synced');
        setLastSavedAtIso(hydratedAtIso);
        setLastSavedTarget('cloud');
        setLastChangeSummary('Đã đồng bộ từ Cloud Firestore');
        setSaveStatus('saved');

        setLogs(cleanLoadedLogs);
        setCapas(cleanLoadedCapas);
        setReports(cleanLoadedReports);
        setAreas(mergedAreas);
        setEquipment(mergedEquipment);
        setPersonnel(mergedPersonnel);
        setStandards(mergedStandards);
        setPublishRecords(cleanMergedPublishes);
        setAccessPolicies(mergedPolicies);
        deletedDefaultIdsRef.current = loadedDeletedDefaults;
        setDeletedDefaultIds(loadedDeletedDefaults);
        if (loadedRoleMatrix) {
          setRolePermissionsMatrix(loadedRoleMatrix);
        }
        if (loadedSheetsConfig) {
          setSheetsConfig(loadedSheetsConfig);
        }
        setLoadingData(false);
        setCloudHydrated(true);
      } catch (error) {
        if (cancelled) return;
        if (isFirestoreQuotaError(error)) {
          const local = loadLocalState();
          const localDeleted = sanitizeDeletedDefaultIds(local.deletedDefaultIds);
          setLogs(local.logs);
          setCapas(local.capas);
          setReports(local.reports);
          setAreas(local.areas);
          setEquipment(local.equipment);
          setPersonnel(local.personnel);
          setStandards(local.standards);
          setAccessPolicies(local.accessPolicies);
          setRolePermissionsMatrix(sanitizeRolePermissionsMatrix(local.rolePermissionsMatrix));
          setPublishRecords(local.publishRecords);
          setSheetsConfig(local.sheetsConfig);
          deletedDefaultIdsRef.current = localDeleted;
          setDeletedDefaultIds(localDeleted);
          activateQuotaFallback(
            'Hạn mức đọc miễn phí hàng ngày của Firestore đã đạt giới hạn. Ứng dụng đã chuyển sang dữ liệu cục bộ để bạn tiếp tục làm việc bình thường.'
          );
          return;
        }
        setLoadingData(false);
        handleFirestoreError(error, OperationType.LIST, 'firestore_collections');
      }
    };

    void loadCloudCollections();

    return () => {
      cancelled = true;
    };
  }, [authReady, userUid, userEmailLower, userVerified, quotaExceeded, cloudRefreshTick]);

  // Automatic change-detected persistence to localStorage (+ auto checkpoint on real edits)
  useEffect(() => {
    if (loadingData || (user && user.emailVerified && !cloudHydrated && !quotaExceeded)) {
      return;
    }

    const currentDataset: LocalStateSnapshot = {
      logs,
      capas,
      reports,
      areas,
      equipment,
      personnel,
      standards,
      accessPolicies,
      rolePermissionsMatrix,
      publishRecords,
      sheetsConfig,
      deletedDefaultIds,
    };
    const currentFp = computeDatasetFingerprint(currentDataset);
    const target: SaveStorageTarget = isCloudMode ? 'cloud' : 'local';

    if (currentFp === lastPersistedFingerprintRef.current) {
      return;
    }

    const isFirstWrite = lastPersistedFingerprintRef.current === '';
    const nextCounts = computeDatasetCounts(currentDataset);
    const changeLabel = isFirstWrite
      ? 'Lưu tự động dữ liệu khởi tạo'
      : describeDatasetChange(lastSavedCountsRef.current, nextCounts);
    const savedAtIso = new Date().toISOString();

    const result = saveLocalStateSafe(currentDataset, {
      savedAtIso,
      fingerprint: currentFp,
      target,
      label: changeLabel,
    });

    if (result.ok) {
      lastPersistedFingerprintRef.current = currentFp;
      lastSavedCountsRef.current = nextCounts;
      if (isCloudMode && lastCloudSyncedFingerprintRef.current !== currentFp) {
        setHasPendingCloudChanges(true);
      } else if (user && quotaExceeded) {
        setHasPendingCloudChanges(true);
      }
      setLastSavedAtIso(savedAtIso);
      setLastSavedTarget(target);
      setLastChangeSummary(changeLabel);
      setSaveStatus('saved');
      setSaveError(null);

      // Capture automatic restore point on every real adjustment (or initial seed if empty)
      if (!isFirstWrite || checkpointsRef.current.length === 0) {
        recordLocalCheckpoint(
          currentDataset,
          isFirstWrite ? 'Bản lưu ban đầu' : `Tự động lưu · ${changeLabel}`,
          target,
          savedAtIso,
          currentFp
        );
      }
    } else {
      setSaveStatus('error');
      setSaveError(
        result.error || 'Không thể lưu dữ liệu vào bộ nhớ trình duyệt. Hãy xuất bản sao lưu JSON.'
      );
      setSyncNotice(
        'Cảnh báo lưu trữ: Bộ nhớ trình duyệt đã đầy — vui lòng tải bản sao lưu JSON hoặc đăng nhập Google Cloud.'
      );
    }
  }, [
    loadingData,
    user,
    isCloudMode,
    cloudHydrated,
    quotaExceeded,
    logs,
    capas,
    reports,
    areas,
    equipment,
    personnel,
    standards,
    accessPolicies,
    rolePermissionsMatrix,
    publishRecords,
    sheetsConfig,
    deletedDefaultIds,
  ]);

  // Warn only if a save is actively in flight or failed to persist
  useEffect(() => {
    if (saveStatus !== 'saving' && saveStatus !== 'unsaved' && saveStatus !== 'error') {
      return;
    }
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [saveStatus]);

  const signInWithGoogle = async (): Promise<{ user: User; accessToken: string | null } | null> => {
    try {
      setQuotaExceeded(false);
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken || null;
      setSheetsAccessToken(token);
      setSheetsTokenState(token);
      setSyncNotice(
        token
          ? 'Đã kết nối tài khoản Google, bật đồng bộ Firestore và sẵn sàng liên kết Google Sheets.'
          : 'Đã kết nối tài khoản Google và bật đồng bộ dữ liệu Firestore.'
      );
      return { user: result.user, accessToken: token };
    } catch (error) {
      const msg = mapFirebaseAuthErrorVi(error);
      setSyncNotice(`Đăng nhập chưa hoàn tất: ${msg}`);
      return null;
    }
  };

  const signInWithEmail = async (
    rawEmail: string,
    password: string
  ): Promise<{ ok: boolean; error?: string; needsVerification?: boolean }> => {
    try {
      setQuotaExceeded(false);
      const email = normalizeAuthEmail(rawEmail);
      const cred = await signInWithEmailAndPassword(auth, email, password);
      if (!cred.user.emailVerified) {
        setUser(cred.user);
        setSyncNotice(
          `Đã đăng nhập (${email}), nhưng email chưa được xác minh. Vui lòng kiểm tra hộp thư để mở khóa đồng bộ Cloud và phân quyền.`
        );
        return { ok: true, needsVerification: true };
      }
      setUser(cred.user);
      setSyncNotice(`Đã đăng nhập bằng ${email} và bật đồng bộ dữ liệu Firestore.`);
      return { ok: true, needsVerification: false };
    } catch (error) {
      const msg = mapFirebaseAuthErrorVi(error);
      return { ok: false, error: msg };
    }
  };

  const registerWithEmail = async (
    rawDisplayName: string,
    rawEmail: string,
    password: string
  ): Promise<{ ok: boolean; error?: string; needsVerification?: boolean }> => {
    try {
      setQuotaExceeded(false);
      const email = normalizeAuthEmail(rawEmail);
      const displayName = sanitizeDisplayName(rawDisplayName);
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (displayName) {
        try {
          await updateProfile(cred.user, { displayName });
        } catch {
          // Non-fatal if profile name update fails
        }
      }
      let verificationSent = false;
      let verificationErrMsg = '';
      try {
        await sendEmailVerification(cred.user);
        verificationSent = true;
      } catch (verifyErr) {
        verificationErrMsg = mapFirebaseAuthErrorVi(verifyErr);
      }
      setUser(auth.currentUser || cred.user);
      setSyncNotice(
        verificationSent
          ? `Đã tạo tài khoản ${email}. Chúng tôi đã gửi email xác minh — vui lòng mở hộp thư (kể cả Spam/Junk) để kích hoạt đồng bộ Cloud.`
          : `Đã tạo tài khoản ${email}, nhưng chưa gửi được email xác minh (${verificationErrMsg}). Vui lòng nhấn "Gửi lại email" ở thanh thông báo phía trên.`
      );
      return { ok: true, needsVerification: true };
    } catch (error) {
      const msg = mapFirebaseAuthErrorVi(error);
      return { ok: false, error: msg };
    }
  };

  const sendPasswordReset = async (
    rawEmail: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const email = normalizeAuthEmail(rawEmail);
      await sendPasswordResetEmail(auth, email);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mapFirebaseAuthErrorVi(error) };
    }
  };

  const resendVerificationEmail = async (): Promise<{ ok: boolean; error?: string }> => {
    const current = auth.currentUser;
    if (!current) {
      return { ok: false, error: 'Chưa có phiên đăng nhập để gửi lại email xác minh.' };
    }
    try {
      await sendEmailVerification(current);
      setSyncNotice(`Đã gửi lại email xác minh tới ${current.email || 'địa chỉ email của bạn'}.`);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mapFirebaseAuthErrorVi(error) };
    }
  };

  const refreshEmailVerification = async (): Promise<{
    ok: boolean;
    verified: boolean;
    error?: string;
  }> => {
    const current = auth.currentUser;
    if (!current) {
      return { ok: false, verified: false, error: 'Chưa có phiên đăng nhập hiện tại.' };
    }
    try {
      await reload(current);
      const refreshed = auth.currentUser || current;
      if (!refreshed.emailVerified) {
        return {
          ok: true,
          verified: false,
          error: 'Email vẫn chưa được xác minh. Hãy mở liên kết xác minh trong hộp thư rồi thử lại.',
        };
      }
      await refreshed.getIdToken(true);
      setUser(refreshed);
      try {
        window.localStorage.removeItem(`${USER_PROFILE_READY_PREFIX}${refreshed.uid}`);
      } catch {
        // Ignore storage errors
      }
      setCloudRefreshTick((t) => t + 1);
      setSyncNotice(
        `Email ${refreshed.email || ''} đã được xác minh! Hệ thống đang đồng bộ dữ liệu Cloud và quyền truy cập.`
      );
      return { ok: true, verified: true };
    } catch (error) {
      return { ok: false, verified: false, error: mapFirebaseAuthErrorVi(error) };
    }
  };

  const reauthorizeGoogleSheets = async (): Promise<{
    user: User;
    accessToken: string | null;
  } | null> => {
    try {
      const result = await signInWithPopup(auth, createSheetsReauthProvider());
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken || null;
      setSheetsAccessToken(token);
      setSheetsTokenState(token);
      setSyncNotice(
        token
          ? 'Đã cấp lại quyền truy cập Google Sheets thành công.'
          : 'Đăng nhập hoàn tất nhưng chưa nhận được mã truy cập Google Sheets. Hãy tích chọn cấp quyền Google Sheets trên màn hình xác nhận.'
      );
      return { user: result.user, accessToken: token };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Không thể cấp lại quyền Google Sheets.';
      setSyncNotice(`Cấp lại quyền chưa hoàn tất: ${msg}`);
      return null;
    }
  };

  const invalidateSheetsToken = () => {
    setSheetsAccessToken(null);
    setSheetsTokenState(null);
  };

  const signOutUser = async () => {
    await signOut(auth);
    setSheetsAccessToken(null);
    setSheetsTokenState(null);
    setSyncNotice('Đã đăng xuất. Ứng dụng chuyển về dữ liệu cục bộ.');
  };

  const recordMonitoringLog = async (
    draft: Omit<MonitoringLog, 'id' | 'ownerId' | 'capaId'>,
    evaluation: EvaluationResult
  ): Promise<{ log: MonitoringLog; capa: CapaTicket | null }> => {
    if (!effectivePermissions.canRecordLogs) {
      setSyncNotice('Vai trò hiện tại chỉ có quyền xem, không thể ghi nhận số liệu mới.');
      throw new Error('Vai trò hiện tại không có quyền ghi nhận số liệu mới.');
    }
    const targetArea = areas.find((a) => a.id === draft.areaId);
    if (!canEditAreaCategoryForPermissions(targetArea, draft.category, effectivePermissions)) {
      const msg = 'Khu vực hoặc hạng mục này không thuộc phạm vi được phân quyền (chế độ chỉ xem).';
      setSyncNotice(msg);
      throw new Error(msg);
    }
    const logId = makeDocId('LOG');
    const capaId = evaluation.status === 'fail' ? makeDocId('CAPA') : '';
    const ownerId = user?.uid || 'demo-local';

    const newLog: MonitoringLog = {
      id: logId,
      ownerId,
      labType: draft.labType,
      category: draft.category,
      formCode: nonEmptyString(
        draft.formCode,
        draft.labType === 'chem' ? 'BHHH 001/1' : 'BM-VS-001/0',
        40
      ),
      areaId: sanitizeString(draft.areaId, 64) || 'vs-testing-1',
      areaName: nonEmptyString(draft.areaName, 'Khu vực PTN', 120),
      recordedAt: nonEmptyString(
        draft.recordedAt,
        new Date().toISOString().slice(0, 16).replace('T', ' '),
        40
      ),
      recordedBy: nonEmptyString(draft.recordedBy, 'KTV. Phòng Thử nghiệm', 100),
      status: evaluation.status,
      summaryText: nonEmptyString(draft.summaryText, 'Ghi nhận điều kiện tiện nghi', 300),
      thresholdText: nonEmptyString(draft.thresholdText, 'Theo ISO/IEC 17025:2017', 200),
      violationDetails: validString(draft.violationDetails, 500),
      notes: validString(draft.notes, 500),
      metrics: sanitizeMetricsMap(draft.metrics),
      capaId,
    };

    const newCapa =
      evaluation.status === 'fail'
        ? buildCapaFromLog(newLog, evaluation, capaId, new Date())
        : null;

    if (isCloudMode && user) {
      try {
        const batch = writeBatch(db);
        const logRef = doc(db, 'monitoring_logs', logId);
        batch.set(logRef, {
          ...newLog,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (newCapa) {
          const capaRef = doc(db, 'capa_tickets', capaId);
          batch.set(capaRef, {
            id: newCapa.id,
            ownerId: newCapa.ownerId,
            logId: newCapa.logId,
            labType: newCapa.labType,
            category: newCapa.category,
            formCode: newCapa.formCode,
            areaName: newCapa.areaName,
            severity: newCapa.severity,
            status: newCapa.status,
            deviationSummary: newCapa.deviationSummary,
            recommendedAction: newCapa.recommendedAction,
            selectedAction: newCapa.selectedAction,
            rootCause: newCapa.rootCause,
            retestResult: newCapa.retestResult,
            assignee: newCapa.assignee,
            verifiedBy: newCapa.verifiedBy,
            dueDate: newCapa.dueDate,
            closedAt: newCapa.closedAt,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        await batch.commit();
        cloudRegistryRef.current.logs.set(logId, { ownerId: user.uid });
        if (newCapa) {
          cloudRegistryRef.current.capas.set(capaId, {
            ownerId: user.uid,
            logId,
            status: newCapa.status,
          });
        }
      } catch (error) {
        handleCloudMutationError(error, OperationType.WRITE, 'monitoring_logs');
      }
    }

    setLogs((prev) => [newLog, ...prev]);
    if (newCapa) {
      setCapas((prev) => [newCapa, ...prev]);
    }

    return { log: newLog, capa: newCapa };
  };

  const updateMonitoringLog = async (
    logId: string,
    patch: Partial<Pick<MonitoringLog, 'notes' | 'recordedBy' | 'recordedAt'>>
  ): Promise<void> => {
    const existingLog = logs.find((l) => l.id === logId);
    if (!existingLog) {
      throw new Error('Không tìm thấy bản ghi cần điều chỉnh.');
    }
    if (!canEditLogForPermissions(existingLog, areas, effectivePermissions)) {
      const msg = 'Bản ghi này thuộc hạng mục/khu vực chỉ xem, bạn không có quyền điều chỉnh.';
      setSyncNotice(msg);
      throw new Error(msg);
    }
    const sanitizedNotes =
      patch.notes !== undefined ? validString(patch.notes, 500) : existingLog.notes;
    const isFullAdminEdit = effectivePermissions.role === 'admin';
    const sanitizedRecordedBy =
      isFullAdminEdit && patch.recordedBy !== undefined
        ? nonEmptyString(patch.recordedBy, existingLog.recordedBy, 100)
        : existingLog.recordedBy;
    const sanitizedRecordedAt =
      isFullAdminEdit && patch.recordedAt !== undefined
        ? nonEmptyString(patch.recordedAt, existingLog.recordedAt, 40)
        : existingLog.recordedAt;

    if (isCloudMode && user) {
      const reg = cloudRegistryRef.current.logs.get(logId);
      const isCloudAdmin = userEmailLower === 'pingpongduongso14@gmail.com';
      if (reg && (reg.ownerId === user.uid || isCloudAdmin)) {
        try {
          await updateDoc(doc(db, 'monitoring_logs', logId), {
            notes: sanitizedNotes,
            ...(isCloudAdmin
              ? {
                  recordedBy: sanitizedRecordedBy,
                  recordedAt: sanitizedRecordedAt,
                }
              : {}),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleCloudMutationError(error, OperationType.UPDATE, `monitoring_logs/${logId}`);
        }
      }
    }

    setLogs((prev) =>
      prev.map((l) =>
        l.id === logId
          ? {
              ...l,
              notes: sanitizedNotes,
              recordedBy: sanitizedRecordedBy,
              recordedAt: sanitizedRecordedAt,
            }
          : l
      )
    );
    setSyncNotice(`Đã cập nhật điều chỉnh bản ghi ${logId}.`);
  };

  const updateCapaTicket = async (
    capaId: string,
    patch: Partial<
      Pick<
        CapaTicket,
        | 'status'
        | 'selectedAction'
        | 'rootCause'
        | 'retestResult'
        | 'assignee'
        | 'verifiedBy'
        | 'dueDate'
        | 'closedAt'
      >
    >
  ): Promise<void> => {
    const targetCapa = capas.find((c) => c.id === capaId);
    if (!effectivePermissions.canUpdateCapa) {
      const msg = 'Vai trò hiện tại không có quyền cập nhật phiếu CAPA.';
      setSyncNotice(msg);
      throw new Error(msg);
    }
    if (targetCapa && !canEditCapaForPermissions(targetCapa, areas, effectivePermissions)) {
      const msg =
        targetCapa.status === 'closed'
          ? 'Phiếu CAPA đã đóng và khóa theo quy định ISO 17025.'
          : 'Phiếu CAPA này thuộc hạng mục/khu vực chỉ xem, bạn không có quyền cập nhật.';
      setSyncNotice(msg);
      throw new Error(msg);
    }
    if (patch.status === 'closed' && !effectivePermissions.canCloseCapa) {
      const msg = 'Chỉ Quản trị, QA hoặc Trưởng phòng mới có quyền phê duyệt đóng CAPA.';
      setSyncNotice(msg);
      throw new Error(msg);
    }
    const sanitizedPatch: Record<string, string> = {};
    if (patch.status !== undefined) sanitizedPatch.status = patch.status;
    if (patch.selectedAction !== undefined)
      sanitizedPatch.selectedAction = sanitizeString(patch.selectedAction, 500);
    if (patch.rootCause !== undefined)
      sanitizedPatch.rootCause = sanitizeString(patch.rootCause, 500);
    if (patch.retestResult !== undefined)
      sanitizedPatch.retestResult = sanitizeString(patch.retestResult, 300);
    if (patch.assignee !== undefined)
      sanitizedPatch.assignee = sanitizeString(patch.assignee, 100);
    if (patch.verifiedBy !== undefined)
      sanitizedPatch.verifiedBy = sanitizeString(patch.verifiedBy, 100);
    if (patch.dueDate !== undefined)
      sanitizedPatch.dueDate = sanitizeString(patch.dueDate, 40);
    if (patch.closedAt !== undefined)
      sanitizedPatch.closedAt = sanitizeString(patch.closedAt, 40);

    if (isCloudMode && user) {
      try {
        await updateDoc(doc(db, 'capa_tickets', capaId), {
          ...sanitizedPatch,
          updatedAt: serverTimestamp(),
        });
        const existingCapa = cloudRegistryRef.current.capas.get(capaId);
        if (existingCapa && patch.status) {
          cloudRegistryRef.current.capas.set(capaId, { ...existingCapa, status: patch.status });
        }
      } catch (error) {
        handleCloudMutationError(error, OperationType.UPDATE, `capa_tickets/${capaId}`);
      }
    }

    setCapas((prev) =>
      prev.map((c) => (c.id === capaId ? { ...c, ...sanitizedPatch } : c))
    );
  };

  const saveComplianceReport = async (
    draft: Omit<SavedReport, 'id' | 'ownerId' | 'createdAtIso'>
  ): Promise<SavedReport> => {
    if (!effectivePermissions.canExportReports) {
      const msg = 'Vai trò hiện tại không có quyền lưu bản chụp báo cáo.';
      setSyncNotice(msg);
      throw new Error(msg);
    }
    const id = makeDocId('RPT');
    const ownerId = user?.uid || 'demo-local';
    const createdAtIso = new Date().toISOString();

    const report: SavedReport = {
      id,
      ownerId,
      title: sanitizeString(draft.title, 160),
      periodLabel: sanitizeString(draft.periodLabel, 80),
      labScope: draft.labScope,
      totalRecords: draft.totalRecords,
      passRecords: draft.passRecords,
      failRecords: draft.failRecords,
      openCapas: draft.openCapas,
      complianceRate: draft.complianceRate,
      preparedBy: sanitizeString(draft.preparedBy || 'Trưởng Labo', 100),
      createdAtIso,
    };

    if (isCloudMode && user) {
      try {
        await setDoc(doc(db, 'saved_reports', id), {
          id: report.id,
          ownerId: report.ownerId,
          title: report.title,
          periodLabel: report.periodLabel,
          labScope: report.labScope,
          totalRecords: report.totalRecords,
          passRecords: report.passRecords,
          failRecords: report.failRecords,
          openCapas: report.openCapas,
          complianceRate: report.complianceRate,
          preparedBy: report.preparedBy,
          createdAt: serverTimestamp(),
        });
        cloudRegistryRef.current.reports?.set(id, { ownerId: user.uid });
      } catch (error) {
        handleCloudMutationError(error, OperationType.CREATE, `saved_reports/${id}`);
      }
    }

    setReports((prev) => [report, ...prev]);
    return report;
  };

  const deleteLog = async (logId: string): Promise<void> => {
    if (!effectivePermissions.canDeleteLogs) {
      setSyncNotice('Vai trò hiện tại không có quyền xóa bản ghi quan trắc.');
      return;
    }
    const linkedCapas = capas.filter((c) => c.logId === logId);

    if (isCloudMode && user) {
      try {
        for (const linked of linkedCapas) {
          if (!cloudRegistryRef.current.capas.has(linked.id)) continue;
          try {
            await deleteDoc(doc(db, 'capa_tickets', linked.id));
            cloudRegistryRef.current.capas.delete(linked.id);
          } catch (capaErr) {
            if (isFirestoreCode(capaErr, 'not-found')) {
              cloudRegistryRef.current.capas.delete(linked.id);
            } else {
              throw capaErr;
            }
          }
        }
        if (cloudRegistryRef.current.logs.has(logId)) {
          try {
            await deleteDoc(doc(db, 'monitoring_logs', logId));
            cloudRegistryRef.current.logs.delete(logId);
          } catch (logErr) {
            if (isFirestoreCode(logErr, 'not-found')) {
              cloudRegistryRef.current.logs.delete(logId);
            } else {
              throw logErr;
            }
          }
        }
      } catch (error) {
        handleCloudMutationError(error, OperationType.DELETE, `monitoring_logs/${logId}`);
      }
    }
    setLogs((prev) => prev.filter((l) => l.id !== logId));
    if (linkedCapas.length > 0) {
      setCapas((prev) => prev.filter((c) => c.logId !== logId));
    }
  };

  const deleteLogsByCategory = async (
    category: MonitoringCategory
  ): Promise<{ deletedLogs: number; deletedCapas: number }> => {
    if (!effectivePermissions.canDeleteLogs) {
      setSyncNotice('Vai trò hiện tại không có quyền xóa hàng loạt bản ghi quan trắc.');
      return { deletedLogs: 0, deletedCapas: 0 };
    }

    const targetLogs = logs.filter((l) => l.category === category);
    const targetLogIds = new Set(targetLogs.map((l) => l.id));
    const targetCapas = capas.filter(
      (c) => c.category === category || targetLogIds.has(c.logId)
    );

    if (targetLogs.length === 0 && targetCapas.length === 0) {
      setSyncNotice(`Không có ghi nhận nào thuộc mục ${CATEGORY_LABELS[category]} để xóa.`);
      return { deletedLogs: 0, deletedCapas: 0 };
    }

    if (isCloudMode && user) {
      try {
        const cloudCapasToDelete = targetCapas.filter((c) =>
          cloudRegistryRef.current.capas.has(c.id)
        );
        const cloudLogsToDelete = targetLogs.filter((l) =>
          cloudRegistryRef.current.logs.has(l.id)
        );
        for (const capaChunk of chunkArray(cloudCapasToDelete, 40)) {
          const batch = writeBatch(db);
          capaChunk.forEach((c) => batch.delete(doc(db, 'capa_tickets', c.id)));
          await batch.commit();
          capaChunk.forEach((c) => cloudRegistryRef.current.capas.delete(c.id));
        }
        for (const logChunk of chunkArray(cloudLogsToDelete, 40)) {
          const batch = writeBatch(db);
          logChunk.forEach((l) => batch.delete(doc(db, 'monitoring_logs', l.id)));
          await batch.commit();
          logChunk.forEach((l) => cloudRegistryRef.current.logs.delete(l.id));
        }
      } catch (error) {
        handleCloudMutationError(error, OperationType.DELETE, `monitoring_logs/${category}`);
      }
    }

    setLogs((prev) => prev.filter((l) => l.category !== category));
    setCapas((prev) =>
      prev.filter((c) => c.category !== category && !targetLogIds.has(c.logId))
    );

    const capaText =
      targetCapas.length > 0 ? ` và ${targetCapas.length} phiếu CAPA liên quan` : '';
    setSyncNotice(
      `Đã xóa toàn bộ ${targetLogs.length} ghi nhận${capaText} thuộc mục ${CATEGORY_LABELS[category]}.`
    );
    return { deletedLogs: targetLogs.length, deletedCapas: targetCapas.length };
  };

  // One-time Cloud cleanup for existing chem_comfort records requested by user
  useEffect(() => {
    if (!isCloudMode || !user || !cloudHydrated || !effectivePermissions.canDeleteLogs) return;
    const markerKey = `${CLOUD_CHEM_COMFORT_CLEANUP_PREFIX}${user.uid}`;
    try {
      if (window.localStorage.getItem(markerKey)) return;
      window.localStorage.setItem(markerKey, 'done');
    } catch {
      return;
    }
    const hasChemComfort =
      logs.some((l) => l.category === 'chem_comfort') ||
      capas.some((c) => c.category === 'chem_comfort');
    if (hasChemComfort) {
      void deleteLogsByCategory('chem_comfort');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCloudMode, user, cloudHydrated, effectivePermissions.canDeleteLogs]);

  const isFirestoreCode = (err: unknown, code: string): boolean => {
    if (!err || typeof err !== 'object') return false;
    const errCode = (err as { code?: unknown }).code;
    if (errCode === code) return true;
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string') {
      if (code === 'permission-denied' && msg.includes('Missing or insufficient permissions')) {
        return true;
      }
      if (code === 'not-found' && msg.includes('No document to update')) {
        return true;
      }
    }
    return false;
  };

  const recordOpInCloudRegistry = (op: FirestoreSyncOp, uid: string) => {
    if (op.collection === 'catalog_items') {
      const existing = cloudRegistryRef.current.catalog.get(op.id);
      const itemType =
        (op.data.itemType as CatalogItemType | undefined) || existing?.itemType;
      if (itemType) {
        cloudRegistryRef.current.catalog.set(op.id, {
          ownerId: existing?.ownerId || uid,
          itemType,
        });
      }
    } else if (op.collection === 'monitoring_logs') {
      const existing = cloudRegistryRef.current.logs.get(op.id);
      cloudRegistryRef.current.logs.set(op.id, { ownerId: existing?.ownerId || uid });
    } else if (op.collection === 'capa_tickets') {
      const existing = cloudRegistryRef.current.capas.get(op.id);
      const logId = String(op.data.logId || existing?.logId || '');
      const status =
        (op.data.status as CapaTicket['status'] | undefined) || existing?.status || 'open';
      cloudRegistryRef.current.capas.set(op.id, {
        ownerId: existing?.ownerId || uid,
        logId,
        status,
      });
    } else if (op.collection === 'access_policies') {
      const existing = cloudRegistryRef.current.accessPolicies.get(op.id);
      cloudRegistryRef.current.accessPolicies.set(op.id, {
        ownerId: existing?.ownerId || uid,
      });
    } else if (op.collection === 'saved_reports') {
      const existing = cloudRegistryRef.current.reports?.get(op.id);
      cloudRegistryRef.current.reports?.set(op.id, {
        ownerId: existing?.ownerId || uid,
      });
    }
  };

  const removeDeleteOpFromCloudRegistry = (del: FirestoreDeleteOp) => {
    if (del.collection === 'capa_tickets') {
      cloudRegistryRef.current.capas.delete(del.id);
    } else if (del.collection === 'monitoring_logs') {
      cloudRegistryRef.current.logs.delete(del.id);
    } else if (del.collection === 'saved_reports') {
      cloudRegistryRef.current.reports?.delete(del.id);
    } else if (del.collection === 'catalog_items') {
      cloudRegistryRef.current.catalog.delete(del.id);
    } else if (del.collection === 'access_policies') {
      cloudRegistryRef.current.accessPolicies.delete(del.id);
    }
  };

  const commitFirestoreSyncPlan = async (
    plan: FirestoreSyncPlan,
    uid: string
  ): Promise<void> => {
    const buildCreateDocBody = (op: FirestoreSyncOp) =>
      op.omitUpdatedAt
        ? { ...op.data, createdAt: serverTimestamp() }
        : { ...op.data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() };

    const commitChunk = async (ops: FirestoreSyncOp[]) => {
      if (ops.length === 0) return;
      try {
        const batch = writeBatch(db);
        for (const op of ops) {
          const ref = doc(db, op.collection, op.id);
          if (op.mode === 'create') {
            batch.set(ref, buildCreateDocBody(op));
          } else {
            batch.update(ref, {
              ...op.data,
              updatedAt: serverTimestamp(),
            });
          }
        }
        await batch.commit();
        ops.forEach((op) => recordOpInCloudRegistry(op, uid));
      } catch (chunkErr) {
        // If a batch fails because one or more docs already existed in Firestore outside the local
        // snapshot cache (e.g. immutable createdAt on create, or stale delete on update), replay
        // this small chunk per-doc with create->update reconciliation before failing.
        if (
          !isFirestoreCode(chunkErr, 'permission-denied') &&
          !isFirestoreCode(chunkErr, 'not-found')
        ) {
          throw chunkErr;
        }
        for (const op of ops) {
          const ref = doc(db, op.collection, op.id);
          if (op.mode === 'create') {
            try {
              await setDoc(ref, buildCreateDocBody(op));
            } catch (createErr) {
              if (
                isFirestoreCode(createErr, 'permission-denied') &&
                op.fallbackUpdateData
              ) {
                await updateDoc(ref, {
                  ...op.fallbackUpdateData,
                  updatedAt: serverTimestamp(),
                });
              } else if (
                isFirestoreCode(createErr, 'permission-denied') &&
                op.collection === 'saved_reports'
              ) {
                // saved_reports is immutable (allow update: if false); if it already exists on Cloud, keep it
                recordOpInCloudRegistry(op, uid);
                continue;
              } else {
                throw createErr;
              }
            }
          } else {
            await updateDoc(ref, {
              ...op.data,
              updatedAt: serverTimestamp(),
            });
          }
          recordOpInCloudRegistry(op, uid);
        }
      }
    };

    const commitDeleteChunk = async (ops: FirestoreDeleteOp[]) => {
      if (ops.length === 0) return;
      try {
        const batch = writeBatch(db);
        for (const del of ops) {
          batch.delete(doc(db, del.collection, del.id));
        }
        await batch.commit();
        ops.forEach(removeDeleteOpFromCloudRegistry);
      } catch (delChunkErr) {
        if (
          !isFirestoreCode(delChunkErr, 'permission-denied') &&
          !isFirestoreCode(delChunkErr, 'not-found')
        ) {
          throw delChunkErr;
        }
        for (const del of ops) {
          try {
            await deleteDoc(doc(db, del.collection, del.id));
            removeDeleteOpFromCloudRegistry(del);
          } catch (singleErr) {
            if (isFirestoreCode(singleErr, 'not-found')) {
              removeDeleteOpFromCloudRegistry(del);
            } else {
              throw singleErr;
            }
          }
        }
      }
    };

    // Phase 1: Catalog, Monitoring Logs, Saved Reports, and Access Policies (chunks of 40)
    for (const chunk of chunkArray(plan.phase1Ops, 40)) {
      await commitChunk(chunk);
    }

    // Phase 2: CAPA Tickets AFTER Monitoring Logs exist in Firestore, in chunks of 5
    // so each batch performs <= 10 exists()/get() rule reads (well under Firestore's 20-read limit).
    for (const chunk of chunkArray(plan.phase2CapaOps, 5)) {
      await commitChunk(chunk);
    }

    // Phase 3: Overwrite cleanup — delete stale Cloud documents (capa_tickets ordered before monitoring_logs)
    for (const chunk of chunkArray(plan.deleteOps, 40)) {
      await commitDeleteChunk(chunk);
    }
  };

  // Sample data seeding has been permanently disabled to keep Cloud and shared deployments clean.
  const seedCloudDemoData = async (): Promise<void> => {
    setSyncNotice('Chế độ nạp dữ liệu mẫu đã bị tắt — chỉ lưu dữ liệu cấu hình và ghi nhận thực tế.');
  };

  const upsertCatalogDoc = async (
    id: string,
    itemType: CatalogItemType,
    code: string,
    label: string,
    payload: Record<string, unknown>
  ): Promise<void> => {
    if (!isCloudMode || !user) return;
    const ref = doc(db, 'catalog_items', id);
    const safeCode = nonEmptyString(code, id.toUpperCase(), 40);
    const safeLabel = nonEmptyString(label, safeCode, 120);
    const safePayload = sanitizeCatalogPayload(payload);
    const updateBody = {
      code: safeCode,
      label: safeLabel,
      payload: safePayload,
      updatedAt: serverTimestamp(),
    };
    const createBody = {
      id,
      ownerId: user.uid,
      itemType,
      code: safeCode,
      label: safeLabel,
      payload: safePayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      const knownExisting = cloudRegistryRef.current.catalog.has(id);
      if (knownExisting) {
        try {
          await updateDoc(ref, updateBody);
        } catch (err) {
          if (isFirestoreCode(err, 'not-found')) {
            await setDoc(ref, createBody);
          } else {
            throw err;
          }
        }
      } else {
        try {
          await setDoc(ref, createBody);
        } catch (err) {
          if (isFirestoreCode(err, 'permission-denied')) {
            await updateDoc(ref, updateBody);
          } else {
            throw err;
          }
        }
      }
      cloudRegistryRef.current.catalog.set(id, { ownerId: user.uid, itemType });
    } catch (error) {
      handleCloudMutationError(error, OperationType.WRITE, `catalog_items/${id}`);
    }
  };

  const deleteCatalogDoc = async (id: string): Promise<void> => {
    if (!isCloudMode || !user) return;
    if (!cloudRegistryRef.current.catalog.has(id)) return;
    try {
      await deleteDoc(doc(db, 'catalog_items', id));
      cloudRegistryRef.current.catalog.delete(id);
    } catch (error) {
      if (isFirestoreCode(error, 'not-found')) {
        cloudRegistryRef.current.catalog.delete(id);
        return;
      }
      handleCloudMutationError(error, OperationType.DELETE, `catalog_items/${id}`);
    }
  };

  const persistDeletedDefaultIdsToCloud = async (
    nextDeleted: DeletedDefaultIds
  ): Promise<void> => {
    if (!isCloudMode || !user) return;
    await upsertCatalogDoc(
      DELETED_DEFAULTS_DOC_ID,
      'role_matrix',
      'DELETED-DEFAULTS',
      'Danh sách mục mặc định đã xóa FEC',
      buildDeletedDefaultsCatalogPayload(nextDeleted)
    );
  };

  const markDefaultDeleted = async (
    bucket: DeletedDefaultBucket,
    id: string
  ): Promise<void> => {
    if (!DEFAULT_BUCKET_IDS[bucket].has(id)) return;
    const nextDeleted = addDeletedDefaultId(deletedDefaultIdsRef.current, bucket, id);
    if (nextDeleted === deletedDefaultIdsRef.current) return;
    deletedDefaultIdsRef.current = nextDeleted;
    setDeletedDefaultIds(nextDeleted);
    await persistDeletedDefaultIdsToCloud(nextDeleted);
  };

  const unmarkDefaultDeleted = async (
    bucket: DeletedDefaultBucket,
    id: string
  ): Promise<void> => {
    if (!deletedDefaultIdsRef.current[bucket].includes(id)) return;
    const nextDeleted = removeDeletedDefaultId(deletedDefaultIdsRef.current, bucket, id);
    deletedDefaultIdsRef.current = nextDeleted;
    setDeletedDefaultIds(nextDeleted);
    await persistDeletedDefaultIdsToCloud(nextDeleted);
  };

  const upsertArea = async (area: LabAreaConfig): Promise<void> => {
    if (!effectivePermissions.canManageCatalog) {
      setSyncNotice('Vai trò hiện tại không có quyền chỉnh sửa Danh mục khu vực.');
      throw new Error('Vai trò hiện tại không có quyền chỉnh sửa Danh mục khu vực.');
    }
    const conflict = findAreaCodeConflict(area.code, areas, area.id);
    if (conflict) {
      const msg = `Mã Khu vực/Thiết bị "${area.code.trim()}" đã bị trùng lắp với "${conflict.name}". Vui lòng chọn mã khác.`;
      setSyncNotice(msg);
      throw new Error(msg);
    }
    const payload: Record<string, unknown> = {
      labType: area.labType,
      categories: area.categories,
    };
    if (area.laboCode) payload.laboCode = area.laboCode;
    if (area.monitorTemperature !== undefined) payload.monitorTemperature = area.monitorTemperature;
    if (area.monitorHumidity !== undefined) payload.monitorHumidity = area.monitorHumidity;
    if (area.monitorMass !== undefined) payload.monitorMass = area.monitorMass;
    if (area.monitorOvenTemp !== undefined) payload.monitorOvenTemp = area.monitorOvenTemp;
    if (area.tempRhZone) payload.tempRhZone = area.tempRhZone;
    if (area.surfaceZone) payload.surfaceZone = area.surfaceZone;
    if (area.airZone) payload.airZone = area.airZone;
    if (area.uvZone) payload.uvZone = area.uvZone;
    if (area.massZone) payload.massZone = area.massZone;
    if (area.ovenTempZone) payload.ovenTempZone = area.ovenTempZone;
    if (area.chemPressureZone) payload.chemPressureZone = area.chemPressureZone;
    if (area.customTempRh) payload.customTempRh = area.customTempRh;
    if (area.customSurface) payload.customSurface = area.customSurface;
    if (area.customAir) payload.customAir = area.customAir;
    if (area.customUv) payload.customUv = area.customUv;
    if (area.assignments) payload.assignments = area.assignments;
    if (area.customMass) payload.customMass = area.customMass;
    if (area.customOvenTemp) payload.customOvenTemp = area.customOvenTemp;

    if (isCloudMode && user) {
      await upsertCatalogDoc(area.id, 'area', area.code, area.name, payload);
    }
    await unmarkDefaultDeleted('areas', area.id);
    setAreas((prev) => {
      const exists = prev.some((a) => a.id === area.id);
      const next = exists ? prev.map((a) => (a.id === area.id ? area : a)) : [area, ...prev];
      return sortAreasByCodeAsc(next);
    });
  };

  const deleteArea = async (areaId: string): Promise<void> => {
    if (!effectivePermissions.canManageCatalog) {
      setSyncNotice('Vai trò hiện tại không có quyền xóa khu vực khỏi danh mục.');
      return;
    }
    if (isCloudMode && user) {
      await deleteCatalogDoc(areaId);
    }
    await markDefaultDeleted('areas', areaId);
    setAreas((prev) => prev.filter((a) => a.id !== areaId));
  };

  const upsertEquipment = async (item: LabEquipmentItem): Promise<void> => {
    if (!effectivePermissions.canManageCatalog) {
      setSyncNotice('Vai trò hiện tại không có quyền chỉnh sửa Danh mục thiết bị.');
      throw new Error('Vai trò hiện tại không có quyền chỉnh sửa Danh mục thiết bị.');
    }
    const conflict = findEquipmentCodeConflict(item.code, equipment, item.id);
    if (conflict) {
      const msg = `Mã thiết bị "${item.code.trim().toUpperCase()}" đã bị trùng lắp với "${conflict.name}". Vui lòng chọn mã khác.`;
      setSyncNotice(msg);
      throw new Error(msg);
    }
    const payload: Record<string, unknown> = {
      labType: item.labType,
      equipmentKind: item.equipmentKind,
      areaId: item.areaId,
      areaName: item.areaName,
      calibrationCert: item.calibrationCert,
      calibrationDueDate: item.calibrationDueDate,
      notes: item.notes,
    };

    if (isCloudMode && user) {
      await upsertCatalogDoc(item.id, 'equipment', item.code, item.name, payload);
    }
    await unmarkDefaultDeleted('equipment', item.id);
    setEquipment((prev) => {
      const exists = prev.some((e) => e.id === item.id);
      return exists ? prev.map((e) => (e.id === item.id ? item : e)) : [item, ...prev];
    });
  };

  const deleteEquipment = async (itemId: string): Promise<void> => {
    if (!effectivePermissions.canManageCatalog) {
      setSyncNotice('Vai trò hiện tại không có quyền xóa thiết bị khỏi danh mục.');
      return;
    }
    if (isCloudMode && user) {
      await deleteCatalogDoc(itemId);
    }
    await markDefaultDeleted('equipment', itemId);
    setEquipment((prev) => prev.filter((e) => e.id !== itemId));
  };

  const upsertPersonnel = async (person: LabPersonnelItem): Promise<void> => {
    if (!effectivePermissions.canManageCatalog) {
      setSyncNotice('Vai trò hiện tại không có quyền chỉnh sửa Danh mục nhân sự.');
      throw new Error('Vai trò hiện tại không có quyền chỉnh sửa Danh mục nhân sự.');
    }
    const conflict = findPersonnelCodeConflict(person.code, personnel, person.id);
    if (conflict) {
      const msg = `Mã nhân sự "${person.code.trim().toUpperCase()}" đã bị trùng lắp với cán bộ "${conflict.fullName}". Vui lòng chọn mã khác.`;
      setSyncNotice(msg);
      throw new Error(msg);
    }
    const payload: Record<string, unknown> = {
      role: person.role,
      labScope: person.labScope,
      ...(Array.isArray(person.labScopes) && person.labScopes.length > 0
        ? { labScopes: person.labScopes }
        : {}),
      qualification: person.qualification,
      active: person.active,
    };

    if (isCloudMode && user) {
      await upsertCatalogDoc(person.id, 'personnel', person.code, person.fullName, payload);
    }
    await unmarkDefaultDeleted('personnel', person.id);
    setPersonnel((prev) => {
      const exists = prev.some((p) => p.id === person.id);
      return exists ? prev.map((p) => (p.id === person.id ? person : p)) : [person, ...prev];
    });
  };

  const deletePersonnel = async (personId: string): Promise<void> => {
    if (!effectivePermissions.canManageCatalog) {
      setSyncNotice('Vai trò hiện tại không có quyền xóa nhân sự khỏi danh mục.');
      return;
    }
    if (isCloudMode && user) {
      await deleteCatalogDoc(personId);
    }
    await markDefaultDeleted('personnel', personId);
    setPersonnel((prev) => prev.filter((p) => p.id !== personId));
  };

  const upsertStandard = async (standard: CatalogStandardItem): Promise<void> => {
    if (!effectivePermissions.canManageCatalog) {
      setSyncNotice('Vai trò hiện tại không có quyền điều chỉnh Ngưỡng chuẩn & Biểu mẫu.');
      throw new Error('Vai trò hiện tại không có quyền điều chỉnh Ngưỡng chuẩn & Biểu mẫu.');
    }
    const payload: Record<string, unknown> = {
      labType: standard.labType,
      ...(standard.laboCode ? { laboCode: standard.laboCode } : {}),
      category: standard.category,
      ...(standard.categories && standard.categories.length > 0
        ? { categories: standard.categories }
        : {}),
      formCode: standard.formCode,
      sopRef: standard.sopRef,
      parameterName: standard.parameterName,
      ...(standard.parameters && standard.parameters.length > 0
        ? { parameters: standard.parameters }
        : {}),
      zoneScope: standard.zoneScope,
      ...(standard.areaIds && standard.areaIds.length > 0
        ? { areaIds: standard.areaIds }
        : {}),
      acceptanceCriteria: standard.acceptanceCriteria,
      frequency: standard.frequency,
      exceedanceAction: standard.exceedanceAction,
    };

    if (isCloudMode && user) {
      await upsertCatalogDoc(
        standard.id,
        'standard',
        standard.formCode,
        standard.parameterName,
        payload
      );
    }
    await unmarkDefaultDeleted('standards', standard.id);
    setStandards((prev) => {
      const exists = prev.some((s) => s.id === standard.id);
      return exists ? prev.map((s) => (s.id === standard.id ? standard : s)) : [standard, ...prev];
    });
  };

  const deleteStandard = async (standardId: string): Promise<void> => {
    if (!effectivePermissions.canManageCatalog) {
      setSyncNotice('Vai trò hiện tại không có quyền xóa ngưỡng chuẩn khỏi danh mục.');
      return;
    }
    if (isCloudMode && user) {
      await deleteCatalogDoc(standardId);
    }
    await markDefaultDeleted('standards', standardId);
    setStandards((prev) => prev.filter((s) => s.id !== standardId));
  };

  const resetStandardsToDefault = async (): Promise<void> => {
    if (!effectivePermissions.canManageCatalog) {
      setSyncNotice('Vai trò hiện tại không có quyền khôi phục Ngưỡng chuẩn mặc định.');
      return;
    }
    if (isCloudMode && user) {
      const standardDocIds = Array.from(cloudRegistryRef.current.catalog.entries())
        .filter(([, meta]) => meta.itemType === 'standard')
        .map(([docId]) => docId);
      for (const docId of standardDocIds) {
        await deleteCatalogDoc(docId);
      }
    }
    if (deletedDefaultIdsRef.current.standards.length > 0) {
      const nextDeleted: DeletedDefaultIds = {
        ...deletedDefaultIdsRef.current,
        standards: [],
      };
      deletedDefaultIdsRef.current = nextDeleted;
      setDeletedDefaultIds(nextDeleted);
      await persistDeletedDefaultIdsToCloud(nextDeleted);
    }
    setStandards(ISO_STANDARDS_CATALOG);
  };

  const syncSharedMemberDoc = async (
    policy: AccessPolicy,
    mode: 'upsert' | 'delete'
  ): Promise<void> => {
    if (!isCloudMode || !user) return;
    if ((user.email || '').trim().toLowerCase() !== 'pingpongduongso14@gmail.com') return;
    const memberKey = emailToMemberKey(policy.email);
    if (!memberKey) return;
    try {
      const memberRef = doc(db, 'shared_members', memberKey);
      if (mode === 'delete') {
        if (policy.email.trim().toLowerCase() === 'pingpongduongso14@gmail.com') return;
        await deleteDoc(memberRef);
        return;
      }
      const safeLabos = policy.allowedLabos
        .filter((x): x is LaboCode => ALL_LABO_CODES.includes(x))
        .slice(0, 4);
      await setDoc(memberRef, {
        memberKey,
        workspaceOwnerId: user.uid,
        role: policy.role,
        allowedLabos: safeLabos.length > 0 ? safeLabos : [...ALL_LABO_CODES],
        active: Boolean(policy.active),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (isFirestoreQuotaError(error)) {
        activateQuotaFallback(
          'Hạn mức ghi miễn phí hàng ngày của Firestore đã đạt giới hạn. Thay đổi phân quyền đã lưu cục bộ.'
        );
      } else {
        console.warn('Shared member directory sync skipped:', error);
      }
    }
  };

  const upsertAccessPolicy = async (policy: AccessPolicy): Promise<void> => {
    if (!effectivePermissions.canManageAccess) {
      const msg = 'Chỉ Quản trị hệ thống mới có quyền chỉnh sửa phân quyền đăng nhập.';
      setSyncNotice(msg);
      throw new Error(msg);
    }
    if (isCloudMode && user) {
      const ref = doc(db, 'access_policies', policy.id);
      const safeEmail = nonEmptyString(policy.email.toLowerCase(), '', 120);
      const safeLabos = policy.allowedLabos
        .filter((x): x is LaboCode => ALL_LABO_CODES.includes(x))
        .slice(0, 4);
      const safeCategories = sanitizeAssignedCategories(policy.assignedCategories);
      const safeAreaIds = sanitizeAssignedAreaIds(policy.assignedAreaIds);
      const body = {
        email: safeEmail,
        displayName: nonEmptyString(policy.displayName, safeEmail.split('@')[0] || 'Cán bộ PTN', 120),
        personnelCode: validString(policy.personnelCode, 32),
        role: policy.role,
        allowedLabos: safeLabos.length > 0 ? safeLabos : [...ALL_LABO_CODES],
        assignedCategories: safeCategories,
        assignedAreaIds: safeAreaIds,
        active: Boolean(policy.active),
        notes: validString(policy.notes, 300),
        updatedAt: serverTimestamp(),
      };
      const createBody = {
        id: policy.id,
        ownerId: user.uid,
        ...body,
        createdAt: serverTimestamp(),
      };
      try {
        const knownExisting = cloudRegistryRef.current.accessPolicies.has(policy.id);
        if (knownExisting) {
          try {
            await updateDoc(ref, body);
          } catch (err) {
            if (isFirestoreCode(err, 'not-found')) {
              await setDoc(ref, createBody);
            } else {
              throw err;
            }
          }
        } else {
          try {
            await setDoc(ref, createBody);
          } catch (err) {
            if (isFirestoreCode(err, 'permission-denied')) {
              await updateDoc(ref, body);
            } else {
              throw err;
            }
          }
        }
        cloudRegistryRef.current.accessPolicies.set(policy.id, { ownerId: user.uid });
        await syncSharedMemberDoc(policy, 'upsert');
      } catch (error) {
        handleCloudMutationError(error, OperationType.WRITE, `access_policies/${policy.id}`);
      }
    }
    await unmarkDefaultDeleted('accessPolicies', policy.id);
    setAccessPolicies((prev) => {
      const exists = prev.some((p) => p.id === policy.id);
      return exists ? prev.map((p) => (p.id === policy.id ? policy : p)) : [policy, ...prev];
    });
  };

  const deleteAccessPolicy = async (policyId: string): Promise<void> => {
    if (!effectivePermissions.canManageAccess) {
      const msg = 'Chỉ Quản trị hệ thống mới có quyền xóa tài khoản phân quyền.';
      setSyncNotice(msg);
      throw new Error(msg);
    }
    const existingPolicy = accessPolicies.find((p) => p.id === policyId);
    if (isCloudMode && user && cloudRegistryRef.current.accessPolicies.has(policyId)) {
      try {
        await deleteDoc(doc(db, 'access_policies', policyId));
        cloudRegistryRef.current.accessPolicies.delete(policyId);
        if (existingPolicy) {
          await syncSharedMemberDoc(existingPolicy, 'delete');
        }
      } catch (error) {
        if (isFirestoreCode(error, 'not-found')) {
          cloudRegistryRef.current.accessPolicies.delete(policyId);
        } else {
          handleCloudMutationError(error, OperationType.DELETE, `access_policies/${policyId}`);
        }
      }
    }
    if (previewPolicyId === policyId) {
      setPreviewPolicyIdState(null);
    }
    await markDefaultDeleted('accessPolicies', policyId);
    setAccessPolicies((prev) => prev.filter((p) => p.id !== policyId));
  };

  const updateRolePermissionsMatrix = async (matrix: RolePermissionsMatrix): Promise<void> => {
    if (!effectivePermissions.canManageAccess) {
      const msg = 'Chỉ Quản trị hệ thống mới có quyền điều chỉnh ma trận phân quyền chức năng.';
      setSyncNotice(msg);
      throw new Error(msg);
    }
    const safeMatrix = sanitizeRolePermissionsMatrix(matrix);
    if (isCloudMode && user) {
      await upsertCatalogDoc(
        'role-matrix-primary',
        'role_matrix',
        'RBAC-MATRIX',
        'Ma trận phân quyền chức năng FEC',
        {
          admin: safeMatrix.admin,
          lab_manager: safeMatrix.lab_manager,
          qa_manager: safeMatrix.qa_manager,
          labo_head: safeMatrix.labo_head,
          analyst: safeMatrix.analyst,
          viewer: safeMatrix.viewer,
        }
      );
    }
    setRolePermissionsMatrix(safeMatrix);
  };

  const resetRolePermissionsMatrix = async (): Promise<void> => {
    await updateRolePermissionsMatrix(DEFAULT_ROLE_PERMISSIONS_MATRIX);
  };

  const addPublishRecord = async (
    draft: Omit<PublishRecord, 'id' | 'publishedAtIso'>
  ): Promise<PublishRecord> => {
    if (!effectivePermissions.canBackupPublish) {
      const msg = 'Vai trò hiện tại không có quyền tạo bản xuất bản mới.';
      setSyncNotice(msg);
      throw new Error(msg);
    }
    const id = makeDocId('PUB');
    const publishedAtIso = new Date().toISOString();
    const record: PublishRecord = {
      ...draft,
      id,
      version: sanitizeString(draft.version, 40),
      title: sanitizeString(draft.title, 120),
      publishedBy: sanitizeString(draft.publishedBy, 100),
      shareUrl: sanitizeString(draft.shareUrl, 240),
      notes: sanitizeString(draft.notes, 300),
      publishedAtIso,
    };

    if (isCloudMode && user) {
      await upsertCatalogDoc(id, 'publish_record', record.version, record.title, {
        targetChannel: record.targetChannel,
        scope: record.scope,
        publishedBy: record.publishedBy,
        publishedAtIso: record.publishedAtIso,
        shareUrl: record.shareUrl,
        notes: record.notes,
        logsCount: record.snapshotCounts.logs,
        capasCount: record.snapshotCounts.capas,
        areasCount: record.snapshotCounts.areas,
        equipmentCount: record.snapshotCounts.equipment,
        personnelCount: record.snapshotCounts.personnel,
      });
    }
    await unmarkDefaultDeleted('publishRecords', id);
    setPublishRecords((prev) => [record, ...prev]);
    return record;
  };

  const deletePublishRecord = async (recordId: string): Promise<void> => {
    if (!effectivePermissions.canBackupPublish) {
      const msg = 'Vai trò hiện tại không có quyền xóa bản xuất bản.';
      setSyncNotice(msg);
      throw new Error(msg);
    }
    if (isCloudMode && user) {
      await deleteCatalogDoc(recordId);
    }
    await markDefaultDeleted('publishRecords', recordId);
    setPublishRecords((prev) => prev.filter((r) => r.id !== recordId));
  };

  const updateSheetsConfig = async (config: SheetsLinkConfig | null): Promise<void> => {
    if (!effectivePermissions.canSyncSheets) {
      setSyncNotice('Vai trò hiện tại không có quyền cấu hình liên kết Google Sheets.');
      return;
    }
    setSheetsConfig(config);
    const docId = 'sheets-primary-link';
    if (isCloudMode && user) {
      if (!config) {
        await deleteCatalogDoc(docId);
      } else {
        await upsertCatalogDoc(
          docId,
          'sheets_link',
          'GSHEET-FEC',
          sanitizeString(config.spreadsheetTitle || 'FEC Google Sheets', 120),
          {
            spreadsheetId: sanitizeString(config.spreadsheetId, 128),
            spreadsheetUrl: sanitizeString(config.spreadsheetUrl, 260),
            selectedSheetName: sanitizeString(config.selectedSheetName, 80),
            availableSheets: config.availableSheets.slice(0, 12),
            lastSyncedAtIso: sanitizeString(config.lastSyncedAtIso, 40),
            lastSyncSummary: sanitizeString(config.lastSyncSummary, 200),
          }
        );
      }
    }
  };

  const restoreFromBackupBundle = async (bundle: FecBackupBundle): Promise<void> => {
    if (!effectivePermissions.canBackupPublish) {
      setSyncNotice('Vai trò hiện tại không có quyền khôi phục dữ liệu từ bản sao lưu.');
      return;
    }

    const cleanedRestore = stripSampleSeedData({
      logs: bundle.data.logs,
      capas: bundle.data.capas,
      reports: bundle.data.reports,
      publishRecords: bundle.data.publishRecords,
    });
    const normalizedAreas = normalizeAreas(bundle.data.areas);
    const restoredStandards = Array.isArray(bundle.data.standards)
      ? bundle.data.standards
      : standards;
    const restoredDeletedDefaults = computeDeletedDefaultIdsFromDataset(
      {
        areas: normalizedAreas,
        equipment: bundle.data.equipment,
        personnel: bundle.data.personnel,
        standards: restoredStandards,
        publishRecords: cleanedRestore.publishRecords,
        accessPolicies: bundle.data.accessPolicies,
      },
      getDefaultLocalSnapshot()
    );
    let syncedToCloud = false;
    let syncedLogsCount = cleanedRestore.logs.length;
    let syncedCapasCount = cleanedRestore.capas.length;

    if (isCloudMode && user) {
      const uid = user.uid;
      try {
        const plan = buildFirestoreSyncPlan({
          uid,
          userEmail: user.email,
          registry: cloudRegistryRef.current,
          areas: normalizedAreas,
          equipment: bundle.data.equipment,
          personnel: bundle.data.personnel,
          standards: restoredStandards,
          publishRecords: cleanedRestore.publishRecords,
          reports: cleanedRestore.reports,
          logs: cleanedRestore.logs,
          capas: cleanedRestore.capas,
          accessPolicies: effectivePermissions.canManageAccess
            ? bundle.data.accessPolicies
            : undefined,
          deletedDefaultIds: restoredDeletedDefaults,
          overwrite: true,
        });
        await commitFirestoreSyncPlan(plan, uid);
        syncedToCloud = true;
        syncedLogsCount = plan.phase1Ops.filter((o) => o.collection === 'monitoring_logs').length;
        syncedCapasCount = plan.phase2CapaOps.length;
      } catch (error) {
        handleCloudMutationError(error, OperationType.WRITE, 'backup_restore');
      }
    }

    setLogs(cleanedRestore.logs);
    setCapas(cleanedRestore.capas);
    setReports(cleanedRestore.reports);
    setAreas(normalizedAreas);
    setEquipment(bundle.data.equipment);
    setPersonnel(bundle.data.personnel);
    setStandards(restoredStandards);
    setAccessPolicies(bundle.data.accessPolicies);
    setPublishRecords(cleanedRestore.publishRecords);
    deletedDefaultIdsRef.current = restoredDeletedDefaults;
    setDeletedDefaultIds(restoredDeletedDefaults);

    const strippedNote =
      cleanedRestore.removedCount > 0
        ? ` (đã loại bỏ ${cleanedRestore.removedCount} bản ghi dữ liệu mẫu)`
        : '';
    if (syncedToCloud) {
      setSyncNotice(
        `Đã khôi phục và đồng bộ lên Cloud Firestore (${syncedLogsCount} quan trắc, ${syncedCapasCount} CAPA, ${normalizedAreas.length} khu vực)${strippedNote}.`
      );
    } else if (!isCloudMode) {
      setSyncNotice(
        `Đã khôi phục bản sao lưu FEC (${cleanedRestore.logs.length} quan trắc, ${cleanedRestore.capas.length} CAPA, ${bundle.counts.areas} khu vực, ${bundle.counts.accessPolicies} phân quyền)${strippedNote}.`
      );
    }
  };

  const applySheetsImport = async (
    parsed: SheetsImportParseResult,
    mode: SheetsSyncMergeMode
  ): Promise<void> => {
    if (!effectivePermissions.canSyncSheets) {
      setSyncNotice('Vai trò hiện tại không có quyền đồng bộ dữ liệu từ Google Sheets.');
      return;
    }

    const next = applySheetsImportToDataset(
      {
        ownerId: user?.uid || 'demo-local',
        areas,
        equipment,
        personnel,
        logs,
        capas,
        accessPolicies,
      },
      parsed,
      mode
    );
    const normalizedAreas = normalizeAreas(next.areas);
    const nextAccessPolicies =
      parsed.data.accessPolicies && effectivePermissions.canManageAccess
        ? next.accessPolicies
        : accessPolicies;
    const nextDeletedDefaults = computeDeletedDefaultIdsFromDataset(
      {
        areas: normalizedAreas,
        equipment: next.equipment,
        personnel: next.personnel,
        standards,
        publishRecords,
        accessPolicies: nextAccessPolicies,
      },
      getDefaultLocalSnapshot()
    );

    let skippedCapasMissingLog = 0;
    let fellBackToLocalDueToQuota = false;

    if (isCloudMode && user) {
      const uid = user.uid;
      try {
        // In cloud mode, only write modules that were actually parsed from the spreadsheet
        // (and within each module, write the parsed rows so untouched default seed records are not re-written unnecessarily).
        const plan = buildFirestoreSyncPlan({
          uid,
          userEmail: user.email,
          registry: cloudRegistryRef.current,
          areas: parsed.data.areas ? normalizeAreas(parsed.data.areas) : undefined,
          equipment: parsed.data.equipment,
          personnel: parsed.data.personnel,
          logs: parsed.data.logs,
          capas: parsed.data.capas,
          accessPolicies:
            parsed.data.accessPolicies && effectivePermissions.canManageAccess
              ? parsed.data.accessPolicies
              : undefined,
          deletedDefaultIds: nextDeletedDefaults,
        });
        skippedCapasMissingLog = plan.skippedCapasMissingLog;
        await commitFirestoreSyncPlan(plan, uid);
      } catch (error) {
        if (isFirestoreQuotaError(error)) {
          fellBackToLocalDueToQuota = true;
        }
        handleCloudMutationError(error, OperationType.WRITE, 'sheets_import_sync');
      }
    }

    setAreas(normalizedAreas);
    setEquipment(next.equipment);
    setPersonnel(next.personnel);
    setLogs(next.logs);
    setCapas(next.capas);
    if (parsed.data.accessPolicies && effectivePermissions.canManageAccess) {
      setAccessPolicies(next.accessPolicies);
    }
    deletedDefaultIdsRef.current = nextDeletedDefaults;
    setDeletedDefaultIds(nextDeletedDefaults);

    const summaryParts = parsed.matchedTabs.map(
      (t) => `${t.sheetName}: ${t.parsedCount} dòng`
    );
    const capaNote =
      skippedCapasMissingLog > 0
        ? ` (bỏ qua ${skippedCapasMissingLog} phiếu CAPA chưa có mã bản ghi quan trắc tương ứng trên Cloud)`
        : '';
    const storageNote = fellBackToLocalDueToQuota
      ? ' — đã lưu ở chế độ cục bộ do Firestore đạt hạn mức miễn phí trong ngày'
      : '';
    setSyncNotice(
      `Đã đồng bộ tất cả các trường từ "${parsed.spreadsheetTitle}" về FEC (${summaryParts.join(' · ')})${capaNote}${storageNote}.`
    );
  };

  const retryCloudSync = () => {
    if (!user) return;
    setQuotaExceeded(false);
    setCloudRefreshTick((prev) => prev + 1);
    setSyncNotice('Đang kết nối lại Cloud Firestore để tải dữ liệu mới nhất...');
  };

  const buildCurrentDatasetSnapshot = (): LocalStateSnapshot => ({
    logs,
    capas,
    reports,
    areas,
    equipment,
    personnel,
    standards,
    accessPolicies,
    rolePermissionsMatrix,
    publishRecords,
    sheetsConfig,
    deletedDefaultIds,
  });

  const buildFullCloudSyncPlan = (
    dataset: LocalStateSnapshot,
    overwrite: boolean
  ): FirestoreSyncPlan | null => {
    if (!user) return null;
    const normalizedAreas = normalizeAreas(dataset.areas);
    const effectiveDeletedDefaults = mergeDeletedDefaultIds(
      sanitizeDeletedDefaultIds(dataset.deletedDefaultIds),
      computeDeletedDefaultIdsFromDataset(
        {
          areas: normalizedAreas,
          equipment: dataset.equipment,
          personnel: dataset.personnel,
          standards: dataset.standards,
          publishRecords: dataset.publishRecords,
          accessPolicies: dataset.accessPolicies,
        },
        getDefaultLocalSnapshot()
      )
    );
    return buildFirestoreSyncPlan({
      uid: user.uid,
      userEmail: user.email,
      registry: cloudRegistryRef.current,
      areas: normalizedAreas,
      equipment: dataset.equipment,
      personnel: dataset.personnel,
      standards: dataset.standards,
      publishRecords: dataset.publishRecords,
      rolePermissionsMatrix: effectivePermissions.canManageAccess
        ? sanitizeRolePermissionsMatrix(dataset.rolePermissionsMatrix)
        : undefined,
      sheetsConfig: effectivePermissions.canSyncSheets ? dataset.sheetsConfig : undefined,
      reports: dataset.reports,
      logs: dataset.logs,
      capas: dataset.capas,
      accessPolicies: effectivePermissions.canManageAccess ? dataset.accessPolicies : undefined,
      deletedDefaultIds: effectiveDeletedDefaults,
      overwrite,
    });
  };

  const getCloudOverwritePreview = (options?: {
    overwrite?: boolean;
    usePreSignInLocal?: boolean;
  }): FirestoreSyncPlanSummary | null => {
    if (!isCloudMode || !user || !cloudHydrated) return null;
    const dataset =
      options?.usePreSignInLocal && pendingLocalBackupRef.current
        ? pendingLocalBackupRef.current
        : buildCurrentDatasetSnapshot();
    const overwrite = options?.overwrite ?? cloudAutoBackupConfig.overwriteOnSync;
    const plan = buildFullCloudSyncPlan(dataset, overwrite);
    return plan ? summarizeSyncPlan(plan) : null;
  };

  const executeCloudBackup = async (options: {
    dataset: LocalStateSnapshot;
    overwrite: boolean;
    trigger: CloudBackupTrigger;
    silent?: boolean;
    customLabel?: string;
    applyDatasetToState?: boolean;
  }): Promise<{ ok: boolean; summary: string; stats: FirestoreSyncPlanSummary }> => {
    const emptyStats: FirestoreSyncPlanSummary = {
      creates: 0,
      updates: 0,
      deletes: 0,
      totalOperations: 0,
    };

    if (!isCloudMode || !user) {
      const msg = quotaExceeded
        ? 'Firestore đang tạm ngưng do đạt hạn mức miễn phí trong ngày.'
        : 'Vui lòng đăng nhập tài khoản Google Cloud trước khi sao lưu lên Firestore.';
      setCloudBackupStatus(quotaExceeded ? 'error' : 'offline');
      setCloudBackupError(msg);
      if (!options.silent) setSyncNotice(msg);
      return { ok: false, summary: msg, stats: emptyStats };
    }

    if (cloudBackupInFlightRef.current) {
      const msg = 'Đang có tiến trình sao lưu Google Cloud khác chạy, vui lòng đợi giây lát.';
      return { ok: false, summary: msg, stats: emptyStats };
    }

    const plan = buildFullCloudSyncPlan(options.dataset, options.overwrite);
    if (!plan) {
      return { ok: false, summary: 'Không thể khởi tạo kế hoạch sao lưu Cloud.', stats: emptyStats };
    }

    const stats = summarizeSyncPlan(plan);
    const executedAtIso = new Date().toISOString();
    cloudBackupInFlightRef.current = true;
    setCloudBackupStatus('backing_up');
    setCloudBackupError(null);

    try {
      await commitFirestoreSyncPlan(plan, user.uid);
      const normalizedAreas = normalizeAreas(options.dataset.areas);
      const effectiveDeletedDefaults = mergeDeletedDefaultIds(
        sanitizeDeletedDefaultIds(options.dataset.deletedDefaultIds),
        computeDeletedDefaultIdsFromDataset(
          {
            areas: normalizedAreas,
            equipment: options.dataset.equipment,
            personnel: options.dataset.personnel,
            standards: options.dataset.standards,
            publishRecords: options.dataset.publishRecords,
            accessPolicies: options.dataset.accessPolicies,
          },
          getDefaultLocalSnapshot()
        )
      );
      const committedDataset: LocalStateSnapshot = {
        ...options.dataset,
        areas: normalizedAreas,
        deletedDefaultIds: effectiveDeletedDefaults,
      };
      const fp = computeDatasetFingerprint(committedDataset);
      lastCloudSyncedFingerprintRef.current = fp;
      setHasPendingCloudChanges(false);
      setLastCloudBackupAtIso(executedAtIso);
      setCloudBackupStatus('synced');
      setCloudBackupError(null);

      if (options.applyDatasetToState) {
        setLogs(committedDataset.logs);
        setCapas(committedDataset.capas);
        setReports(committedDataset.reports);
        setAreas(normalizedAreas);
        setEquipment(committedDataset.equipment);
        setPersonnel(committedDataset.personnel);
        setStandards(committedDataset.standards);
        setAccessPolicies(committedDataset.accessPolicies);
        setRolePermissionsMatrix(sanitizeRolePermissionsMatrix(committedDataset.rolePermissionsMatrix));
        setPublishRecords(committedDataset.publishRecords);
        setSheetsConfig(committedDataset.sheetsConfig);
        deletedDefaultIdsRef.current = effectiveDeletedDefaults;
        setDeletedDefaultIds(effectiveDeletedDefaults);
      }

      const modeLabel = options.overwrite ? 'Ghi đè Google Cloud' : 'Sao lưu gộp Google Cloud';
      const formattedTime = formatSavedTimeVi(executedAtIso, true);
      const delText = stats.deletes > 0 ? `, xóa ${stats.deletes} bản ghi thừa` : '';
      const summary = `${modeLabel} thành công lúc ${formattedTime} (+${stats.creates} mới, ${stats.updates} cập nhật${delText}).`;

      const label =
        options.customLabel?.trim() ||
        (options.trigger === 'auto'
          ? 'Tự động sao lưu Google Cloud'
          : options.trigger === 'signin_push'
            ? 'Đẩy dữ liệu cục bộ lên Google Cloud'
            : modeLabel);

      saveLocalStateSafe(committedDataset, {
        savedAtIso: executedAtIso,
        fingerprint: fp,
        target: 'cloud',
        label,
      });
      lastPersistedFingerprintRef.current = fp;
      lastSavedCountsRef.current = computeDatasetCounts(committedDataset);
      setLastSavedAtIso(executedAtIso);
      setLastSavedTarget('cloud');
      setLastChangeSummary(label);
      setSaveStatus('saved');

      appendCloudHistorySafe({
        id: makeDocId('CLD'),
        executedAtIso,
        trigger: options.trigger,
        mode: options.overwrite ? 'overwrite' : 'merge',
        status: 'success',
        creates: stats.creates,
        updates: stats.updates,
        deletes: stats.deletes,
        summary,
      });

      if (!options.silent) {
        setSyncNotice(summary);
      }
      return { ok: true, summary, stats };
    } catch (error) {
      const errMsg =
        error instanceof Error
          ? error.message
          : 'Không thể sao lưu dữ liệu lên Google Cloud Firestore.';
      setCloudBackupStatus('error');
      setCloudBackupError(errMsg);
      setHasPendingCloudChanges(true);
      appendCloudHistorySafe({
        id: makeDocId('CLD'),
        executedAtIso,
        trigger: options.trigger,
        mode: options.overwrite ? 'overwrite' : 'merge',
        status: 'error',
        creates: 0,
        updates: 0,
        deletes: 0,
        summary: `Sao lưu Cloud lỗi: ${errMsg.slice(0, 140)}`,
      });
      handleCloudMutationError(error, OperationType.WRITE, 'cloud_auto_backup');
      return { ok: false, summary: errMsg, stats: emptyStats };
    } finally {
      cloudBackupInFlightRef.current = false;
    }
  };

  const overwriteCloudNow = async (options?: {
    overwrite?: boolean;
    usePreSignInLocal?: boolean;
    customLabel?: string;
  }): Promise<{ ok: boolean; summary: string; stats: FirestoreSyncPlanSummary }> => {
    if (autoCloudTimerRef.current !== null) {
      window.clearTimeout(autoCloudTimerRef.current);
      autoCloudTimerRef.current = null;
    }
    const usePreSignIn = Boolean(options?.usePreSignInLocal && pendingLocalBackupRef.current);
    const targetDataset = usePreSignIn
      ? pendingLocalBackupRef.current!
      : buildCurrentDatasetSnapshot();
    const overwrite = options?.overwrite ?? true;
    const res = await executeCloudBackup({
      dataset: targetDataset,
      overwrite,
      trigger: usePreSignIn ? 'signin_push' : 'manual_overwrite',
      silent: false,
      customLabel: options?.customLabel,
      applyDatasetToState: usePreSignIn,
    });
    if (res.ok && usePreSignIn) {
      dismissPendingLocalSnapshot();
    }
    return res;
  };

  // Quota-safe debounced automatic Google Cloud backup whenever dataset fingerprint diverges from Cloud
  useEffect(() => {
    if (autoCloudTimerRef.current !== null) {
      window.clearTimeout(autoCloudTimerRef.current);
      autoCloudTimerRef.current = null;
    }

    if (!isCloudMode || !user || !cloudHydrated || loadingData || quotaExceeded) {
      if (!user) {
        setCloudBackupStatus('offline');
      }
      return;
    }

    const currentDataset = buildCurrentDatasetSnapshot();
    const currentFp = computeDatasetFingerprint(currentDataset);

    if (currentFp === lastCloudSyncedFingerprintRef.current) {
      if (cloudBackupStatus === 'scheduled') {
        setCloudBackupStatus('synced');
      }
      return;
    }

    if (!cloudAutoBackupConfig.enabled) {
      setCloudBackupStatus('idle');
      return;
    }

    const isEmptyCloudPush = lastCloudSyncedFingerprintRef.current === '__empty_cloud__';
    const delayMs = isEmptyCloudPush
      ? 1500
      : Math.max(5000, cloudAutoBackupConfig.debounceSeconds * 1000);

    setCloudBackupStatus('scheduled');
    autoCloudTimerRef.current = window.setTimeout(() => {
      autoCloudTimerRef.current = null;
      void executeCloudBackup({
        dataset: currentDataset,
        overwrite: cloudAutoBackupConfigRef.current.overwriteOnSync,
        trigger: isEmptyCloudPush ? 'signin_push' : 'auto',
        silent: !isEmptyCloudPush,
      });
    }, delayMs);

    return () => {
      if (autoCloudTimerRef.current !== null) {
        window.clearTimeout(autoCloudTimerRef.current);
        autoCloudTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isCloudMode,
    userUid,
    cloudHydrated,
    loadingData,
    quotaExceeded,
    cloudAutoBackupConfig.enabled,
    cloudAutoBackupConfig.overwriteOnSync,
    cloudAutoBackupConfig.debounceSeconds,
    logs,
    capas,
    reports,
    areas,
    equipment,
    personnel,
    standards,
    accessPolicies,
    rolePermissionsMatrix,
    publishRecords,
    sheetsConfig,
    deletedDefaultIds,
  ]);

  const saveAllChangesNow = async (
    customLabel?: string
  ): Promise<{
    ok: boolean;
    savedAtIso: string;
    target: SaveStorageTarget;
    summary: string;
  }> => {
    setSaveStatus('saving');
    setSaveError(null);

    const currentDataset: LocalStateSnapshot = buildCurrentDatasetSnapshot();
    const currentFp = computeDatasetFingerprint(currentDataset);
    const savedAtIso = new Date().toISOString();
    const label = customLabel?.trim() || 'Lưu thủ công toàn bộ dữ liệu';

    let finalTarget: SaveStorageTarget = isCloudMode && user ? 'cloud' : 'local';
    let cloudSyncedNow = false;

    if (isCloudMode && user) {
      const needsCloudCommit =
        hasPendingCloudChanges || lastCloudSyncedFingerprintRef.current !== currentFp;
      if (needsCloudCommit) {
        const cloudResult = await executeCloudBackup({
          dataset: currentDataset,
          overwrite: cloudAutoBackupConfig.overwriteOnSync,
          trigger: 'manual_overwrite',
          silent: true,
          customLabel: label,
        });
        if (cloudResult.ok) {
          cloudSyncedNow = true;
        } else {
          finalTarget = 'local';
        }
      } else {
        cloudSyncedNow = true;
      }
    }

    const localWrite = saveLocalStateSafe(currentDataset, {
      savedAtIso,
      fingerprint: currentFp,
      target: finalTarget,
      label,
    });

    if (!localWrite.ok) {
      setSaveStatus('error');
      setSaveError(
        localWrite.error || 'Không thể lưu dữ liệu vào bộ nhớ trình duyệt.'
      );
      const errSummary = 'Lưu dữ liệu thất bại do giới hạn bộ nhớ trình duyệt.';
      setSyncNotice(errSummary);
      return { ok: false, savedAtIso, target: finalTarget, summary: errSummary };
    }

    lastPersistedFingerprintRef.current = currentFp;
    lastSavedCountsRef.current = computeDatasetCounts(currentDataset);
    recordLocalCheckpoint(currentDataset, label, finalTarget, savedAtIso, currentFp);

    const formattedTime = formatSavedTimeVi(savedAtIso, true);
    const counts = computeDatasetCounts(currentDataset);
    const summary =
      finalTarget === 'cloud' && cloudSyncedNow
        ? `Đã lưu & đồng bộ lên Cloud Firestore lúc ${formattedTime} (${counts.logs} quan trắc, ${counts.areas} khu vực, ${counts.standards} ngưỡng chuẩn).`
        : `Đã lưu an toàn dữ liệu cục bộ lúc ${formattedTime} (${counts.logs} quan trắc, ${counts.areas} khu vực, ${counts.standards} ngưỡng chuẩn).`;

    setLastSavedAtIso(savedAtIso);
    setLastSavedTarget(finalTarget);
    setLastChangeSummary(label);
    setSaveStatus('saved');
    setSyncNotice(summary);

    return { ok: true, savedAtIso, target: finalTarget, summary };
  };

  const restoreFromCheckpoint = async (checkpointId: string): Promise<void> => {
    if (!effectivePermissions.canBackupPublish) {
      setSyncNotice('Vai trò hiện tại không có quyền khôi phục dữ liệu từ điểm lưu.');
      return;
    }
    const found = checkpointsRef.current.find((cp) => cp.id === checkpointId);
    if (!found) {
      setSyncNotice('Không tìm thấy điểm lưu cần khôi phục.');
      return;
    }

    setSaveStatus('saving');
    const normalizedAreas = normalizeAreas(found.data.areas);
    const restoredDeletedDefaults = mergeDeletedDefaultIds(
      sanitizeDeletedDefaultIds(found.data.deletedDefaultIds),
      computeDeletedDefaultIdsFromDataset(
        {
          areas: normalizedAreas,
          equipment: found.data.equipment,
          personnel: found.data.personnel,
          standards: found.data.standards,
          publishRecords: found.data.publishRecords,
          accessPolicies: found.data.accessPolicies,
        },
        getDefaultLocalSnapshot()
      )
    );
    const restoredDataset: LocalStateSnapshot = {
      ...found.data,
      areas: normalizedAreas,
      deletedDefaultIds: restoredDeletedDefaults,
    };

    let syncedCloud = false;
    if (isCloudMode && user) {
      try {
        const plan = buildFirestoreSyncPlan({
          uid: user.uid,
          userEmail: user.email,
          registry: cloudRegistryRef.current,
          areas: normalizedAreas,
          equipment: restoredDataset.equipment,
          personnel: restoredDataset.personnel,
          standards: restoredDataset.standards,
          publishRecords: restoredDataset.publishRecords,
          reports: restoredDataset.reports,
          logs: restoredDataset.logs,
          capas: restoredDataset.capas,
          accessPolicies: effectivePermissions.canManageAccess
            ? restoredDataset.accessPolicies
            : undefined,
          deletedDefaultIds: restoredDeletedDefaults,
          overwrite: true,
        });
        await commitFirestoreSyncPlan(plan, user.uid);
        syncedCloud = true;
      } catch (error) {
        setHasPendingCloudChanges(true);
        handleCloudMutationError(error, OperationType.WRITE, 'checkpoint_restore');
      }
    }

    const restoredFp = computeDatasetFingerprint(restoredDataset);
    const restoredAtIso = new Date().toISOString();
    saveLocalStateSafe(restoredDataset, {
      savedAtIso: restoredAtIso,
      fingerprint: restoredFp,
      target: syncedCloud ? 'cloud' : 'local',
      label: `Khôi phục điểm lưu (${formatSavedTimeVi(found.savedAtIso, true)})`,
    });
    lastPersistedFingerprintRef.current = restoredFp;
    if (syncedCloud) {
      lastCloudSyncedFingerprintRef.current = restoredFp;
      setHasPendingCloudChanges(false);
    }
    lastSavedCountsRef.current = computeDatasetCounts(restoredDataset);

    setLogs(restoredDataset.logs);
    setCapas(restoredDataset.capas);
    setReports(restoredDataset.reports);
    setAreas(normalizedAreas);
    setEquipment(restoredDataset.equipment);
    setPersonnel(restoredDataset.personnel);
    setStandards(restoredDataset.standards);
    setAccessPolicies(restoredDataset.accessPolicies);
    setRolePermissionsMatrix(sanitizeRolePermissionsMatrix(restoredDataset.rolePermissionsMatrix));
    setPublishRecords(restoredDataset.publishRecords);
    setSheetsConfig(restoredDataset.sheetsConfig);
    deletedDefaultIdsRef.current = restoredDeletedDefaults;
    setDeletedDefaultIds(restoredDeletedDefaults);
    setLastSavedAtIso(restoredAtIso);
    setLastSavedTarget(syncedCloud ? 'cloud' : 'local');
    setLastChangeSummary(`Khôi phục mốc ${formatSavedTimeVi(found.savedAtIso, true)}`);
    setSaveStatus('saved');
    setSyncNotice(
      syncedCloud
        ? `Đã khôi phục và đồng bộ lên Cloud từ điểm lưu "${found.label}" (${formatSavedTimeVi(found.savedAtIso, true)}).`
        : `Đã khôi phục dữ liệu từ điểm lưu "${found.label}" (${formatSavedTimeVi(found.savedAtIso, true)}).`
    );
  };

  const deleteCheckpoint = (checkpointId: string) => {
    const next = checkpointsRef.current.filter((cp) => cp.id !== checkpointId);
    checkpointsRef.current = next;
    persistLocalCheckpoints(next);
    setSaveCheckpoints(next.map(({ data: _data, ...meta }) => meta));
  };

  const resetLocalDemoData = () => {
    setLogs([]);
    setCapas([]);
    setReports([]);
    setAreas(LAB_AREAS);
    setEquipment(DEFAULT_EQUIPMENT_CATALOG);
    setPersonnel(DEFAULT_PERSONNEL_CATALOG);
    setStandards(ISO_STANDARDS_CATALOG);
    setAccessPolicies(DEFAULT_ACCESS_POLICIES);
    setRolePermissionsMatrix(DEFAULT_ROLE_PERMISSIONS_MATRIX);
    setPublishRecords([]);
    setSheetsConfig(null);
    deletedDefaultIdsRef.current = EMPTY_DELETED_DEFAULT_IDS;
    setDeletedDefaultIds(EMPTY_DELETED_DEFAULT_IDS);
    setActiveRoleOverrideState(null);
    setPreviewPolicyIdState(null);
    clearMonitoringPreferences();
    setSyncNotice('Đã xóa dữ liệu phát sinh và khôi phục danh mục cấu hình gốc ISO 17025/GLP.');
  };

  return (
    <LabStoreContext.Provider
      value={{
        user,
        authReady,
        isCloudMode,
        needsEmailVerification,
        quotaExceeded,
        loadingData,
        syncNotice,
        sheetsAccessToken,
        logs,
        capas,
        reports,
        areas,
        equipment,
        personnel,
        standards,
        accessPolicies,
        rolePermissionsMatrix,
        publishRecords,
        sheetsConfig,
        activeRoleOverride,
        previewPolicyId,
        previewPolicy,
        effectivePermissions,
        isAccountLocked,
        setActiveRoleOverride,
        setPreviewPolicyId,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        refreshEmailVerification,
        reauthorizeGoogleSheets,
        invalidateSheetsToken,
        signOutUser,
        recordMonitoringLog,
        updateMonitoringLog,
        updateCapaTicket,
        saveComplianceReport,
        deleteLog,
        deleteLogsByCategory,
        upsertArea,
        deleteArea,
        upsertEquipment,
        deleteEquipment,
        upsertPersonnel,
        deletePersonnel,
        upsertStandard,
        deleteStandard,
        resetStandardsToDefault,
        upsertAccessPolicy,
        deleteAccessPolicy,
        updateRolePermissionsMatrix,
        resetRolePermissionsMatrix,
        addPublishRecord,
        deletePublishRecord,
        updateSheetsConfig,
        applySheetsImport,
        restoreFromBackupBundle,
        seedCloudDemoData,
        retryCloudSync,
        resetLocalDemoData,
        clearSyncNotice: () => setSyncNotice(null),
        showNotice: (msg: string) => setSyncNotice(msg),
        saveStatus,
        lastSavedAtIso,
        lastSavedTarget,
        lastChangeSummary,
        saveError,
        hasPendingCloudChanges,
        saveCheckpoints,
        saveAllChangesNow,
        restoreFromCheckpoint,
        deleteCheckpoint,
        cloudAutoBackupConfig,
        updateCloudAutoBackupConfig,
        cloudBackupStatus,
        lastCloudBackupAtIso,
        cloudBackupError,
        cloudBackupHistory,
        pendingLocalSnapshotMeta,
        dismissPendingLocalSnapshot,
        getCloudOverwritePreview,
        overwriteCloudNow,
      }}
    >
      {children}
    </LabStoreContext.Provider>
  );
}

export function useLabStore(): LabStoreContextValue {
  const ctx = useContext(LabStoreContext);
  if (!ctx) {
    throw new Error('useLabStore must be used inside LabStoreProvider');
  }
  return ctx;
}
