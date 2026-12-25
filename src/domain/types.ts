export type LabType = 'micro' | 'chem';

export type LaboCode = 'VSCĐ' | 'SHPT' | 'HCCĐ' | 'PTTP';

export type MonitoringCategory =
  | 'temp_rh'
  | 'surface_micro'
  | 'air_micro'
  | 'uv_efficacy'
  | 'chem_comfort';

export type ComplianceStatus = 'pass' | 'fail';

export type CapaStatus = 'open' | 'in_progress' | 'retesting' | 'closed';

export type CapaSeverity = 'high' | 'critical';

export type TempRhZoneType =
  | 'micro_testing'
  | 'storage_media_chem'
  | 'chem_balance_instrument'
  | 'chem_testing'
  | 'chem_storage';

export type SurfaceZoneType = 'bsc' | 'processing' | 'other';
export type SurfaceMethod = 'contact_plate' | 'swab' | 'gauze';

export type AirZoneType = 'bsc' | 'processing' | 'other';
export type AirMethod = 'settle_plate' | 'air_sampler' | 'dna_check';

export type ChemPressureZone = 'negative_chem_lab' | 'positive_balance_room';

export type UvZoneType = 'uv_standard' | 'uv_bsc' | 'uv_strict';

export type MassZoneType =
  | 'analytical_balance'
  | 'precision_balance'
  | 'technical_balance'
  | 'moisture_balance';

export type OvenTempZoneType =
  | 'incubator_30'
  | 'incubator_37'
  | 'incubator_44'
  | 'drying_oven_105'
  | 'sterilizing_oven_170'
  | 'fridge_2_8'
  | 'freezer_neg20';

export interface CustomTempRhLimits {
  minTempC?: number | null;
  maxTempC: number;
  minRhPct?: number | null;
  maxRhPct: number;
  maxRhStrict?: boolean;
}

export interface CustomSurfaceLimits {
  maxTpcCfu: number;
  maxMoldCfu: number;
  strictLess?: boolean;
}

export interface CustomAirLimits {
  settleMaxTpc: number;
  samplerMaxTpc: number;
  maxMold: number;
  strictLess?: boolean;
}

export interface CustomUvLimits {
  minReductionPct: number;
  maxLampHours?: number | null;
}

export interface CustomMassLimits {
  maxTolerance: number;
  unit: 'g' | 'mg';
  checkWeightG?: number | null;
}

export interface CustomOvenTempLimits {
  targetTempC?: number | null;
  minTempC: number;
  maxTempC: number;
}

export type SamplingLocationKind = 'bsc' | 'other';

export interface SamplingLocationConfig {
  id: string;
  kind: SamplingLocationKind;
  code: string;
  note?: string;
  samplingMethod?: string;
  pointsPerLocation?: number;
  pointLabels?: string[];
  acceptancePresetId?: string;
}

export interface AreaPersonnelAssignments {
  performerId?: string;
  performerName?: string;
  supervisorId?: string;
  supervisorName?: string;
  approverId?: string;
  approverName?: string;
  tempRhFrequency?: string;
  tempRhEquipmentId?: string;
  tempRhEquipmentCode?: string;
  tempRhEquipmentName?: string;
  tempRhPerformerId?: string;
  tempRhPerformerName?: string;
  tempRhApproverId?: string;
  tempRhApproverName?: string;
  tempRhExceedanceAction?: string;
  surfaceSamplingMethod?: string;
  surfaceLocationSamplingMethod?: string;
  surfacePointsPerLocation?: number;
  surfaceLocationSamplingMethods?: Record<string, string>;
  surfaceBscSamplingMethods?: Record<string, string>;
  surfaceParameters?: string[];
  surfaceCustomParameter?: string;
  surfaceCultureMedia?: Record<string, string>;
  surfaceParameterThresholds?: Record<string, string>;
  surfaceLocations?: string[];
  surfaceBscCodes?: string[];
  surfaceLocationConfigs?: SamplingLocationConfig[];
  surfaceFrequency?: string;
  surfaceEquipmentId?: string;
  surfaceEquipmentCode?: string;
  surfaceEquipmentName?: string;
  surfacePerformerId?: string;
  surfacePerformerName?: string;
  surfaceApproverId?: string;
  surfaceApproverName?: string;
  surfacePresetId?: string;
  surfaceAcceptanceCriteria?: string;
  surfaceExceedanceAction?: string;
  airSamplingMethod?: string;
  airLocationSamplingMethod?: string;
  airPointsPerLocation?: number;
  airLocationSamplingMethods?: Record<string, string>;
  airBscSamplingMethods?: Record<string, string>;
  airParameters?: string[];
  airCustomParameter?: string;
  airCultureMedia?: Record<string, string>;
  airParameterThresholds?: Record<string, string>;
  airLocations?: string[];
  airBscCodes?: string[];
  airLocationConfigs?: SamplingLocationConfig[];
  airFrequency?: string;
  airEquipmentId?: string;
  airEquipmentCode?: string;
  airEquipmentName?: string;
  airPerformerId?: string;
  airPerformerName?: string;
  airApproverId?: string;
  airApproverName?: string;
  airAcceptanceCriteria?: string;
  airExceedanceAction?: string;
  uvLocations?: string[];
  uvBscCodes?: string[];
  uvStrainAtccCode?: string;
  uvStrainLabCode?: string;
  uvPcaLotNumber?: string;
  uvFrequency?: string;
  uvEquipmentId?: string;
  uvEquipmentCode?: string;
  uvEquipmentName?: string;
  uvPerformerId?: string;
  uvPerformerName?: string;
  uvApproverId?: string;
  uvApproverName?: string;
  uvAcceptanceCriteria?: string;
}

