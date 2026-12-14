import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Edit3,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  ACTIVE_PERSONNEL_ROLES,
  ACTIVE_PERSONNEL_SCOPES,
  EQUIPMENT_KIND_LABELS,
  evaluateCalibrationStatus,
  findAreaCodeConflict,
  findDuplicateAreaCodes,
  findDuplicateEquipmentCodes,
  findDuplicatePersonnelCodes,
  findEquipmentCodeConflict,
  findPersonnelCodeConflict,
  formatAreaCategoryLabels,
  normalizeAreaCodeKey,
  formatPersonnelResponsibilities,
  formatPersonnelScopeLabel,
  generateAreasCsv,
  generateEquipmentCsv,
  generatePersonnelCsv,
  generateStandardsCsv,
  inferLaboFromAreaCode,
  ISO_STANDARDS_CATALOG,
  normalizePersonnelRole,
  parsePersonnelResponsibilities,
  PERSONNEL_RESPONSIBILITY_OPTIONS,
  PERSONNEL_ROLE_LABELS,
  PersonnelResponsibility,
  personnelScopeMatchesLabFilter,
  PRESET_AREA_CODES,
  PRESET_AREA_NAMES,
  PRESET_PERSONNEL_CODES,
  PRESET_STANDARD_LAB_SCOPES,
  PRESET_STANDARD_LABOS,
  PRESET_STANDARD_PARAMETERS,
  resolvePersonnelLabScopes,
  sortPersonnelByCodeAsc,
  validateAreaDraft,
  validateEquipmentDraft,
  validatePersonnelDraft,
  validateStandardDraft,
} from '../domain/catalogData';
import {
  ACTIVE_MONITORING_CATEGORIES,
  CATEGORY_LABELS,
  formatAirLimitsShort,
  formatMassLimitsShort,
  formatOvenTempLimitsShort,
  formatSurfaceLimitsShort,
  formatTempRhLimitsShort,
  formatUvLimitsShort,
  getDefaultAirLimits,
  getDefaultMassLimits,
  getDefaultOvenTempLimits,
  getDefaultSurfaceLimits,
  getDefaultTempRhLimits,
  getDefaultUvLimits,
  LAB_TYPE_LABELS,
} from '../domain/isoRules';
import { stripVietnameseDiacritics } from '../domain/vietnameseTelex';
import {
  AirZoneType,
  CatalogStandardItem,
  ChemPressureZone,
  CustomAirLimits,
  CustomMassLimits,
  CustomOvenTempLimits,
  CustomSurfaceLimits,
  CustomTempRhLimits,
  CustomUvLimits,
  EquipmentKind,
  LabAreaConfig,
  LabEquipmentItem,
  LaboCode,
  LabPersonnelItem,
  LabType,
  MassZoneType,
  MonitoringCategory,
  OvenTempZoneType,
  PersonnelRole,
  SurfaceZoneType,
  TempRhZoneType,
  UvZoneType,
} from '../domain/types';

export type CatalogTab = 'areas' | 'equipment' | 'standards' | 'personnel';

interface DataCatalogViewProps {
  areas: LabAreaConfig[];
  equipment: LabEquipmentItem[];
  personnel: LabPersonnelItem[];
  standards?: CatalogStandardItem[];
  initialSubTab?: CatalogTab;
  onUpsertArea: (area: LabAreaConfig) => Promise<void>;
  onDeleteArea: (areaId: string) => Promise<void>;
  onUpsertEquipment: (item: LabEquipmentItem) => Promise<void>;
  onDeleteEquipment: (itemId: string) => Promise<void>;
  onUpsertPersonnel: (person: LabPersonnelItem) => Promise<void>;
  onDeletePersonnel: (personId: string) => Promise<void>;
  onUpsertStandard?: (standard: CatalogStandardItem) => Promise<void>;
  onDeleteStandard?: (standardId: string) => Promise<void>;
  onResetStandards?: () => Promise<void>;
  canManageCatalog?: boolean;
  onQuickMonitorArea: (category: MonitoringCategory, areaId: string) => void;
}

const ALL_CATEGORIES: MonitoringCategory[] = ACTIVE_MONITORING_CATEGORIES;

const AREA_CATEGORY_CHECKBOX_LABELS: Record<MonitoringCategory, string> = {
  temp_rh: CATEGORY_LABELS.temp_rh,
  surface_micro: 'Vi sinh bề mặt',
  air_micro: 'Vi sinh không khí',
  uv_efficacy: 'Hiệu năng đèn UV',
  chem_comfort: CATEGORY_LABELS.chem_comfort,
};

