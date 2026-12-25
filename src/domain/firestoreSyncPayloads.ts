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
  PublishRecord,
  RolePermissionsMatrix,
  SavedReport,
  SheetsLinkConfig,
} from './types';
import { sanitizeString } from './isoRules';
import { ALL_LABO_CODES, sanitizeRolePermissionsMatrix } from './governanceData';
import { DeletedDefaultIds, sanitizeDeletedDefaultIds } from './dataPersistence';
import { ACCEPTANCE_CRITERIA_MAX_LENGTH } from './sopData';

export const ADMIN_BOOTSTRAP_EMAIL = 'pingpongduongso14@gmail.com';
export const DELETED_DEFAULTS_DOC_ID = 'fec-deleted-defaults-v1';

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

export interface ExistingCloudReportMeta {
  ownerId: string;
}

export interface ExistingCloudRegistry {
  catalog: Map<string, ExistingCloudCatalogMeta>;
  logs: Map<string, ExistingCloudLogMeta>;
  capas: Map<string, ExistingCloudCapaMeta>;
  accessPolicies: Map<string, ExistingCloudAccessMeta>;
  reports?: Map<string, ExistingCloudReportMeta>;
}

export interface FirestoreSyncOp {
  collection:
    | 'catalog_items'
    | 'monitoring_logs'
    | 'capa_tickets'
    | 'access_policies'
    | 'saved_reports';
  id: string;
  mode: 'create' | 'update';
  /** Fields to write on create (excluding createdAt/updatedAt) or update (excluding updatedAt) */
  data: Record<string, unknown>;
  /** Safe update-only fields if a create op hits an already-existing cloud doc outside local cache */
  fallbackUpdateData?: Record<string, unknown>;
  /** True for immutable collections like saved_reports whose schema forbids updatedAt */
  omitUpdatedAt?: boolean;
}

export interface FirestoreDeleteOp {
  collection:
    | 'capa_tickets'
    | 'monitoring_logs'
    | 'saved_reports'
    | 'catalog_items'
    | 'access_policies';
  id: string;
}

export interface FirestoreSyncPlan {
  /** Catalog, Monitoring Logs, Saved Reports, and Access Policies (committed first in chunks of <= 40) */
  phase1Ops: FirestoreSyncOp[];
  /** CAPA Tickets (committed second in chunks of <= 5 to stay well within Firestore's 20-read rule limit per batch) */
  phase2CapaOps: FirestoreSyncOp[];
  /** Stale cloud documents removed during overwrite mode (capa_tickets ordered before monitoring_logs) */
  deleteOps: FirestoreDeleteOp[];
  skippedCapasMissingLog: number;
  skippedInvalidRecords: number;
}

