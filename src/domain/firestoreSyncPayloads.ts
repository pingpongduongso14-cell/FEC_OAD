import {
  AccessPolicy,
  AccessRole,
  CapaStatus,
  CapaTicket,
  CatalogStandardItem,
  LabAreaConfig,
  LabEquipmentItem,
  LaboCode,
  LabPersonnelItem,
  MonitoringCategory,
  MonitoringLog,
} from './types';
import { sanitizeString } from './isoRules';
import { ALL_LABO_CODES } from './governanceData';

export const ADMIN_BOOTSTRAP_EMAIL = 'pingpongduongso14@gmail.com';

const VALID_CATEGORIES = new Set<MonitoringCategory>([
  'temp_rh',
  'surface_micro',
  'air_micro',
  'uv_efficacy',
  'chem_comfort',
]);

const VALID_ROLES = new Set<AccessRole>([
  'admin',
  'lab_manager',
  'qa_manager',
  'labo_head',
  'analyst',
  'viewer',
]);

const VALID_CAPA_STATUSES = new Set<CapaStatus>([
  'open',
  'in_progress',
  'retesting',
  'closed',
]);

export type CatalogItemType =
  | 'area'
  | 'equipment'
  | 'personnel'
  | 'standard'
  | 'publish_record'
  | 'sheets_link'
  | 'role_matrix';

export interface ExistingCloudCatalogMeta {
  ownerId: string;
  itemType: CatalogItemType;
}

export interface ExistingCloudLogMeta {
  ownerId: string;
}

export interface ExistingCloudCapaMeta {
  ownerId: string;
  logId: string;
  status: CapaStatus;
}

export interface ExistingCloudAccessMeta {
  ownerId: string;
}

export interface ExistingCloudRegistry {
  catalog: Map<string, ExistingCloudCatalogMeta>;
  logs: Map<string, ExistingCloudLogMeta>;
  capas: Map<string, ExistingCloudCapaMeta>;
  accessPolicies: Map<string, ExistingCloudAccessMeta>;
}

export interface FirestoreSyncOp {
  collection: 'catalog_items' | 'monitoring_logs' | 'capa_tickets' | 'access_policies';
  id: string;
  mode: 'create' | 'update';
  /** Fields to write on create (excluding createdAt/updatedAt) or update (excluding updatedAt) */
  data: Record<string, unknown>;
  /** Safe update-only fields if a create op hits an already-existing cloud doc outside local cache */
  fallbackUpdateData?: Record<string, unknown>;
}

export interface FirestoreSyncPlan {
  /** Catalog, Monitoring Logs, and Access Policies (committed first in chunks of <= 40) */
  phase1Ops: FirestoreSyncOp[];
  /** CAPA Tickets (committed second in chunks of <= 5 to stay well within Firestore's 20-read rule limit per batch) */
  phase2CapaOps: FirestoreSyncOp[];
  skippedCapasMissingLog: number;
  skippedInvalidRecords: number;
}

export function isValidFirestoreId(id: string): boolean {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

export function nonEmptyString(value: unknown, fallback: string, maxLen: number): string {
  const cleaned = sanitizeString(typeof value === 'string' ? value : String(value ?? ''), maxLen);
  if (cleaned.length >= 1) return cleaned;
  return sanitizeString(fallback, maxLen) || 'N/A';
}

export function validString(value: unknown, maxLen: number): string {
  return sanitizeString(typeof value === 'string' ? value : String(value ?? ''), maxLen);
}

export function sanitizeMetricsMap(
  raw: unknown
): Record<string, number | string | boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, number | string | boolean> = {};
  const entries = Object.entries(raw as Record<string, unknown>);
  for (const [k, v] of entries) {
    if (Object.keys(result).length >= 20) break;
    const key = sanitizeString(k, 40);
    if (!key) continue;
    if (typeof v === 'number' && Number.isFinite(v)) {
      result[key] = v;
    } else if (typeof v === 'boolean') {
      result[key] = v;
    } else if (typeof v === 'string') {
      result[key] = sanitizeString(v, 160);
    }
  }
  return result;
}

export function sanitizeCatalogPayload(
  raw: Record<string, unknown>
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (Object.keys(result).length >= 20) break;
    if (v === undefined) continue;
    result[k] = v;
  }
  return result;
}

