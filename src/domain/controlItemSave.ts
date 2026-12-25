import {
  AirZoneType,
  AreaPersonnelAssignments,
  CustomAirLimits,
  CustomSurfaceLimits,
  CustomTempRhLimits,
  CustomUvLimits,
  LabAreaConfig,
  LaboCode,
  LabType,
  MonitoringCategory,
  SurfaceZoneType,
  TempRhZoneType,
  UvZoneType,
} from './types';
import { validateAreaDraft } from './catalogData';

export type ControlItemSectionKey = 'temp_rh' | 'surface_micro' | 'air_micro' | 'uv_efficacy';

export const CONTROL_ITEM_SECTION_LABELS: Record<ControlItemSectionKey, string> = {
  temp_rh: 'Nhiệt độ & Độ ẩm',
  surface_micro: 'Vi sinh bề mặt',
  air_micro: 'Vi sinh không khí',
  uv_efficacy: 'Hiệu năng đèn UV',
};

const SECTION_ASSIGNMENT_KEYS: Record<
  ControlItemSectionKey,
  readonly (keyof AreaPersonnelAssignments)[]
> = {
  temp_rh: [
    'tempRhFrequency',
    'tempRhEquipmentId',
    'tempRhEquipmentCode',
    'tempRhEquipmentName',
    'tempRhPerformerId',
    'tempRhPerformerName',
    'tempRhApproverId',
    'tempRhApproverName',
    'tempRhExceedanceAction',
  ],
  surface_micro: [
    'surfaceSamplingMethod',
    'surfaceLocationSamplingMethod',
    'surfacePointsPerLocation',
    'surfaceLocationSamplingMethods',
    'surfaceBscSamplingMethods',
    'surfaceParameters',
    'surfaceCustomParameter',
    'surfaceCultureMedia',
    'surfaceParameterThresholds',
    'surfaceLocations',
    'surfaceBscCodes',
    'surfaceLocationConfigs',
    'surfaceFrequency',
    'surfaceEquipmentId',
    'surfaceEquipmentCode',
    'surfaceEquipmentName',
    'surfacePerformerId',
    'surfacePerformerName',
    'surfaceApproverId',
    'surfaceApproverName',
    'surfacePresetId',
    'surfaceAcceptanceCriteria',
    'surfaceExceedanceAction',
  ],
  air_micro: [
    'airSamplingMethod',
    'airLocationSamplingMethod',
    'airPointsPerLocation',
    'airLocationSamplingMethods',
    'airBscSamplingMethods',
    'airParameters',
    'airCustomParameter',
    'airCultureMedia',
    'airParameterThresholds',
    'airLocations',
    'airBscCodes',
    'airLocationConfigs',
    'airFrequency',
    'airEquipmentId',
    'airEquipmentCode',
    'airEquipmentName',
    'airPerformerId',
    'airPerformerName',
    'airApproverId',
    'airApproverName',
    'airAcceptanceCriteria',
    'airExceedanceAction',
  ],
  uv_efficacy: [
    'uvLocations',
    'uvBscCodes',
    'uvStrainAtccCode',
    'uvStrainLabCode',
    'uvPcaLotNumber',
    'uvFrequency',
    'uvEquipmentId',
    'uvEquipmentCode',
    'uvEquipmentName',
    'uvPerformerId',
    'uvPerformerName',
    'uvApproverId',
    'uvApproverName',
    'uvAcceptanceCriteria',
  ],
};

export interface SingleControlItemSavePayload {
  section: ControlItemSectionKey;
  editingAreaId?: string;
  code: string;
  name: string;
  labType: LabType;
  laboCode: LaboCode;
  monitorTemperature?: boolean;
  monitorHumidity?: boolean;
  tempRhZone?: TempRhZoneType;
  customTempRh?: CustomTempRhLimits;
  surfaceZone?: SurfaceZoneType;
  customSurface?: CustomSurfaceLimits;
  airZone?: AirZoneType;
  customAir?: CustomAirLimits;
  uvZone?: UvZoneType;
  customUv?: CustomUvLimits;
  sectionAssignments: Partial<AreaPersonnelAssignments>;
}

const CATEGORY_ORDER: MonitoringCategory[] = [
  'temp_rh',
  'surface_micro',
  'air_micro',
  'uv_efficacy',
  'chem_comfort',
];

function stripSectionAssignmentKeys(
  existing: AreaPersonnelAssignments | undefined,
  section: ControlItemSectionKey
): AreaPersonnelAssignments {
  const next: AreaPersonnelAssignments = { ...(existing || {}) };
  for (const key of SECTION_ASSIGNMENT_KEYS[section]) {
    delete next[key];
  }
  return next;
}

function mergeSectionCategories(
  existingCategories: MonitoringCategory[] | undefined,
  section: ControlItemSectionKey
): MonitoringCategory[] {
  const set = new Set<MonitoringCategory>(existingCategories || []);
  set.add(section);
  return CATEGORY_ORDER.filter((cat) => set.has(cat));
}

