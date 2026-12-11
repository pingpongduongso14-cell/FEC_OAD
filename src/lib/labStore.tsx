import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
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
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  buildCapaFromLog,
  LAB_AREAS,
  sanitizeString,
} from '../domain/isoRules';
import {
  DEFAULT_EQUIPMENT_CATALOG,
  DEFAULT_PERSONNEL_CATALOG,
} from '../domain/catalogData';
import {
  SEED_CAPA_TICKETS,
  SEED_MONITORING_LOGS,
  SEED_SAVED_REPORTS,
} from '../domain/seedData';
import {
  CapaTicket,
  EvaluationResult,
  LabAreaConfig,
  LabEquipmentItem,
  LabPersonnelItem,
  MonitoringLog,
  SavedReport,
} from '../domain/types';

const LOCAL_STORAGE_KEY = 'fec_iso17025_v2';
const LEGACY_STORAGE_KEY = 'labcomfort_iso17025_v1';

interface LocalStateSnapshot {
  logs: MonitoringLog[];
  capas: CapaTicket[];
  reports: SavedReport[];
  areas: LabAreaConfig[];
  equipment: LabEquipmentItem[];
  personnel: LabPersonnelItem[];
}

function normalizeAreas(rawAreas: LabAreaConfig[]): LabAreaConfig[] {
  const defaultById = new Map(LAB_AREAS.map((a) => [a.id, a]));
  return rawAreas.map((area) => {
    if (area.laboCode) return area;
    const fallback = defaultById.get(area.id);
    return {
      ...area,
      laboCode: fallback?.laboCode || (area.labType === 'micro' ? 'VSCĐ' : 'HCCĐ'),
    };
  });
}

function loadLocalState(): LocalStateSnapshot {
  try {
    const raw =
      window.localStorage.getItem(LOCAL_STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) {
      return {
        logs: SEED_MONITORING_LOGS,
        capas: SEED_CAPA_TICKETS,
        reports: SEED_SAVED_REPORTS,
        areas: LAB_AREAS,
        equipment: DEFAULT_EQUIPMENT_CATALOG,
        personnel: DEFAULT_PERSONNEL_CATALOG,
      };
    }
    const parsed = JSON.parse(raw) as Partial<LocalStateSnapshot>;
    return {
      logs: Array.isArray(parsed.logs) ? parsed.logs : SEED_MONITORING_LOGS,
      capas: Array.isArray(parsed.capas) ? parsed.capas : SEED_CAPA_TICKETS,
      reports: Array.isArray(parsed.reports) ? parsed.reports : SEED_SAVED_REPORTS,
      areas:
        Array.isArray(parsed.areas) && parsed.areas.length > 0
          ? normalizeAreas(parsed.areas)
          : LAB_AREAS,
      equipment:
        Array.isArray(parsed.equipment) && parsed.equipment.length > 0
          ? parsed.equipment
          : DEFAULT_EQUIPMENT_CATALOG,
      personnel:
        Array.isArray(parsed.personnel) && parsed.personnel.length > 0
          ? parsed.personnel
          : DEFAULT_PERSONNEL_CATALOG,
    };
  } catch {
    return {
      logs: SEED_MONITORING_LOGS,
      capas: SEED_CAPA_TICKETS,
      reports: SEED_SAVED_REPORTS,
      areas: LAB_AREAS,
      equipment: DEFAULT_EQUIPMENT_CATALOG,
      personnel: DEFAULT_PERSONNEL_CATALOG,
    };
  }
}

function saveLocalState(state: LocalStateSnapshot): void {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota failures in restricted preview frames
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
  loadingData: boolean;
  syncNotice: string | null;
  logs: MonitoringLog[];
  capas: CapaTicket[];
  reports: SavedReport[];
  areas: LabAreaConfig[];
  equipment: LabEquipmentItem[];
  personnel: LabPersonnelItem[];
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  recordMonitoringLog: (
    draft: Omit<MonitoringLog, 'id' | 'ownerId' | 'capaId'>,
    evaluation: EvaluationResult
  ) => Promise<{ log: MonitoringLog; capa: CapaTicket | null }>;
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
  upsertArea: (area: LabAreaConfig) => Promise<void>;
  deleteArea: (areaId: string) => Promise<void>;
  upsertEquipment: (item: LabEquipmentItem) => Promise<void>;
  deleteEquipment: (itemId: string) => Promise<void>;
  upsertPersonnel: (person: LabPersonnelItem) => Promise<void>;
  deletePersonnel: (personId: string) => Promise<void>;
  seedCloudDemoData: () => Promise<void>;
  resetLocalDemoData: () => void;
  clearSyncNotice: () => void;
}

const LabStoreContext = createContext<LabStoreContextValue | null>(null);