export interface FirestoreSyncPlanSummary {
  creates: number;
  updates: number;
  deletes: number;
  totalOperations: number;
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

function sanitizeLocationConfigsForPayload(rawList: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const out: Array<Record<string, unknown>> = [];
  for (let idx = 0; idx < rawList.length && out.length < 30; idx++) {
    const item = rawList[idx] as Record<string, unknown> | null | undefined;
    if (!item || typeof item !== 'object') continue;
    const kind: 'bsc' | 'other' = item.kind === 'bsc' ? 'bsc' : 'other';
    const code = validString(item.code, 60);
    if (!code) continue;
    const id = validString(item.id || `${kind}-${code}-${idx}`, 80);
    const dedupKey = id.toLowerCase();
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    const clean: Record<string, unknown> = { id, kind, code };
    const note = item.note ? validString(item.note, 120) : '';
    if (note) clean.note = note;
    const samplingMethod = item.samplingMethod ? validString(item.samplingMethod, 160) : '';
    if (samplingMethod) clean.samplingMethod = samplingMethod;
    const numPts =
      item.pointsPerLocation === undefined ||
      item.pointsPerLocation === null ||
      item.pointsPerLocation === ''
        ? NaN
        : Number(item.pointsPerLocation);
    if (Number.isFinite(numPts)) {
      const pts = Math.round(numPts);
      if (pts >= 1 && pts <= 5) clean.pointsPerLocation = pts;
    }
    if (Array.isArray(item.pointLabels)) {
      const labels = item.pointLabels.slice(0, 5).map((lbl) => validString(lbl ?? '', 60));
      if (labels.some((lbl) => lbl.length > 0)) {
        clean.pointLabels = labels;
      }
    }
    const acceptancePresetId = item.acceptancePresetId
      ? validString(item.acceptancePresetId, 80)
      : '';
    if (acceptancePresetId) clean.acceptancePresetId = acceptancePresetId;
    out.push(clean);
  }
  return out;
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
  if (area.assignments) {
    const cleanAssignments: Record<string, unknown> = {};
    if (area.assignments.performerId) cleanAssignments.performerId = validString(area.assignments.performerId, 64);
    if (area.assignments.performerName) cleanAssignments.performerName = validString(area.assignments.performerName, 100);
    if (area.assignments.supervisorId) cleanAssignments.supervisorId = validString(area.assignments.supervisorId, 64);
    if (area.assignments.supervisorName) cleanAssignments.supervisorName = validString(area.assignments.supervisorName, 100);
    if (area.assignments.approverId) cleanAssignments.approverId = validString(area.assignments.approverId, 64);
    if (area.assignments.approverName) cleanAssignments.approverName = validString(area.assignments.approverName, 100);
    if (area.assignments.tempRhFrequency) {
      cleanAssignments.tempRhFrequency = validString(area.assignments.tempRhFrequency, 160);
    }
    if (area.assignments.tempRhEquipmentId) {
      cleanAssignments.tempRhEquipmentId = validString(area.assignments.tempRhEquipmentId, 64);
    }
    if (area.assignments.tempRhEquipmentCode) {
      cleanAssignments.tempRhEquipmentCode = validString(area.assignments.tempRhEquipmentCode, 40);
    }
    if (area.assignments.tempRhEquipmentName) {
      cleanAssignments.tempRhEquipmentName = validString(area.assignments.tempRhEquipmentName, 120);
    }
    if (area.assignments.tempRhPerformerId) {
      cleanAssignments.tempRhPerformerId = validString(area.assignments.tempRhPerformerId, 64);
    }
    if (area.assignments.tempRhPerformerName) {
      cleanAssignments.tempRhPerformerName = validString(area.assignments.tempRhPerformerName, 100);
    }
    if (area.assignments.tempRhApproverId) {
      cleanAssignments.tempRhApproverId = validString(area.assignments.tempRhApproverId, 64);
    }
    if (area.assignments.tempRhApproverName) {
      cleanAssignments.tempRhApproverName = validString(area.assignments.tempRhApproverName, 100);
    }
    if (area.assignments.tempRhExceedanceAction) {
      cleanAssignments.tempRhExceedanceAction = validString(
        area.assignments.tempRhExceedanceAction,
        400
      );
    }
    if (area.assignments.surfaceSamplingMethod) {
      cleanAssignments.surfaceSamplingMethod = validString(
        area.assignments.surfaceSamplingMethod,
        160
      );
    }
    if (area.assignments.surfaceLocationSamplingMethod) {
      cleanAssignments.surfaceLocationSamplingMethod = validString(
        area.assignments.surfaceLocationSamplingMethod,
        400
      );
    }
    if (
      typeof area.assignments.surfacePointsPerLocation === 'number' &&
      Number.isFinite(area.assignments.surfacePointsPerLocation)
    ) {
      const pts = Math.round(area.assignments.surfacePointsPerLocation);
      if (pts >= 2 && pts <= 5) {
        cleanAssignments.surfacePointsPerLocation = pts;
      }
    }
    if (
      area.assignments.surfaceLocationSamplingMethods &&
      typeof area.assignments.surfaceLocationSamplingMethods === 'object' &&
      !Array.isArray(area.assignments.surfaceLocationSamplingMethods)
    ) {
      const cleanMethods: Record<string, string> = {};
      for (const [k, v] of Object.entries(area.assignments.surfaceLocationSamplingMethods)) {
        if (Object.keys(cleanMethods).length >= 30) break;
        const cleanKey = validString(k, 60);
        const cleanVal = validString(v, 160);
        if (cleanKey && cleanVal) {
          cleanMethods[cleanKey] = cleanVal;
        }
      }
      if (Object.keys(cleanMethods).length > 0) {
        cleanAssignments.surfaceLocationSamplingMethods = cleanMethods;
      }
    }
    if (
      area.assignments.surfaceBscSamplingMethods &&
      typeof area.assignments.surfaceBscSamplingMethods === 'object' &&
      !Array.isArray(area.assignments.surfaceBscSamplingMethods)
    ) {
      const cleanMethods: Record<string, string> = {};
      for (const [k, v] of Object.entries(area.assignments.surfaceBscSamplingMethods)) {
        if (Object.keys(cleanMethods).length >= 20) break;
        const cleanKey = validString(k, 60);
        const cleanVal = validString(v, 160);
        if (cleanKey && cleanVal) {
          cleanMethods[cleanKey] = cleanVal;
        }
      }
      if (Object.keys(cleanMethods).length > 0) {
        cleanAssignments.surfaceBscSamplingMethods = cleanMethods;
      }
    }
    if (Array.isArray(area.assignments.surfaceParameters) && area.assignments.surfaceParameters.length > 0) {
      const cleanParams = Array.from(
        new Set(
          area.assignments.surfaceParameters
            .map((p) => validString(p, 60))
            .filter(Boolean)
        )
      ).slice(0, 20);
      if (cleanParams.length > 0) {
        cleanAssignments.surfaceParameters = cleanParams;
      }
    }
    if (area.assignments.surfaceCustomParameter) {
      cleanAssignments.surfaceCustomParameter = validString(
        area.assignments.surfaceCustomParameter,
        120
      );
    }
    if (
      area.assignments.surfaceCultureMedia &&
      typeof area.assignments.surfaceCultureMedia === 'object' &&
      !Array.isArray(area.assignments.surfaceCultureMedia)
    ) {
      const cleanMedia: Record<string, string> = {};
      for (const [k, v] of Object.entries(area.assignments.surfaceCultureMedia)) {
        if (Object.keys(cleanMedia).length >= 20) break;
        const cleanKey = validString(k, 60);
        const cleanVal = validString(v, 160);
        if (cleanKey && cleanVal) {
          cleanMedia[cleanKey] = cleanVal;
        }
      }
      if (Object.keys(cleanMedia).length > 0) {
        cleanAssignments.surfaceCultureMedia = cleanMedia;
      }
    }
    if (
      area.assignments.surfaceParameterThresholds &&
      typeof area.assignments.surfaceParameterThresholds === 'object' &&
      !Array.isArray(area.assignments.surfaceParameterThresholds)
    ) {
      const cleanThresholds: Record<string, string> = {};
      for (const [k, v] of Object.entries(area.assignments.surfaceParameterThresholds)) {
        if (Object.keys(cleanThresholds).length >= 20) break;
        const cleanKey = validString(k, 60);
        const cleanVal = validString(v, 120);
        if (cleanKey && cleanVal) {
          cleanThresholds[cleanKey] = cleanVal;
        }
      }
      if (Object.keys(cleanThresholds).length > 0) {
        cleanAssignments.surfaceParameterThresholds = cleanThresholds;
      }
    }
    if (Array.isArray(area.assignments.surfaceLocations) && area.assignments.surfaceLocations.length > 0) {
      const cleanLocations = area.assignments.surfaceLocations
        .map((loc) => validString(loc, 100))
        .filter(Boolean)
        .slice(0, 30);
      if (cleanLocations.length > 0) {
        cleanAssignments.surfaceLocations = cleanLocations;
      }
    }
    if (Array.isArray(area.assignments.surfaceBscCodes) && area.assignments.surfaceBscCodes.length > 0) {
      const cleanBsc = Array.from(
        new Set(area.assignments.surfaceBscCodes.map((c) => validString(c, 60)).filter(Boolean))
      ).slice(0, 20);
      if (cleanBsc.length > 0) {
        cleanAssignments.surfaceBscCodes = cleanBsc;
      }
    }
    if (Array.isArray(area.assignments.surfaceLocationConfigs) && area.assignments.surfaceLocationConfigs.length > 0) {
      const cleanConfigs = sanitizeLocationConfigsForPayload(area.assignments.surfaceLocationConfigs);
      if (cleanConfigs.length > 0) {
        cleanAssignments.surfaceLocationConfigs = cleanConfigs;
      }
    }
    if (area.assignments.surfaceFrequency) {
      cleanAssignments.surfaceFrequency = validString(area.assignments.surfaceFrequency, 160);
    }
    if (area.assignments.surfaceEquipmentId) {
      cleanAssignments.surfaceEquipmentId = validString(area.assignments.surfaceEquipmentId, 64);
    }
    if (area.assignments.surfaceEquipmentCode) {
      cleanAssignments.surfaceEquipmentCode = validString(area.assignments.surfaceEquipmentCode, 40);
    }
    if (area.assignments.surfaceEquipmentName) {
      cleanAssignments.surfaceEquipmentName = validString(area.assignments.surfaceEquipmentName, 120);
    }
    if (area.assignments.surfacePerformerId) {
      cleanAssignments.surfacePerformerId = validString(area.assignments.surfacePerformerId, 64);
    }
    if (area.assignments.surfacePerformerName) {
      cleanAssignments.surfacePerformerName = validString(area.assignments.surfacePerformerName, 100);
    }
    if (area.assignments.surfaceApproverId) {
      cleanAssignments.surfaceApproverId = validString(area.assignments.surfaceApproverId, 64);
    }
    if (area.assignments.surfaceApproverName) {
      cleanAssignments.surfaceApproverName = validString(area.assignments.surfaceApproverName, 100);
    }
    if (area.assignments.surfacePresetId) {
      cleanAssignments.surfacePresetId = validString(area.assignments.surfacePresetId, 80);
    }
    if (area.assignments.surfaceAcceptanceCriteria) {
      cleanAssignments.surfaceAcceptanceCriteria = validString(
        area.assignments.surfaceAcceptanceCriteria,
        ACCEPTANCE_CRITERIA_MAX_LENGTH
      );
    }
    if (area.assignments.surfaceExceedanceAction) {
      cleanAssignments.surfaceExceedanceAction = validString(
        area.assignments.surfaceExceedanceAction,
        400
      );
    }
    if (area.assignments.airSamplingMethod) {
      cleanAssignments.airSamplingMethod = validString(area.assignments.airSamplingMethod, 160);
    }
    if (area.assignments.airLocationSamplingMethod) {
      cleanAssignments.airLocationSamplingMethod = validString(
        area.assignments.airLocationSamplingMethod,
        400
      );
    }
    if (
      typeof area.assignments.airPointsPerLocation === 'number' &&
      Number.isFinite(area.assignments.airPointsPerLocation)
    ) {
      const pts = Math.round(area.assignments.airPointsPerLocation);
      if (pts >= 2 && pts <= 5) {
        cleanAssignments.airPointsPerLocation = pts;
      }
    }
    if (
      area.assignments.airLocationSamplingMethods &&
      typeof area.assignments.airLocationSamplingMethods === 'object' &&
      !Array.isArray(area.assignments.airLocationSamplingMethods)
    ) {
      const cleanMethods: Record<string, string> = {};
      for (const [k, v] of Object.entries(area.assignments.airLocationSamplingMethods)) {
        if (Object.keys(cleanMethods).length >= 30) break;
        const cleanKey = validString(k, 60);
        const cleanVal = validString(v, 160);
        if (cleanKey && cleanVal) {
          cleanMethods[cleanKey] = cleanVal;
        }
      }
      if (Object.keys(cleanMethods).length > 0) {
        cleanAssignments.airLocationSamplingMethods = cleanMethods;
      }
    }
    if (
      area.assignments.airBscSamplingMethods &&
      typeof area.assignments.airBscSamplingMethods === 'object' &&
      !Array.isArray(area.assignments.airBscSamplingMethods)
    ) {
      const cleanMethods: Record<string, string> = {};
      for (const [k, v] of Object.entries(area.assignments.airBscSamplingMethods)) {
        if (Object.keys(cleanMethods).length >= 20) break;
        const cleanKey = validString(k, 60);
        const cleanVal = validString(v, 160);
        if (cleanKey && cleanVal) {
          cleanMethods[cleanKey] = cleanVal;
        }
      }
      if (Object.keys(cleanMethods).length > 0) {
        cleanAssignments.airBscSamplingMethods = cleanMethods;
      }
    }
    if (Array.isArray(area.assignments.airParameters) && area.assignments.airParameters.length > 0) {
      const cleanParams = Array.from(
        new Set(area.assignments.airParameters.map((p) => validString(p, 60)).filter(Boolean))
      ).slice(0, 20);
      if (cleanParams.length > 0) {
        cleanAssignments.airParameters = cleanParams;
      }
    }
    if (area.assignments.airCustomParameter) {
      cleanAssignments.airCustomParameter = validString(area.assignments.airCustomParameter, 120);
    }
    if (
      area.assignments.airCultureMedia &&
      typeof area.assignments.airCultureMedia === 'object' &&
      !Array.isArray(area.assignments.airCultureMedia)
    ) {
      const cleanMedia: Record<string, string> = {};
      for (const [k, v] of Object.entries(area.assignments.airCultureMedia)) {
        if (Object.keys(cleanMedia).length >= 20) break;
        const cleanKey = validString(k, 60);
        const cleanVal = validString(v, 160);
        if (cleanKey && cleanVal) {
          cleanMedia[cleanKey] = cleanVal;
        }
      }
      if (Object.keys(cleanMedia).length > 0) {
        cleanAssignments.airCultureMedia = cleanMedia;
      }
    }
    if (
      area.assignments.airParameterThresholds &&
      typeof area.assignments.airParameterThresholds === 'object' &&
      !Array.isArray(area.assignments.airParameterThresholds)
    ) {
      const cleanThresholds: Record<string, string> = {};
      for (const [k, v] of Object.entries(area.assignments.airParameterThresholds)) {
        if (Object.keys(cleanThresholds).length >= 20) break;
        const cleanKey = validString(k, 60);
        const cleanVal = validString(v, 120);
        if (cleanKey && cleanVal) {
          cleanThresholds[cleanKey] = cleanVal;
        }
      }
      if (Object.keys(cleanThresholds).length > 0) {
        cleanAssignments.airParameterThresholds = cleanThresholds;
      }
    }
    if (Array.isArray(area.assignments.airLocations) && area.assignments.airLocations.length > 0) {
      const cleanLocations = area.assignments.airLocations
        .map((loc) => validString(loc, 100))
        .filter(Boolean)
        .slice(0, 30);
      if (cleanLocations.length > 0) {
        cleanAssignments.airLocations = cleanLocations;
      }
    }
    if (Array.isArray(area.assignments.airBscCodes) && area.assignments.airBscCodes.length > 0) {
      const cleanBsc = Array.from(
        new Set(area.assignments.airBscCodes.map((c) => validString(c, 60)).filter(Boolean))
      ).slice(0, 20);
      if (cleanBsc.length > 0) {
        cleanAssignments.airBscCodes = cleanBsc;
      }
    }
    if (Array.isArray(area.assignments.airLocationConfigs) && area.assignments.airLocationConfigs.length > 0) {
      const cleanConfigs = sanitizeLocationConfigsForPayload(area.assignments.airLocationConfigs);
      if (cleanConfigs.length > 0) {
        cleanAssignments.airLocationConfigs = cleanConfigs;
      }
    }
    if (area.assignments.airFrequency) {
      cleanAssignments.airFrequency = validString(area.assignments.airFrequency, 160);
    }
    if (area.assignments.airEquipmentId) {
      cleanAssignments.airEquipmentId = validString(area.assignments.airEquipmentId, 64);
    }
    if (area.assignments.airEquipmentCode) {
      cleanAssignments.airEquipmentCode = validString(area.assignments.airEquipmentCode, 40);
    }
    if (area.assignments.airEquipmentName) {
      cleanAssignments.airEquipmentName = validString(area.assignments.airEquipmentName, 120);
    }
    if (area.assignments.airPerformerId) {
      cleanAssignments.airPerformerId = validString(area.assignments.airPerformerId, 64);
    }
    if (area.assignments.airPerformerName) {
      cleanAssignments.airPerformerName = validString(area.assignments.airPerformerName, 100);
    }
    if (area.assignments.airApproverId) {
      cleanAssignments.airApproverId = validString(area.assignments.airApproverId, 64);
    }
    if (area.assignments.airApproverName) {
      cleanAssignments.airApproverName = validString(area.assignments.airApproverName, 100);
    }
    if (area.assignments.airAcceptanceCriteria) {
      cleanAssignments.airAcceptanceCriteria = validString(
        area.assignments.airAcceptanceCriteria,
        ACCEPTANCE_CRITERIA_MAX_LENGTH
      );
    }
    if (area.assignments.airExceedanceAction) {
      cleanAssignments.airExceedanceAction = validString(
        area.assignments.airExceedanceAction,
        400
      );
    }
    if (Array.isArray(area.assignments.uvLocations) && area.assignments.uvLocations.length > 0) {
      const cleanLocations = area.assignments.uvLocations
        .map((loc) => validString(loc, 100))
        .filter(Boolean)
        .slice(0, 30);
      if (cleanLocations.length > 0) {
        cleanAssignments.uvLocations = cleanLocations;
      }
    }
    if (Array.isArray(area.assignments.uvBscCodes) && area.assignments.uvBscCodes.length > 0) {
      const cleanBsc = Array.from(
        new Set(area.assignments.uvBscCodes.map((c) => validString(c, 60)).filter(Boolean))
      ).slice(0, 20);
      if (cleanBsc.length > 0) {
        cleanAssignments.uvBscCodes = cleanBsc;
      }
    }
    if (area.assignments.uvStrainAtccCode) {
      cleanAssignments.uvStrainAtccCode = validString(area.assignments.uvStrainAtccCode, 80);
    }
    if (area.assignments.uvStrainLabCode) {
      cleanAssignments.uvStrainLabCode = validString(area.assignments.uvStrainLabCode, 60);
    }
    if (area.assignments.uvPcaLotNumber) {
      cleanAssignments.uvPcaLotNumber = validString(area.assignments.uvPcaLotNumber, 60);
    }
    if (area.assignments.uvFrequency) {
      cleanAssignments.uvFrequency = validString(area.assignments.uvFrequency, 160);
    }
    if (area.assignments.uvEquipmentId) {
      cleanAssignments.uvEquipmentId = validString(area.assignments.uvEquipmentId, 64);
    }
    if (area.assignments.uvEquipmentCode) {
      cleanAssignments.uvEquipmentCode = validString(area.assignments.uvEquipmentCode, 40);
    }
    if (area.assignments.uvEquipmentName) {
      cleanAssignments.uvEquipmentName = validString(area.assignments.uvEquipmentName, 120);
    }
    if (area.assignments.uvPerformerId) {
      cleanAssignments.uvPerformerId = validString(area.assignments.uvPerformerId, 64);
    }
    if (area.assignments.uvPerformerName) {
      cleanAssignments.uvPerformerName = validString(area.assignments.uvPerformerName, 100);
    }
    if (area.assignments.uvApproverId) {
      cleanAssignments.uvApproverId = validString(area.assignments.uvApproverId, 64);
    }
    if (area.assignments.uvApproverName) {
      cleanAssignments.uvApproverName = validString(area.assignments.uvApproverName, 100);
    }
    if (area.assignments.uvAcceptanceCriteria) {
      cleanAssignments.uvAcceptanceCriteria = validString(
        area.assignments.uvAcceptanceCriteria,
        ACCEPTANCE_CRITERIA_MAX_LENGTH
      );
    }
    if (Object.keys(cleanAssignments).length > 0) {
      payload.assignments = cleanAssignments;
    }
  }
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
  const categories = Array.isArray(std.categories)
    ? Array.from(new Set(std.categories.filter((c) => VALID_CATEGORIES.has(c))))
    : [];
  const parameters = Array.isArray(std.parameters)
    ? std.parameters.map((p) => validString(p, 60)).filter(Boolean)
    : [];
  const areaIds = Array.isArray(std.areaIds)
    ? std.areaIds.map((id) => validString(id, 64)).filter(Boolean)
    : [];
  return sanitizeCatalogPayload({
    labType: std.labType === 'chem' ? 'chem' : 'micro',
    ...(std.laboCode && ALL_LABO_CODES.includes(std.laboCode) ? { laboCode: std.laboCode } : {}),
    category: VALID_CATEGORIES.has(std.category) ? std.category : 'temp_rh',
    ...(categories.length > 0 ? { categories } : {}),
    formCode: nonEmptyString(std.formCode, 'BM-FEC-001', 40),
    sopRef: validString(std.sopRef, 120),
    parameterName: nonEmptyString(std.parameterName, std.formCode || 'Ngưỡng kiểm soát', 160),
    ...(parameters.length > 0 ? { parameters } : {}),
    zoneScope: validString(std.zoneScope, 200),
    ...(areaIds.length > 0 ? { areaIds } : {}),
    acceptanceCriteria: validString(std.acceptanceCriteria, 300),
    frequency: validString(std.frequency, 160),
    exceedanceAction: validString(std.exceedanceAction, 400),
  });
}

export function buildPublishRecordCatalogPayload(record: PublishRecord): Record<string, unknown> {
  return sanitizeCatalogPayload({
    targetChannel: record.targetChannel || 'internal_web',
    scope: record.scope || 'all',
    publishedBy: validString(record.publishedBy, 100),
    publishedAtIso: validString(record.publishedAtIso, 40),
    shareUrl: validString(record.shareUrl, 240),
    notes: validString(record.notes, 300),
    logsCount: Number(record.snapshotCounts?.logs || 0),
    capasCount: Number(record.snapshotCounts?.capas || 0),
    areasCount: Number(record.snapshotCounts?.areas || 0),
    equipmentCount: Number(record.snapshotCounts?.equipment || 0),
    personnelCount: Number(record.snapshotCounts?.personnel || 0),
  });
}

export function buildSheetsLinkCatalogPayload(config: SheetsLinkConfig): Record<string, unknown> {
  return sanitizeCatalogPayload({
    spreadsheetId: validString(config.spreadsheetId, 128),
    spreadsheetUrl: validString(config.spreadsheetUrl, 260),
    selectedSheetName: validString(config.selectedSheetName, 80),
    availableSheets: Array.isArray(config.availableSheets)
      ? config.availableSheets.slice(0, 12).map((s) => validString(s, 80))
      : [],
    lastSyncedAtIso: validString(config.lastSyncedAtIso, 40),
    lastSyncSummary: validString(config.lastSyncSummary, 200),
  });
}

export function buildRoleMatrixCatalogPayload(
  matrix: RolePermissionsMatrix
): Record<string, unknown> {
  const safe = sanitizeRolePermissionsMatrix(matrix);
  return sanitizeCatalogPayload({
    admin: safe.admin,
    lab_manager: safe.lab_manager,
    qa_manager: safe.qa_manager,
    labo_head: safe.labo_head,
    analyst: safe.analyst,
    viewer: safe.viewer,
  });
}

export function buildDeletedDefaultsCatalogPayload(
  deleted: DeletedDefaultIds
): Record<string, unknown> {
  const safe = sanitizeDeletedDefaultIds(deleted);
  return sanitizeCatalogPayload({
    areas: safe.areas,
    equipment: safe.equipment,
    personnel: safe.personnel,
    standards: safe.standards,
    publishRecords: safe.publishRecords,
    accessPolicies: safe.accessPolicies,
  });
}

function clampInt(val: unknown, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function clampNumber(val: unknown, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function buildSavedReportCreateData(
  report: SavedReport,
  uid: string
): Record<string, unknown> {
  const labScope =
    report.labScope === 'micro' || report.labScope === 'chem' ? report.labScope : 'all';
  return {
    id: report.id,
    ownerId: uid,
    title: nonEmptyString(report.title, 'Báo cáo tuân thủ FEC', 160),
    periodLabel: nonEmptyString(report.periodLabel, 'Kỳ hiện tại', 80),
    labScope,
    totalRecords: clampInt(report.totalRecords, 0, 100000),
    passRecords: clampInt(report.passRecords, 0, 100000),
    failRecords: clampInt(report.failRecords, 0, 100000),
    openCapas: clampInt(report.openCapas, 0, 100000),
    complianceRate: clampNumber(report.complianceRate, 0, 100),
    preparedBy: nonEmptyString(report.preparedBy, 'Trưởng Labo', 100),
  };
}

export interface BuildSyncPlanInput {
  uid: string;
  userEmail: string | null | undefined;
  registry: ExistingCloudRegistry;
  areas?: LabAreaConfig[];
  equipment?: LabEquipmentItem[];
  personnel?: LabPersonnelItem[];
  standards?: CatalogStandardItem[];
  publishRecords?: PublishRecord[];
  rolePermissionsMatrix?: RolePermissionsMatrix;
  sheetsConfig?: SheetsLinkConfig | null;
  deletedDefaultIds?: DeletedDefaultIds;
  reports?: SavedReport[];
  logs?: MonitoringLog[];
  capas?: CapaTicket[];
  accessPolicies?: AccessPolicy[];
  /** When true, generates deleteOps for cloud documents no longer present in the target dataset */
  overwrite?: boolean;
  nowIso?: string;
}

/**
 * Builds a two-phase Firestore write plan (plus optional overwrite deleteOps) that strictly
 * complies with every rule in firestore.rules:
 * - Uses `update` (omitting immutable `id`, `ownerId`, `itemType`, `logId`, `createdAt`) for existing docs.
 * - Uses `create` (with full schema & non-empty strings) only for new docs.
 * - Never updates `saved_reports` (immutable in firestore.rules: allow update: if false) and omits `updatedAt`.
 * - Restricts non-admin updates to each collection's exact `affectedKeys().hasOnly(...)` allowlist.
 * - Only creates new CAPA tickets whose parent `logId` is guaranteed to exist in Firestore owned by `uid`.
 * - In `overwrite` mode, orders `capa_tickets` deletions before `monitoring_logs` deletions.
 */
export function buildFirestoreSyncPlan(input: BuildSyncPlanInput): FirestoreSyncPlan {
  const { uid, registry } = input;
  const isAdmin =
    typeof input.userEmail === 'string' &&
    input.userEmail.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL;
  const overwrite = Boolean(input.overwrite);
  const nowFallback = (input.nowIso || new Date().toISOString()).slice(0, 16).replace('T', ' ');

  const phase1Ops: FirestoreSyncOp[] = [];
  const phase2CapaOps: FirestoreSyncOp[] = [];
  const deleteOps: FirestoreDeleteOp[] = [];
  let skippedCapasMissingLog = 0;
  let skippedInvalidRecords = 0;

  const seenCatalogIds = new Set<string>();
  const managedCatalogTypes = new Set<CatalogItemType>();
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

  if (input.areas !== undefined) {
    managedCatalogTypes.add('area');
    for (const a of input.areas.slice(0, 50)) {
      addCatalogOp(a.id, 'area', a.code, a.name, buildAreaCatalogPayload(a));
    }
  }

  if (input.equipment !== undefined) {
    managedCatalogTypes.add('equipment');
    for (const eq of input.equipment.slice(0, 50)) {
      addCatalogOp(eq.id, 'equipment', eq.code, eq.name, buildEquipmentCatalogPayload(eq));
    }
  }

  if (input.personnel !== undefined) {
    managedCatalogTypes.add('personnel');
    for (const per of input.personnel.slice(0, 40)) {
      addCatalogOp(per.id, 'personnel', per.code, per.fullName, buildPersonnelCatalogPayload(per));
    }
  }

  if (input.standards !== undefined) {
    managedCatalogTypes.add('standard');
    for (const std of input.standards.slice(0, 60)) {
      addCatalogOp(std.id, 'standard', std.formCode, std.parameterName, buildStandardCatalogPayload(std));
    }
  }

  if (input.publishRecords !== undefined) {
    managedCatalogTypes.add('publish_record');
    for (const pub of input.publishRecords.slice(0, 20)) {
      addCatalogOp(
        pub.id,
        'publish_record',
        pub.version,
        pub.title,
        buildPublishRecordCatalogPayload(pub)
      );
    }
  }

  if (input.rolePermissionsMatrix !== undefined) {
    managedCatalogTypes.add('role_matrix');
    addCatalogOp(
      'role-matrix-primary',
      'role_matrix',
      'RBAC-MATRIX',
      'Ma trận phân quyền chức năng FEC',
      buildRoleMatrixCatalogPayload(input.rolePermissionsMatrix)
    );
  }

  if (input.deletedDefaultIds !== undefined) {
    addCatalogOp(
      DELETED_DEFAULTS_DOC_ID,
      'role_matrix',
      'DELETED-DEFAULTS',
      'Danh sách mã mặc định đã xóa',
      buildDeletedDefaultsCatalogPayload(input.deletedDefaultIds)
    );
  }

  if (input.sheetsConfig !== undefined) {
    managedCatalogTypes.add('sheets_link');
    if (input.sheetsConfig && input.sheetsConfig.spreadsheetId) {
      addCatalogOp(
        'sheets-primary-link',
        'sheets_link',
        'GSHEET-FEC',
        nonEmptyString(input.sheetsConfig.spreadsheetTitle, 'FEC Google Sheets', 120),
        buildSheetsLinkCatalogPayload(input.sheetsConfig)
      );
    }
  }

  // Saved Reports (immutable in firestore.rules: create & delete only, NEVER update, NO updatedAt)
  const seenReportIds = new Set<string>();
  if (input.reports !== undefined) {
    const existingReports = registry.reports || new Map();
    for (const r of input.reports.slice(0, 30)) {
      if (!isValidFirestoreId(r.id) || seenReportIds.has(r.id)) {
        skippedInvalidRecords++;
        continue;
      }
      seenReportIds.add(r.id);
      if (existingReports.has(r.id)) {
        // Already stored on Cloud; saved_reports disallows update so leave untouched
        continue;
      }
      phase1Ops.push({
        collection: 'saved_reports',
        id: r.id,
        mode: 'create',
        omitUpdatedAt: true,
        data: buildSavedReportCreateData(r, uid),
      });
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

  const seenLogIds = new Set<string>();
  if (input.logs !== undefined) {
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

    // In overwrite mode, logs not present in `input.logs` will be deleted, so do not allow
    // new CAPAs to reference logs that are about to be removed.
    if (overwrite) {
      for (const existingLogId of Array.from(ownedCloudLogIds)) {
        if (!seenLogIds.has(existingLogId)) {
          ownedCloudLogIds.delete(existingLogId);
        }
      }
    }
  }

  const seenAccessIds = new Set<string>();
  if (input.accessPolicies !== undefined) {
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
      const assignedCategories = Array.isArray(p.assignedCategories)
        ? Array.from(
            new Set(
              p.assignedCategories.filter((cat): cat is MonitoringCategory =>
                VALID_CATEGORIES.has(cat)
              )
            )
          ).slice(0, 5)
        : [];
      const assignedAreaIds = Array.isArray(p.assignedAreaIds)
        ? Array.from(
            new Set(
              p.assignedAreaIds
                .map((id) => String(id || '').trim())
                .filter((id) => id.length >= 1 && id.length <= 64)
            )
          ).slice(0, 50)
        : [];

      const updateBody: Record<string, unknown> = {
        email,
        displayName,
        personnelCode,
        role,
        allowedLabos,
        assignedCategories,
        assignedAreaIds,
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

  const seenCapaIds = new Set<string>();
  if (input.capas !== undefined) {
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

  // Overwrite mode: delete stale cloud documents that are no longer present in the target dataset.
  // Order: capa_tickets FIRST, then monitoring_logs, saved_reports, catalog_items, access_policies.
  if (overwrite) {
    const canDeleteDoc = (ownerId: string) => ownerId === uid || isAdmin;

    if (input.capas !== undefined) {
      registry.capas.forEach((meta, id) => {
        if (!seenCapaIds.has(id) && canDeleteDoc(meta.ownerId)) {
          deleteOps.push({ collection: 'capa_tickets', id });
        }
      });
    }

    if (input.logs !== undefined) {
      registry.logs.forEach((meta, id) => {
        if (!seenLogIds.has(id) && canDeleteDoc(meta.ownerId)) {
          deleteOps.push({ collection: 'monitoring_logs', id });
        }
      });
    }

    if (input.reports !== undefined && registry.reports) {
      registry.reports.forEach((meta, id) => {
        if (!seenReportIds.has(id) && canDeleteDoc(meta.ownerId)) {
          deleteOps.push({ collection: 'saved_reports', id });
        }
      });
    }

    if (managedCatalogTypes.size > 0) {
      registry.catalog.forEach((meta, id) => {
        if (
          id !== DELETED_DEFAULTS_DOC_ID &&
          managedCatalogTypes.has(meta.itemType) &&
          !seenCatalogIds.has(id) &&
          canDeleteDoc(meta.ownerId)
        ) {
          deleteOps.push({ collection: 'catalog_items', id });
        }
      });
    }

    if (input.accessPolicies !== undefined) {
      registry.accessPolicies.forEach((meta, id) => {
        if (!seenAccessIds.has(id) && canDeleteDoc(meta.ownerId)) {
          deleteOps.push({ collection: 'access_policies', id });
        }
      });
    }
  }

  return {
    phase1Ops,
    phase2CapaOps,
    deleteOps,
    skippedCapasMissingLog,
    skippedInvalidRecords,
  };
}

export function summarizeSyncPlan(plan: FirestoreSyncPlan): FirestoreSyncPlanSummary {
  let creates = 0;
  let updates = 0;
  for (const op of plan.phase1Ops) {
    if (op.mode === 'create') creates++;
    else updates++;
  }
  for (const op of plan.phase2CapaOps) {
    if (op.mode === 'create') creates++;
    else updates++;
  }
  const deletes = plan.deleteOps.length;
  return {
    creates,
    updates,
    deletes,
    totalOperations: creates + updates + deletes,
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