export function findTargetAreaForSingleItemSave(
  areas: readonly LabAreaConfig[],
  editingAreaId: string | undefined,
  code: string
): LabAreaConfig | undefined {
  if (editingAreaId) {
    const byId = areas.find((a) => a.id === editingAreaId);
    if (byId) return byId;
  }
  const normalizedCode = code.trim().toUpperCase();
  if (!normalizedCode) return undefined;
  return areas.find((a) => a.code.trim().toUpperCase() === normalizedCode);
}

/**
 * Merges a single control item's configuration (`temp_rh`, `surface_micro`, `air_micro`,
 * or `uv_efficacy`) into an existing area (preserving all other control items) or creates
 * a new area containing only that control item, then validates the result.
 */
export function mergeSingleControlItemIntoArea(
  payload: SingleControlItemSavePayload,
  allAreas: LabAreaConfig[]
): { ok: true; area: LabAreaConfig; isUpdate: boolean } | { ok: false; error: string } {
  const trimmedCode = payload.code.trim();
  const trimmedName = payload.name.trim();
  if (!trimmedCode || !trimmedName) {
    return {
      ok: false,
      error: 'Vui lòng chọn Mã khu vực và Khu vực trước khi lưu hạng mục kiểm soát.',
    };
  }

  if (payload.section === 'temp_rh') {
    const monTemp = Boolean(payload.monitorTemperature);
    const monRh = Boolean(payload.monitorHumidity);
    if (!monTemp && !monRh) {
      return {
        ok: false,
        error: 'Vui lòng bật ít nhất Nhiệt độ hoặc Độ ẩm trước khi lưu hạng mục này.',
      };
    }
    if (!payload.customTempRh) {
      return {
        ok: false,
        error: 'Vui lòng nhập giá trị số hợp lệ cho Ngưỡng Nhiệt độ & Độ ẩm.',
      };
    }
  }

  const existing = findTargetAreaForSingleItemSave(allAreas, payload.editingAreaId, trimmedCode);

  const mergedCategories = mergeSectionCategories(existing?.categories, payload.section);

  // Preserve all other sections' assignments, replacing only the saved section's keys
  const preservedAssignments = stripSectionAssignmentKeys(existing?.assignments, payload.section);
  const mergedAssignments: AreaPersonnelAssignments = {
    ...preservedAssignments,
  };
  for (const key of SECTION_ASSIGNMENT_KEYS[payload.section]) {
    const val = payload.sectionAssignments[key];
    if (val !== undefined) {
      (mergedAssignments as Record<string, unknown>)[key] = val;
    }
  }

  const draft: Parameters<typeof validateAreaDraft>[0] = {
    id: existing?.id,
    code: trimmedCode,
    name: trimmedName,
    labType: payload.labType,
    laboCode: payload.laboCode,
    categories: mergedCategories,
    monitorTemperature:
      payload.section === 'temp_rh'
        ? Boolean(payload.monitorTemperature)
        : existing?.categories.includes('temp_rh')
          ? existing.monitorTemperature !== false
          : false,
    monitorHumidity:
      payload.section === 'temp_rh'
        ? Boolean(payload.monitorHumidity)
        : existing?.categories.includes('temp_rh')
          ? existing.monitorHumidity !== false
          : false,
    tempRhZone:
      payload.section === 'temp_rh'
        ? payload.tempRhZone ?? existing?.tempRhZone ?? 'micro_testing'
        : existing?.tempRhZone,
    surfaceZone:
      payload.section === 'surface_micro'
        ? payload.surfaceZone ?? existing?.surfaceZone ?? 'processing'
        : existing?.surfaceZone,
    airZone:
      payload.section === 'air_micro'
        ? payload.airZone ?? existing?.airZone ?? 'processing'
        : existing?.airZone,
    uvZone:
      payload.section === 'uv_efficacy'
        ? payload.uvZone ?? existing?.uvZone ?? 'uv_standard'
        : existing?.uvZone,
    chemPressureZone: existing?.chemPressureZone,
    customTempRh:
      payload.section === 'temp_rh' ? payload.customTempRh : existing?.customTempRh,
    customSurface:
      payload.section === 'surface_micro' ? payload.customSurface : existing?.customSurface,
    customAir:
      payload.section === 'air_micro' ? payload.customAir : existing?.customAir,
    customUv:
      payload.section === 'uv_efficacy' ? payload.customUv : existing?.customUv,
    ...(Object.keys(mergedAssignments).length > 0 ? { assignments: mergedAssignments } : {}),
  };

  const validated = validateAreaDraft(draft, allAreas);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  return {
    ok: true,
    area: validated.area,
    isUpdate: Boolean(existing),
  };
}
