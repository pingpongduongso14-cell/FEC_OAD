import {
  CatalogStandardItem,
  ChemPressureZone,
  EquipmentCalibrationStatus,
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
  AirZoneType,
} from './types';
import { CATEGORY_LABELS, LAB_TYPE_LABELS, sanitizeString } from './isoRules';
import { stripVietnameseDiacritics } from './vietnameseTelex';

export const EQUIPMENT_KIND_LABELS: Record<EquipmentKind, string> = {
  thermo_hygrometer: 'Nhiệt ẩm kế',
  uv_lamp: 'Đèn cực tím (UV)',
  bsc_cabinet: 'Tủ an toàn sinh học (BSC)',
  fume_hood: 'Tủ hút khí độc',
  air_sampler: 'Máy lấy mẫu vi sinh không khí',
  anemometer: 'Máy đo tốc độ gió / chênh áp',
  conductivity_meter: 'Máy đo độ dẫn điện nước loại I',
};

export const PERSONNEL_ROLE_LABELS: Record<PersonnelRole, string> = {
  analyst: 'Kỹ thuật viên thử nghiệm',
  lab_manager: 'Trưởng phòng thử nghiệm',
  qa_manager: 'Quản lý chất lượng (QA)',
};

export const DEFAULT_EQUIPMENT_CATALOG: LabEquipmentItem[] = [
  {
    id: 'eq-th-01',
    code: 'TH-LAB-01',
    name: 'Nhiệt ẩm kế điện tử Testo 608-H1 (Vi sinh)',
    labType: 'micro',
    equipmentKind: 'thermo_hygrometer',
    areaId: 'vs-testing-1',
    areaName: 'Phòng Thử nghiệm Vi sinh chính',
    calibrationCert: 'HC-2026-0118 (QUATEST 3)',
    calibrationDueDate: '2027-03-15',
    notes: 'Sai số ±0,5 °C / ±3% RH — đặt tại trung tâm phòng cấy.',
  },
  {
    id: 'eq-th-02',
    code: 'TH-KHO-01',
    name: 'Nhiệt ẩm kế tự ghi Elitech GSP-6 (Kho môi trường)',
    labType: 'micro',
    equipmentKind: 'thermo_hygrometer',
    areaId: 'vs-media-store',
    areaName: 'Kho Môi trường chưa pha & Hóa chất Vi sinh',
    calibrationCert: 'HC-2026-0119 (QUATEST 3)',
    calibrationDueDate: '2026-12-28',
    notes: 'Cảnh báo âm thanh khi RH ≥ 60% hoặc T > 25 °C.',
  },
  {
    id: 'eq-uv-01',
    code: 'UV-CAY-01',
    name: 'Đèn UV diệt khuẩn 254 nm Philips TUV 30W',
    labType: 'micro',
    equipmentKind: 'uv_lamp',
    areaId: 'vs-uv-room1',
    areaName: 'Đèn UV Phòng Cấy vô trùng (UV-01)',
    calibrationCert: 'BHVS 001/3 · Chu kỳ 6 tháng',
    calibrationDueDate: '2026-11-30',
    notes: 'Cần kiểm tra hiệu năng diệt khuẩn ≥ 80% định kỳ (K. aerogenes ATCC 13048).',
  },
  {
    id: 'eq-as-01',
    code: 'AS-VS-01',
    name: 'Máy lấy mẫu không khí vi sinh Merck MAS-100 NT',
    labType: 'micro',
    equipmentKind: 'air_sampler',
    areaId: 'vs-testing-1',
    areaName: 'Phòng Thử nghiệm Vi sinh chính',
    calibrationCert: 'HC-2026-0402 (VMI)',
    calibrationDueDate: '2027-04-10',
    notes: 'Lưu lượng chuẩn 100 L/phút — dùng cho biểu mẫu BHVS 001/2.',
  },
  {
    id: 'eq-th-03',
    code: 'TH-HH-CAN',
    name: 'Nhiệt ẩm kế chuẩn Rotronic HygroPalm (Phòng Cân)',
    labType: 'chem',
    equipmentKind: 'thermo_hygrometer',
    areaId: 'hh-balance-hplc',
    areaName: 'Phòng Cân phân tích & Sắc ký HPLC/GC-MS',
    calibrationCert: 'HC-2026-0225 (QUATEST 3)',
    calibrationDueDate: '2027-05-20',
    notes: 'Độ phân giải 0,1 °C — giám sát phòng cân 20–25 °C / 35–60% RH.',
  },
  {
    id: 'eq-th-04',
    code: 'TH-KHO-HH',
    name: 'Nhiệt ẩm kế tự ghi Testo 174H (Kho Hóa chất CRM)',
    labType: 'chem',
    equipmentKind: 'thermo_hygrometer',
    areaId: 'hh-chem-store',
    areaName: 'Kho Hóa chất & Chất chuẩn đối chiếu (CRM)',
    calibrationCert: 'HC-2026-0226 (QUATEST 3)',
    calibrationDueDate: '2027-05-20',
    notes: 'Giám sát liên tục kho bảo quản chất chuẩn đối chiếu 15–25 °C, < 60% RH.',
  },
  {
    id: 'eq-an-01',
    code: 'AN-HH-01',
    name: 'Máy đo tốc độ gió & chênh áp Testo 440 dP',
    labType: 'chem',
    equipmentKind: 'anemometer',
    areaId: 'hh-fumehood-1',
    areaName: 'Tủ hút khí độc Hóa vô cơ / Phá mẫu axit (FH-01)',
    calibrationCert: 'HC-2026-0311 (VMI)',
    calibrationDueDate: '2027-02-18',
    notes: 'Đo tốc độ gió mặt tủ hút (0,40–0,60 m/s) và chênh áp phòng (Pa).',
  },
  {
    id: 'eq-ec-01',
    code: 'EC-HH-01',
    name: 'Đầu dò độ dẫn điện nước siêu sạch Milli-Q IQ 7000',
    labType: 'chem',
    equipmentKind: 'conductivity_meter',
    areaId: 'hh-testing-main',
    areaName: 'Phòng Thử nghiệm Hóa lý & Chuẩn bị mẫu',
    calibrationCert: 'HC-2026-0504 (Nội bộ/Hãng)',
    calibrationDueDate: '2027-06-01',
    notes: 'Kiểm soát nước loại I ≤ 0,100 µS/cm (≥ 18,2 MΩ·cm ở 25 °C).',
  },
];