export function buildAreaCatalogPayload(area: LabAreaConfig): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    labType: area.labType === 'chem' ? 'chem' : 'micro',
    categories:
      Array.isArray(area.categories) && area.categories.length > 0
        ? area.categories.filter((c) => VALID_CATEGORIES.has(c))
        : ['temp_rh'],
  };
  if (area.laboCode && ALL_LABO_CODES.includes(area.laboCode)) {
    payload.laboCode = area.laboCode;
  }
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
  if (area.customMass) payload.customMass = area.customMass;
  if (area.customOvenTemp) payload.customOvenTemp = area.customOvenTemp;
  return sanitizeCatalogPayload(payload);
}

export function buildEquipmentCatalogPayload(eq: LabEquipmentItem): Record<string, unknown> {
  return sanitizeCatalogPayload({
    labType: eq.labType === 'chem' ? 'chem' : 'micro',
    equipmentKind: eq.equipmentKind || 'thermo_hygrometer',
    areaId: validString(eq.areaId, 64),
    areaName: validString(eq.areaName, 120),
    calibrationCert: validString(eq.calibrationCert, 120),
    calibrationDueDate: validString(eq.calibrationDueDate, 40),
    notes: validString(eq.notes, 300),
  });
}

export function buildPersonnelCatalogPayload(per: LabPersonnelItem): Record<string, unknown> {
  const validScopes = new Set(['VSCĐ', 'SHPT', 'HCCĐ', 'PTTP', 'micro', 'chem', 'all']);
  const labScopes = Array.isArray(per.labScopes)
    ? per.labScopes.filter((c) => ALL_LABO_CODES.includes(c))
    : undefined;
  return sanitizeCatalogPayload({
    role: per.role || 'staff',
    labScope: validScopes.has(per.labScope) ? per.labScope : 'VSCĐ',
    ...(labScopes && labScopes.length > 0 ? { labScopes } : {}),
    qualification: validString(per.qualification, 200),
    active: per.active !== false,
  });
}

export function buildStandardCatalogPayload(std: CatalogStandardItem): Record<string, unknown> {
  return sanitizeCatalogPayload({
    labType: std.labType === 'chem' ? 'chem' : 'micro',
    ...(std.laboCode && ALL_LABO_CODES.includes(std.laboCode) ? { laboCode: std.laboCode } : {}),
    category: VALID_CATEGORIES.has(std.category) ? std.category : 'temp_rh',
    formCode: nonEmptyString(std.formCode, 'BM-FEC-001', 40),
    sopRef: validString(std.sopRef, 120),
    parameterName: nonEmptyString(std.parameterName, std.formCode || 'Ngưỡng kiểm soát', 160),
    zoneScope: validString(std.zoneScope, 200),
    acceptanceCriteria: validString(std.acceptanceCriteria, 300),
    frequency: validString(std.frequency, 160),
    exceedanceAction: validString(std.exceedanceAction, 400),
  });
}

export interface BuildSyncPlanInput {
  uid: string;
  userEmail: string | null | undefined;
  registry: ExistingCloudRegistry;
  areas?: LabAreaConfig[];
  equipment?: LabEquipmentItem[];
  personnel?: LabPersonnelItem[];
  standards?: CatalogStandardItem[];
  logs?: MonitoringLog[];
  capas?: CapaTicket[];
  accessPolicies?: AccessPolicy[];
  nowIso?: string;
}

/**
 * Builds a two-phase Firestore write plan that strictly complies with every rule in firestore.rules:
 * - Uses `update` (omitting immutable `id`, `ownerId`, `itemType`, `logId`, `createdAt`) for existing docs.
 * - Uses `create` (with full schema & non-empty strings) only for new docs.
 * - Restricts non-admin updates to each collection's exact `affectedKeys().hasOnly(...)` allowlist.
 * - Only creates new CAPA tickets whose parent `logId` is guaranteed to exist in Firestore owned by `uid`.
 */
