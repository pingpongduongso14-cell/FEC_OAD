import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  Edit3,
  Keyboard,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  EQUIPMENT_KIND_LABELS,
  evaluateCalibrationStatus,
  generateAreasCsv,
  generateEquipmentCsv,
  generatePersonnelCsv,
  ISO_STANDARDS_CATALOG,
  PERSONNEL_ROLE_LABELS,
  validateAreaDraft,
  validateEquipmentDraft,
  validatePersonnelDraft,
} from '../domain/catalogData';
import { CATEGORY_LABELS, LAB_TYPE_LABELS } from '../domain/isoRules';
import {
  applyVietnameseTelexStep,
  stripVietnameseDiacritics,
} from '../domain/vietnameseTelex';
import {
  AirZoneType,
  ChemPressureZone,
  EquipmentKind,
  LabAreaConfig,
  LabEquipmentItem,
  LaboCode,
  LabPersonnelItem,
  LabType,
  MonitoringCategory,
  PersonnelRole,
  SurfaceZoneType,
  TempRhZoneType,
} from '../domain/types';

type CatalogTab = 'areas' | 'equipment' | 'standards' | 'personnel';

interface DataCatalogViewProps {
  areas: LabAreaConfig[];
  equipment: LabEquipmentItem[];
  personnel: LabPersonnelItem[];
  onUpsertArea: (area: LabAreaConfig) => Promise<void>;
  onDeleteArea: (areaId: string) => Promise<void>;
  onUpsertEquipment: (item: LabEquipmentItem) => Promise<void>;
  onDeleteEquipment: (itemId: string) => Promise<void>;
  onUpsertPersonnel: (person: LabPersonnelItem) => Promise<void>;
  onDeletePersonnel: (personId: string) => Promise<void>;
  onQuickMonitorArea: (category: MonitoringCategory, areaId: string) => void;
}