export const DEFAULT_PERSONNEL_CATALOG: LabPersonnelItem[] = [
  {
    id: 'per-01',
    code: 'NV-VS-01',
    fullName: 'KTV. Nguyễn Minh Anh',
    role: 'analyst',
    labScope: 'micro',
    qualification: 'Cử nhân Sinh học · Chứng chỉ ISO/IEC 17025:2017 (Labo VSCĐ)',
    active: true,
  },
  {
    id: 'per-02',
    code: 'NV-VS-02',
    fullName: 'ThS. Lê Thu Hà',
    role: 'analyst',
    labScope: 'micro',
    qualification: 'Thạc sĩ Vi sinh · Đào tạo ATSH cấp II & SHPT (Labo SHPT)',
    active: true,
  },
  {
    id: 'per-03',
    code: 'NV-VS-03',
    fullName: 'KTV. Phạm Gia Huy',
    role: 'analyst',
    labScope: 'micro',
    qualification: 'Cử nhân Công nghệ Sinh học · Kiểm soát UV & Môi trường (Labo VSCĐ)',
    active: true,
  },
  {
    id: 'per-04',
    code: 'NV-HH-01',
    fullName: 'KS. Trần Quốc Bảo',
    role: 'analyst',
    labScope: 'chem',
    qualification: 'Kỹ sư Hóa phân tích · Vận hành HPLC / GC-MS (Labo HCCĐ & PTTP)',
    active: true,
  },
  {
    id: 'per-05',
    code: 'QL-LAB-01',
    fullName: 'TS. Vũ Đình Long',
    role: 'lab_manager',
    labScope: 'all',
    qualification: 'Trưởng Phòng Thử nghiệm · Phê duyệt kết quả & CAPA',
    active: true,
  },
  {
    id: 'per-06',
    code: 'QA-ISO-01',
    fullName: 'ThS. Đặng Ngọc Lan',
    role: 'qa_manager',
    labScope: 'all',
    qualification: 'Quản lý Chất lượng (QA) · Đánh giá viên trưởng ISO 17025 / GLP',
    active: true,
  },
];