export function LabStoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const initialLocal = loadLocalState();
  const [logs, setLogs] = useState<MonitoringLog[]>(initialLocal.logs);
  const [capas, setCapas] = useState<CapaTicket[]>(initialLocal.capas);
  const [reports, setReports] = useState<SavedReport[]>(initialLocal.reports);
  const [areas, setAreas] = useState<LabAreaConfig[]>(initialLocal.areas);
  const [equipment, setEquipment] = useState<LabEquipmentItem[]>(initialLocal.equipment);
  const [personnel, setPersonnel] = useState<LabPersonnelItem[]>(initialLocal.personnel);

  const isCloudMode = Boolean(authReady && user);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        // Ensure private user profile exists without escalating role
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
        } catch (err) {
          // Non-fatal profile sync error (e.g., unverified email)
          console.error('User profile initialization skipped:', err);
        }
      } else {
        const local = loadLocalState();
        setLogs(local.logs);
        setCapas(local.capas);
        setReports(local.reports);
        setAreas(local.areas);
        setEquipment(local.equipment);
        setPersonnel(local.personnel);
      }
    });
    return unsub;
  }, []);

  // Attach bounded Firestore snapshots ONLY when authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;
    setLoadingData(true);

    const logsQuery = query(
      collection(db, 'monitoring_logs'),
      where('ownerId', '==', uid),
      limit(120)
    );
    const capasQuery = query(
      collection(db, 'capa_tickets'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const reportsQuery = query(
      collection(db, 'saved_reports'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const catalogQuery = query(
      collection(db, 'catalog_items'),
      where('ownerId', '==', uid),
      limit(120)
    );

    const unsubLogs = onSnapshot(
      logsQuery,
      (snap) => {
        const items: MonitoringLog[] = snap.docs
          .map((d): MonitoringLog => {
            const data = d.data();
            return {
              id: d.id,
              ownerId: String(data.ownerId || uid),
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
        setLogs(items);
        setLoadingData(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'monitoring_logs');
      }
    );

    const unsubCapas = onSnapshot(
      capasQuery,
      (snap) => {
        const items: CapaTicket[] = snap.docs
          .map((d): CapaTicket => {
            const data = d.data();
            return {
              id: d.id,
              ownerId: String(data.ownerId || uid),
              logId: String(data.logId || ''),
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
        setCapas(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'capa_tickets');
      }
    );

    const unsubReports = onSnapshot(
      reportsQuery,
      (snap) => {
        const items: SavedReport[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              ownerId: String(data.ownerId || uid),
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
        setReports(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'saved_reports');
      }
    );

    const unsubCatalog = onSnapshot(
      catalogQuery,
      (snap) => {
        const customAreas: LabAreaConfig[] = [];
        const customEquipment: LabEquipmentItem[] = [];
        const customPersonnel: LabPersonnelItem[] = [];

        snap.docs.forEach((d) => {
          const data = d.data();
          const payload = (data.payload || {}) as Record<string, unknown>;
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
              tempRhZone: payload.tempRhZone as LabAreaConfig['tempRhZone'],
              surfaceZone: payload.surfaceZone as LabAreaConfig['surfaceZone'],
              airZone: payload.airZone as LabAreaConfig['airZone'],
              chemPressureZone: payload.chemPressureZone as LabAreaConfig['chemPressureZone'],
            });
          } else if (data.itemType === 'equipment') {
            customEquipment.push({
              id: d.id,
              code: String(data.code || ''),
              name: String(data.label || ''),
              labType: payload.labType === 'chem' ? 'chem' : 'micro',
              equipmentKind: (payload.equipmentKind as LabEquipmentItem['equipmentKind']) || 'thermo_hygrometer',
              areaId: String(payload.areaId || ''),
              areaName: String(payload.areaName || ''),
              calibrationCert: String(payload.calibrationCert || ''),
              calibrationDueDate: String(payload.calibrationDueDate || ''),
              notes: String(payload.notes || ''),
            });
          } else if (data.itemType === 'personnel') {
            customPersonnel.push({
              id: d.id,
              code: String(data.code || ''),
              fullName: String(data.label || ''),
              role: (payload.role as LabPersonnelItem['role']) || 'analyst',
              labScope: (payload.labScope as LabPersonnelItem['labScope']) || 'all',
              qualification: String(payload.qualification || ''),
              active: payload.active !== false,
            });
          }
        });

        const mergeById = <T extends { id: string }>(defaults: T[], custom: T[]): T[] => {
          const map = new Map<string, T>();
          defaults.forEach((item) => map.set(item.id, item));
          custom.forEach((item) => map.set(item.id, item));
          return Array.from(map.values());
        };

        setAreas(mergeById(LAB_AREAS, customAreas));
        setEquipment(mergeById(DEFAULT_EQUIPMENT_CATALOG, customEquipment));
        setPersonnel(mergeById(DEFAULT_PERSONNEL_CATALOG, customPersonnel));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'catalog_items');
      }
    );

    return () => {
      unsubLogs();
      unsubCapas();
      unsubReports();
      unsubCatalog();
    };
  }, [authReady, user]);

  // Persist local demo state whenever unauthenticated data changes
  useEffect(() => {
    if (!isCloudMode) {
      saveLocalState({ logs, capas, reports, areas, equipment, personnel });
    }
  }, [isCloudMode, logs, capas, reports, areas, equipment, personnel]);

  const signInWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      setSyncNotice('Đã kết nối tài khoản Google và bật đồng bộ dữ liệu Firestore.');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Không thể đăng nhập Google.';
      setSyncNotice(`Đăng nhập chưa hoàn tất: ${msg}`);
    }
  };

  const signOutUser = async () => {
    await signOut(auth);
    setSyncNotice('Đã đăng xuất. Ứng dụng chuyển về dữ liệu cục bộ.');
  };

  const recordMonitoringLog = async (
    draft: Omit<MonitoringLog, 'id' | 'ownerId' | 'capaId'>,
    evaluation: EvaluationResult
  ): Promise<{ log: MonitoringLog; capa: CapaTicket | null }> => {
    const logId = makeDocId('LOG');
    const capaId = evaluation.status === 'fail' ? makeDocId('CAPA') : '';
    const ownerId = user?.uid || 'demo-local';

    const newLog: MonitoringLog = {
      id: logId,
      ownerId,
      labType: draft.labType,
      category: draft.category,
      formCode: sanitizeString(draft.formCode, 40),
      areaId: sanitizeString(draft.areaId, 64),
      areaName: sanitizeString(draft.areaName, 120),
      recordedAt: sanitizeString(draft.recordedAt, 40),
      recordedBy: sanitizeString(draft.recordedBy || 'KTV. Phòng Thử nghiệm', 100),
      status: evaluation.status,
      summaryText: sanitizeString(draft.summaryText, 300),
      thresholdText: sanitizeString(draft.thresholdText, 200),
      violationDetails: sanitizeString(draft.violationDetails, 500),
      notes: sanitizeString(draft.notes, 500),
      metrics: draft.metrics,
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
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'monitoring_logs');
      }
    } else {
      setLogs((prev) => [newLog, ...prev]);
      if (newCapa) {
        setCapas((prev) => [newCapa, ...prev]);
      }
    }

    return { log: newLog, capa: newCapa };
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
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `capa_tickets/${capaId}`);
      }
    } else {
      setCapas((prev) =>
        prev.map((c) => (c.id === capaId ? { ...c, ...sanitizedPatch } : c))
      );
    }
  };

  const saveComplianceReport = async (
    draft: Omit<SavedReport, 'id' | 'ownerId' | 'createdAtIso'>
  ): Promise<SavedReport> => {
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
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `saved_reports/${id}`);
      }
    } else {
      setReports((prev) => [report, ...prev]);
    }

    return report;
  };

  const deleteLog = async (logId: string): Promise<void> => {
    if (isCloudMode && user) {
      try {
        await deleteDoc(doc(db, 'monitoring_logs', logId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `monitoring_logs/${logId}`);
      }
    } else {
      setLogs((prev) => prev.filter((l) => l.id !== logId));
    }
  };

  // Explicit user action to seed compact demo records (<= 8 docs) into empty cloud workspace
  const seedCloudDemoData = async (): Promise<void> => {
    if (!isCloudMode || !user) return;
    const uid = user.uid;
    try {
      const batch = writeBatch(db);
      const subsetLogs = SEED_MONITORING_LOGS.slice(0, 6);
      for (const l of subsetLogs) {
        const logRef = doc(db, 'monitoring_logs', l.id);
        batch.set(logRef, {
          ...l,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const subsetCapas = SEED_CAPA_TICKETS.filter((c) =>
        subsetLogs.some((l) => l.id === c.logId)
      );
      for (const c of subsetCapas) {
        const capaRef = doc(db, 'capa_tickets', c.id);
        batch.set(capaRef, {
          id: c.id,
          ownerId: uid,
          logId: c.logId,
          labType: c.labType,
          category: c.category,
          formCode: c.formCode,
          areaName: c.areaName,
          severity: c.severity,
          status: 'open',
          deviationSummary: c.deviationSummary,
          recommendedAction: c.recommendedAction,
          selectedAction: '',
          rootCause: c.rootCause,
          retestResult: '',
          assignee: c.assignee,
          verifiedBy: '',
          dueDate: c.dueDate,
          closedAt: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setSyncNotice('Đã nạp 6 bản ghi mẫu Vi sinh & Hóa cùng phiếu CAPA vào Firestore.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'monitoring_logs');
    }
  };

  const upsertCatalogDoc = async (
    id: string,
    itemType: 'area' | 'equipment' | 'personnel',
    code: string,
    label: string,
    payload: Record<string, unknown>
  ): Promise<void> => {
    if (!isCloudMode || !user) return;
    const ref = doc(db, 'catalog_items', id);
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          code: sanitizeString(code, 40),
          label: sanitizeString(label, 120),
          payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          id,
          ownerId: user.uid,
          itemType,
          code: sanitizeString(code, 40),
          label: sanitizeString(label, 120),
          payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `catalog_items/${id}`);
    }
  };

  const deleteCatalogDoc = async (id: string): Promise<void> => {
    if (!isCloudMode || !user) return;
    try {
      await deleteDoc(doc(db, 'catalog_items', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `catalog_items/${id}`);
    }
  };

  const upsertArea = async (area: LabAreaConfig): Promise<void> => {
    const payload: Record<string, unknown> = {
      labType: area.labType,
      categories: area.categories,
    };
    if (area.laboCode) payload.laboCode = area.laboCode;
    if (area.tempRhZone) payload.tempRhZone = area.tempRhZone;
    if (area.surfaceZone) payload.surfaceZone = area.surfaceZone;
    if (area.airZone) payload.airZone = area.airZone;
    if (area.chemPressureZone) payload.chemPressureZone = area.chemPressureZone;

    if (isCloudMode && user) {
      await upsertCatalogDoc(area.id, 'area', area.code, area.name, payload);
    } else {
      setAreas((prev) => {
        const exists = prev.some((a) => a.id === area.id);
        return exists ? prev.map((a) => (a.id === area.id ? area : a)) : [area, ...prev];
      });
    }
  };

  const deleteArea = async (areaId: string): Promise<void> => {
    if (isCloudMode && user) {
      await deleteCatalogDoc(areaId);
    }
    setAreas((prev) => prev.filter((a) => a.id !== areaId));
  };

  const upsertEquipment = async (item: LabEquipmentItem): Promise<void> => {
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
    } else {
      setEquipment((prev) => {
        const exists = prev.some((e) => e.id === item.id);
        return exists ? prev.map((e) => (e.id === item.id ? item : e)) : [item, ...prev];
      });
    }
  };

  const deleteEquipment = async (itemId: string): Promise<void> => {
    if (isCloudMode && user) {
      await deleteCatalogDoc(itemId);
    }
    setEquipment((prev) => prev.filter((e) => e.id !== itemId));
  };

  const upsertPersonnel = async (person: LabPersonnelItem): Promise<void> => {
    const payload: Record<string, unknown> = {
      role: person.role,
      labScope: person.labScope,
      qualification: person.qualification,
      active: person.active,
    };

    if (isCloudMode && user) {
      await upsertCatalogDoc(person.id, 'personnel', person.code, person.fullName, payload);
    } else {
      setPersonnel((prev) => {
        const exists = prev.some((p) => p.id === person.id);
        return exists ? prev.map((p) => (p.id === person.id ? person : p)) : [person, ...prev];
      });
    }
  };

  const deletePersonnel = async (personId: string): Promise<void> => {
    if (isCloudMode && user) {
      await deleteCatalogDoc(personId);
    }
    setPersonnel((prev) => prev.filter((p) => p.id !== personId));
  };

  const resetLocalDemoData = () => {
    setLogs(SEED_MONITORING_LOGS);
    setCapas(SEED_CAPA_TICKETS);
    setReports(SEED_SAVED_REPORTS);
    setAreas(LAB_AREAS);
    setEquipment(DEFAULT_EQUIPMENT_CATALOG);
    setPersonnel(DEFAULT_PERSONNEL_CATALOG);
    setSyncNotice('Đã khôi phục bộ dữ liệu mẫu chuẩn ISO 17025/GLP và danh mục gốc.');
  };

  return (
    <LabStoreContext.Provider
      value={{
        user,
        authReady,
        isCloudMode,
        loadingData,
        syncNotice,
        logs,
        capas,
        reports,
        areas,
        equipment,
        personnel,
        signInWithGoogle,
        signOutUser,
        recordMonitoringLog,
        updateCapaTicket,
        saveComplianceReport,
        deleteLog,
        upsertArea,
        deleteArea,
        upsertEquipment,
        deleteEquipment,
        upsertPersonnel,
        deletePersonnel,
        seedCloudDemoData,
        resetLocalDemoData,
        clearSyncNotice: () => setSyncNotice(null),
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