const ALL_CATEGORIES: MonitoringCategory[] = [
  'temp_rh',
  'surface_micro',
  'air_micro',
  'uv_efficacy',
  'chem_comfort',
];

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
  onUpsertArea,
  onDeleteArea,
  onUpsertEquipment,
  onDeleteEquipment,
  onUpsertPersonnel,
  onDeletePersonnel,
  onQuickMonitorArea,
}: DataCatalogViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<CatalogTab>('areas');
  const [labFilter, setLabFilter] = useState<'all' | LabType>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>('');
  const [statusNotice, setStatusNotice] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  // Area form state
  const [editingAreaId, setEditingAreaId] = useState<string | undefined>(undefined);
  const [areaCode, setAreaCode] = useState<string>('');
  const [areaCodeTelexEnabled, setAreaCodeTelexEnabled] = useState<boolean>(true);
  const areaCodeComposingRef = useRef<boolean>(false);
  const areaCodeInputRef = useRef<HTMLInputElement | null>(null);
  const [areaName, setAreaName] = useState<string>('');
  const [areaLabo, setAreaLabo] = useState<LaboCode>('VSCĐ');
  const [areaLabType, setAreaLabType] = useState<LabType>('micro');
  const [areaCategories, setAreaCategories] = useState<MonitoringCategory[]>(['temp_rh']);
  const [areaTempZone, setAreaTempZone] = useState<TempRhZoneType>('micro_testing');
  const [areaSurfaceZone, setAreaSurfaceZone] = useState<SurfaceZoneType>('processing');
  const [areaAirZone, setAreaAirZone] = useState<AirZoneType>('processing');
  const [areaPressureZone, setAreaPressureZone] = useState<ChemPressureZone>('negative_chem_lab');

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
  const [perCode, setPerCode] = useState<string>('');
  const [perName, setPerName] = useState<string>('');
  const [perRole, setPerRole] = useState<PersonnelRole>('analyst');
  const [perScope, setPerScope] = useState<'all' | LabType>('micro');
  const [perQualification, setPerQualification] = useState<string>('');
  const [perActive, setPerActive] = useState<boolean>(true);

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
      if (
        q &&
        !e.code.toLowerCase().includes(q) &&
        !e.name.toLowerCase().includes(q) &&
        !e.areaName.toLowerCase().includes(q) &&
        !e.calibrationCert.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [equipment, labFilter, q]);

  const filteredStandards = useMemo(() => {
    return ISO_STANDARDS_CATALOG.filter((s) => {
      if (labFilter !== 'all' && s.labType !== labFilter) return false;
      if (
        q &&
        !s.formCode.toLowerCase().includes(q) &&
        !s.parameterName.toLowerCase().includes(q) &&
        !s.sopRef.toLowerCase().includes(q) &&
        !s.acceptanceCriteria.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [labFilter, q]);

  const filteredPersonnel = useMemo(() => {
    return personnel.filter((p) => {
      if (labFilter !== 'all' && p.labScope !== 'all' && p.labScope !== labFilter) return false;
      if (
        q &&
        !p.code.toLowerCase().includes(q) &&
        !p.fullName.toLowerCase().includes(q) &&
        !p.qualification.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [personnel, labFilter, q]);

  const resetForms = () => {
    setFormError('');
    setEditingAreaId(undefined);
    setAreaCode('');
    setAreaName('');
    setAreaLabo('VSCĐ');
    setAreaLabType('micro');
    setAreaCategories(['temp_rh']);
    setAreaTempZone('micro_testing');
    setAreaSurfaceZone('processing');
    setAreaAirZone('processing');
    setAreaPressureZone('negative_chem_lab');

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
    setPerCode('');
    setPerName('');
    setPerRole('analyst');
    setPerScope('micro');
    setPerQualification('');
    setPerActive(true);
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
    setAreaCategories(area.categories);
    setAreaTempZone(area.tempRhZone || (area.labType === 'micro' ? 'micro_testing' : 'chem_testing'));
    setAreaSurfaceZone(area.surfaceZone || 'processing');
    setAreaAirZone(area.airZone || 'processing');
    setAreaPressureZone(area.chemPressureZone || 'negative_chem_lab');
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
    setPerRole(person.role);
    setPerScope(person.labScope);
    setPerQualification(person.qualification);
    setPerActive(person.active);
    setFormOpen(true);
  };

  const toggleAreaCategory = (cat: MonitoringCategory) => {
    setAreaCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleAreaCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawNext = e.target.value;
    const isNativeComposing =
      areaCodeComposingRef.current ||
      Boolean((e.nativeEvent as InputEvent & { isComposing?: boolean }).isComposing);

    if (!areaCodeTelexEnabled || isNativeComposing) {
      setAreaCode(rawNext);
      return;
    }

    const caretPos = e.target.selectionStart ?? rawNext.length;
    const { value, caret } = applyVietnameseTelexStep(areaCode, rawNext, caretPos);
    setAreaCode(value);

    if (value !== rawNext) {
      window.requestAnimationFrame(() => {
        if (areaCodeInputRef.current) {
          areaCodeInputRef.current.setSelectionRange(caret, caret);
        }
      });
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
        tempRhZone: areaTempZone,
        surfaceZone: areaSurfaceZone,
        airZone: areaAirZone,
        chemPressureZone: areaPressureZone,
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
    const result = validatePersonnelDraft(
      {
        id: editingPerId,
        code: perCode,
        fullName: perName,
        role: perRole,
        labScope: perScope,
        qualification: perQualification,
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
          : `Đã thêm nhân sự ${result.person.fullName} (${result.person.code}) vào danh mục phòng thử nghiệm.`
      );
      resetForms();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu nhân sự.');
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
    } else if (activeSubTab === 'personnel') {
      downloadCsvFile(
        generatePersonnelCsv(filteredPersonnel),
        `FEC-danh-muc-nhan-su-${todayIso}.csv`
      );
      setStatusNotice('Đã xuất danh mục Nhân sự phòng thử nghiệm ra tệp CSV.');
    }
  };

  const subTabs: { id: CatalogTab; label: string; count: number }[] = [
    { id: 'areas', label: 'Khu vực & Phòng TN', count: areas.length },
    { id: 'equipment', label: 'Thiết bị & Hiệu chuẩn', count: equipment.length },
    { id: 'standards', label: 'Ngưỡng chuẩn & Biểu mẫu', count: ISO_STANDARDS_CATALOG.length },
    { id: 'personnel', label: 'Nhân sự phòng TN', count: personnel.length },
  ];

  const primaryAddLabel =
    activeSubTab === 'areas'
      ? 'Thêm khu vực'
      : activeSubTab === 'equipment'
      ? 'Thêm thiết bị'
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
            <span className="text-3xl font-mono font-semibold text-teal-800 tabular-nums">
              {ISO_STANDARDS_CATALOG.length}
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
              {activeSubTab !== 'standards' && (
                <button
                  type="button"
                  onClick={handleExportCurrentCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded-md transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Xuất CSV
                </button>
              )}
              {primaryAddLabel && (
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
                {editingAreaId ? 'Chỉnh sửa khu vực kiểm soát' : 'Thêm khu vực / Phòng thử nghiệm mới'}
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
                <div className="min-h-[24px] flex items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="cat-area-code" className="block text-xs font-medium text-slate-700">
                    Mã khu vực
                  </label>
                  <button
                    type="button"
                    aria-pressed={areaCodeTelexEnabled}
                    onClick={() => setAreaCodeTelexEnabled((prev) => !prev)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border transition-colors ${
                      areaCodeTelexEnabled
                        ? 'bg-teal-50 border-teal-600 text-teal-800'
                        : 'bg-white border-slate-300 text-slate-500 hover:text-slate-800'
                    }`}
                    title="Bật bộ gõ tiếng Việt Telex trực tiếp trong ô Mã khu vực"
                  >
                    <Keyboard className="w-3 h-3" aria-hidden="true" />
                    <span>{areaCodeTelexEnabled ? 'Tiếng Việt (Telex): Bật' : 'Telex: Tắt'}</span>
                  </button>
                </div>
                <input
                  ref={areaCodeInputRef}
                  id="cat-area-code"
                  type="text"
                  lang="vi"
                  maxLength={40}
                  value={areaCode}
                  onCompositionStart={() => {
                    areaCodeComposingRef.current = true;
                  }}
                  onCompositionEnd={() => {
                    areaCodeComposingRef.current = false;
                  }}
                  onChange={handleAreaCodeChange}
                  placeholder="PTN-VSCĐ-01 hoặc Phòng Cấy 01"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Hỗ trợ gõ tiếng Việt có dấu (UniKey hoặc Telex: dd→đ, aw→ă, oo→ô, ow→ơ, uw→ư, s/f/r/x/j).
                </p>
              </div>
              <div>
                <div className="min-h-[24px] flex items-center mb-1.5">
                  <label htmlFor="cat-area-name" className="block text-xs font-medium text-slate-700">
                    Tên khu vực / Phòng / Thiết bị
                  </label>
                </div>
                <input
                  id="cat-area-name"
                  type="text"
                  value={areaName}
                  onChange={(e) => setAreaName(e.target.value)}
                  placeholder="Phòng Nuôi cấy Nấm men - Mốc"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
                />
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
                    setAreaTempZone(nextLab === 'micro' ? 'micro_testing' : 'chem_testing');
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
                {ALL_CATEGORIES.map((cat) => (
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
                    {CATEGORY_LABELS[cat]}
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {areaCategories.includes('temp_rh') && (
                <div>
                  <label htmlFor="cat-area-tempzone" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Ngưỡng Nhiệt độ &amp; Độ ẩm
                  </label>
                  <select
                    id="cat-area-tempzone"
                    value={areaTempZone}
                    onChange={(e) => setAreaTempZone(e.target.value as TempRhZoneType)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    <option value="micro_testing">Vi sinh thử nghiệm (18–27 °C · ≤ 70% RH)</option>
                    <option value="storage_media_chem">Kho môi trường/HC (≤ 25 °C · &lt; 60% RH)</option>
                    <option value="chem_balance_instrument">Phòng Cân/HPLC (20–25 °C · 35–60% RH)</option>
                    <option value="chem_testing">Phòng Hóa lý (18–27 °C · ≤ 70% RH)</option>
                    <option value="chem_storage">Kho Hóa chất CRM (15–25 °C · &lt; 60% RH)</option>
                  </select>
                </div>
              )}
              {areaCategories.includes('surface_micro') && (
                <div>
                  <label htmlFor="cat-area-surfzone" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Phân vùng Vi sinh bề mặt
                  </label>
                  <select
                    id="cat-area-surfzone"
                    value={areaSurfaceZone}
                    onChange={(e) => setAreaSurfaceZone(e.target.value as SurfaceZoneType)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    <option value="bsc">Tủ ATSH (&lt; 1 CFU/cm²)</option>
                    <option value="processing">Xử lý / Cân / Cấy (≤ 5 CFU/cm²)</option>
                    <option value="other">Khu vực khác (≤ 10 CFU/cm²)</option>
                  </select>
                </div>
              )}
              {areaCategories.includes('air_micro') && (
                <div>
                  <label htmlFor="cat-area-airzone" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Phân vùng Vi sinh không khí
                  </label>
                  <select
                    id="cat-area-airzone"
                    value={areaAirZone}
                    onChange={(e) => setAreaAirZone(e.target.value as AirZoneType)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    <option value="bsc">Tủ ATSH (&lt; 1 CFU)</option>
                    <option value="processing">Xử lý / Cấy (≤ 5 lắng / ≤ 10 m³)</option>
                    <option value="other">Khu vực khác (≤ 15 lắng / ≤ 30 m³)</option>
                  </select>
                </div>
              )}
              {areaCategories.includes('chem_comfort') && (
                <div>
                  <label htmlFor="cat-area-preszone" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Chế độ chênh áp Hóa học
                  </label>
                  <select
                    id="cat-area-preszone"
                    value={areaPressureZone}
                    onChange={(e) => setAreaPressureZone(e.target.value as ChemPressureZone)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    <option value="negative_chem_lab">Áp âm phòng Hóa (-15 đến -5 Pa)</option>
                    <option value="positive_balance_room">Áp dương phòng Cân (+5 đến +15 Pa)</option>
                  </select>
                </div>
              )}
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
                  onChange={(e) => setEqCode(e.target.value)}
                  placeholder="TH-LAB-05"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md"
                />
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
                  Mã nhân sự (ví dụ: NV-HH-02)
                </label>
                <input
                  id="cat-per-code"
                  type="text"
                  value={perCode}
                  onChange={(e) => setPerCode(e.target.value)}
                  placeholder="NV-HH-02"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md"
                />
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
                  Vai trò ISO 17025
                </label>
                <select
                  id="cat-per-role"
                  value={perRole}
                  onChange={(e) => setPerRole(e.target.value as PersonnelRole)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  {(Object.keys(PERSONNEL_ROLE_LABELS) as PersonnelRole[]).map((r) => (
                    <option key={r} value={r}>
                      {PERSONNEL_ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cat-per-scope" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Phạm vi phòng thử nghiệm
                </label>
                <select
                  id="cat-per-scope"
                  value={perScope}
                  onChange={(e) => setPerScope(e.target.value as 'all' | LabType)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  <option value="micro">Vi sinh - SHPT</option>
                  <option value="chem">Hóa học - Phân tích</option>
                  <option value="all">Cả hai lĩnh vực (Vi sinh &amp; Hóa)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
              <div className="md:col-span-2">
                <label htmlFor="cat-per-qual" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Năng lực chuyên môn / Chứng chỉ đào tạo
                </label>
                <input
                  id="cat-per-qual"
                  type="text"
                  value={perQualification}
                  onChange={(e) => setPerQualification(e.target.value)}
                  placeholder="Kỹ sư Hóa phân tích · Chứng chỉ ISO/IEC 17025"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                />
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

        {/* TAB 1: AREAS & ROOMS */}
        {activeSubTab === 'areas' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse" data-testid="catalog-areas-table">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4 whitespace-nowrap">Mã khu vực</th>
                  <th className="py-3 px-4">Tên khu vực / Phòng / Thiết bị</th>
                  <th className="py-3 px-4 whitespace-nowrap">Lĩnh vực</th>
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
                  filteredAreas.map((area) => (
                    <tr key={area.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {area.code}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">{area.name}</td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {area.laboCode || LAB_TYPE_LABELS[area.labType]}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {area.categories.map((c) => CATEGORY_LABELS[c]).join(' · ')}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onQuickMonitorArea(area.categories[0] || 'temp_rh', area.id)}
                            aria-label={`Đo mới cho ${area.name}`}
                            className="px-2.5 py-1 text-xs font-medium text-teal-800 border border-teal-200 bg-teal-50/60 hover:bg-teal-100 rounded transition-colors"
                          >
                            Đo mới
                          </button>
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
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 2: EQUIPMENT & CALIBRATION */}
        {activeSubTab === 'equipment' && (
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
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                          {item.code}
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
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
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
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStandards.map((std) => (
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 4: LAB PERSONNEL */}
        {activeSubTab === 'personnel' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse" data-testid="catalog-personnel-table">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4 whitespace-nowrap">Mã nhân sự</th>
                  <th className="py-3 px-4">Họ và tên</th>
                  <th className="py-3 px-4 whitespace-nowrap">Vai trò</th>
                  <th className="py-3 px-4 whitespace-nowrap">Phạm vi PTN</th>
                  <th className="py-3 px-4">Năng lực / Chứng chỉ</th>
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
                  filteredPersonnel.map((person) => (
                    <tr key={person.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {person.code}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {person.fullName}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {PERSONNEL_ROLE_LABELS[person.role]}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {person.labScope === 'all' ? 'Vi sinh & Hóa học' : LAB_TYPE_LABELS[person.labScope]}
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
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