export const ISO_STANDARDS_CATALOG: CatalogStandardItem[] = [
  {
    id: 'std-vs-temp-1',
    labType: 'micro',
    category: 'temp_rh',
    formCode: 'BM-VS-001/0',
    sopRef: 'HDVS 001 - LBH: 08 (§4.1)',
    parameterName: 'Nhiệt độ & Độ ẩm khu vực thử nghiệm Vi sinh / SHPT',
    zoneScope: 'Phòng thử nghiệm Vi sinh, PCR, khu vực phụ trợ',
    acceptanceCriteria: '18,0–27,0 °C · Độ ẩm ≤ 70,0 %RH',
    frequency: 'Hàng ngày (2 lần/ngày: 08:00 & 14:00)',
    exceedanceAction: 'Nếu RH > 70%: tăng cường kiểm tra TPC & nấm mốc, bật máy hút ẩm và theo dõi lại.',
  },
  {
    id: 'std-vs-temp-2',
    labType: 'micro',
    category: 'temp_rh',
    formCode: 'BM-VS-001/0',
    sopRef: 'HDVS 001 - LBH: 08 (§4.1)',
    parameterName: 'Nhiệt độ & Độ ẩm kho bảo quản môi trường / hóa chất',
    zoneScope: 'Kho môi trường chưa pha & hóa chất Vi sinh',
    acceptanceCriteria: '≤ 25,0 °C · Độ ẩm < 60,0 %RH',
    frequency: 'Hàng ngày (2 lần/ngày: 08:00 & 14:00)',
    exceedanceAction: 'Nếu RH ≥ 60%: kiểm tra vón cục môi trường bột và đánh giá lại hiệu năng môi trường sau pha.',
  },
  {
    id: 'std-vs-surf',
    labType: 'micro',
    category: 'surface_micro',
    formCode: 'BHVS 001/1',
    sopRef: 'HDVS 001 - LBH: 08 (§4.2)',
    parameterName: 'Vi sinh bề mặt (Đĩa tiếp xúc 25 cm² / Tăm bông 100 cm² / Gạc 200 cm²)',
    zoneScope: 'Tủ ATSH · Khu vực xử lý/cân/cấy · Khu vực khác',
    acceptanceCriteria: 'Tủ ATSH < 1 · Xử lý ≤ 5 · Khác ≤ 10 CFU/cm² · VSV gây bệnh/DNA: Không có',
    frequency: 'Định kỳ hàng tháng & sau sự cố nhiễm chéo',
    exceedanceAction: 'Lau chùi, khử trùng bề mặt theo HDVS 002, truy tìm nguyên nhân và tái kiểm đạt.',
  },
  {
    id: 'std-vs-air',
    labType: 'micro',
    category: 'air_micro',
    formCode: 'BHVS 001/2',
    sopRef: 'HDVS 001 - LBH: 08 (§4.3)',
    parameterName: 'Vi sinh không khí (Lắng bụi / Máy hút bụi / DNA ngoại nhiễm BPW 30p)',
    zoneScope: 'Tủ ATSH · Khu vực xử lý/cấy/ly trích · Khu vực khác',
    acceptanceCriteria: 'Mẫu trắng = 0 · ATSH < 1 · Xử lý ≤ 5 (lắng) / ≤ 10 CFU/m³ · Khác ≤ 15 / ≤ 30 (Nấm ≤ 5)',
    frequency: 'Định kỳ hàng tháng (hoặc theo lịch cấy)',
    exceedanceAction: 'Chọn 1 trong 3: Chiếu UV 30p–1h; Xông Formol 40% (40 mL)+KMnO4 (20 g)/m³ 15–20p; Xịt khử trùng + lau sàn HDVS 002.',
  },
  {
    id: 'std-vs-uv',
    labType: 'micro',
    category: 'uv_efficacy',
    formCode: 'BHVS 001/3',
    sopRef: 'HDVS 001 - LBH: 08 (§5)',
    parameterName: 'Hiệu năng diệt khuẩn đèn UV (K. aerogenes ATCC 13048, 200–250 CFU)',
    zoneScope: 'Đèn UV phòng cấy vô trùng & tủ ATSH cấp II',
    acceptanceCriteria: 'Tỷ lệ giảm khuẩn lạc [(A - B) / A] × 100% ≥ 80,0%',
    frequency: '6 tháng / lần hoặc khi thay bóng / nghi suy giảm',
    exceedanceAction: 'Thay thế bóng đèn UV mới, vệ sinh máng phản xạ và đo kiểm chứng lại theo BHVS 001/3.',
  },
  {
    id: 'std-hh-temp',
    labType: 'chem',
    category: 'temp_rh',
    formCode: 'BM-HH-001/0',
    sopRef: 'ISO/IEC 17025 §6.3 · OECD GLP',
    parameterName: 'Nhiệt độ & Độ ẩm phòng Cân phân tích / HPLC / Kho CRM',
    zoneScope: 'Phòng Cân-Sắc ký · Phòng Hóa lý · Kho Hóa chất CRM',
    acceptanceCriteria: 'Phòng Cân/HPLC: 20–25 °C, 35–60% RH · Hóa lý: 18–27 °C, ≤ 70% RH · Kho CRM: 15–25 °C, < 60% RH',
    frequency: 'Hàng ngày (2 lần/ngày) & trước khi cân chuẩn',
    exceedanceAction: 'Tạm ngưng cân chuẩn / sắc ký, ổn định HVAC và chạy mẫu nội kiểm (check-standard) trước khi phân tích.',
  },
  {
    id: 'std-hh-comfort',
    labType: 'chem',
    category: 'chem_comfort',
    formCode: 'BHHH 001/1',
    sopRef: 'ISO/IEC 17025 §6.3 · HDHH 001',
    parameterName: 'Tiện nghi & An toàn phòng Hóa (Tủ hút, Chênh áp, Ánh sáng, Nước loại I)',
    zoneScope: 'Tủ hút khí độc · Phòng Hóa lý · Phòng Cân phân tích',
    acceptanceCriteria: 'Gió tủ hút 0,40–0,60 m/s · Áp âm -15..-5 Pa / Áp dương +5..+15 Pa · ≥ 500 lux · H2O ≤ 0,1 µS/cm',
    frequency: 'Hàng tuần (tủ hút/chênh áp) & hàng ngày (nước siêu sạch)',
    exceedanceAction: 'Tạm ngưng thao tác dung môi/axit, chỉnh cửa sash ≤ 45 cm, bảo trì HVAC/lõi lọc nước loại I.',
  },
];