export function buildFirestoreSyncPlan(input: BuildSyncPlanInput): FirestoreSyncPlan {
  const { uid, registry } = input;
  const isAdmin =
    typeof input.userEmail === 'string' &&
    input.userEmail.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL;
  const nowFallback = (input.nowIso || new Date().toISOString()).slice(0, 16).replace('T', ' ');

  const phase1Ops: FirestoreSyncOp[] = [];
  const phase2CapaOps: FirestoreSyncOp[] = [];
  let skippedCapasMissingLog = 0;
  let skippedInvalidRecords = 0;

  const seenCatalogIds = new Set<string>();
  const addCatalogOp = (
    id: string,
    itemType: CatalogItemType,
    rawCode: string,
    rawLabel: string,
    payload: Record<string, unknown>
  ) => {
    if (!isValidFirestoreId(id) || seenCatalogIds.has(id)) {
      skippedInvalidRecords++;
      return;
    }
    seenCatalogIds.add(id);

    const code = nonEmptyString(rawCode, id.toUpperCase(), 40);
    const label = nonEmptyString(rawLabel, code, 120);
    const updateBody: Record<string, unknown> = {
      code,
      label,
      payload,
    };

    const existing = registry.catalog.get(id);
    if (existing) {
      if (existing.itemType !== itemType) {
        skippedInvalidRecords++;
        return;
      }
      if (existing.ownerId !== uid && !isAdmin) {
        skippedInvalidRecords++;
        return;
      }
      phase1Ops.push({
        collection: 'catalog_items',
        id,
        mode: 'update',
        data: updateBody,
      });
    } else {
      phase1Ops.push({
        collection: 'catalog_items',
        id,
        mode: 'create',
        data: {
          id,
          ownerId: uid,
          itemType,
          code,
          label,
          payload,
        },
        fallbackUpdateData: updateBody,
      });
    }
  };

  if (input.areas) {
    for (const a of input.areas.slice(0, 50)) {
      addCatalogOp(a.id, 'area', a.code, a.name, buildAreaCatalogPayload(a));
    }
  }

  if (input.equipment) {
    for (const eq of input.equipment.slice(0, 50)) {
      addCatalogOp(eq.id, 'equipment', eq.code, eq.name, buildEquipmentCatalogPayload(eq));
    }
  }

  if (input.personnel) {
    for (const per of input.personnel.slice(0, 40)) {
      addCatalogOp(per.id, 'personnel', per.code, per.fullName, buildPersonnelCatalogPayload(per));
    }
  }

  if (input.standards) {
    for (const std of input.standards.slice(0, 60)) {
      addCatalogOp(std.id, 'standard', std.formCode, std.parameterName, buildStandardCatalogPayload(std));
    }
  }

  // Track which monitoring_logs IDs are guaranteed to exist in Firestore owned by `uid`
  // after Phase 1 commits (required by capa_tickets allow create rule).
  const ownedCloudLogIds = new Set<string>();
  registry.logs.forEach((meta, logId) => {
    if (meta.ownerId === uid) {
      ownedCloudLogIds.add(logId);
    }
  });

  if (input.logs) {
    const seenLogIds = new Set<string>();
    for (const l of input.logs.slice(0, 80)) {
      if (!isValidFirestoreId(l.id) || seenLogIds.has(l.id)) {
        skippedInvalidRecords++;
        continue;
      }
      seenLogIds.add(l.id);

      const labType = l.labType === 'chem' ? 'chem' : 'micro';
      const category: MonitoringCategory = VALID_CATEGORIES.has(l.category)
        ? l.category
        : 'temp_rh';
      const formCode = nonEmptyString(
        l.formCode,
        labType === 'chem' ? 'BHHH 001/1' : 'BM-VS-001/0',
        40
      );
      const areaId = isValidFirestoreId(l.areaId) ? l.areaId.slice(0, 64) : 'vs-testing-1';
      const areaName = nonEmptyString(l.areaName, 'Khu vực PTN', 120);
      const recordedAt = nonEmptyString(l.recordedAt, nowFallback, 40);
      const recordedBy = nonEmptyString(l.recordedBy, 'Cán bộ PTN', 100);
      const status = l.status === 'fail' ? 'fail' : 'pass';
      const summaryText = nonEmptyString(
        l.summaryText,
        'Đã đồng bộ dữ liệu quan trắc từ Google Sheets',
        300
      );
      const thresholdText = nonEmptyString(
        l.thresholdText,
        'Theo ISO/IEC 17025:2017',
        200
      );
      const violationDetails = validString(l.violationDetails, 500);
      const notes = validString(l.notes, 500);
      const metrics = sanitizeMetricsMap(l.metrics);
      const capaId = validString(l.capaId, 128);

      const adminUpdateBody: Record<string, unknown> = {
        labType,
        category,
        formCode,
        areaId,
        areaName,
        recordedAt,
        recordedBy,
        status,
        summaryText,
        thresholdText,
        violationDetails,
        notes,
        metrics,
        capaId,
      };
      const ownerUpdateBody: Record<string, unknown> = {
        notes,
        capaId,
      };

      const existing = registry.logs.get(l.id);
      if (existing) {
        if (existing.ownerId !== uid && !isAdmin) {
          skippedInvalidRecords++;
          continue;
        }
        phase1Ops.push({
          collection: 'monitoring_logs',
          id: l.id,
          mode: 'update',
          data: isAdmin ? adminUpdateBody : ownerUpdateBody,
        });
      } else {
        phase1Ops.push({
          collection: 'monitoring_logs',
          id: l.id,
          mode: 'create',
          data: {
            id: l.id,
            ownerId: uid,
            ...adminUpdateBody,
          },
          fallbackUpdateData: isAdmin ? adminUpdateBody : ownerUpdateBody,
        });
        ownedCloudLogIds.add(l.id);
      }
    }
  }

  if (input.accessPolicies) {
    const seenAccessIds = new Set<string>();
    for (const p of input.accessPolicies.slice(0, 40)) {
      const email = validString(p.email?.toLowerCase(), 120);
      if (!isValidFirestoreId(p.id) || !email || seenAccessIds.has(p.id)) {
        skippedInvalidRecords++;
        continue;
      }
      seenAccessIds.add(p.id);

      const displayName = nonEmptyString(
        p.displayName,
        email.split('@')[0] || 'Cán bộ PTN',
        120
      );
      const personnelCode = validString(p.personnelCode, 32);
      const role: AccessRole = VALID_ROLES.has(p.role) ? p.role : 'analyst';
      const filteredLabos = Array.isArray(p.allowedLabos)
        ? Array.from(
            new Set(
              p.allowedLabos.filter((code): code is LaboCode =>
                ALL_LABO_CODES.includes(code)
              )
            )
          ).slice(0, 4)
        : [];
      const allowedLabos: LaboCode[] =
        filteredLabos.length > 0 ? filteredLabos : [...ALL_LABO_CODES];
      const active = Boolean(p.active);
      const notes = validString(p.notes, 300);

      const updateBody: Record<string, unknown> = {
        email,
        displayName,
        personnelCode,
        role,
        allowedLabos,
        active,
        notes,
      };

      const existing = registry.accessPolicies.get(p.id);
      if (existing) {
        if (existing.ownerId !== uid && !isAdmin) {
          skippedInvalidRecords++;
          continue;
        }
        phase1Ops.push({
          collection: 'access_policies',
          id: p.id,
          mode: 'update',
          data: updateBody,
        });
      } else {
        phase1Ops.push({
          collection: 'access_policies',
          id: p.id,
          mode: 'create',
          data: {
            id: p.id,
            ownerId: uid,
            ...updateBody,
          },
          fallbackUpdateData: updateBody,
        });
      }
    }
  }

  if (input.capas) {
    const seenCapaIds = new Set<string>();
    for (const c of input.capas.slice(0, 50)) {
      if (!isValidFirestoreId(c.id) || seenCapaIds.has(c.id)) {
        skippedInvalidRecords++;
        continue;
      }
      seenCapaIds.add(c.id);

      const labType = c.labType === 'chem' ? 'chem' : 'micro';
      const category: MonitoringCategory = VALID_CATEGORIES.has(c.category)
        ? c.category
        : 'temp_rh';
      const formCode = nonEmptyString(
        c.formCode,
        labType === 'chem' ? 'BHHH 001/1' : 'BM-VS-001/0',
        40
      );
      const areaName = nonEmptyString(c.areaName, 'Khu vực PTN', 120);
      const severity = c.severity === 'critical' ? 'critical' : 'high';
      const status: CapaStatus = VALID_CAPA_STATUSES.has(c.status) ? c.status : 'open';
      const deviationSummary = nonEmptyString(
        c.deviationSummary,
        'Vượt ngưỡng điều kiện tiện nghi',
        400
      );
      const recommendedAction = nonEmptyString(
        c.recommendedAction,
        'Kiểm tra và thực hiện hành động khắc phục theo SOP.',
        500
      );
      const selectedAction = validString(c.selectedAction, 500);
      const rootCause = validString(c.rootCause, 500);
      const retestResult = validString(c.retestResult, 300);
      const assignee = validString(c.assignee, 100);
      const verifiedBy = validString(c.verifiedBy, 100);
      const dueDate = validString(c.dueDate, 40);
      const closedAt = validString(c.closedAt, 40);

      const adminUpdateBody: Record<string, unknown> = {
        labType,
        category,
        formCode,
        areaName,
        severity,
        status,
        deviationSummary,
        recommendedAction,
        selectedAction,
        rootCause,
        retestResult,
        assignee,
        verifiedBy,
        dueDate,
        closedAt,
      };

      const buildOwnerCapaUpdate = (existingStatus: CapaStatus): Record<string, unknown> | null => {
        if (existingStatus === 'closed') return null;
        const canClose =
          status === 'closed' &&
          selectedAction.length >= 1 &&
          retestResult.length >= 1 &&
          closedAt.length >= 1;
        if (canClose) {
          return {
            status: 'closed',
            selectedAction,
            rootCause,
            retestResult,
            assignee,
            verifiedBy,
            dueDate,
            closedAt,
          };
        }
        return {
          status: status === 'closed' ? 'retesting' : status,
          selectedAction,
          rootCause,
          retestResult,
          assignee,
          verifiedBy,
          dueDate,
        };
      };

      const existing = registry.capas.get(c.id);
      if (existing) {
        if (existing.ownerId !== uid && !isAdmin) {
          skippedInvalidRecords++;
          continue;
        }
        if (isAdmin) {
          phase2CapaOps.push({
            collection: 'capa_tickets',
            id: c.id,
            mode: 'update',
            data: adminUpdateBody,
          });
        } else {
          const ownerBody = buildOwnerCapaUpdate(existing.status);
          if (ownerBody) {
            phase2CapaOps.push({
              collection: 'capa_tickets',
              id: c.id,
              mode: 'update',
              data: ownerBody,
            });
          } else {
            skippedInvalidRecords++;
          }
        }
      } else {
        if (!isValidFirestoreId(c.logId) || !ownedCloudLogIds.has(c.logId)) {
          skippedCapasMissingLog++;
          continue;
        }
        const ownerFallback = buildOwnerCapaUpdate('open');
        phase2CapaOps.push({
          collection: 'capa_tickets',
          id: c.id,
          mode: 'create',
          data: {
            id: c.id,
            ownerId: uid,
            logId: c.logId,
            labType,
            category,
            formCode,
            areaName,
            severity,
            // firestore.rules requires new CAPA tickets to start in 'open' status
            status: 'open',
            deviationSummary,
            recommendedAction,
            selectedAction,
            rootCause,
            retestResult,
            assignee,
            verifiedBy,
            dueDate,
            closedAt,
          },
          fallbackUpdateData: isAdmin ? adminUpdateBody : ownerFallback || undefined,
        });
      }
    }
  }

  return {
    phase1Ops,
    phase2CapaOps,
    skippedCapasMissingLog,
    skippedInvalidRecords,
  };
}

export function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  if (chunkSize <= 0) return [items];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}

function matchesQuotaMessage(msg: string): boolean {
  return (
    /quota\s+(limit\s+)?exceeded/i.test(msg) ||
    /resource[-_\s]?exhausted/i.test(msg) ||
    /free daily read units per project/i.test(msg)
  );
}

/**
 * Detects Firebase Firestore quota / resource-exhausted errors across both
 * FirebaseError (`code === 'resource-exhausted'`) and raw/wrapped error messages.
 */
export function isFirestoreQuotaError(error: unknown): boolean {
  if (!error) return false;
  if (typeof error === 'string') {
    return matchesQuotaMessage(error);
  }
  if (typeof error === 'object') {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && code.toLowerCase().includes('resource-exhausted')) {
      return true;
    }
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === 'string' && matchesQuotaMessage(msg)) {
      return true;
    }
  }
  return false;
}