function downloadCsvFile(content: string, filename: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function DataCatalogView({
  areas,
  equipment,
  personnel,
  standards = ISO_STANDARDS_CATALOG,
  initialSubTab = 'areas',
  onUpsertArea,
  onDeleteArea,
  onUpsertEquipment,
  onDeleteEquipment,
  onUpsertPersonnel,
  onDeletePersonnel,
  onUpsertStandard,
  onDeleteStandard,
  onResetStandards,
  canManageCatalog = true,
  onQuickMonitorArea,
}: DataCatalogViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<CatalogTab>(initialSubTab);

  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);
  const [labFilter, setLabFilter] = useState<'all' | LabType>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>('');
  const [statusNotice, setStatusNotice] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  // Area form state
  const [editingAreaId, setEditingAreaId] = useState<string | undefined>(undefined);
  const [areaCode, setAreaCode] = useState<string>('');
  const [areaName, setAreaName] = useState<string>('');
  const [areaLabo, setAreaLabo] = useState<LaboCode>('VSCĐ');
  const [areaLabType, setAreaLabType] = useState<LabType>('micro');
  const [areaCategories, setAreaCategories] = useState<MonitoringCategory[]>(['temp_rh']);
  const [areaMonitorTemp, setAreaMonitorTemp] = useState<boolean>(true);
  const [areaMonitorRh, setAreaMonitorRh] = useState<boolean>(true);
  const [areaMonitorMass, setAreaMonitorMass] = useState<boolean>(false);
  const [areaMonitorOvenTemp, setAreaMonitorOvenTemp] = useState<boolean>(false);
  const [areaTempZone, setAreaTempZone] = useState<TempRhZoneType>('micro_testing');
  const [areaSurfaceZone, setAreaSurfaceZone] = useState<SurfaceZoneType>('processing');
  const [areaAirZone, setAreaAirZone] = useState<AirZoneType>('processing');
  const [areaUvZone, setAreaUvZone] = useState<UvZoneType>('uv_standard');
  const [areaMassZone, setAreaMassZone] = useState<MassZoneType>('technical_balance');
  const [areaOvenTempZone, setAreaOvenTempZone] = useState<OvenTempZoneType>('incubator_37');
  const [areaPressureZone, setAreaPressureZone] = useState<ChemPressureZone>('negative_chem_lab');
  const [editingTempLimits, setEditingTempLimits] = useState<boolean>(false);
  const [customTempLimits, setCustomTempLimits] = useState<CustomTempRhLimits | null>(null);
  const [editingSurfaceLimits, setEditingSurfaceLimits] = useState<boolean>(false);
  const [customSurfaceLimits, setCustomSurfaceLimits] = useState<CustomSurfaceLimits | null>(null);
  const [editingAirLimits, setEditingAirLimits] = useState<boolean>(false);
  const [customAirLimits, setCustomAirLimits] = useState<CustomAirLimits | null>(null);
  const [editingUvLimits, setEditingUvLimits] = useState<boolean>(false);
  const [customUvLimits, setCustomUvLimits] = useState<CustomUvLimits | null>(null);
  const [editingMassLimits, setEditingMassLimits] = useState<boolean>(false);
  const [customMassLimits, setCustomMassLimits] = useState<CustomMassLimits | null>(null);
  const [editingOvenTempLimits, setEditingOvenTempLimits] = useState<boolean>(false);
  const [customOvenTempLimits, setCustomOvenTempLimits] = useState<CustomOvenTempLimits | null>(null);
  const [activeThresholdTab, setActiveThresholdTab] = useState<
    'temp_rh' | 'surface' | 'air' | 'uv' | 'mass' | 'oven'
  >('temp_rh');

  // Equipment form state
  const [editingEqId, setEditingEqId] = useState<string | undefined>(undefined);
  const [eqCode, setEqCode] = useState<string>('');
  const [eqName, setEqName] = useState<string>('');
  const [eqLabType, setEqLabType] = useState<LabType>('micro');
  const [eqKind, setEqKind] = useState<EquipmentKind>('thermo_hygrometer');
  const [eqAreaId, setEqAreaId] = useState<string>(areas[0]?.id || '');
  const [eqCert, setEqCert] = useState<string>('');
  const [eqDueDate, setEqDueDate] = useState<string>('2027-06-30');
  const [eqNotes, setEqNotes] = useState<string>('');

  // Personnel form state
  const [editingPerId, setEditingPerId] = useState<string | undefined>(undefined);
  const [perCode, setPerCode] = useState<string>('-');
  const [perName, setPerName] = useState<string>('');
  const [perRole, setPerRole] = useState<PersonnelRole>('staff');
  const [perScopes, setPerScopes] = useState<LaboCode[]>(['VSCĐ']);
  const [perResponsibilities, setPerResponsibilities] = useState<PersonnelResponsibility[]>([
    'Kiểm soát FEC',
  ]);
  const [perActive, setPerActive] = useState<boolean>(true);

  // Standard / Threshold form state
  const [editingStdId, setEditingStdId] = useState<string | undefined>(undefined);
  const [stdFormCode, setStdFormCode] = useState<string>('');
  const [stdSopRef, setStdSopRef] = useState<string>('');
  const [stdLabo, setStdLabo] = useState<LaboCode>('VSCĐ');
  const [stdLabType, setStdLabType] = useState<LabType>('micro');
  const [stdCategory, setStdCategory] = useState<MonitoringCategory>('temp_rh');
  const [stdParamName, setStdParamName] = useState<string>('');
  const [stdZoneScope, setStdZoneScope] = useState<string>('Sinh học');
  const [stdAcceptance, setStdAcceptance] = useState<string>('');
  const [stdFrequency, setStdFrequency] = useState<string>('');
  const [stdAction, setStdAction] = useState<string>('');

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const catalogMetrics = useMemo(() => {
    const microAreas = areas.filter((a) => a.labType === 'micro').length;
    const chemAreas = areas.length - microAreas;
    let validEq = 0;
    let warnEq = 0;
    equipment.forEach((e) => {
      const res = evaluateCalibrationStatus(e.calibrationDueDate, todayIso);
      if (res.status === 'valid') validEq += 1;
      else warnEq += 1;
    });
    const activePersonnel = personnel.filter((p) => p.active).length;
    return { microAreas, chemAreas, validEq, warnEq, activePersonnel };
  }, [areas, equipment, personnel, todayIso]);

  const q = searchTerm.trim().toLocaleLowerCase('vi-VN');
  const qAscii = stripVietnameseDiacritics(q);

  const filteredAreas = useMemo(() => {
    return areas.filter((a) => {
      if (labFilter !== 'all' && a.labType !== labFilter) return false;
      if (!q) return true;
      const codeLower = a.code.toLocaleLowerCase('vi-VN');
      const nameLower = a.name.toLocaleLowerCase('vi-VN');
      if (codeLower.includes(q) || nameLower.includes(q)) return true;
      if (
        stripVietnameseDiacritics(codeLower).includes(qAscii) ||
        stripVietnameseDiacritics(nameLower).includes(qAscii)
      ) {
        return true;
      }
      return false;
    });
  }, [areas, labFilter, q, qAscii]);

  const filteredEquipment = useMemo(() => {
    return equipment.filter((e) => {
      if (labFilter !== 'all' && e.labType !== labFilter) return false;
      if (!q) return true;
      const fields = [e.code, e.name, e.areaName, e.calibrationCert];
      return fields.some((val) => {
        const lower = val.toLocaleLowerCase('vi-VN');
        return lower.includes(q) || stripVietnameseDiacritics(lower).includes(qAscii);
      });
    });
  }, [equipment, labFilter, q, qAscii]);

  const filteredStandards = useMemo(() => {
    return standards.filter((s) => {
      if (labFilter !== 'all' && s.labType !== labFilter) return false;
      if (!q) return true;
      const fields = [
        s.formCode,
        s.parameterName,
        s.sopRef,
        s.zoneScope,
        s.acceptanceCriteria,
        s.exceedanceAction,
      ];
      return fields.some((val) => {
        const lower = val.toLocaleLowerCase('vi-VN');
        return lower.includes(q) || stripVietnameseDiacritics(lower).includes(qAscii);
      });
    });
  }, [standards, labFilter, q, qAscii]);

  const filteredPersonnel = useMemo(() => {
    const matched = personnel.filter((p) => {
      if (!personnelScopeMatchesLabFilter(p, labFilter)) return false;
      if (!q) return true;
      const fields = [
        p.code,
        p.fullName,
        p.qualification,
        PERSONNEL_ROLE_LABELS[p.role] || '',
        formatPersonnelScopeLabel(p),
      ];
      return fields.some((val) => {
        const lower = val.toLocaleLowerCase('vi-VN');
        return lower.includes(q) || stripVietnameseDiacritics(lower).includes(qAscii);
      });
    });
    return sortPersonnelByCodeAsc(matched);
  }, [personnel, labFilter, q, qAscii]);

  const duplicateAreaCodes = useMemo(
    () => findDuplicateAreaCodes(areas),
    [areas]
  );

  const duplicateAreaCodeKeys = useMemo(() => {
    const keys = new Set<string>();
    duplicateAreaCodes.forEach((items) => {
      if (items[0]) keys.add(normalizeAreaCodeKey(items[0].code));
    });
    return keys;
  }, [duplicateAreaCodes]);

  const activeAreaCodeConflict = useMemo(
    () => findAreaCodeConflict(areaCode, areas, editingAreaId),
    [areaCode, areas, editingAreaId]
  );

  const assignedAreasByCode = useMemo(() => {
    const map = new Map<string, LabAreaConfig>();
    for (const a of areas) {
      if (a.id === editingAreaId) continue;
      const key = normalizeAreaCodeKey(a.code);
      if (!key) continue;
      if (!map.has(key)) {
        map.set(key, a);
      }
    }
    return map;
  }, [areas, editingAreaId]);

  const duplicateEquipmentCodes = useMemo(
    () => findDuplicateEquipmentCodes(equipment),
    [equipment]
  );

  const activeEqCodeConflict = useMemo(
    () => findEquipmentCodeConflict(eqCode, equipment, editingEqId),
    [eqCode, equipment, editingEqId]
  );

  const duplicatePersonnelCodes = useMemo(
    () => findDuplicatePersonnelCodes(personnel),
    [personnel]
  );

  const activePerCodeConflict = useMemo(
    () => findPersonnelCodeConflict(perCode, personnel, editingPerId),
    [perCode, personnel, editingPerId]
  );

  const assignedPersonnelByCode = useMemo(() => {
    const map = new Map<string, LabPersonnelItem>();
    for (const p of personnel) {
      if (p.id === editingPerId) continue;
      const code = p.code.trim().toUpperCase();
      if (!code || code === '-') continue;
      if (!map.has(code)) {
        map.set(code, p);
      }
    }
    return map;
  }, [personnel, editingPerId]);

  const resetForms = () => {
    setFormError('');
    setEditingAreaId(undefined);
    setAreaCode('');
    setAreaName('');
    setAreaLabo('VSCĐ');
    setAreaLabType('micro');
    setAreaCategories(['temp_rh']);
    setAreaMonitorTemp(true);
    setAreaMonitorRh(true);
    setAreaMonitorMass(false);
    setAreaMonitorOvenTemp(false);
    setAreaTempZone('micro_testing');
    setAreaSurfaceZone('processing');
    setAreaAirZone('processing');
    setAreaUvZone('uv_standard');
    setAreaMassZone('technical_balance');
    setAreaOvenTempZone('incubator_37');
    setAreaPressureZone('negative_chem_lab');
    setEditingTempLimits(false);
    setCustomTempLimits(null);
    setEditingSurfaceLimits(false);
    setCustomSurfaceLimits(null);
    setEditingAirLimits(false);
    setCustomAirLimits(null);
    setEditingUvLimits(false);
    setCustomUvLimits(null);
    setEditingMassLimits(false);
    setCustomMassLimits(null);
    setEditingOvenTempLimits(false);
    setCustomOvenTempLimits(null);
    setActiveThresholdTab('temp_rh');

    setEditingEqId(undefined);
    setEqCode('');
    setEqName('');
    setEqLabType('micro');
    setEqKind('thermo_hygrometer');
    setEqAreaId(areas[0]?.id || '');
    setEqCert('');
    setEqDueDate('2027-06-30');
    setEqNotes('');

    setEditingPerId(undefined);
    setPerCode('-');
    setPerName('');
    setPerRole('staff');
    setPerScopes(['VSCĐ']);
    setPerResponsibilities(['Kiểm soát FEC']);
    setPerActive(true);

    setEditingStdId(undefined);
    setStdFormCode('');
    setStdSopRef('');
    setStdLabo('VSCĐ');
    setStdLabType('micro');
    setStdCategory('temp_rh');
    setStdParamName('');
    setStdZoneScope('Sinh học');
    setStdAcceptance('');
    setStdFrequency('');
    setStdAction('');
  };

  const openAddForm = () => {
    resetForms();
    setStatusNotice('');
    setFormOpen(true);
  };

  const openEditArea = (area: LabAreaConfig) => {
    resetForms();
    setActiveSubTab('areas');
    setEditingAreaId(area.id);
    setAreaCode(area.code);
    setAreaName(area.name);
    setAreaLabo(area.laboCode || (area.labType === 'micro' ? 'VSCĐ' : 'HCCĐ'));
    setAreaLabType(area.labType);
    const activeCats = area.categories.filter((c) => c !== 'chem_comfort');
    const nextCats = activeCats.length > 0 ? activeCats : (['temp_rh'] as MonitoringCategory[]);
    setAreaCategories(nextCats);
    const hasTempRh = nextCats.includes('temp_rh');
    setAreaMonitorTemp(hasTempRh && area.monitorTemperature !== false);
    setAreaMonitorRh(hasTempRh && area.monitorHumidity !== false);
    setAreaMonitorMass(Boolean(area.monitorMass));
    setAreaMonitorOvenTemp(Boolean(area.monitorOvenTemp));
    setAreaTempZone(area.tempRhZone || (area.labType === 'micro' ? 'micro_testing' : 'chem_testing'));
    setAreaSurfaceZone(area.surfaceZone || 'processing');
    setAreaAirZone(area.airZone || 'processing');
    setAreaUvZone(area.uvZone || 'uv_standard');
    setAreaMassZone(area.massZone || 'technical_balance');
    setAreaOvenTempZone(area.ovenTempZone || 'incubator_37');
    setAreaPressureZone(area.chemPressureZone || 'negative_chem_lab');
    setCustomTempLimits(area.customTempRh ? { ...area.customTempRh } : null);
    setEditingTempLimits(Boolean(area.customTempRh));
    setCustomSurfaceLimits(area.customSurface ? { ...area.customSurface } : null);
    setEditingSurfaceLimits(Boolean(area.customSurface));
    setCustomAirLimits(area.customAir ? { ...area.customAir } : null);
    setEditingAirLimits(Boolean(area.customAir));
    setCustomUvLimits(area.customUv ? { ...area.customUv } : null);
    setEditingUvLimits(Boolean(area.customUv));
    setCustomMassLimits(area.customMass ? { ...area.customMass } : null);
    setEditingMassLimits(Boolean(area.customMass));
    setCustomOvenTempLimits(area.customOvenTemp ? { ...area.customOvenTemp } : null);
    setEditingOvenTempLimits(Boolean(area.customOvenTemp));
    if (hasTempRh && (area.monitorTemperature !== false || area.monitorHumidity !== false)) {
      setActiveThresholdTab('temp_rh');
    } else if (nextCats.includes('surface_micro')) {
      setActiveThresholdTab('surface');
    } else if (nextCats.includes('air_micro')) {
      setActiveThresholdTab('air');
    } else if (nextCats.includes('uv_efficacy')) {
      setActiveThresholdTab('uv');
    } else if (area.monitorMass) {
      setActiveThresholdTab('mass');
    } else if (area.monitorOvenTemp) {
      setActiveThresholdTab('oven');
    } else {
      setActiveThresholdTab('temp_rh');
    }
    setFormOpen(true);
  };

  const openEditEquipment = (item: LabEquipmentItem) => {
    resetForms();
    setActiveSubTab('equipment');
    setEditingEqId(item.id);
    setEqCode(item.code);
    setEqName(item.name);
    setEqLabType(item.labType);
    setEqKind(item.equipmentKind);
    setEqAreaId(item.areaId || areas[0]?.id || '');
    setEqCert(item.calibrationCert);
    setEqDueDate(item.calibrationDueDate);
    setEqNotes(item.notes);
    setFormOpen(true);
  };

  const openEditPersonnel = (person: LabPersonnelItem) => {
    resetForms();
    setActiveSubTab('personnel');
    setEditingPerId(person.id);
    setPerCode(person.code);
    setPerName(person.fullName);
    setPerRole(normalizePersonnelRole(person.role));
    setPerScopes(resolvePersonnelLabScopes(person));
    setPerResponsibilities(parsePersonnelResponsibilities(person.qualification));
    setPerActive(person.active);
    setFormOpen(true);
  };

  const openEditStandard = (std: CatalogStandardItem) => {
    resetForms();
    setActiveSubTab('standards');
    setEditingStdId(std.id);
    setStdFormCode(std.formCode);
    setStdSopRef(std.sopRef);
    const resolvedLabo: LaboCode =
      std.laboCode || (std.labType === 'chem' ? 'HCCĐ' : 'VSCĐ');
    setStdLabo(resolvedLabo);
    setStdLabType(std.labType);
    setStdCategory(
      ACTIVE_MONITORING_CATEGORIES.includes(std.category) ? std.category : 'temp_rh'
    );
    setStdParamName(std.parameterName);
    setStdZoneScope(std.zoneScope);
    setStdAcceptance(std.acceptanceCriteria);
    setStdFrequency(std.frequency);
    setStdAction(std.exceedanceAction);
    setFormOpen(true);
  };

  const handleStdLaboChange = (nextLabo: LaboCode) => {
    setStdLabo(nextLabo);
    const nextLabType: LabType = nextLabo === 'HCCĐ' || nextLabo === 'PTTP' ? 'chem' : 'micro';
    setStdLabType(nextLabType);
    if (!stdZoneScope || PRESET_STANDARD_LAB_SCOPES.includes(stdZoneScope)) {
      setStdZoneScope(nextLabType === 'chem' ? 'Hóa học' : 'Sinh học');
    }
  };

  const togglePerScope = (code: LaboCode) => {
    setPerScopes((prev) =>
      prev.includes(code)
        ? prev.filter((c) => c !== code)
        : ACTIVE_PERSONNEL_SCOPES.filter((c) => c === code || prev.includes(c))
    );
  };

  const togglePerResponsibility = (resp: PersonnelResponsibility) => {
    setPerResponsibilities((prev) =>
      prev.includes(resp)
        ? prev.filter((r) => r !== resp)
        : PERSONNEL_RESPONSIBILITY_OPTIONS.filter((r) => r === resp || prev.includes(r))
    );
  };

  const toggleAreaCategory = (cat: MonitoringCategory) => {
    setAreaCategories((prev) => {
      const exists = prev.includes(cat);
      if (!exists) {
        if (cat === 'surface_micro') setActiveThresholdTab('surface');
        else if (cat === 'air_micro') setActiveThresholdTab('air');
        else if (cat === 'uv_efficacy') setActiveThresholdTab('uv');
      }
      return exists ? prev.filter((c) => c !== cat) : [...prev, cat];
    });
  };

  const toggleAreaMassFlag = () => {
    setAreaMonitorMass((prev) => {
      const next = !prev;
      if (next) setActiveThresholdTab('mass');
      return next;
    });
  };

  const toggleAreaTempFlag = () => {
    const nextTemp = !areaMonitorTemp;
    setAreaMonitorTemp(nextTemp);
    if (nextTemp) setActiveThresholdTab('temp_rh');
    setAreaCategories((prev) => {
      const without = prev.filter((c) => c !== 'temp_rh');
      return nextTemp || areaMonitorRh ? ['temp_rh', ...without] : without;
    });
  };

  const toggleAreaRhFlag = () => {
    const nextRh = !areaMonitorRh;
    setAreaMonitorRh(nextRh);
    if (nextRh) setActiveThresholdTab('temp_rh');
    setAreaCategories((prev) => {
      const without = prev.filter((c) => c !== 'temp_rh');
      return areaMonitorTemp || nextRh ? ['temp_rh', ...without] : without;
    });
  };

  const handleAreaCodeSelect = (nextCode: string) => {
    setAreaCode(nextCode);
    if (formError) setFormError('');
    const inferredLabo = inferLaboFromAreaCode(nextCode);
    if (inferredLabo) {
      const nextLab: LabType = inferredLabo === 'VSCĐ' || inferredLabo === 'SHPT' ? 'micro' : 'chem';
      setAreaLabo(inferredLabo);
      setAreaLabType(nextLab);
      setAreaTempZone(nextLab === 'micro' ? 'micro_testing' : 'chem_testing');
    }
  };

  const handleSaveArea = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const result = validateAreaDraft(
      {
        id: editingAreaId,
        code: areaCode,
        name: areaName,
        labType: areaLabType,
        laboCode: areaLabo,
        categories: areaCategories,
        monitorTemperature: areaMonitorTemp,
        monitorHumidity: areaMonitorRh,
        monitorMass: areaMonitorMass,
        monitorOvenTemp: areaMonitorOvenTemp,
        tempRhZone: areaTempZone,
        surfaceZone: areaSurfaceZone,
        airZone: areaAirZone,
        uvZone: areaUvZone,
        massZone: areaMassZone,
        ovenTempZone: areaOvenTempZone,
        chemPressureZone: areaPressureZone,
        ...(customTempLimits ? { customTempRh: customTempLimits } : {}),
        ...(customSurfaceLimits ? { customSurface: customSurfaceLimits } : {}),
        ...(customAirLimits ? { customAir: customAirLimits } : {}),
        ...(customUvLimits ? { customUv: customUvLimits } : {}),
        ...(customMassLimits ? { customMass: customMassLimits } : {}),
        ...(customOvenTempLimits ? { customOvenTemp: customOvenTempLimits } : {}),
      },
      areas
    );
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setSaving(true);
    try {
      await onUpsertArea(result.area);
      setFormOpen(false);
      setStatusNotice(
        editingAreaId
          ? `Đã cập nhật khu vực ${result.area.code} — ${result.area.name}.`
          : `Đã thêm khu vực ${result.area.code} (${result.area.name}) vào danh mục và đồng bộ tới biểu mẫu đo.`
      );
      resetForms();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu khu vực.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const matchedArea = areas.find((a) => a.id === eqAreaId);
    const result = validateEquipmentDraft(
      {
        id: editingEqId,
        code: eqCode,
        name: eqName,
        labType: eqLabType,
        equipmentKind: eqKind,
        areaId: eqAreaId,
        areaName: matchedArea?.name || 'Phòng Thử nghiệm chung',
        calibrationCert: eqCert,
        calibrationDueDate: eqDueDate,
        notes: eqNotes,
      },
      equipment
    );
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setSaving(true);
    try {
      await onUpsertEquipment(result.item);
      setFormOpen(false);
      setStatusNotice(
        editingEqId
          ? `Đã cập nhật thiết bị ${result.item.code}.`
          : `Đã thêm thiết bị đo ${result.item.code} — ${result.item.name} vào danh mục hiệu chuẩn.`
      );
      resetForms();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu thiết bị.');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePersonnel = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (perResponsibilities.length === 0) {
      setFormError('Vui lòng chọn ít nhất một trách nhiệm.');
      return;
    }
    const result = validatePersonnelDraft(
      {
        id: editingPerId,
        code: perCode,
        fullName: perName,
        role: perRole,
        labScopes: perScopes,
        qualification: formatPersonnelResponsibilities(perResponsibilities),
        active: perActive,
      },
      personnel
    );
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setSaving(true);
    try {
      await onUpsertPersonnel(result.person);
      setFormOpen(false);
      setStatusNotice(
        editingPerId
          ? `Đã cập nhật hồ sơ nhân sự ${result.person.fullName}.`
          : result.person.code === '-'
            ? `Đã thêm nhân sự ${result.person.fullName} vào danh mục phòng thử nghiệm.`
            : `Đã thêm nhân sự ${result.person.fullName} (${result.person.code}) vào danh mục phòng thử nghiệm.`
      );
      resetForms();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu nhân sự.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStandard = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!onUpsertStandard) return;
    const result = validateStandardDraft(
      {
        id: editingStdId,
        labType: stdLabType,
        laboCode: stdLabo,
        category: stdCategory,
        formCode: stdFormCode,
        sopRef: stdSopRef,
        parameterName: stdParamName,
        zoneScope: stdZoneScope,
        acceptanceCriteria: stdAcceptance,
        frequency: stdFrequency,
        exceedanceAction: stdAction,
      },
      standards
    );
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setSaving(true);
    try {
      await onUpsertStandard(result.item);
      setFormOpen(false);
      setStatusNotice(
        editingStdId
          ? `Đã cập nhật ngưỡng chuẩn ${result.item.formCode} — ${result.item.parameterName}.`
          : `Đã thêm ngưỡng chuẩn ${result.item.formCode} (${result.item.parameterName}) vào danh mục.`
      );
      resetForms();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu ngưỡng chuẩn.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetStandards = async () => {
    if (!onResetStandards) return;
    setSaving(true);
    try {
      await onResetStandards();
      setFormOpen(false);
      resetForms();
      setStatusNotice('Đã khôi phục bộ Ngưỡng chuẩn & Biểu mẫu về giá trị mặc định ISO/HDVS.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể khôi phục ngưỡng mặc định.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCurrentCsv = () => {
    if (activeSubTab === 'areas') {
      downloadCsvFile(generateAreasCsv(filteredAreas), `FEC-danh-muc-khu-vuc-${todayIso}.csv`);
      setStatusNotice('Đã xuất danh mục Khu vực & Phòng thử nghiệm ra tệp CSV.');
    } else if (activeSubTab === 'equipment') {
      downloadCsvFile(
        generateEquipmentCsv(filteredEquipment),
        `FEC-danh-muc-thiet-bi-${todayIso}.csv`
      );
      setStatusNotice('Đã xuất danh mục Thiết bị đo & Hiệu chuẩn ra tệp CSV.');
    } else if (activeSubTab === 'standards') {
      downloadCsvFile(
        generateStandardsCsv(filteredStandards),
        `FEC-nguong-chuan-bieu-mau-${todayIso}.csv`
      );
      setStatusNotice('Đã xuất danh mục Ngưỡng chuẩn & Biểu mẫu ra tệp CSV.');
    } else if (activeSubTab === 'personnel') {
      downloadCsvFile(
        generatePersonnelCsv(filteredPersonnel),
        `FEC-danh-muc-nhan-su-${todayIso}.csv`
      );
      setStatusNotice('Đã xuất danh mục Nhân sự phòng thử nghiệm ra tệp CSV.');
    }
  };

  const subTabs: { id: CatalogTab; label: string; count: number }[] = [
    { id: 'areas', label: 'Khu vực/Thiết bị', count: areas.length },
    { id: 'equipment', label: 'Thiết bị đo', count: equipment.length },
    { id: 'standards', label: 'Ngưỡng chuẩn & Biểu mẫu', count: standards.length },
    { id: 'personnel', label: 'Nhân sự', count: personnel.length },
  ];

  const primaryAddLabel =
    activeSubTab === 'areas'
      ? 'Thêm khu vực'
      : activeSubTab === 'equipment'
      ? 'Thêm thiết bị'
      : activeSubTab === 'standards'
      ? 'Thêm ngưỡng chuẩn'
      : activeSubTab === 'personnel'
      ? 'Thêm nhân sự'
      : null;

  return (
    <div className="space-y-6">
      {/* Compact 4-Column Master Data Summary Strip */}
      <section aria-label="Tổng quan danh mục dữ liệu" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Khu vực</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono font-semibold text-slate-900 tabular-nums" data-testid="catalog-areas-count">
              {areas.length}
            </span>
            <span className="text-xs font-mono text-slate-400">KHU VỰC</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Sinh học: <span className="font-mono tabular-nums text-slate-700">{catalogMetrics.microAreas}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            Hóa học: <span className="font-mono tabular-nums text-slate-700">{catalogMetrics.chemAreas}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Thiết bị đo &amp; Hiệu chuẩn</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono font-semibold text-slate-900 tabular-nums" data-testid="catalog-equipment-count">
              {equipment.length}
            </span>
            <span className="text-xs font-mono text-slate-400">THIẾT BỊ</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Còn hạn: <span className="font-mono tabular-nums text-emerald-700">{catalogMetrics.validEq}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            Sắp/Quá hạn: <span className="font-mono tabular-nums text-amber-700">{catalogMetrics.warnEq}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Tham chiếu</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono font-semibold text-teal-800 tabular-nums" data-testid="catalog-standards-count">
              {standards.length}
            </span>
            <span className="text-xs font-mono text-slate-400">QUY CHUẨN</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            HDVS 001 (LBH: 08) &amp; ISO 17025 §6.3
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Người thực hiện</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono font-semibold text-slate-900 tabular-nums" data-testid="catalog-personnel-count">
              {personnel.length}
            </span>
            <span className="text-xs font-mono text-slate-400 uppercase">Nhân sự</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Đang công tác: <span className="font-mono tabular-nums text-emerald-700">{catalogMetrics.activePersonnel}</span>
          </div>
        </div>
      </section>

      {statusNotice && (
        <div
          role="status"
          className="px-4 py-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-md flex items-center justify-between gap-4"
        >
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice('')}
            aria-label="Đóng thông báo danh mục"
            className="text-emerald-700 hover:text-emerald-950 whitespace-nowrap shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Sub-Tabs + Toolbar */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div
              role="tablist"
              aria-label="Nhóm danh mục dữ liệu"
              className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md"
            >
              {subTabs.map((tab) => {
                const isActive = activeSubTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setActiveSubTab(tab.id);
                      setFormOpen(false);
                      setFormError('');
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-white text-teal-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}{' '}
                    <span className="font-mono text-[11px] text-slate-400 ml-0.5">({tab.count})</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canManageCatalog && activeSubTab === 'standards' && onResetStandards && (
                <button
                  type="button"
                  onClick={() => void handleResetStandards()}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:border-slate-400 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Khôi phục mặc định
                </button>
              )}
              <button
                type="button"
                onClick={handleExportCurrentCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded-md transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Xuất CSV
              </button>
              {canManageCatalog && primaryAddLabel && (
                <button
                  type="button"
                  onClick={openAddForm}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {primaryAddLabel}
                </button>
              )}
            </div>
          </div>

          {/* Search & Lab Scope Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm mã, tên, số chứng nhận, biểu mẫu..."
                aria-label="Tìm kiếm trong danh mục dữ liệu"
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start">
              {(
                [
                  ['all', 'Tất cả lĩnh vực'],
                  ['micro', 'Sinh học'],
                  ['chem', 'Hóa học'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setLabFilter(val)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    labFilter === val ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Collapsible Add / Edit Form Drawer */}
        {formOpen && activeSubTab === 'areas' && (
          <form
            onSubmit={handleSaveArea}
            noValidate
            className="p-5 bg-slate-50 border-b border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingAreaId ? 'Chỉnh sửa khu vực/Thiết bị' : 'Thêm khu vực/Thiết bị'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setFormError('');
                }}
                aria-label="Đóng biểu mẫu khu vực"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
              <div>
                <div className="min-h-[24px] flex items-center mb-1.5">
                  <label htmlFor="cat-area-code" className="block text-xs font-medium text-slate-700">
                    Mã khu vực
                  </label>
                </div>
                <select
                  id="cat-area-code"
                  value={areaCode}
                  aria-invalid={Boolean(activeAreaCodeConflict)}
                  onChange={(e) => handleAreaCodeSelect(e.target.value)}
                  className={`w-full px-3 py-2 text-sm font-mono bg-white border rounded-md focus:outline-none focus:ring-2 ${
                    activeAreaCodeConflict
                      ? 'border-rose-500 text-rose-800 focus:ring-rose-500/20 focus:border-rose-600'
                      : 'border-slate-300 focus:ring-teal-600/30 focus:border-teal-700'
                  }`}
                >
                  <option value="">— Chọn mã khu vực/Thiết bị —</option>
                  {areaCode && !PRESET_AREA_CODES.includes(areaCode) && (
                    <option value={areaCode}>
                      {assignedAreasByCode.has(normalizeAreaCodeKey(areaCode))
                        ? `${areaCode} (Đã dùng: ${assignedAreasByCode.get(normalizeAreaCodeKey(areaCode))?.name})`
                        : areaCode}
                    </option>
                  )}
                  {PRESET_AREA_CODES.map((code) => {
                    const owner = assignedAreasByCode.get(normalizeAreaCodeKey(code));
                    return (
                      <option key={code} value={code}>
                        {owner ? `${code} (Đã dùng: ${owner.name})` : code}
                      </option>
                    );
                  })}
                </select>
                {activeAreaCodeConflict && (
                  <p
                    role="alert"
                    data-testid="area-code-duplicate-error"
                    className="mt-1.5 text-[11px] font-medium text-rose-700 flex items-start gap-1"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      Mã Khu vực/Thiết bị &ldquo;{areaCode.trim()}&rdquo; đã bị trùng lắp với{' '}
                      <strong>{activeAreaCodeConflict.name}</strong>. Vui lòng chọn mã khác.
                    </span>
                  </p>
                )}
              </div>
              <div>
                <div className="min-h-[24px] flex items-center mb-1.5">
                  <label htmlFor="cat-area-name" className="block text-xs font-medium text-slate-700">
                    Khu vực
                  </label>
                </div>
                <select
                  id="cat-area-name"
                  value={areaName}
                  onChange={(e) => setAreaName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                >
                  <option value="">— Chọn khu vực/Thiết bị —</option>
                  {areaName && !PRESET_AREA_NAMES.includes(areaName) && (
                    <option value={areaName}>{areaName}</option>
                  )}
                  {PRESET_AREA_NAMES.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="min-h-[24px] flex items-center mb-1.5">
                  <label htmlFor="cat-area-lab" className="block text-xs font-medium text-slate-700">
                    Labo
                  </label>
                </div>
                <select
                  id="cat-area-lab"
                  value={areaLabo}
                  onChange={(e) => {
                    const nextLabo = e.target.value as LaboCode;
                    const nextLab: LabType = nextLabo === 'VSCĐ' || nextLabo === 'SHPT' ? 'micro' : 'chem';
                    setAreaLabo(nextLabo);
                    setAreaLabType(nextLab);
                    const nextZone: TempRhZoneType = nextLab === 'micro' ? 'micro_testing' : 'chem_testing';
                    setAreaTempZone(nextZone);
                    if (customTempLimits) {
                      setCustomTempLimits(getDefaultTempRhLimits(nextZone));
                    }
                  }}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  <option value="VSCĐ">VSCĐ</option>
                  <option value="SHPT">SHPT</option>
                  <option value="HCCĐ">HCCĐ</option>
                  <option value="PTTP">PTTP</option>
                </select>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-2">
                Hạng mục kiểm soát áp dụng
              </span>
              <div className="flex flex-wrap gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-slate-800 bg-white border border-slate-200 px-3 py-1.5 rounded-md cursor-pointer">
                  <input
                    type="checkbox"
                    checked={areaMonitorTemp}
                    onChange={toggleAreaTempFlag}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700"
                  />
                  Nhiệt độ
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-slate-800 bg-white border border-slate-200 px-3 py-1.5 rounded-md cursor-pointer">
                  <input
                    type="checkbox"
                    checked={areaMonitorRh}
                    onChange={toggleAreaRhFlag}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700"
                  />
                  Độ ẩm
                </label>
                {ALL_CATEGORIES.filter((cat) => cat !== 'temp_rh').map((cat) => (
                  <label
                    key={cat}
                    className="inline-flex items-center gap-2 text-xs text-slate-800 bg-white border border-slate-200 px-3 py-1.5 rounded-md cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={areaCategories.includes(cat)}
                      onChange={() => toggleAreaCategory(cat)}
                      className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700"
                    />
                    {AREA_CATEGORY_CHECKBOX_LABELS[cat]}
                  </label>
                ))}
                <label className="inline-flex items-center gap-2 text-xs text-slate-800 bg-white border border-slate-200 px-3 py-1.5 rounded-md cursor-pointer">
                  <input
                    type="checkbox"
                    checked={areaMonitorMass}
                    onChange={toggleAreaMassFlag}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700"
                  />
                  Khối lượng
                </label>
              </div>
            </div>

            {/* Unified Threshold Configuration Tabs */}
            <div
              data-testid="area-threshold-tabs"
              className="bg-white border border-slate-200 rounded-md overflow-hidden"
            >
              <div
                role="tablist"
                aria-label="Thiết lập ngưỡng kiểm soát"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 p-1.5 bg-slate-100 border-b border-slate-200"
              >
                {(
                  [
                    {
                      id: 'temp_rh' as const,
                      label:
                        areaMonitorTemp && !areaMonitorRh
                          ? 'Ngưỡng Nhiệt độ'
                          : !areaMonitorTemp && areaMonitorRh
                          ? 'Ngưỡng Độ ẩm'
                          : 'Ngưỡng Nhiệt độ & Độ ẩm',
                      enabled: areaMonitorTemp || areaMonitorRh,
                      testId: 'threshold-tab-temp-rh',
                    },
                    {
                      id: 'surface' as const,
                      label: 'Ngưỡng vi sinh bề mặt',
                      enabled: areaCategories.includes('surface_micro'),
                      testId: 'threshold-tab-surface',
                    },
                    {
                      id: 'air' as const,
                      label: 'Ngưỡng vi sinh không khí',
                      enabled: areaCategories.includes('air_micro'),
                      testId: 'threshold-tab-air',
                    },
                    {
                      id: 'uv' as const,
                      label: 'Ngưỡng hiệu năng đèn UV',
                      enabled: areaCategories.includes('uv_efficacy'),
                      testId: 'threshold-tab-uv',
                    },
                    {
                      id: 'mass' as const,
                      label: 'Ngưỡng khối lượng cân kỹ thuật',
                      enabled: areaMonitorMass,
                      testId: 'threshold-tab-mass',
                    },
                    {
                      id: 'oven' as const,
                      label: 'Ngưỡng nhiệt độ tủ ấm/tủ sấy',
                      enabled: areaMonitorOvenTemp,
                      testId: 'threshold-tab-oven',
                    },
                  ]
                ).map((tab) => {
                  const isActive = activeThresholdTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      data-testid={tab.testId}
                      aria-selected={isActive}
                      onClick={() => setActiveThresholdTab(tab.id)}
                      className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded transition-colors text-left ${
                        isActive
                          ? 'bg-white text-teal-800 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          tab.enabled ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <div role="tabpanel" className="p-3.5">
                {activeThresholdTab === 'temp_rh' && (
                  <div className="space-y-2.5 max-w-xl" data-testid="threshold-panel-temp-rh">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={areaMonitorTemp || areaMonitorRh}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setAreaMonitorTemp(checked);
                            setAreaMonitorRh(checked);
                            setAreaCategories((prev) => {
                              const without = prev.filter((c) => c !== 'temp_rh');
                              return checked ? ['temp_rh', ...without] : without;
                            });
                          }}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700"
                        />
                        <span>
                          {areaMonitorTemp && !areaMonitorRh
                            ? 'Áp dụng Ngưỡng Nhiệt độ (BMCL 05/23)'
                            : !areaMonitorTemp && areaMonitorRh
                            ? 'Áp dụng Ngưỡng Độ ẩm (BMCL 05/23)'
                            : 'Áp dụng Ngưỡng Nhiệt độ & Độ ẩm (BMCL 05/23)'}
                        </span>
                      </label>
                      <button
                        type="button"
                        aria-expanded={editingTempLimits}
                        aria-label="Chỉnh sửa ngưỡng Nhiệt độ & Độ ẩm"
                        onClick={() => {
                          if (!editingTempLimits && !customTempLimits) {
                            setCustomTempLimits(getDefaultTempRhLimits(areaTempZone));
                          }
                          if (!areaMonitorTemp && !areaMonitorRh) {
                            setAreaMonitorTemp(true);
                            setAreaMonitorRh(true);
                            setAreaCategories((prev) =>
                              prev.includes('temp_rh') ? prev : ['temp_rh', ...prev]
                            );
                          }
                          setEditingTempLimits((prev) => !prev);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900"
                      >
                        <Edit3 className="w-3 h-3" aria-hidden="true" />
                        <span>{editingTempLimits ? 'Thu gọn' : 'Chỉnh sửa'}</span>
                      </button>
                    </div>
                    <div>
                      <label htmlFor="cat-area-tempzone" className="sr-only">
                        Ngưỡng Nhiệt độ &amp; Độ ẩm
                      </label>
                      <select
                        id="cat-area-tempzone"
                        value={areaTempZone}
                        onChange={(e) => {
                          const nextZone = e.target.value as TempRhZoneType;
                          setAreaTempZone(nextZone);
                          if (!areaMonitorTemp && !areaMonitorRh) {
                            setAreaMonitorTemp(true);
                            setAreaMonitorRh(true);
                            setAreaCategories((prev) =>
                              prev.includes('temp_rh') ? prev : ['temp_rh', ...prev]
                            );
                          }
                          if (customTempLimits) {
                            setCustomTempLimits(getDefaultTempRhLimits(nextZone));
                          }
                        }}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                      >
                        <option value="micro_testing">Vi sinh thử nghiệm (18–27 °C · ≤ 70% RH)</option>
                        <option value="storage_media_chem">Kho môi trường/HC (≤ 25 °C · &lt; 60% RH)</option>
                        <option value="chem_balance_instrument">Phòng Cân/HPLC (20–25 °C · 35–60% RH)</option>
                        <option value="chem_testing">Phòng Hóa lý (18–27 °C · ≤ 70% RH)</option>
                        <option value="chem_storage">Kho Hóa chất CRM (15–25 °C · &lt; 60% RH)</option>
                      </select>
                    </div>
                    {customTempLimits && !editingTempLimits && (
                      <div className="text-[11px] font-mono text-teal-800">
                        Tùy chỉnh: {formatTempRhLimitsShort(customTempLimits)}
                      </div>
                    )}
                    {editingTempLimits && customTempLimits && (
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label htmlFor="cat-temp-min" className="block text-[11px] text-slate-600 mb-1">
                              Nhiệt độ min (°C)
                            </label>
                            <input
                              id="cat-temp-min"
                              type="number"
                              step="0.5"
                              value={customTempLimits.minTempC ?? ''}
                              onChange={(e) =>
                                setCustomTempLimits({
                                  ...customTempLimits,
                                  minTempC: e.target.value === '' ? null : Number(e.target.value),
                                })
                              }
                              placeholder="Không giới hạn"
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            />
                          </div>
                          <div>
                            <label htmlFor="cat-temp-max" className="block text-[11px] text-slate-600 mb-1">
                              Nhiệt độ max (°C)
                            </label>
                            <input
                              id="cat-temp-max"
                              type="number"
                              step="0.5"
                              value={customTempLimits.maxTempC}
                              onChange={(e) =>
                                setCustomTempLimits({
                                  ...customTempLimits,
                                  maxTempC: Number(e.target.value),
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            />
                          </div>
                          <div>
                            <label htmlFor="cat-rh-min" className="block text-[11px] text-slate-600 mb-1">
                              Độ ẩm min (%RH)
                            </label>
                            <input
                              id="cat-rh-min"
                              type="number"
                              step="1"
                              value={customTempLimits.minRhPct ?? ''}
                              onChange={(e) =>
                                setCustomTempLimits({
                                  ...customTempLimits,
                                  minRhPct: e.target.value === '' ? null : Number(e.target.value),
                                })
                              }
                              placeholder="Không giới hạn"
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            />
                          </div>
                          <div>
                            <label htmlFor="cat-rh-max" className="block text-[11px] text-slate-600 mb-1">
                              Độ ẩm max (%RH)
                            </label>
                            <input
                              id="cat-rh-max"
                              type="number"
                              step="1"
                              value={customTempLimits.maxRhPct}
                              onChange={(e) =>
                                setCustomTempLimits({
                                  ...customTempLimits,
                                  maxRhPct: Number(e.target.value),
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(customTempLimits.maxRhStrict)}
                              onChange={(e) =>
                                setCustomTempLimits({
                                  ...customTempLimits,
                                  maxRhStrict: e.target.checked,
                                })
                              }
                              className="w-3 h-3 rounded border-slate-300 text-teal-700"
                            />
                            <span>Nghiêm ngặt (&lt; RH max)</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setCustomTempLimits(null);
                              setEditingTempLimits(false);
                            }}
                            className="text-[11px] text-slate-500 hover:text-slate-800"
                          >
                            Khôi phục mặc định
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeThresholdTab === 'surface' && (
                  <div className="space-y-2.5 max-w-xl" data-testid="threshold-panel-surface">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={areaCategories.includes('surface_micro')}
                          onChange={() => toggleAreaCategory('surface_micro')}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700"
                        />
                        <span>Áp dụng Ngưỡng vi sinh bề mặt (BHVS 001/1)</span>
                      </label>
                      <button
                        type="button"
                        aria-expanded={editingSurfaceLimits}
                        aria-label="Chỉnh sửa ngưỡng vi sinh bề mặt"
                        onClick={() => {
                          if (!editingSurfaceLimits && !customSurfaceLimits) {
                            setCustomSurfaceLimits(getDefaultSurfaceLimits(areaSurfaceZone));
                          }
                          if (!areaCategories.includes('surface_micro')) {
                            setAreaCategories((prev) =>
                              prev.includes('surface_micro') ? prev : [...prev, 'surface_micro']
                            );
                          }
                          setEditingSurfaceLimits((prev) => !prev);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900"
                      >
                        <Edit3 className="w-3 h-3" aria-hidden="true" />
                        <span>{editingSurfaceLimits ? 'Thu gọn' : 'Chỉnh sửa'}</span>
                      </button>
                    </div>
                    <div>
                      <label htmlFor="cat-area-surfzone" className="sr-only">
                        Ngưỡng vi sinh bề mặt
                      </label>
                      <select
                        id="cat-area-surfzone"
                        value={areaSurfaceZone}
                        onChange={(e) => {
                          const nextZone = e.target.value as SurfaceZoneType;
                          setAreaSurfaceZone(nextZone);
                          if (!areaCategories.includes('surface_micro')) {
                            setAreaCategories((prev) =>
                              prev.includes('surface_micro') ? prev : [...prev, 'surface_micro']
                            );
                          }
                          if (customSurfaceLimits) {
                            setCustomSurfaceLimits(getDefaultSurfaceLimits(nextZone));
                          }
                        }}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                      >
                        <option value="bsc">&lt; 01 CFU/cm²</option>
                        <option value="processing">≤ 05 CFU/cm²</option>
                        <option value="other">≤ 10 CFU/cm²</option>
                      </select>
                    </div>
                    {customSurfaceLimits && !editingSurfaceLimits && (
                      <div className="text-[11px] font-mono text-teal-800">
                        Tùy chỉnh: {formatSurfaceLimitsShort(customSurfaceLimits)}
                      </div>
                    )}
                    {editingSurfaceLimits && customSurfaceLimits && (
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label htmlFor="cat-surf-tpc" className="block text-[11px] text-slate-600 mb-1">
                              TPC max (CFU/cm²)
                            </label>
                            <input
                              id="cat-surf-tpc"
                              type="number"
                              min="0"
                              step="1"
                              value={customSurfaceLimits.maxTpcCfu}
                              onChange={(e) =>
                                setCustomSurfaceLimits({
                                  ...customSurfaceLimits,
                                  maxTpcCfu: Number(e.target.value),
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            />
                          </div>
                          <div>
                            <label htmlFor="cat-surf-mold" className="block text-[11px] text-slate-600 mb-1">
                              Nấm max (CFU/cm²)
                            </label>
                            <input
                              id="cat-surf-mold"
                              type="number"
                              min="0"
                              step="1"
                              value={customSurfaceLimits.maxMoldCfu}
                              onChange={(e) =>
                                setCustomSurfaceLimits({
                                  ...customSurfaceLimits,
                                  maxMoldCfu: Number(e.target.value),
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(customSurfaceLimits.strictLess)}
                              onChange={(e) =>
                                setCustomSurfaceLimits({
                                  ...customSurfaceLimits,
                                  strictLess: e.target.checked,
                                })
                              }
                              className="w-3 h-3 rounded border-slate-300 text-teal-700"
                            />
                            <span>Nghiêm ngặt (&lt; ngưỡng)</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setCustomSurfaceLimits(null);
                              setEditingSurfaceLimits(false);
                            }}
                            className="text-[11px] text-slate-500 hover:text-slate-800"
                          >
                            Khôi phục mặc định
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeThresholdTab === 'air' && (
                  <div className="space-y-2.5 max-w-xl" data-testid="threshold-panel-air">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={areaCategories.includes('air_micro')}
                          onChange={() => toggleAreaCategory('air_micro')}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700"
                        />
                        <span>Áp dụng Ngưỡng vi sinh không khí (BHVS 001/2)</span>
                      </label>
                      <button
                        type="button"
                        aria-expanded={editingAirLimits}
                        aria-label="Chỉnh sửa ngưỡng vi sinh không khí"
                        onClick={() => {
                          if (!editingAirLimits && !customAirLimits) {
                            setCustomAirLimits(getDefaultAirLimits(areaAirZone));
                          }
                          if (!areaCategories.includes('air_micro')) {
                            setAreaCategories((prev) =>
                              prev.includes('air_micro') ? prev : [...prev, 'air_micro']
                            );
                          }
                          setEditingAirLimits((prev) => !prev);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900"
                      >
                        <Edit3 className="w-3 h-3" aria-hidden="true" />
                        <span>{editingAirLimits ? 'Thu gọn' : 'Chỉnh sửa'}</span>
                      </button>
                    </div>
                    <div>
                      <label htmlFor="cat-area-airzone" className="sr-only">
                        Ngưỡng vi sinh không khí
                      </label>
                      <select
                        id="cat-area-airzone"
                        value={areaAirZone}
                        onChange={(e) => {
                          const nextZone = e.target.value as AirZoneType;
                          setAreaAirZone(nextZone);
                          if (!areaCategories.includes('air_micro')) {
                            setAreaCategories((prev) =>
                              prev.includes('air_micro') ? prev : [...prev, 'air_micro']
                            );
                          }
                          if (customAirLimits) {
                            setCustomAirLimits(getDefaultAirLimits(nextZone));
                          }
                        }}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                      >
                        <option value="bsc">Tủ ATSH (&lt; 1 CFU)</option>
                        <option value="processing">Xử lý / Cấy (≤ 5 lắng / ≤ 10 m³)</option>
                        <option value="other">Khu vực khác (≤ 15 lắng / ≤ 30 m³)</option>
                      </select>
                    </div>
                    {customAirLimits && !editingAirLimits && (
                      <div className="text-[11px] font-mono text-teal-800">
                        Tùy chỉnh: {formatAirLimitsShort(customAirLimits)}
                      </div>
                    )}
                    {editingAirLimits && customAirLimits && (
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label htmlFor="cat-air-settle" className="block text-[11px] text-slate-600 mb-1">
                              Lắng bụi
                            </label>
                            <input
                              id="cat-air-settle"
                              type="number"
                              min="0"
                              step="1"
                              value={customAirLimits.settleMaxTpc}
                              onChange={(e) =>
                                setCustomAirLimits({
                                  ...customAirLimits,
                                  settleMaxTpc: Number(e.target.value),
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            />
                          </div>
                          <div>
                            <label htmlFor="cat-air-sampler" className="block text-[11px] text-slate-600 mb-1">
                              Hút khí (m³)
                            </label>
                            <input
                              id="cat-air-sampler"
                              type="number"
                              min="0"
                              step="1"
                              value={customAirLimits.samplerMaxTpc}
                              onChange={(e) =>
                                setCustomAirLimits({
                                  ...customAirLimits,
                                  samplerMaxTpc: Number(e.target.value),
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            />
                          </div>
                          <div>
                            <label htmlFor="cat-air-mold" className="block text-[11px] text-slate-600 mb-1">
                              Nấm max
                            </label>
                            <input
                              id="cat-air-mold"
                              type="number"
                              min="0"
                              step="1"
                              value={customAirLimits.maxMold}
                              onChange={(e) =>
                                setCustomAirLimits({
                                  ...customAirLimits,
                                  maxMold: Number(e.target.value),
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(customAirLimits.strictLess)}
                              onChange={(e) =>
                                setCustomAirLimits({
                                  ...customAirLimits,
                                  strictLess: e.target.checked,
                                })
                              }
                              className="w-3 h-3 rounded border-slate-300 text-teal-700"
                            />
                            <span>Nghiêm ngặt (&lt; ngưỡng)</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setCustomAirLimits(null);
                              setEditingAirLimits(false);
                            }}
                            className="text-[11px] text-slate-500 hover:text-slate-800"
                          >
                            Khôi phục mặc định
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeThresholdTab === 'uv' && (
                  <div className="space-y-2.5 max-w-xl" data-testid="threshold-panel-uv">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={areaCategories.includes('uv_efficacy')}
                          onChange={() => toggleAreaCategory('uv_efficacy')}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700"
                        />
                        <span>Áp dụng Ngưỡng hiệu năng đèn UV (BHVS 001/3)</span>
                      </label>
                      <button
                        type="button"
                        aria-expanded={editingUvLimits}
                        aria-label="Chỉnh sửa ngưỡng hiệu năng đèn UV"
                        onClick={() => {
                          if (!editingUvLimits && !customUvLimits) {
                            setCustomUvLimits(getDefaultUvLimits(areaUvZone));
                          }
                          if (!areaCategories.includes('uv_efficacy')) {
                            setAreaCategories((prev) =>
                              prev.includes('uv_efficacy') ? prev : [...prev, 'uv_efficacy']
                            );
                          }
                          setEditingUvLimits((prev) => !prev);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900"
                      >
                        <Edit3 className="w-3 h-3" aria-hidden="true" />
                        <span>{editingUvLimits ? 'Thu gọn' : 'Chỉnh sửa'}</span>
                      </button>
                    </div>
                    <div>
                      <label htmlFor="cat-area-uvzone" className="sr-only">
                        Ngưỡng hiệu năng đèn UV
                      </label>
                      <select
                        id="cat-area-uvzone"
                        value={areaUvZone}
                        onChange={(e) => {
                          const nextZone = e.target.value as UvZoneType;
                          setAreaUvZone(nextZone);
                          if (!areaCategories.includes('uv_efficacy')) {
                            setAreaCategories((prev) =>
                              prev.includes('uv_efficacy') ? prev : [...prev, 'uv_efficacy']
                            );
                          }
                          if (customUvLimits) {
                            setCustomUvLimits(getDefaultUvLimits(nextZone));
                          }
                        }}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                      >
                        <option value="uv_standard">Đèn UV phòng cấy chuẩn (Giảm ≥ 80% · ≤ 2500 giờ)</option>
                        <option value="uv_bsc">Đèn UV tủ ATSH cấp II (Giảm ≥ 80% · ≤ 2000 giờ)</option>
                        <option value="uv_strict">Đèn UV phòng vô trùng nghiêm ngặt (Giảm ≥ 90% · ≤ 1500 giờ)</option>
                      </select>
                    </div>
                    {customUvLimits && !editingUvLimits && (
                      <div className="text-[11px] font-mono text-teal-800">
                        Tùy chỉnh: {formatUvLimitsShort(customUvLimits)}
                      </div>
                    )}
                    {editingUvLimits && customUvLimits && (
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label htmlFor="cat-uv-minpct" className="block text-[11px] text-slate-600 mb-1">
                              Tỷ lệ diệt khuẩn min (%)
                            </label>
                            <input
                              id="cat-uv-minpct"
                              type="number"
                              min="1"
                              max="100"
                              step="1"
                              value={customUvLimits.minReductionPct}
                              onChange={(e) =>
                                setCustomUvLimits({
                                  ...customUvLimits,
                                  minReductionPct: Number(e.target.value),
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            />
                          </div>
                          <div>
                            <label htmlFor="cat-uv-hours" className="block text-[11px] text-slate-600 mb-1">
                              Giới hạn giờ đèn (giờ)
                            </label>
                            <input
                              id="cat-uv-hours"
                              type="number"
                              min="1"
                              step="100"
                              value={customUvLimits.maxLampHours ?? ''}
                              onChange={(e) =>
                                setCustomUvLimits({
                                  ...customUvLimits,
                                  maxLampHours: e.target.value === '' ? null : Number(e.target.value),
                                })
                              }
                              placeholder="Không giới hạn"
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end pt-1 border-t border-slate-200">
                          <button
                            type="button"
                            onClick={() => {
                              setCustomUvLimits(null);
                              setEditingUvLimits(false);
                            }}
                            className="text-[11px] text-slate-500 hover:text-slate-800"
                          >
                            Khôi phục mặc định
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeThresholdTab === 'mass' && (
                  <div className="space-y-2.5 max-w-xl" data-testid="threshold-panel-mass">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={areaMonitorMass}
                          onChange={() => setAreaMonitorMass((prev) => !prev)}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700"
                        />
                        <span>Áp dụng Ngưỡng khối lượng cân kỹ thuật</span>
                      </label>
                      <button
                        type="button"
                        aria-expanded={editingMassLimits}
                        aria-label="Chỉnh sửa ngưỡng khối lượng cân kỹ thuật"
                        onClick={() => {
                          if (!editingMassLimits && !customMassLimits) {
                            setCustomMassLimits(getDefaultMassLimits(areaMassZone));
                          }
                          if (!areaMonitorMass) {
                            setAreaMonitorMass(true);
                          }
                          setEditingMassLimits((prev) => !prev);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900"
                      >
                        <Edit3 className="w-3 h-3" aria-hidden="true" />
                        <span>{editingMassLimits ? 'Thu gọn' : 'Chỉnh sửa'}</span>
                      </button>
                    </div>
                    <div>
                      <label htmlFor="cat-area-masszone" className="sr-only">
                        Ngưỡng khối lượng cân kỹ thuật
                      </label>
                      <select
                        id="cat-area-masszone"
                        value={areaMassZone}
                        onChange={(e) => {
                          const nextZone = e.target.value as MassZoneType;
                          setAreaMassZone(nextZone);
                          if (!areaMonitorMass) {
                            setAreaMonitorMass(true);
                          }
                          if (customMassLimits) {
                            setCustomMassLimits(getDefaultMassLimits(nextZone));
                          }
                        }}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                      >
                        <option value="analytical_balance">Cân phân tích (± 0,2 mg · quả chuẩn 100 g)</option>
                        <option value="precision_balance">Cân kỹ thuật chính xác (± 2 mg · quả chuẩn 200 g)</option>
                        <option value="technical_balance">Cân kỹ thuật thông thường (± 0,02 g · quả chuẩn 500 g)</option>
                        <option value="moisture_balance">Cân sấy ẩm / cân đĩa (± 0,1 g · quả chuẩn 50 g)</option>
                      </select>
                    </div>
                    {customMassLimits && !editingMassLimits && (
                      <div className="text-[11px] font-mono text-teal-800">
                        Tùy chỉnh: {formatMassLimitsShort(customMassLimits)}
                      </div>
                    )}
                    {editingMassLimits && customMassLimits && (
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                        <div className="grid grid-cols-3 gap-2.5">
                          <div>
                            <label htmlFor="cat-mass-tol" className="block text-[11px] text-slate-600 mb-1">
                              Sai số cho phép (±)
                            </label>
                            <input
                              id="cat-mass-tol"
                              type="number"
                              min="0.0001"
                              step="0.001"
                              value={customMassLimits.maxTolerance}
                              onChange={(e) =>
                                setCustomMassLimits({
                                  ...customMassLimits,
                                  maxTolerance: Number(e.target.value),
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            />
                          </div>
                          <div>
                            <label htmlFor="cat-mass-unit" className="block text-[11px] text-slate-600 mb-1">
                              Đơn vị
                            </label>
                            <select
                              id="cat-mass-unit"
                              value={customMassLimits.unit}
                              onChange={(e) =>
                                setCustomMassLimits({
                                  ...customMassLimits,
                                  unit: e.target.value === 'mg' ? 'mg' : 'g',
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            >
                              <option value="mg">mg</option>
                              <option value="g">g</option>
                            </select>
                          </div>
                          <div>
                            <label htmlFor="cat-mass-weight" className="block text-[11px] text-slate-600 mb-1">
                              Quả chuẩn (g)
                            </label>
                            <input
                              id="cat-mass-weight"
                              type="number"
                              min="1"
                              step="10"
                              value={customMassLimits.checkWeightG ?? ''}
                              onChange={(e) =>
                                setCustomMassLimits({
                                  ...customMassLimits,
                                  checkWeightG: e.target.value === '' ? null : Number(e.target.value),
                                })
                              }
                              placeholder="Tùy chọn"
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end pt-1 border-t border-slate-200">
                          <button
                            type="button"
                            onClick={() => {
                              setCustomMassLimits(null);
                              setEditingMassLimits(false);
                            }}
                            className="text-[11px] text-slate-500 hover:text-slate-800"
                          >
                            Khôi phục mặc định
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeThresholdTab === 'oven' && (
                  <div className="space-y-2.5 max-w-xl" data-testid="threshold-panel-oven">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={areaMonitorOvenTemp}
                          onChange={() => setAreaMonitorOvenTemp((prev) => !prev)}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700"
                        />
                        <span>Áp dụng Ngưỡng nhiệt độ tủ ấm/tủ sấy</span>
                      </label>
                      <button
                        type="button"
                        aria-expanded={editingOvenTempLimits}
                        aria-label="Chỉnh sửa ngưỡng nhiệt độ tủ ấm/tủ sấy"
                        onClick={() => {
                          if (!editingOvenTempLimits && !customOvenTempLimits) {
                            setCustomOvenTempLimits(getDefaultOvenTempLimits(areaOvenTempZone));
                          }
                          if (!areaMonitorOvenTemp) {
                            setAreaMonitorOvenTemp(true);
                          }
                          setEditingOvenTempLimits((prev) => !prev);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900"
                      >
                        <Edit3 className="w-3 h-3" aria-hidden="true" />
                        <span>{editingOvenTempLimits ? 'Thu gọn' : 'Chỉnh sửa'}</span>
                      </button>
                    </div>
                    <div>
                      <label htmlFor="cat-area-ovenzone" className="sr-only">
                        Ngưỡng nhiệt độ tủ ấm/tủ sấy
                      </label>
                      <select
                        id="cat-area-ovenzone"
                        value={areaOvenTempZone}
                        onChange={(e) => {
                          const nextZone = e.target.value as OvenTempZoneType;
                          setAreaOvenTempZone(nextZone);
                          if (!areaMonitorOvenTemp) {
                            setAreaMonitorOvenTemp(true);
                          }
                          if (customOvenTempLimits) {
                            setCustomOvenTempLimits(getDefaultOvenTempLimits(nextZone));
                          }
                        }}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                      >
                        <option value="incubator_30">Tủ ấm 30 °C (30,0 ± 1,0 °C · 29–31 °C)</option>
                        <option value="incubator_37">Tủ ấm 37 °C (37,0 ± 1,0 °C · 36–38 °C)</option>
                        <option value="incubator_44">Tủ ấm 44 °C (44,0 ± 0,5 °C · 43,5–44,5 °C)</option>
                        <option value="drying_oven_105">Tủ sấy 105 °C (105,0 ± 2,0 °C · 103–107 °C)</option>
                        <option value="sterilizing_oven_170">Tủ sấy tiệt trùng 170 °C (165–175 °C)</option>
                        <option value="fridge_2_8">Tủ mát bảo quản (2,0–8,0 °C)</option>
                        <option value="freezer_neg20">Tủ đông sâu (-25,0 đến -15,0 °C)</option>
                      </select>
                    </div>
                    {customOvenTempLimits && !editingOvenTempLimits && (
                      <div className="text-[11px] font-mono text-teal-800">
                        Tùy chỉnh: {formatOvenTempLimitsShort(customOvenTempLimits)}
                      </div>
                    )}
                    {editingOvenTempLimits && customOvenTempLimits && (
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                        <div className="grid grid-cols-3 gap-2.5">
                          <div>
                            <label htmlFor="cat-oven-target" className="block text-[11px] text-slate-600 mb-1">
                              Mục tiêu (°C)
                            </label>
                            <input
                              id="cat-oven-target"
                              type="number"
                              step="0.5"
                              value={customOvenTempLimits.targetTempC ?? ''}
                              onChange={(e) =>
                                setCustomOvenTempLimits({
                                  ...customOvenTempLimits,
                                  targetTempC: e.target.value === '' ? null : Number(e.target.value),
                                })
                              }
                              placeholder="Tùy chọn"
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            />
                          </div>
                          <div>
                            <label htmlFor="cat-oven-min" className="block text-[11px] text-slate-600 mb-1">
                              Nhiệt độ min (°C)
                            </label>
                            <input
                              id="cat-oven-min"
                              type="number"
                              step="0.5"
                              value={customOvenTempLimits.minTempC}
                              onChange={(e) =>
                                setCustomOvenTempLimits({
                                  ...customOvenTempLimits,
                                  minTempC: Number(e.target.value),
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            />
                          </div>
                          <div>
                            <label htmlFor="cat-oven-max" className="block text-[11px] text-slate-600 mb-1">
                              Nhiệt độ max (°C)
                            </label>
                            <input
                              id="cat-oven-max"
                              type="number"
                              step="0.5"
                              value={customOvenTempLimits.maxTempC}
                              onChange={(e) =>
                                setCustomOvenTempLimits({
                                  ...customOvenTempLimits,
                                  maxTempC: Number(e.target.value),
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end pt-1 border-t border-slate-200">
                          <button
                            type="button"
                            onClick={() => {
                              setCustomOvenTempLimits(null);
                              setEditingOvenTempLimits(false);
                            }}
                            className="text-[11px] text-slate-500 hover:text-slate-800"
                          >
                            Khôi phục mặc định
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {formError && (
              <div role="alert" className="text-xs font-medium text-rose-700">
                {formError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setFormError('');
                }}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md"
              >
                {saving ? 'Đang lưu...' : editingAreaId ? 'Cập nhật khu vực' : 'Lưu khu vực vào danh mục'}
              </button>
            </div>
          </form>
        )}

        {formOpen && activeSubTab === 'equipment' && (
          <form
            onSubmit={handleSaveEquipment}
            noValidate
            className="p-5 bg-slate-50 border-b border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingEqId ? 'Chỉnh sửa thiết bị đo / hiệu chuẩn' : 'Thêm thiết bị đo & hiệu chuẩn mới'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setFormError('');
                }}
                aria-label="Đóng biểu mẫu thiết bị"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="cat-eq-code" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Mã thiết bị (ví dụ: TH-LAB-05)
                </label>
                <input
                  id="cat-eq-code"
                  type="text"
                  value={eqCode}
                  aria-invalid={Boolean(activeEqCodeConflict)}
                  onChange={(e) => {
                    setEqCode(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="TH-LAB-05"
                  className={`w-full px-3 py-2 text-sm font-mono bg-white border rounded-md ${
                    activeEqCodeConflict
                      ? 'border-rose-500 text-rose-800 focus:outline-none focus:border-rose-600'
                      : 'border-slate-300'
                  }`}
                />
                {activeEqCodeConflict && (
                  <p
                    role="alert"
                    data-testid="eq-code-duplicate-error"
                    className="mt-1.5 text-[11px] font-medium text-rose-700 flex items-start gap-1"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      Mã thiết bị &ldquo;{eqCode.trim().toUpperCase()}&rdquo; đã bị trùng lắp với{' '}
                      <strong>{activeEqCodeConflict.name}</strong>. Vui lòng chọn mã khác.
                    </span>
                  </p>
                )}
              </div>
              <div className="md:col-span-2">
                <label htmlFor="cat-eq-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Tên thiết bị / Model
                </label>
                <input
                  id="cat-eq-name"
                  type="text"
                  value={eqName}
                  onChange={(e) => setEqName(e.target.value)}
                  placeholder="Nhiệt ẩm kế điện tử Testo 608-H1"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="cat-eq-lab" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Lĩnh vực
                </label>
                <select
                  id="cat-eq-lab"
                  value={eqLabType}
                  onChange={(e) => setEqLabType(e.target.value as LabType)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  <option value="micro">Vi sinh - SHPT</option>
                  <option value="chem">Hóa học - Phân tích</option>
                </select>
              </div>
              <div>
                <label htmlFor="cat-eq-kind" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Phân loại thiết bị
                </label>
                <select
                  id="cat-eq-kind"
                  value={eqKind}
                  onChange={(e) => setEqKind(e.target.value as EquipmentKind)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  {(Object.keys(EQUIPMENT_KIND_LABELS) as EquipmentKind[]).map((k) => (
                    <option key={k} value={k}>
                      {EQUIPMENT_KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cat-eq-area" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Khu vực lắp đặt
                </label>
                <select
                  id="cat-eq-area"
                  value={eqAreaId}
                  onChange={(e) => setEqAreaId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  {areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cat-eq-due" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Ngày hết hạn hiệu chuẩn
                </label>
                <input
                  id="cat-eq-due"
                  type="date"
                  value={eqDueDate}
                  onChange={(e) => setEqDueDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cat-eq-cert" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Số giấy chứng nhận hiệu chuẩn / Đơn vị
                </label>
                <input
                  id="cat-eq-cert"
                  type="text"
                  value={eqCert}
                  onChange={(e) => setEqCert(e.target.value)}
                  placeholder="HC-2026-0812 (QUATEST 3)"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="cat-eq-notes" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Ghi chú sai số / Vị trí đặt
                </label>
                <input
                  id="cat-eq-notes"
                  type="text"
                  value={eqNotes}
                  onChange={(e) => setEqNotes(e.target.value)}
                  placeholder="Sai số ±0,5 °C, đặt cách sàn 1,5 m"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>

            {formError && (
              <div role="alert" className="text-xs font-medium text-rose-700">
                {formError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setFormError('');
                }}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md"
              >
                {saving ? 'Đang lưu...' : editingEqId ? 'Cập nhật thiết bị' : 'Lưu thiết bị vào danh mục'}
              </button>
            </div>
          </form>
        )}

        {formOpen && activeSubTab === 'personnel' && (
          <form
            onSubmit={handleSavePersonnel}
            noValidate
            className="p-5 bg-slate-50 border-b border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingPerId ? 'Chỉnh sửa hồ sơ nhân sự' : 'Thêm cán bộ phòng thử nghiệm mới'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setFormError('');
                }}
                aria-label="Đóng biểu mẫu nhân sự"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label htmlFor="cat-per-code" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Mã nhân sự
                </label>
                <select
                  id="cat-per-code"
                  value={perCode}
                  aria-invalid={Boolean(activePerCodeConflict)}
                  onChange={(e) => {
                    setPerCode(e.target.value);
                    if (formError) setFormError('');
                  }}
                  className={`w-full px-3 py-2 text-sm font-mono bg-white border rounded-md ${
                    activePerCodeConflict
                      ? 'border-rose-500 text-rose-800 focus:outline-none focus:border-rose-600'
                      : 'border-slate-300'
                  }`}
                >
                  <option value="-">— Chưa gán —</option>
                  {perCode &&
                    perCode !== '-' &&
                    !PRESET_PERSONNEL_CODES.includes(perCode) && (
                      <option value={perCode}>
                        {assignedPersonnelByCode.has(perCode.trim().toUpperCase())
                          ? `${perCode} (Đã dùng: ${assignedPersonnelByCode.get(perCode.trim().toUpperCase())?.fullName})`
                          : perCode}
                      </option>
                    )}
                  {PRESET_PERSONNEL_CODES.map((code) => {
                    const owner = assignedPersonnelByCode.get(code.toUpperCase());
                    return (
                      <option key={code} value={code}>
                        {owner ? `${code} (Đã dùng: ${owner.fullName})` : code}
                      </option>
                    );
                  })}
                </select>
                {activePerCodeConflict && (
                  <p
                    role="alert"
                    data-testid="per-code-duplicate-error"
                    className="mt-1.5 text-[11px] font-medium text-rose-700 flex items-start gap-1"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      Mã nhân sự &ldquo;{perCode.trim().toUpperCase()}&rdquo; đã bị trùng lắp với{' '}
                      <strong>{activePerCodeConflict.fullName}</strong>.
                    </span>
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="cat-per-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Họ và tên (kèm chức danh)
                </label>
                <input
                  id="cat-per-name"
                  type="text"
                  value={perName}
                  onChange={(e) => setPerName(e.target.value)}
                  placeholder="KTV. Vũ Thành Nam"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="cat-per-role" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Vai trò
                </label>
                <select
                  id="cat-per-role"
                  value={perRole}
                  onChange={(e) => setPerRole(e.target.value as PersonnelRole)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  {ACTIVE_PERSONNEL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {PERSONNEL_ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span
                    id="cat-per-scope-label"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Phạm vi
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPerScopes(
                        perScopes.length === ACTIVE_PERSONNEL_SCOPES.length
                          ? ['VSCĐ']
                          : [...ACTIVE_PERSONNEL_SCOPES]
                      )
                    }
                    className="text-[11px] font-medium text-teal-700 hover:text-teal-900"
                  >
                    {perScopes.length === ACTIVE_PERSONNEL_SCOPES.length ? 'Chỉ 1 Labo' : 'Chọn tất cả'}
                  </button>
                </div>
                <div
                  id="cat-per-scope"
                  role="group"
                  aria-labelledby="cat-per-scope-label"
                  className="grid grid-cols-2 sm:grid-cols-4 gap-1.5"
                >
                  {ACTIVE_PERSONNEL_SCOPES.map((code) => {
                    const checked = perScopes.includes(code);
                    return (
                      <label
                        key={code}
                        className={`inline-flex items-center justify-center gap-1.5 px-2 py-2 text-xs font-mono font-medium rounded-md border cursor-pointer transition-colors select-none ${
                          checked
                            ? 'bg-teal-50 border-teal-600 text-teal-800'
                            : 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePerScope(code)}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700 accent-teal-700"
                        />
                        <span>{code}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
              <div className="md:col-span-2">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span
                    id="cat-per-qual-label"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Trách nhiệm
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPerResponsibilities(
                        perResponsibilities.length === PERSONNEL_RESPONSIBILITY_OPTIONS.length
                          ? ['Kiểm soát FEC']
                          : [...PERSONNEL_RESPONSIBILITY_OPTIONS]
                      )
                    }
                    className="text-[11px] font-medium text-teal-700 hover:text-teal-900"
                  >
                    {perResponsibilities.length === PERSONNEL_RESPONSIBILITY_OPTIONS.length
                      ? 'Chỉ 1 mục'
                      : 'Chọn tất cả'}
                  </button>
                </div>
                <div
                  id="cat-per-qual"
                  role="group"
                  aria-labelledby="cat-per-qual-label"
                  className="flex flex-wrap gap-2"
                >
                  {PERSONNEL_RESPONSIBILITY_OPTIONS.map((resp) => {
                    const checked = perResponsibilities.includes(resp);
                    return (
                      <label
                        key={resp}
                        className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-md border cursor-pointer transition-colors select-none ${
                          checked
                            ? 'bg-teal-50 border-teal-600 text-teal-800'
                            : 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePerResponsibility(resp)}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-teal-700 accent-teal-700"
                        />
                        <span>{resp}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="pt-4">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={perActive}
                    onChange={(e) => setPerActive(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-teal-700"
                  />
                  Đang công tác &amp; được ủy quyền đo kiểm
                </label>
              </div>
            </div>

            {formError && (
              <div role="alert" className="text-xs font-medium text-rose-700">
                {formError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setFormError('');
                }}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md"
              >
                {saving ? 'Đang lưu...' : editingPerId ? 'Cập nhật nhân sự' : 'Lưu nhân sự vào danh mục'}
              </button>
            </div>
          </form>
        )}

        {formOpen && activeSubTab === 'standards' && (
          <form
            onSubmit={handleSaveStandard}
            noValidate
            className="p-5 bg-slate-50 border-b border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingStdId ? 'Điều chỉnh & Cập nhật Ngưỡng chuẩn' : 'Thêm Ngưỡng chuẩn & Biểu mẫu mới'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setFormError('');
                }}
                aria-label="Đóng biểu mẫu ngưỡng chuẩn"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label htmlFor="cat-std-code" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Mã biểu mẫu
                </label>
                <input
                  id="cat-std-code"
                  type="text"
                  value={stdFormCode}
                  onChange={(e) => setStdFormCode(e.target.value)}
                  placeholder="BM-VS-001/0"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="cat-std-sop" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Tài liệu / SOP tham chiếu
                </label>
                <input
                  id="cat-std-sop"
                  type="text"
                  value={stdSopRef}
                  onChange={(e) => setStdSopRef(e.target.value)}
                  placeholder="HDVS 001 - LBH: 08 (§4.1)"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="cat-std-lab" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Labo
                </label>
                <select
                  id="cat-std-lab"
                  value={stdLabo}
                  onChange={(e) => handleStdLaboChange(e.target.value as LaboCode)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md"
                >
                  {PRESET_STANDARD_LABOS.map((labo) => (
                    <option key={labo} value={labo}>
                      {labo}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cat-std-category" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Hạng mục kiểm soát
                </label>
                <select
                  id="cat-std-category"
                  value={stdCategory}
                  onChange={(e) => setStdCategory(e.target.value as MonitoringCategory)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  {ALL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {AREA_CATEGORY_CHECKBOX_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cat-std-param" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Chỉ tiêu kiểm soát
                </label>
                <select
                  id="cat-std-param"
                  value={stdParamName}
                  onChange={(e) => setStdParamName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  <option value="">— Chọn chỉ tiêu kiểm soát —</option>
                  {stdParamName && !PRESET_STANDARD_PARAMETERS.includes(stdParamName) && (
                    <option value={stdParamName}>{stdParamName}</option>
                  )}
                  {PRESET_STANDARD_PARAMETERS.map((param) => (
                    <option key={param} value={param}>
                      {param}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cat-std-scope" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Lab
                </label>
                <select
                  id="cat-std-scope"
                  value={stdZoneScope}
                  onChange={(e) => {
                    const nextScope = e.target.value;
                    setStdZoneScope(nextScope);
                    if (nextScope === 'Hóa học') {
                      setStdLabType('chem');
                    } else if (nextScope === 'Sinh học') {
                      setStdLabType('micro');
                    }
                  }}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  <option value="">— Chọn Lab —</option>
                  {stdZoneScope && !PRESET_STANDARD_LAB_SCOPES.includes(stdZoneScope) && (
                    <option value={stdZoneScope}>{stdZoneScope}</option>
                  )}
                  {PRESET_STANDARD_LAB_SCOPES.map((scope) => (
                    <option key={scope} value={scope}>
                      {scope}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label htmlFor="cat-std-criteria" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Ngưỡng chấp nhận
                </label>
                <input
                  id="cat-std-criteria"
                  type="text"
                  value={stdAcceptance}
                  onChange={(e) => setStdAcceptance(e.target.value)}
                  placeholder="18,0–27,0 °C · Độ ẩm ≤ 70,0 %RH"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label htmlFor="cat-std-freq" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Tần suất giám sát
                </label>
                <input
                  id="cat-std-freq"
                  type="text"
                  value={stdFrequency}
                  onChange={(e) => setStdFrequency(e.target.value)}
                  placeholder="Hàng ngày (2 lần/ngày: 08:00 & 14:00)"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cat-std-action" className="block text-xs font-medium text-slate-700 mb-1.5">
                Biện pháp xử lý khi vượt ngưỡng
              </label>
              <textarea
                id="cat-std-action"
                rows={2}
                value={stdAction}
                onChange={(e) => setStdAction(e.target.value)}
                placeholder="Nếu RH > 70%: tăng cường kiểm tra TPC & nấm mốc, bật máy hút ẩm và theo dõi lại."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
              />
            </div>

            {formError && (
              <div role="alert" className="text-xs font-medium text-rose-700">
                {formError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setFormError('');
                }}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md"
              >
                {saving
                  ? 'Đang lưu...'
                  : editingStdId
                  ? 'Cập nhật ngưỡng chuẩn'
                  : 'Lưu ngưỡng chuẩn vào danh mục'}
              </button>
            </div>
          </form>
        )}

        {/* TAB 1: AREAS & ROOMS */}
        {activeSubTab === 'areas' && (
          <div>
            {duplicateAreaCodes.size > 0 && (
              <div
                role="alert"
                data-testid="area-duplicate-banner"
                className="px-4 py-3 bg-rose-50 border-b border-rose-200 text-xs text-rose-800 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">
                    Phát hiện {duplicateAreaCodes.size} mã Khu vực/Thiết bị bị trùng lắp:
                  </span>{' '}
                  {Array.from(duplicateAreaCodes.entries())
                    .map(([code, items]) => `${code} (${items.map((a) => a.name).join(', ')})`)
                    .join(' · ')}
                  . Vui lòng chỉnh sửa để mỗi Khu vực/Thiết bị có một mã duy nhất.
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse" data-testid="catalog-areas-table">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4 whitespace-nowrap">Mã Khu vực/Thiết bị</th>
                    <th className="py-3 px-4">Khu vực/Thiết bị</th>
                    <th className="py-3 px-4 whitespace-nowrap">Labo</th>
                    <th className="py-3 px-4">Hạng mục kiểm soát áp dụng</th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredAreas.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                        Không tìm thấy khu vực nào phù hợp với bộ lọc.
                      </td>
                    </tr>
                  ) : (
                    filteredAreas.map((area) => {
                      const isDuplicateCode = duplicateAreaCodeKeys.has(
                        normalizeAreaCodeKey(area.code)
                      );
                      return (
                        <tr
                          key={area.id}
                          className={
                            isDuplicateCode
                              ? 'bg-rose-50/70 hover:bg-rose-50 transition-colors'
                              : 'hover:bg-slate-50/70 transition-colors'
                          }
                        >
                          <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              <span className={isDuplicateCode ? 'text-rose-700' : ''}>
                                {area.code}
                              </span>
                              {isDuplicateCode && (
                                <span
                                  data-testid="area-duplicate-tag"
                                  className="font-sans text-[10px] font-semibold text-rose-700"
                                >
                                  · Trùng mã
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900">{area.name}</td>
                          <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                            {area.laboCode || LAB_TYPE_LABELS[area.labType]}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {formatAreaCategoryLabels(area).join(' · ')}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  onQuickMonitorArea(
                                    area.categories.find((c) => c !== 'chem_comfort') || 'temp_rh',
                                    area.id
                                  )
                                }
                                aria-label={`Đo mới cho ${area.name}`}
                                className="px-2.5 py-1 text-xs font-medium text-teal-800 border border-teal-200 bg-teal-50/60 hover:bg-teal-100 rounded transition-colors"
                              >
                                Đo mới
                              </button>
                              {canManageCatalog && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditArea(area)}
                                    aria-label={`Chỉnh sửa khu vực ${area.code}`}
                                    className="p-1 text-slate-400 hover:text-slate-800 transition-colors"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteArea(area.id)}
                                    disabled={areas.length <= 1}
                                    aria-label={`Xóa khu vực ${area.code}`}
                                    className="p-1 text-slate-400 hover:text-rose-700 disabled:opacity-30 transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: EQUIPMENT & CALIBRATION */}
        {activeSubTab === 'equipment' && (
          <div>
            {duplicateEquipmentCodes.size > 0 && (
              <div
                role="alert"
                data-testid="equipment-duplicate-banner"
                className="px-4 py-3 bg-rose-50 border-b border-rose-200 text-xs text-rose-800 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">
                    Phát hiện {duplicateEquipmentCodes.size} mã thiết bị đo bị trùng lắp:
                  </span>{' '}
                  {Array.from(duplicateEquipmentCodes.entries())
                    .map(([code, items]) => `${code} (${items.map((e) => e.name).join(', ')})`)
                    .join(' · ')}
                  . Vui lòng chỉnh sửa để mỗi thiết bị có một mã duy nhất.
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse" data-testid="catalog-equipment-table">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4 whitespace-nowrap">Mã thiết bị</th>
                    <th className="py-3 px-4">Tên thiết bị &amp; Phân loại</th>
                    <th className="py-3 px-4">Khu vực lắp đặt</th>
                    <th className="py-3 px-4 whitespace-nowrap">Số GCN hiệu chuẩn</th>
                    <th className="py-3 px-4 whitespace-nowrap">Hạn hiệu chuẩn</th>
                    <th className="py-3 px-4 whitespace-nowrap">Tình trạng</th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredEquipment.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                        Không có thiết bị đo nào khớp với bộ lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    filteredEquipment.map((item) => {
                      const cal = evaluateCalibrationStatus(item.calibrationDueDate, todayIso);
                      const isDuplicateEqCode = duplicateEquipmentCodes.has(
                        item.code.trim().toUpperCase()
                      );
                      return (
                        <tr
                          key={item.id}
                          className={
                            isDuplicateEqCode
                              ? 'bg-rose-50/70 hover:bg-rose-50 transition-colors'
                              : 'hover:bg-slate-50/70 transition-colors'
                          }
                        >
                          <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              <span className={isDuplicateEqCode ? 'text-rose-700' : ''}>
                                {item.code}
                              </span>
                              {isDuplicateEqCode && (
                                <span
                                  data-testid="equipment-duplicate-tag"
                                  className="font-sans text-[10px] font-semibold text-rose-700"
                                >
                                  · Trùng mã
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900">{item.name}</div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {EQUIPMENT_KIND_LABELS[item.equipmentKind]} · {LAB_TYPE_LABELS[item.labType]}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">{item.areaName}</td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                            {item.calibrationCert}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                            {item.calibrationDueDate}
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                            {cal.status === 'valid' && (
                              <span className="text-emerald-700">● Còn hạn</span>
                            )}
                            {cal.status === 'due_soon' && (
                              <span className="text-amber-700">▲ Còn {cal.daysRemaining} ngày</span>
                            )}
                            {cal.status === 'expired' && (
                              <span className="text-rose-700">✖ Quá hạn</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {canManageCatalog ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openEditEquipment(item)}
                                  aria-label={`Chỉnh sửa thiết bị ${item.code}`}
                                  className="p-1 text-slate-400 hover:text-slate-800 transition-colors"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteEquipment(item.id)}
                                  aria-label={`Xóa thiết bị ${item.code}`}
                                  className="p-1 text-slate-400 hover:text-rose-700 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">Chỉ xem</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: ISO 17025 / GLP THRESHOLDS & FORM CODES */}
        {activeSubTab === 'standards' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse" data-testid="catalog-standards-table">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4 whitespace-nowrap">Biểu mẫu / SOP</th>
                  <th className="py-3 px-4">Chỉ tiêu &amp; Phạm vi áp dụng</th>
                  <th className="py-3 px-4">Ngưỡng chấp nhận ISO/GLP</th>
                  <th className="py-3 px-4 whitespace-nowrap">Tần suất</th>
                  <th className="py-3 px-4">Biện pháp khi vượt ngưỡng</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStandards.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                      Không tìm thấy ngưỡng chuẩn nào phù hợp với bộ lọc.
                    </td>
                  </tr>
                ) : (
                  filteredStandards.map((std) => (
                    <tr key={std.id} className="hover:bg-slate-50/70 transition-colors align-top">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono text-xs font-semibold text-teal-800">{std.formCode}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{std.sopRef}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-900">{std.parameterName}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{std.zoneScope}</div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-800">{std.acceptanceCriteria}</td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">{std.frequency}</td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">{std.exceedanceAction}</td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {canManageCatalog ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditStandard(std)}
                              aria-label={`Chỉnh sửa ngưỡng ${std.formCode} — ${std.parameterName}`}
                              className="p-1.5 text-slate-400 hover:text-teal-700 rounded"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (!onDeleteStandard) return;
                                void onDeleteStandard(std.id);
                                setStatusNotice(`Đã xóa ngưỡng chuẩn ${std.formCode} — ${std.parameterName}.`);
                              }}
                              disabled={standards.length <= 1}
                              aria-label={`Xóa ngưỡng ${std.formCode} — ${std.parameterName}`}
                              className="p-1.5 text-slate-400 hover:text-rose-700 disabled:opacity-30 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Chỉ xem</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 4: LAB PERSONNEL */}
        {activeSubTab === 'personnel' && (
          <div>
            {duplicatePersonnelCodes.size > 0 && (
              <div
                role="alert"
                data-testid="personnel-duplicate-banner"
                className="px-4 py-3 bg-rose-50 border-b border-rose-200 text-xs text-rose-800 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">
                    Phát hiện {duplicatePersonnelCodes.size} mã nhân sự bị trùng lắp:
                  </span>{' '}
                  {Array.from(duplicatePersonnelCodes.entries())
                    .map(
                      ([code, members]) =>
                        `${code} (${members.map((m) => m.fullName).join(', ')})`
                    )
                    .join(' · ')}
                  . Vui lòng chỉnh sửa để mỗi cán bộ có một mã nhân sự duy nhất.
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse" data-testid="catalog-personnel-table">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th aria-sort="ascending" className="py-3 px-4 whitespace-nowrap">
                    Mã nhân sự <span className="text-teal-700 ml-0.5" aria-hidden="true">↑</span>
                  </th>
                  <th className="py-3 px-4">Họ và tên</th>
                  <th className="py-3 px-4 whitespace-nowrap">Vai trò</th>
                  <th className="py-3 px-4 whitespace-nowrap">Phạm vi</th>
                  <th className="py-3 px-4">Trách nhiệm</th>
                  <th className="py-3 px-4 whitespace-nowrap">Trạng thái</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredPersonnel.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                      Không tìm thấy nhân sự nào phù hợp.
                    </td>
                  </tr>
                ) : (
                  filteredPersonnel.map((person) => {
                    const normalizedCode = person.code.trim().toUpperCase();
                    const isDuplicateCode =
                      normalizedCode !== '' &&
                      normalizedCode !== '-' &&
                      duplicatePersonnelCodes.has(normalizedCode);
                    return (
                    <tr
                      key={person.id}
                      className={
                        isDuplicateCode
                          ? 'bg-rose-50/70 hover:bg-rose-50 transition-colors'
                          : 'hover:bg-slate-50/70 transition-colors'
                      }
                    >
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {person.code === '-' ? (
                          <span className="text-slate-400 font-normal">—</span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5">
                            <span className={isDuplicateCode ? 'text-rose-700' : ''}>
                              {person.code}
                            </span>
                            {isDuplicateCode && (
                              <span
                                data-testid="personnel-duplicate-tag"
                                className="font-sans text-[10px] font-semibold text-rose-700"
                              >
                                · Trùng mã
                              </span>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {person.fullName}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {PERSONNEL_ROLE_LABELS[person.role] || person.role}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-700 whitespace-nowrap">
                        {formatPersonnelScopeLabel(person)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{person.qualification}</td>
                      <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                        {person.active ? (
                          <span className="text-emerald-700">● Đang công tác</span>
                        ) : (
                          <span className="text-slate-400">— Tạm ngưng</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {canManageCatalog ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditPersonnel(person)}
                              aria-label={`Chỉnh sửa nhân sự ${person.code}`}
                              className="p-1 text-slate-400 hover:text-slate-800 transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeletePersonnel(person.id)}
                              aria-label={`Xóa nhân sự ${person.code}`}
                              className="p-1 text-slate-400 hover:text-rose-700 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Chỉ xem</span>
                        )}
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