/**
 * Pure calibration expiry evaluation against a reference ISO date (YYYY-MM-DD).
 * - expired: dueDate < today
 * - due_soon: 0 <= daysLeft <= 30
 * - valid: daysLeft > 30
 */
export function evaluateCalibrationStatus(
  dueDateIso: string,
  todayIso: string = new Date().toISOString().slice(0, 10)
): { status: EquipmentCalibrationStatus; daysRemaining: number } {
  const dueMs = Date.parse(`${dueDateIso}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  if (Number.isNaN(dueMs) || Number.isNaN(todayMs)) {
    return { status: 'expired', daysRemaining: -1 };
  }
  const daysRemaining = Math.round((dueMs - todayMs) / (24 * 3600 * 1000));
  if (daysRemaining < 0) {
    return { status: 'expired', daysRemaining };
  }
  if (daysRemaining <= 30) {
    return { status: 'due_soon', daysRemaining };
  }
  return { status: 'valid', daysRemaining };
}

export interface NewAreaDraft {
  id?: string;
  code: string;
  name: string;
  labType: LabType;
  laboCode?: LaboCode;
  categories: MonitoringCategory[];
  tempRhZone?: TempRhZoneType;
  surfaceZone?: SurfaceZoneType;
  airZone?: AirZoneType;
  chemPressureZone?: ChemPressureZone;
}

export function slugifyAreaCodeToAsciiId(code: string): string {
  const ascii = stripVietnameseDiacritics(code)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  return ascii || 'khu-vuc';
}

export function validateAreaDraft(
  draft: NewAreaDraft,
  existingAreas: LabAreaConfig[]
): { ok: true; area: LabAreaConfig } | { ok: false; error: string } {
  const code = sanitizeString(draft.code.replace(/\s+/g, ' '), 40);
  const name = sanitizeString(draft.name, 120);

  if (!code || code.length < 2 || !/^[\p{L}\p{N}_\-/. ]+$/u.test(code)) {
    return {
      ok: false,
      error:
        'Mã khu vực không hợp lệ (tối thiểu 2 ký tự; hỗ trợ chữ tiếng Việt có dấu, số, khoảng trắng, dấu "-", "_", "/", "."; ví dụ: PTN-VSCĐ-01 hoặc Phòng Cấy 01).',
    };
  }
  if (!name || name.length < 3) {
    return { ok: false, error: 'Vui lòng nhập tên khu vực / thiết bị tối thiểu 3 ký tự.' };
  }
  if (!draft.categories || draft.categories.length === 0) {
    return { ok: false, error: 'Vui lòng chọn ít nhất một hạng mục kiểm soát áp dụng.' };
  }

  const normalizedCodeKey = code.toLocaleLowerCase('vi-VN');
  const duplicateCode = existingAreas.find(
    (a) => a.code.toLocaleLowerCase('vi-VN') === normalizedCodeKey && a.id !== draft.id
  );
  if (duplicateCode) {
    return { ok: false, error: `Mã khu vực "${code}" đã tồn tại trong danh mục.` };
  }

  let id = draft.id;
  if (!id) {
    const baseSlug = `area-${slugifyAreaCodeToAsciiId(code)}`;
    const usedIds = new Set(existingAreas.map((a) => a.id));
    if (!usedIds.has(baseSlug)) {
      id = baseSlug;
    } else {
      let suffix = 2;
      while (usedIds.has(`${baseSlug.slice(0, 58)}-${suffix}`)) {
        suffix += 1;
      }
      id = `${baseSlug.slice(0, 58)}-${suffix}`;
    }
  }

  const area: LabAreaConfig = {
    id,
    code,
    name,
    labType: draft.labType,
    ...(draft.laboCode ? { laboCode: draft.laboCode } : {}),
    categories: Array.from(new Set(draft.categories)),
  };

  if (area.categories.includes('temp_rh')) {
    area.tempRhZone =
      draft.tempRhZone || (draft.labType === 'micro' ? 'micro_testing' : 'chem_testing');
  }
  if (area.categories.includes('surface_micro')) {
    area.surfaceZone = draft.surfaceZone || 'processing';
  }
  if (area.categories.includes('air_micro')) {
    area.airZone = draft.airZone || 'processing';
  }
  if (area.categories.includes('chem_comfort')) {
    area.chemPressureZone = draft.chemPressureZone || 'negative_chem_lab';
  }

  return { ok: true, area };
}

export interface NewEquipmentDraft {
  id?: string;
  code: string;
  name: string;
  labType: LabType;
  equipmentKind: EquipmentKind;
  areaId: string;
  areaName: string;
  calibrationCert: string;
  calibrationDueDate: string;
  notes: string;
}

export function validateEquipmentDraft(
  draft: NewEquipmentDraft,
  existingEquipment: LabEquipmentItem[]
): { ok: true; item: LabEquipmentItem } | { ok: false; error: string } {
  const code = sanitizeString(draft.code.toUpperCase(), 32);
  const name = sanitizeString(draft.name, 120);
  const cert = sanitizeString(draft.calibrationCert, 100);
  const dueDate = sanitizeString(draft.calibrationDueDate, 20);

  if (!code || !/^[A-Z0-9_-]+$/.test(code)) {
    return {
      ok: false,
      error: 'Mã thiết bị không hợp lệ (chỉ gồm chữ in hoa, số, dấu gạch ngang, ví dụ: TH-LAB-05).',
    };
  }
  if (!name || name.length < 3) {
    return { ok: false, error: 'Vui lòng nhập tên thiết bị đo / hiệu chuẩn tối thiểu 3 ký tự.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return { ok: false, error: 'Vui lòng chọn ngày hết hạn hiệu chuẩn hợp lệ.' };
  }

  const duplicate = existingEquipment.find(
    (e) => e.code.toUpperCase() === code && e.id !== draft.id
  );
  if (duplicate) {
    return { ok: false, error: `Mã thiết bị "${code}" đã tồn tại trong danh mục.` };
  }

  const slug = code.toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  return {
    ok: true,
    item: {
      id: draft.id || `eq-${slug}`,
      code,
      name,
      labType: draft.labType,
      equipmentKind: draft.equipmentKind,
      areaId: sanitizeString(draft.areaId, 64),
      areaName: sanitizeString(draft.areaName || 'Chưa gán khu vực', 120),
      calibrationCert: cert || 'Chưa cập nhật số GCN',
      calibrationDueDate: dueDate,
      notes: sanitizeString(draft.notes || '', 300),
    },
  };
}

export interface NewPersonnelDraft {
  id?: string;
  code: string;
  fullName: string;
  role: PersonnelRole;
  labScope: 'all' | LabType;
  qualification: string;
  active: boolean;
}

export function validatePersonnelDraft(
  draft: NewPersonnelDraft,
  existingPersonnel: LabPersonnelItem[]
): { ok: true; person: LabPersonnelItem } | { ok: false; error: string } {
  const code = sanitizeString(draft.code.toUpperCase(), 32);
  const fullName = sanitizeString(draft.fullName, 100);
  const qualification = sanitizeString(draft.qualification, 180);

  if (!code || !/^[A-Z0-9_-]+$/.test(code)) {
    return {
      ok: false,
      error: 'Mã nhân sự không hợp lệ (chỉ gồm chữ in hoa, số, dấu gạch ngang, ví dụ: NV-VS-05).',
    };
  }
  if (!fullName || fullName.length < 3) {
    return { ok: false, error: 'Vui lòng nhập họ tên cán bộ tối thiểu 3 ký tự.' };
  }

  const duplicate = existingPersonnel.find(
    (p) => p.code.toUpperCase() === code && p.id !== draft.id
  );
  if (duplicate) {
    return { ok: false, error: `Mã nhân sự "${code}" đã tồn tại trong danh mục.` };
  }

  const slug = code.toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  return {
    ok: true,
    person: {
      id: draft.id || `per-${slug}`,
      code,
      fullName,
      role: draft.role,
      labScope: draft.labScope,
      qualification: qualification || 'Cán bộ thử nghiệm ISO/IEC 17025',
      active: draft.active,
    },
  };
}

function escapeCsvCell(val: string | number | boolean): string {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function generateAreasCsv(areas: LabAreaConfig[]): string {
  const headers = ['Mã khu vực', 'Tên khu vực / Thiết bị', 'Labo', 'Lĩnh vực', 'Hạng mục kiểm soát'];
  const rows = areas.map((a) => [
    a.code,
    a.name,
    a.laboCode || (a.labType === 'micro' ? 'VSCĐ' : 'HCCĐ'),
    LAB_TYPE_LABELS[a.labType],
    a.categories.map((c) => CATEGORY_LABELS[c]).join(' | '),
  ]);
  return '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
}

export function generateEquipmentCsv(equipment: LabEquipmentItem[]): string {
  const headers = [
    'Mã thiết bị',
    'Tên thiết bị',
    'Phân loại',
    'Lĩnh vực',
    'Khu vực lắp đặt',
    'Số GCN hiệu chuẩn',
    'Hạn hiệu chuẩn',
    'Ghi chú',
  ];
  const rows = equipment.map((e) => [
    e.code,
    e.name,
    EQUIPMENT_KIND_LABELS[e.equipmentKind],
    LAB_TYPE_LABELS[e.labType],
    e.areaName,
    e.calibrationCert,
    e.calibrationDueDate,
    e.notes,
  ]);
  return '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
}

export function generatePersonnelCsv(personnel: LabPersonnelItem[]): string {
  const headers = ['Mã nhân sự', 'Họ và tên', 'Vai trò', 'Phạm vi PTN', 'Năng lực / Chứng chỉ', 'Trạng thái'];
  const rows = personnel.map((p) => [
    p.code,
    p.fullName,
    PERSONNEL_ROLE_LABELS[p.role],
    p.labScope === 'all' ? 'Cả hai lĩnh vực (Vi sinh & Hóa)' : LAB_TYPE_LABELS[p.labScope],
    p.qualification,
    p.active ? 'Đang công tác' : 'Tạm ngưng',
  ]);
  return '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
}