export interface LabAreaConfig {
  id: string;
  name: string;
  labType: LabType;
  laboCode?: LaboCode;
  categories: MonitoringCategory[];
  monitorTemperature?: boolean;
  monitorHumidity?: boolean;
  monitorMass?: boolean;
  monitorOvenTemp?: boolean;
  tempRhZone?: TempRhZoneType;
  surfaceZone?: SurfaceZoneType;
  airZone?: AirZoneType;
  uvZone?: UvZoneType;
  massZone?: MassZoneType;
  ovenTempZone?: OvenTempZoneType;
  chemPressureZone?: ChemPressureZone;
  customTempRh?: CustomTempRhLimits;
  customSurface?: CustomSurfaceLimits;
  customAir?: CustomAirLimits;
  customUv?: CustomUvLimits;
  customMass?: CustomMassLimits;
  customOvenTemp?: CustomOvenTempLimits;
  assignments?: AreaPersonnelAssignments;
  code: string;
}

export interface TempRhInput {
  areaId: string;
  areaName: string;
  labType: LabType;
  zoneType: TempRhZoneType;
  temperatureC: number;
  humidityPct: number;
  shift: 'morning' | 'afternoon';
  equipmentCode: string;
  customLimits?: CustomTempRhLimits;
  monitorTemperature?: boolean;
  monitorHumidity?: boolean;
}

export interface EquipmentTempInput {
  areaId: string;
  areaName: string;
  equipmentCode: string;
  temperatureC: number;
  minTempC: number;
  maxTempC: number;
  shift: 'morning' | 'afternoon';
}

export interface SurfaceMicroInput {
  areaId: string;
  areaName: string;
  zoneType: SurfaceZoneType;
  method: SurfaceMethod;
  samplePoints: number;
  tpcCfuPerCm2: number;
  yeastMoldCfuPerCm2: number;
  pathogenOrDnaDetected: boolean;
  disinfectionRef: string;
  blankCfu?: number;
  customLimits?: CustomSurfaceLimits;
}

export interface AirMicroInput {
  areaId: string;
  areaName: string;
  zoneType: AirZoneType;
  method: AirMethod;
  blankCfu: number;
  tpcCount: number;
  yeastMoldCount: number;
  pathogenOrDnaDetected: boolean;
  exposureMinutes: number;
  customLimits?: CustomAirLimits;
}

export interface UvEfficacyInput {
  areaId: string;
  areaName: string;
  lampCode: string;
  strainLot: string;
  strainAtccCode?: string;
  strainLabCode?: string;
  pcaLotNumber?: string;
  controlPlate1: number;
  controlPlate2: number;
  uvPlate1: number;
  uvPlate2: number;
  exposureMinutes: number;
  lampHoursUsed: number;
  uvZone?: UvZoneType;
  customLimits?: CustomUvLimits;
}

export interface ChemComfortInput {
  areaId: string;
  areaName: string;
  pressureZone: ChemPressureZone;
  fumeHoodVelocityMs: number;
  differentialPressurePa: number;
  illuminanceLux: number;
  waterConductivityUsCm: number;
  sashHeightCm: number;
}

export interface EvaluationResult {
  status: ComplianceStatus;
  formCode: string;
  summaryText: string;
  thresholdText: string;
  violationDetails: string;
  recommendedActions: string[];
  severity: CapaSeverity;
  computedMetrics: Record<string, number | string | boolean>;
}

export interface MonitoringLog {
  id: string;
  ownerId: string;
  labType: LabType;
  category: MonitoringCategory;
  formCode: string;
  areaId: string;
  areaName: string;
  recordedAt: string;
  recordedBy: string;
  status: ComplianceStatus;
  summaryText: string;
  thresholdText: string;
  violationDetails: string;
  notes: string;
  metrics: Record<string, number | string | boolean>;
  capaId: string;
}

export interface CapaTicket {
  id: string;
  ownerId: string;
  logId: string;
  labType: LabType;
  category: MonitoringCategory;
  formCode: string;
  areaName: string;
  severity: CapaSeverity;
  status: CapaStatus;
  deviationSummary: string;
  recommendedAction: string;
  selectedAction: string;
  rootCause: string;
  retestResult: string;
  assignee: string;
  verifiedBy: string;
  dueDate: string;
  closedAt: string;
  createdAtIso: string;
}

export interface SavedReport {
  id: string;
  ownerId: string;
  title: string;
  periodLabel: string;
  labScope: 'all' | LabType;
  totalRecords: number;
  passRecords: number;
  failRecords: number;
  openCapas: number;
  complianceRate: number;
  preparedBy: string;
  createdAtIso: string;
}

export interface ComplianceSummary {
  totalRecords: number;
  passRecords: number;
  failRecords: number;
  complianceRate: number;
  microTotal: number;
  microPassRate: number;
  chemTotal: number;
  chemPassRate: number;
  openCapas: number;
  criticalOpenCapas: number;
  closedCapas: number;
  byCategory: Record<
    MonitoringCategory,
    { total: number; pass: number; fail: number; rate: number }
  >;
}

export type EquipmentCalibrationStatus = 'valid' | 'due_soon' | 'expired';

export type EquipmentKind =
  | 'thermo_hygrometer'
  | 'uv_lamp'
  | 'bsc_cabinet'
  | 'fume_hood'
  | 'air_sampler'
  | 'anemometer'
  | 'conductivity_meter';

export interface LabEquipmentItem {
  id: string;
  code: string;
  name: string;
  labType: LabType;
  equipmentKind: EquipmentKind;
  areaId: string;
  areaName: string;
  calibrationCert: string;
  calibrationDueDate: string; // YYYY-MM-DD
  notes: string;
}

export type ActivePersonnelRole = 'head_of_dept' | 'deputy_head' | 'labo_head' | 'staff';

export type PersonnelRole =
  | ActivePersonnelRole
  | 'analyst'
  | 'lab_manager'
  | 'qa_manager';

export type PersonnelScope = LaboCode | 'all' | LabType;

export interface LabPersonnelItem {
  id: string;
  code: string;
  fullName: string;
  role: PersonnelRole;
  labScope: PersonnelScope;
  labScopes?: LaboCode[];
  qualification: string;
  active: boolean;
}

export interface CatalogStandardItem {
  id: string;
  labType: LabType;
  laboCode?: LaboCode;
  category: MonitoringCategory;
  categories?: MonitoringCategory[];
  formCode: string;
  sopRef: string;
  parameterName: string;
  parameters?: string[];
  zoneScope: string;
  areaIds?: string[];
  acceptanceCriteria: string;
  frequency: string;
  exceedanceAction: string;
}

export type AppTab =
  | 'dashboard'
  | 'monitoring'
  | 'capa'
  | 'reports'
  | 'catalog'
  | 'sop'
  | 'backup'
  | 'sheets'
  | 'access';

export type AccessRole = 'admin' | 'lab_manager' | 'qa_manager' | 'labo_head' | 'analyst' | 'viewer';

export interface AccessPolicy {
  id: string;
  email: string;
  displayName: string;
  personnelCode: string;
  role: AccessRole;
  allowedLabos: LaboCode[];
  assignedCategories?: MonitoringCategory[];
  assignedAreaIds?: string[];
  active: boolean;
  notes: string;
  updatedAtIso: string;
}

export type PermissionKey =
  | 'canRecordLogs'
  | 'canDeleteLogs'
  | 'canUpdateCapa'
  | 'canCloseCapa'
  | 'canManageCatalog'
  | 'canExportReports'
  | 'canSyncSheets'
  | 'canBackupPublish'
  | 'canManageAccess';

export type RolePermissionFlags = Record<PermissionKey, boolean>;
export type RolePermissionsMatrix = Record<AccessRole, RolePermissionFlags>;

export interface EffectivePermissions extends RolePermissionFlags {
  role: AccessRole;
  roleLabel: string;
  allowedLabos: LaboCode[];
  assignedCategories: MonitoringCategory[];
  assignedAreaIds: string[];
  assignedEmail?: string;
  assignedDisplayName?: string;
}

export interface PublishRecord {
  id: string;
  version: string;
  title: string;
  targetChannel: 'internal_web' | 'iso_audit_pack' | 'github_release';
  scope: 'all' | LabType;
  publishedBy: string;
  publishedAtIso: string;
  shareUrl: string;
  notes: string;
  snapshotCounts: {
    logs: number;
    capas: number;
    areas: number;
    equipment: number;
    personnel: number;
  };
}

export interface SheetsLinkConfig {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  selectedSheetName: string;
  availableSheets: string[];
  lastSyncedAtIso: string;
  lastSyncSummary: string;
}

export interface FecBackupBundle {
  schemaVersion: 'fec.v2';
  exportedAtIso: string;
  exportedBy: string;
  appName: 'FEC';
  counts: {
    logs: number;
    capas: number;
    reports: number;
    areas: number;
    equipment: number;
    personnel: number;
    accessPolicies: number;
    publishRecords: number;
    standards?: number;
  };
  data: {
    logs: MonitoringLog[];
    capas: CapaTicket[];
    reports: SavedReport[];
    areas: LabAreaConfig[];
    equipment: LabEquipmentItem[];
    personnel: LabPersonnelItem[];
    standards?: CatalogStandardItem[];
    accessPolicies: AccessPolicy[];
    publishRecords: PublishRecord[];
  };
}


