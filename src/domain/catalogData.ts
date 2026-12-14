import {
  ActivePersonnelRole,
  CatalogStandardItem,
  ChemPressureZone,
  CustomAirLimits,
  CustomMassLimits,
  CustomOvenTempLimits,
  CustomSurfaceLimits,
  CustomTempRhLimits,
  CustomUvLimits,
  EquipmentCalibrationStatus,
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
  PersonnelScope,
  SurfaceZoneType,
  TempRhZoneType,
  AirZoneType,
  UvZoneType,
} from './types';
import { CATEGORY_LABELS, getDefaultTempRhLimits, LAB_TYPE_LABELS, sanitizeString } from './isoRules';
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

export const ACTIVE_PERSONNEL_ROLES: ActivePersonnelRole[] = [
  'head_of_dept',
  'deputy_head',
  'labo_head',
  'staff',
];

export const PERSONNEL_ROLE_LABELS: Record<PersonnelRole, string> = {
  head_of_dept: 'Trưởng phòng',
  deputy_head: 'Phó trưởng phòng',
  labo_head: 'Trưởng Labo',
  staff: 'Nhân viên',
  lab_manager: 'Trưởng phòng',
  qa_manager: 'Phó trưởng phòng',
  analyst: 'Nhân viên',
};

export const ACTIVE_PERSONNEL_SCOPES: LaboCode[] = ['VSCĐ', 'SHPT', 'HCCĐ', 'PTTP'];

export const PERSONNEL_RESPONSIBILITY_OPTIONS = [
  'Phê duyệt kết quả & CAPA',
  'Giám sát',
  'Kiểm soát FEC',
] as const;

export type PersonnelResponsibility = (typeof PERSONNEL_RESPONSIBILITY_OPTIONS)[number];

export function normalizePersonnelRole(role: PersonnelRole): ActivePersonnelRole {
  if (role === 'head_of_dept' || role === 'lab_manager') return 'head_of_dept';
  if (role === 'deputy_head' || role === 'qa_manager') return 'deputy_head';
  if (role === 'labo_head') return 'labo_head';
  return 'staff';
}

export function resolvePersonnelLabScopes(
  input: PersonnelScope | { labScope?: PersonnelScope; labScopes?: LaboCode[] }
): LaboCode[] {
  if (typeof input === 'object' && input !== null) {
    if (Array.isArray(input.labScopes) && input.labScopes.length > 0) {
      const set = new Set(
        input.labScopes.filter((c): c is LaboCode =>
          (ACTIVE_PERSONNEL_SCOPES as readonly string[]).includes(c)
        )
      );
      const ordered = ACTIVE_PERSONNEL_SCOPES.filter((c) => set.has(c));
      if (ordered.length > 0) return ordered;
    }
    return resolvePersonnelLabScopes(input.labScope || 'VSCĐ');
  }
  if (input === 'VSCĐ' || input === 'SHPT' || input === 'HCCĐ' || input === 'PTTP') {
    return [input];
  }
  if (input === 'micro') return ['VSCĐ', 'SHPT'];
  if (input === 'chem') return ['HCCĐ', 'PTTP'];
  if (input === 'all') return [...ACTIVE_PERSONNEL_SCOPES];
  return ['VSCĐ'];
}

export function deriveLegacyLabScope(scopes: LaboCode[]): PersonnelScope {
  const ordered = ACTIVE_PERSONNEL_SCOPES.filter((c) => scopes.includes(c));
  if (ordered.length === 1) return ordered[0];
  if (ordered.length === 0) return 'VSCĐ';
  if (ordered.length === ACTIVE_PERSONNEL_SCOPES.length) return 'all';
  if (ordered.every((c) => c === 'VSCĐ' || c === 'SHPT')) return 'micro';
  if (ordered.every((c) => c === 'HCCĐ' || c === 'PTTP')) return 'chem';
  return 'all';
}

export function normalizePersonnelScope(scope: PersonnelScope): LaboCode {
  return resolvePersonnelLabScopes(scope)[0];
}

export function formatPersonnelScopeLabel(
  input: PersonnelScope | { labScope?: PersonnelScope; labScopes?: LaboCode[] }
): string {
  return resolvePersonnelLabScopes(input).join(' · ');
}

export function personnelScopeMatchesLabFilter(
  input: PersonnelScope | { labScope?: PersonnelScope; labScopes?: LaboCode[] },
  labFilter: 'all' | LabType
): boolean {
  if (labFilter === 'all') return true;
  const scopes = resolvePersonnelLabScopes(input);
  if (labFilter === 'micro') {
    return scopes.some((s) => s === 'VSCĐ' || s === 'SHPT');
  }
  return scopes.some((s) => s === 'HCCĐ' || s === 'PTTP');
}

export const PRESET_AREA_CODES: string[] = [
  ...Array.from({ length: 10 }, (_, i) => `VSCĐ-${String(i + 1).padStart(2, '0')}`),
  ...Array.from({ length: 10 }, (_, i) => `SHPT-${String(i + 1).padStart(2, '0')}`),
  ...Array.from({ length: 5 }, (_, i) => `HCCĐ-${String(i + 1).padStart(2, '0')}`),
  ...Array.from({ length: 5 }, (_, i) => `PTTP-${String(i + 1).padStart(2, '0')}`),
];

export function inferLaboFromAreaCode(code: string): LaboCode | null {
  const upper = code.trim().toUpperCase();
  if (upper.startsWith('VSCĐ-')) return 'VSCĐ';
  if (upper.startsWith('SHPT-')) return 'SHPT';
  if (upper.startsWith('HCCĐ-')) return 'HCCĐ';
  if (upper.startsWith('PTTP-')) return 'PTTP';
  return null;
}

export const PRESET_AREA_NAMES: string[] = [
  'Chuẩn bị mẫu',
  'Nhận/Lưu mẫu',
  'Cấy mẫu',
  'Ủ/Đọc/Cấy chuyền mẫu',
  'Bảo quản môi trường nuôi cấy',
  'Pha chế môi trường nuôi cấy',
  'Chủng vi sinh vật',
  'Khử nhiễm',
  'Phi thực phẩm',
  'Đệm',
  'Ly trích mẫu',
  'Nạp mẫu',
  'Chuẩn bị hóa chất',
  'Điện di',
  'Khuếch đại',
];

export const PRESET_PERSONNEL_CODES: string[] = Array.from(
  { length: 20 },
  (_, i) => `HCNSTP-${String(i + 1).padStart(2, '0')}`
);

export function sortAreasByCodeAsc(items: LabAreaConfig[]): LabAreaConfig[] {
  return [...items].sort((a, b) => {
    const aCode = (a.code || '').trim();
    const bCode = (b.code || '').trim();
    const aUnassigned = !aCode || aCode === '-';
    const bUnassigned = !bCode || bCode === '-';
    if (aUnassigned !== bUnassigned) {
      return aUnassigned ? 1 : -1;
    }
    const codeCmp = aCode.localeCompare(bCode, 'vi', { numeric: true, sensitivity: 'base' });
    if (codeCmp !== 0) return codeCmp;
    return a.name.localeCompare(b.name, 'vi', { sensitivity: 'base' });
  });
}

export function sortPersonnelByCodeAsc(items: LabPersonnelItem[]): LabPersonnelItem[] {
  return [...items].sort((a, b) => {
    const aCode = (a.code || '').trim();
    const bCode = (b.code || '').trim();
    const aUnassigned = !aCode || aCode === '-';
    const bUnassigned = !bCode || bCode === '-';
    if (aUnassigned !== bUnassigned) {
      return aUnassigned ? 1 : -1;
    }
    const codeCmp = aCode.localeCompare(bCode, 'vi', { numeric: true, sensitivity: 'base' });
    if (codeCmp !== 0) return codeCmp;
    return a.fullName.localeCompare(b.fullName, 'vi', { sensitivity: 'base' });
  });
}

export function normalizePersonnelResponsibility(raw: string): PersonnelResponsibility {
  const trimmed = raw.trim();
  if ((PERSONNEL_RESPONSIBILITY_OPTIONS as readonly string[]).includes(trimmed)) {
    return trimmed as PersonnelResponsibility;
  }
  const lower = stripVietnameseDiacritics(trimmed).toLowerCase();
  if (lower.includes('phe duyet') || lower.includes('capa')) {
    return 'Phê duyệt kết quả & CAPA';
  }
  if (lower.includes('giam sat') || lower.includes('danh gia') || lower.includes('qa')) {
    return 'Giám sát';
  }
  return 'Kiểm soát FEC';
}

export function parsePersonnelResponsibilities(raw: string): PersonnelResponsibility[] {
  const trimmed = raw.trim();
  if (!trimmed) return ['Kiểm soát FEC'];
  const lower = stripVietnameseDiacritics(trimmed).toLowerCase();
  const matched: PersonnelResponsibility[] = [];
  if (lower.includes('phe duyet') || lower.includes('capa')) {
    matched.push('Phê duyệt kết quả & CAPA');
  }
  if (lower.includes('giam sat') || lower.includes('danh gia')) {
    matched.push('Giám sát');
  }
  if (lower.includes('kiem soat fec') || lower.includes('kiem soat')) {
    matched.push('Kiểm soát FEC');
  }
  return matched.length > 0 ? matched : [normalizePersonnelResponsibility(trimmed)];
}

export function formatPersonnelResponsibilities(items: PersonnelResponsibility[]): string {
  const ordered = PERSONNEL_RESPONSIBILITY_OPTIONS.filter((opt) => items.includes(opt));
  return ordered.join(' · ');
}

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
    areaId: 'hh-testing-main',
    areaName: 'Phòng Thử nghiệm Hóa lý & Chuẩn bị mẫu',
    calibrationCert: 'HC-2026-0311 (VMI)',
    calibrationDueDate: '2027-02-18',
    notes: 'Đo tốc độ gió và chênh áp phòng thử nghiệm Hóa lý.',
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
    role: 'staff',
    labScope: 'VSCĐ',
    labScopes: ['VSCĐ'],
    qualification: 'Kiểm soát FEC',
    active: true,
  },
  {
    id: 'per-02',
    code: 'NV-VS-02',
    fullName: 'ThS. Lê Thu Hà',
    role: 'labo_head',
    labScope: 'SHPT',
    labScopes: ['SHPT'],
    qualification: 'Giám sát',
    active: true,
  },
  {
    id: 'per-03',
    code: 'NV-VS-03',
    fullName: 'KTV. Phạm Gia Huy',
    role: 'staff',
    labScope: 'VSCĐ',
    labScopes: ['VSCĐ'],
    qualification: 'Kiểm soát FEC',
    active: true,
  },
  {
    id: 'per-04',
    code: 'NV-HH-01',
    fullName: 'KS. Trần Quốc Bảo',
    role: 'labo_head',
    labScope: 'chem',
    labScopes: ['HCCĐ', 'PTTP'],
    qualification: 'Giám sát',
    active: true,
  },
  {
    id: 'per-05',
    code: 'QL-LAB-01',
    fullName: 'TS. Vũ Đình Long',
    role: 'head_of_dept',
    labScope: 'all',
    labScopes: ['VSCĐ', 'SHPT', 'HCCĐ', 'PTTP'],
    qualification: 'Phê duyệt kết quả & CAPA',
    active: true,
  },
  {
    id: 'per-06',
    code: 'QA-ISO-01',
    fullName: 'ThS. Đặng Ngọc Lan',
    role: 'deputy_head',
    labScope: 'all',
    labScopes: ['VSCĐ', 'SHPT', 'HCCĐ', 'PTTP'],
    qualification: 'Phê duyệt kết quả & CAPA',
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
}

export function formatAreaCategoryLabels(
  area: Pick<
    LabAreaConfig,
    'categories' | 'monitorTemperature' | 'monitorHumidity' | 'monitorMass' | 'monitorOvenTemp'
  >
): string[] {
  const active = area.categories.filter((c) => c !== 'chem_comfort');
  const effectiveCats: MonitoringCategory[] = active.length > 0 ? active : ['temp_rh'];
  const hasExtraFlag = Boolean(area.monitorMass || area.monitorOvenTemp);
  const labels: string[] = [];
  for (const cat of effectiveCats) {
    if (cat === 'temp_rh') {
      const hasTemp = area.monitorTemperature !== false;
      const hasRh = area.monitorHumidity !== false;
      if (hasTemp) labels.push('Nhiệt độ');
      if (hasRh) labels.push('Độ ẩm');
      if (!hasTemp && !hasRh && !hasExtraFlag && effectiveCats.length === 1) {
        labels.push('Nhiệt độ', 'Độ ẩm');
      }
    } else {
      labels.push(CATEGORY_LABELS[cat]);
    }
  }
  if (area.monitorMass) {
    labels.push('Khối lượng');
  }
  if (area.monitorOvenTemp) {
    labels.push('Nhiệt độ tủ ấm/tủ sấy');
  }
  return labels;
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

export function normalizeAreaCodeKey(code: string): string {
  return sanitizeString(code.replace(/\s+/g, ' '), 40).toLocaleLowerCase('vi-VN');
}

export function findAreaCodeConflict(
  code: string,
  existingAreas: LabAreaConfig[],
  excludeId?: string
): LabAreaConfig | null {
  const normalized = normalizeAreaCodeKey(code);
  if (!normalized) return null;
  return (
    existingAreas.find(
      (a) => a.id !== excludeId && normalizeAreaCodeKey(a.code) === normalized
    ) || null
  );
}

export function findDuplicateAreaCodes(
  areas: LabAreaConfig[]
): Map<string, LabAreaConfig[]> {
  const grouped = new Map<string, LabAreaConfig[]>();
  for (const a of areas) {
    const key = normalizeAreaCodeKey(a.code);
    if (!key) continue;
    const list = grouped.get(key) || [];
    list.push(a);
    grouped.set(key, list);
  }
  const duplicates = new Map<string, LabAreaConfig[]>();
  grouped.forEach((items) => {
    if (items.length > 1) {
      const displayCode = sanitizeString(items[0].code.replace(/\s+/g, ' '), 40);
      duplicates.set(displayCode, items);
    }
  });
  return duplicates;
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
        'Mã Khu vực/Thiết bị không hợp lệ (tối thiểu 2 ký tự; hỗ trợ chữ tiếng Việt có dấu, số, khoảng trắng, dấu "-", "_", "/", "."; ví dụ: PTN-VSCĐ-01 hoặc Phòng Cấy 01).',
    };
  }
  if (!name || name.length < 3) {
    return { ok: false, error: 'Vui lòng nhập tên khu vực / thiết bị tối thiểu 3 ký tự.' };
  }
  const hasExplicitTempRhFlags =
    draft.monitorTemperature !== undefined || draft.monitorHumidity !== undefined;
  const resolvedCategories = Array.from(
    new Set(
      hasExplicitTempRhFlags
        ? [
            ...(draft.monitorTemperature || draft.monitorHumidity
              ? (['temp_rh'] as MonitoringCategory[])
              : []),
            ...(draft.categories || []).filter((c) => c !== 'temp_rh'),
          ]
        : draft.categories || []
    )
  );

  const hasMass = Boolean(draft.monitorMass);
  const hasOvenTemp = Boolean(draft.monitorOvenTemp);

  if (resolvedCategories.length === 0 && !hasMass && !hasOvenTemp) {
    return { ok: false, error: 'Vui lòng chọn ít nhất một hạng mục kiểm soát áp dụng.' };
  }

  const finalCategories: MonitoringCategory[] =
    resolvedCategories.length > 0 ? resolvedCategories : ['temp_rh'];
  const shouldStoreExplicitTempRhFlags =
    (finalCategories.includes('temp_rh') && hasExplicitTempRhFlags) ||
    resolvedCategories.length === 0;

  const duplicateCode = findAreaCodeConflict(code, existingAreas, draft.id);
  if (duplicateCode) {
    return {
      ok: false,
      error: `Mã Khu vực/Thiết bị "${code}" đã bị trùng lắp với "${duplicateCode.name}". Vui lòng chọn mã khác.`,
    };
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
    categories: finalCategories,
    ...(shouldStoreExplicitTempRhFlags
      ? {
          monitorTemperature:
            resolvedCategories.length === 0 ? false : Boolean(draft.monitorTemperature),
          monitorHumidity:
            resolvedCategories.length === 0 ? false : Boolean(draft.monitorHumidity),
        }
      : {}),
    ...(hasMass ? { monitorMass: true } : {}),
    ...(hasOvenTemp ? { monitorOvenTemp: true } : {}),
  };

  if (resolvedCategories.includes('temp_rh')) {
    area.tempRhZone =
      draft.tempRhZone || (draft.labType === 'micro' ? 'micro_testing' : 'chem_testing');
    if (draft.customTempRh) {
      const ct = draft.customTempRh;
      if (
        Number.isNaN(ct.maxTempC) ||
        Number.isNaN(ct.maxRhPct) ||
        ct.maxRhPct <= 0 ||
        ct.maxRhPct > 100 ||
        (ct.minTempC !== null && ct.minTempC !== undefined && ct.minTempC >= ct.maxTempC) ||
        (ct.minRhPct !== null &&
          ct.minRhPct !== undefined &&
          (ct.minRhPct < 0 || ct.minRhPct >= ct.maxRhPct))
      ) {
        return {
          ok: false,
          error: 'Ngưỡng Nhiệt độ & Độ ẩm tùy chỉnh không hợp lệ (giá trị tối thiểu phải nhỏ hơn tối đa).',
        };
      }
      area.customTempRh = {
        minTempC: ct.minTempC ?? null,
        maxTempC: Number(ct.maxTempC),
        minRhPct: ct.minRhPct ?? null,
        maxRhPct: Number(ct.maxRhPct),
        maxRhStrict: Boolean(ct.maxRhStrict),
      };
    }
  }
  if (area.categories.includes('surface_micro')) {
    area.surfaceZone = draft.surfaceZone || 'processing';
    if (draft.customSurface) {
      const cs = draft.customSurface;
      if (
        Number.isNaN(cs.maxTpcCfu) ||
        Number.isNaN(cs.maxMoldCfu) ||
        cs.maxTpcCfu < 0 ||
        cs.maxMoldCfu < 0
      ) {
        return {
          ok: false,
          error: 'Ngưỡng Vi sinh bề mặt tùy chỉnh phải là số không âm.',
        };
      }
      area.customSurface = {
        maxTpcCfu: Number(cs.maxTpcCfu),
        maxMoldCfu: Number(cs.maxMoldCfu),
        strictLess: Boolean(cs.strictLess),
      };
    }
  }
  if (area.categories.includes('air_micro')) {
    area.airZone = draft.airZone || 'processing';
    if (draft.customAir) {
      const ca = draft.customAir;
      if (
        Number.isNaN(ca.settleMaxTpc) ||
        Number.isNaN(ca.samplerMaxTpc) ||
        Number.isNaN(ca.maxMold) ||
        ca.settleMaxTpc < 0 ||
        ca.samplerMaxTpc < 0 ||
        ca.maxMold < 0
      ) {
        return {
          ok: false,
          error: 'Ngưỡng Vi sinh không khí tùy chỉnh phải là số không âm.',
        };
      }
      area.customAir = {
        settleMaxTpc: Number(ca.settleMaxTpc),
        samplerMaxTpc: Number(ca.samplerMaxTpc),
        maxMold: Number(ca.maxMold),
        strictLess: Boolean(ca.strictLess),
      };
    }
  }
  if (area.categories.includes('uv_efficacy')) {
    area.uvZone = draft.uvZone || 'uv_standard';
    if (draft.customUv) {
      const cu = draft.customUv;
      if (
        Number.isNaN(cu.minReductionPct) ||
        cu.minReductionPct <= 0 ||
        cu.minReductionPct > 100 ||
        (cu.maxLampHours !== null &&
          cu.maxLampHours !== undefined &&
          (Number.isNaN(cu.maxLampHours) || cu.maxLampHours <= 0))
      ) {
        return {
          ok: false,
          error: 'Ngưỡng hiệu năng đèn UV tùy chỉnh không hợp lệ (tỷ lệ diệt khuẩn từ 1–100%, giờ đèn > 0).',
        };
      }
      area.customUv = {
        minReductionPct: Number(cu.minReductionPct),
        maxLampHours: cu.maxLampHours ?? null,
      };
    }
  }
  if (hasMass) {
    area.massZone = draft.massZone || 'technical_balance';
    if (draft.customMass) {
      const cm = draft.customMass;
      if (
        Number.isNaN(cm.maxTolerance) ||
        cm.maxTolerance <= 0 ||
        (cm.checkWeightG !== null &&
          cm.checkWeightG !== undefined &&
          (Number.isNaN(cm.checkWeightG) || cm.checkWeightG <= 0))
      ) {
        return {
          ok: false,
          error: 'Ngưỡng khối lượng cân kỹ thuật tùy chỉnh không hợp lệ (sai số và quả cân chuẩn phải > 0).',
        };
      }
      area.customMass = {
        maxTolerance: Number(cm.maxTolerance),
        unit: cm.unit === 'mg' ? 'mg' : 'g',
        checkWeightG: cm.checkWeightG ?? null,
      };
    }
  }
  if (hasOvenTemp) {
    area.ovenTempZone = draft.ovenTempZone || 'incubator_37';
    if (draft.customOvenTemp) {
      const co = draft.customOvenTemp;
      if (
        Number.isNaN(co.minTempC) ||
        Number.isNaN(co.maxTempC) ||
        co.minTempC >= co.maxTempC ||
        (co.targetTempC !== null &&
          co.targetTempC !== undefined &&
          Number.isNaN(co.targetTempC))
      ) {
        return {
          ok: false,
          error: 'Ngưỡng nhiệt độ tủ ấm/tủ sấy tùy chỉnh không hợp lệ (nhiệt độ min phải nhỏ hơn max).',
        };
      }
      area.customOvenTemp = {
        targetTempC: co.targetTempC ?? null,
        minTempC: Number(co.minTempC),
        maxTempC: Number(co.maxTempC),
      };
    }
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

export function findEquipmentCodeConflict(
  code: string,
  existingEquipment: LabEquipmentItem[],
  excludeId?: string
): LabEquipmentItem | null {
  const normalized = sanitizeString(code.toUpperCase(), 32);
  if (!normalized) return null;
  return (
    existingEquipment.find(
      (e) => e.id !== excludeId && sanitizeString(e.code.toUpperCase(), 32) === normalized
    ) || null
  );
}

export function findDuplicateEquipmentCodes(
  equipment: LabEquipmentItem[]
): Map<string, LabEquipmentItem[]> {
  const grouped = new Map<string, LabEquipmentItem[]>();
  for (const item of equipment) {
    const normalized = sanitizeString(item.code.toUpperCase(), 32);
    if (!normalized) continue;
    const list = grouped.get(normalized) || [];
    list.push(item);
    grouped.set(normalized, list);
  }
  const duplicates = new Map<string, LabEquipmentItem[]>();
  grouped.forEach((items, code) => {
    if (items.length > 1) {
      duplicates.set(code, items);
    }
  });
  return duplicates;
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

  const duplicate = findEquipmentCodeConflict(code, existingEquipment, draft.id);
  if (duplicate) {
    return {
      ok: false,
      error: `Mã thiết bị "${code}" đã bị trùng lắp với "${duplicate.name}". Vui lòng chọn mã khác.`,
    };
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
  labScope?: PersonnelScope;
  labScopes?: LaboCode[];
  qualification: string;
  active: boolean;
}

export function findPersonnelCodeConflict(
  code: string,
  existingPersonnel: LabPersonnelItem[],
  excludeId?: string
): LabPersonnelItem | null {
  const normalized = sanitizeString(code.toUpperCase(), 32);
  if (!normalized || normalized === '-') return null;
  return (
    existingPersonnel.find(
      (p) => p.id !== excludeId && sanitizeString(p.code.toUpperCase(), 32) === normalized
    ) || null
  );
}

export function findDuplicatePersonnelCodes(
  personnel: LabPersonnelItem[]
): Map<string, LabPersonnelItem[]> {
  const grouped = new Map<string, LabPersonnelItem[]>();
  for (const p of personnel) {
    const normalized = sanitizeString(p.code.toUpperCase(), 32);
    if (!normalized || normalized === '-') continue;
    const list = grouped.get(normalized) || [];
    list.push(p);
    grouped.set(normalized, list);
  }
  const duplicates = new Map<string, LabPersonnelItem[]>();
  grouped.forEach((items, code) => {
    if (items.length > 1) {
      duplicates.set(code, items);
    }
  });
  return duplicates;
}

export function validatePersonnelDraft(
  draft: NewPersonnelDraft,
  existingPersonnel: LabPersonnelItem[]
): { ok: true; person: LabPersonnelItem } | { ok: false; error: string } {
  const rawCode = sanitizeString(draft.code.toUpperCase(), 32);
  const code = rawCode || '-';
  const fullName = sanitizeString(draft.fullName, 100);
  const qualification = sanitizeString(draft.qualification, 180);

  if (code !== '-' && !/^[A-Z0-9_-]+$/.test(code)) {
    return {
      ok: false,
      error: 'Mã nhân sự không hợp lệ (chỉ gồm chữ in hoa, số, dấu gạch ngang, ví dụ: HCNSTP-01).',
    };
  }

  const duplicate = findPersonnelCodeConflict(code, existingPersonnel, draft.id);
  if (duplicate) {
    return {
      ok: false,
      error: `Mã nhân sự "${code}" đã bị trùng lắp với cán bộ "${duplicate.fullName}". Vui lòng chọn mã khác.`,
    };
  }

  if (!fullName || fullName.length < 3) {
    return { ok: false, error: 'Vui lòng nhập họ tên cán bộ tối thiểu 3 ký tự.' };
  }

  if (Array.isArray(draft.labScopes) && draft.labScopes.length === 0) {
    return {
      ok: false,
      error: 'Vui lòng chọn ít nhất một phạm vi Labo (VSCĐ, SHPT, HCCĐ, PTTP).',
    };
  }

  const resolvedScopes = resolvePersonnelLabScopes({
    labScope: draft.labScope,
    labScopes: draft.labScopes,
  });

  const existingIds = new Set(existingPersonnel.map((p) => p.id));
  const baseSlug =
    code === '-'
      ? 'unassigned'
      : code.toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/^-+|-+$/g, '') || 'staff';
  let generatedId = `per-${baseSlug}`;
  if (!draft.id) {
    let suffix = 2;
    while (existingIds.has(generatedId)) {
      generatedId = `per-${baseSlug}-${suffix}`;
      suffix += 1;
    }
  }

  return {
    ok: true,
    person: {
      id: draft.id || generatedId,
      code,
      fullName,
      role: draft.role,
      labScope: deriveLegacyLabScope(resolvedScopes),
      labScopes: resolvedScopes,
      qualification: qualification || 'Kiểm soát FEC',
      active: draft.active,
    },
  };
}

export const PRESET_STANDARD_LABOS: LaboCode[] = ['VSCĐ', 'SHPT', 'HCCĐ', 'PTTP'];

export const PRESET_STANDARD_LAB_SCOPES: string[] = ['Sinh học', 'Hóa học'];

export const PRESET_STANDARD_PARAMETERS: string[] = [
  'Nhiệt độ & Độ ẩm',
  'TPC',
  'Men-Mốc',
  'E. coli',
  'B. cereus',
  'Staphylococci',
  'P. aeruginosa',
  'Salmonella spp.',
  'Listeria spp.',
  'Vibrio spp.',
  'DNA ngoại nhiễm',
];

export type AcceptanceCriteriaGroupId =
  | 'temp_rh'
  | 'surface_micro'
  | 'air_micro'
  | 'uv_efficacy'
  | 'distilled_water';

export interface AcceptanceCriteriaPreset {
  id: string;
  label: string;
  value: string;
}

export interface AcceptanceCriteriaGroup {
  id: AcceptanceCriteriaGroupId;
  label: string;
  options: AcceptanceCriteriaPreset[];
}

export const PRESET_ACCEPTANCE_CRITERIA_GROUPS: AcceptanceCriteriaGroup[] = [
  {
    id: 'temp_rh',
    label: 'Nhiệt độ & Độ ẩm',
    options: [
      {
        id: 'temp-lab-18-27',
        label: 'Lab Sinh (18,0–27,0 °C)',
        value: 'Nhiệt độ: 18,0–27,0 °C',
      },
      {
        id: 'temp-area-10-30',
        label: 'Lưu và bảo quản môi trường nuôi cấy chưa pha chế (10,0–30,0 °C)',
        value: 'Nhiệt độ: 10,0–30,0 °C',
      },
      {
        id: 'temp-balance-hplc',
        label: 'Khu vực cân Lab Hóa (20,0–25,0 °C)',
        value: 'Nhiệt độ: 20,0–25,0 °C',
      },
      {
        id: 'temp-chem-crm',
        label: 'Lưu hóa chất & chất chuẩn (15,0–25,0 °C)',
        value: 'Nhiệt độ: 15,0–25,0 °C',
      },
      {
        id: 'rh-lab-70',
        label: 'Labo VSCĐ (≤ 70 %RH)',
        value: 'Độ ẩm: ≤ 70,0 %RH',
      },
      {
        id: 'rh-store-60',
        label: 'Lưu và bảo quản môi trường nuôi cấy chưa pha chế/Hóa chất (< 60,0 %RH)',
        value: 'Độ ẩm: < 60,0 %RH',
      },
      {
        id: 'rh-balance-35-60',
        label: 'Khu vực cân (35,0–60,0 %RH)',
        value: 'Độ ẩm: 35,0–60,0 %RH',
      },
      {
        id: 'rh-pcr-40-65',
        label: 'Labo SHPT (40,0–65,0 %RH)',
        value: 'Độ ẩm: 40,0–65,0 %RH',
      },
    ],
  },
  {
    id: 'surface_micro',
    label: 'Vi sinh bề mặt',
    options: [
      {
        id: 'surf-bsc',
        label: 'Tủ An toàn sinh học: < 1 CFU/cm² · VSV gây bệnh/DNA: Không có',
        value: 'Tủ An toàn sinh học: < 1 CFU/cm² · VSV gây bệnh/DNA: Không có',
      },
      {
        id: 'surf-processing',
        label: 'Khu vực Chuẩn bị mẫu/Cấy mẫu: ≤ 5 CFU/cm² · VSV gây bệnh/DNA: Không có',
        value: 'Khu vực Chuẩn bị mẫu/Cấy mẫu: ≤ 5 CFU/cm² · VSV gây bệnh/DNA: Không có',
      },
      {
        id: 'surf-other',
        label: 'Khu vực khác: ≤ 10 CFU/cm² · VSV gây bệnh/DNA: Không có',
        value: 'Khu vực khác: ≤ 10 CFU/cm² · VSV gây bệnh/DNA: Không có',
      },
    ],
  },
  {
    id: 'air_micro',
    label: 'Vi sinh không khí',
    options: [
      {
        id: 'air-bsc',
        label: 'Tủ ATSH: Mẫu trắng = 0 · < 1 CFU/30p (lắng) hoặc < 1 CFU/m³',
        value: 'Mẫu trắng = 0 · Tủ ATSH: < 1 CFU/30p hoặc < 1 CFU/m³',
      },
      {
        id: 'air-processing',
        label: 'Xử lý/cấy/ly trích: Mẫu trắng = 0 · ≤ 5 CFU/15p / ≤ 10 CFU/m³',
        value: 'Mẫu trắng = 0 · Xử lý/cấy: ≤ 5 CFU/15p (lắng) / ≤ 10 CFU/m³',
      },
      {
        id: 'air-other',
        label: 'Khu vực khác: Mẫu trắng = 0 · ≤ 15 CFU/15p / ≤ 30 CFU/m³ (Nấm ≤ 5)',
        value: 'Mẫu trắng = 0 · Khu vực khác: ≤ 15 CFU/15p / ≤ 30 CFU/m³ (Nấm ≤ 5)',
      },
      {
        id: 'air-dna',
        label: 'DNA ngoại nhiễm (ống BPW 0,5 mL mở 30 phút): Không được có',
        value: 'DNA ngoại nhiễm (BPW 30 phút): Không được có',
      },
    ],
  },
  {
    id: 'uv_efficacy',
    label: 'Hiệu năng đèn UV',
    options: [
      {
        id: 'uv-hdvs-80',
        label: 'Chuẩn HDVS 001 (BHVS 001/3): Tỷ lệ giảm khuẩn lạc ≥ 80,0%',
        value: 'Tỷ lệ giảm khuẩn lạc [(A - B) / A] × 100% ≥ 80,0%',
      },
      {
        id: 'uv-strict-90',
        label: 'Khu vực vô trùng nghiêm ngặt: Giảm ≥ 90,0% · Giờ đèn ≤ 1.500 giờ',
        value: 'Hiệu năng UV ≥ 90,0% · Giờ đèn ≤ 1.500 giờ',
      },
      {
        id: 'uv-bsc-2000',
        label: 'Đèn UV Tủ ATSH cấp II: Giảm ≥ 80,0% · Giờ đèn ≤ 2.000 giờ',
        value: 'Hiệu năng UV ≥ 80,0% · Giờ đèn ≤ 2.000 giờ',
      },
      {
        id: 'uv-room-2500',
        label: 'Đèn UV phòng cấy tiêu chuẩn: Giảm ≥ 80,0% · Giờ đèn ≤ 2.500 giờ',
        value: 'Hiệu năng UV ≥ 80,0% · Giờ đèn ≤ 2.500 giờ',
      },
    ],
  },
  {
    id: 'distilled_water',
    label: 'Chất lượng nước cất',
    options: [
      {
        id: 'water-iso-type1',
        label: 'Nước loại I (ISO 3696): Độ dẫn ≤ 0,1 µS/cm (25 °C) · ≥ 18,2 MΩ·cm',
        value: 'Nước loại I (ISO 3696): Độ dẫn ≤ 0,1 µS/cm (25 °C) · Điện trở suất ≥ 18,2 MΩ·cm',
      },
      {
        id: 'water-iso-type2',
        label: 'Nước loại II (ISO 3696): Độ dẫn ≤ 1,0 µS/cm (25 °C) · pH 5,0–7,5',
        value: 'Nước loại II (ISO 3696): Độ dẫn ≤ 1,0 µS/cm (25 °C) · pH 5,0–7,5',
      },
      {
        id: 'water-iso-type3',
        label: 'Nước loại III / Nước cất thường: Độ dẫn ≤ 5,0 µS/cm (25 °C) · pH 5,0–7,5',
        value: 'Nước cất loại III (ISO 3696): Độ dẫn ≤ 5,0 µS/cm (25 °C) · pH 5,0–7,5',
      },
      {
        id: 'water-iso-11133',
        label: 'Nước pha môi trường vi sinh (ISO 11133): Độ dẫn ≤ 25 µS/cm · Vi sinh ≤ 10³ CFU/mL',
        value: 'Nước cất pha môi trường (ISO 11133): Độ dẫn ≤ 25 µS/cm · Vi sinh ≤ 10³ CFU/mL',
      },
    ],
  },
];

export function getDefaultAcceptanceGroupForCategory(
  category: MonitoringCategory
): AcceptanceCriteriaGroupId {
  if (category === 'surface_micro') return 'surface_micro';
  if (category === 'air_micro') return 'air_micro';
  if (category === 'uv_efficacy') return 'uv_efficacy';
  if (category === 'chem_comfort') return 'distilled_water';
  return 'temp_rh';
}

export function splitAcceptanceCriteriaParts(currentValue: string): string[] {
  return currentValue
    .split(/\s*·\s*(?=Nhiệt độ:|Độ ẩm:|Tủ An toàn sinh học:|Tủ ATSH:|Khu vực Chuẩn bị mẫu\/Cấy mẫu:|Xử lý\/cân\/cấy:|Khu vực khác:|Tủ ATSH < 1|Mẫu trắng = 0|DNA ngoại nhiễm|Tỷ lệ giảm khuẩn lạc|Hiệu năng UV|Nước loại |Nước cất )/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function hasAcceptanceCriterion(currentValue: string, criterionValue: string): boolean {
  const target = criterionValue.trim();
  if (!target) return false;
  const trimmed = currentValue.trim();
  if (!trimmed) return false;
  if (trimmed === target) return true;
  if (trimmed.includes(target)) return true;
  return false;
}

export function toggleAcceptanceCriterion(currentValue: string, criterionValue: string): string {
  const target = criterionValue.trim();
  if (!target) return currentValue;
  const trimmed = currentValue.trim();
  if (!trimmed) return target;

  if (trimmed === target) {
    return '';
  }

  // Remove if already present (handles leading, middle, or trailing occurrence separated by " · ")
  const idx = trimmed.indexOf(target);
  if (idx !== -1) {
    const before = trimmed.slice(0, idx).replace(/\s*[·;]\s*$/, '').trim();
    const after = trimmed.slice(idx + target.length).replace(/^\s*[·;]\s*/, '').trim();
    return [before, after].filter(Boolean).join(' · ');
  }

  return `${trimmed} · ${target}`.slice(0, 300);
}


export function parseStandardParameters(
  input: string | { parameterName?: string; parameters?: string[] }
): { selected: string[]; customLabel: string } {
  const presetLookup = new Map<string, string>(
    PRESET_STANDARD_PARAMETERS.map((p) => [p.toLocaleLowerCase('vi-VN'), p])
  );
  // Map legacy split Nhiệt độ / Độ ẩm tokens to the merged preset
  presetLookup.set('nhiệt độ', 'Nhiệt độ & Độ ẩm');
  presetLookup.set('độ ẩm', 'Nhiệt độ & Độ ẩm');
  presetLookup.set('nhiệt độ và độ ẩm', 'Nhiệt độ & Độ ẩm');

  if (typeof input === 'object' && input !== null && Array.isArray(input.parameters) && input.parameters.length > 0) {
    const matched = new Set<string>();
    const extras: string[] = [];
    for (const raw of input.parameters) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const preset = presetLookup.get(trimmed.toLocaleLowerCase('vi-VN'));
      if (preset) {
        matched.add(preset);
      } else {
        extras.push(trimmed);
      }
    }
    const ordered = PRESET_STANDARD_PARAMETERS.filter((p) => matched.has(p));
    return { selected: ordered, customLabel: extras.join(' · ') };
  }

  const rawText = (typeof input === 'string' ? input : input?.parameterName || '').trim();
  if (!rawText) return { selected: [], customLabel: '' };

  const tokens = rawText
    .split(/\s*(?:·|,|\+)\s*/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length > 0) {
    const matched = new Set<string>();
    const allMatched = tokens.every((tok) => {
      const preset = presetLookup.get(tok.toLocaleLowerCase('vi-VN'));
      if (preset) {
        matched.add(preset);
        return true;
      }
      return false;
    });
    if (allMatched && matched.size > 0) {
      return {
        selected: PRESET_STANDARD_PARAMETERS.filter((p) => matched.has(p)),
        customLabel: '',
      };
    }
  }

  return { selected: [], customLabel: rawText };
}

export function formatStandardParameters(selected: string[], customLabel = ''): string {
  const uniqueSelected = PRESET_STANDARD_PARAMETERS.filter((p) => selected.includes(p));
  const extra = customLabel.trim();
  const parts = [...uniqueSelected];
  if (extra && !parts.some((p) => p.toLocaleLowerCase('vi-VN') === extra.toLocaleLowerCase('vi-VN'))) {
    parts.push(extra);
  }
  return parts.join(' · ');
}

export const STANDARD_CATEGORY_SHORT_LABELS: Record<MonitoringCategory, string> = {
  temp_rh: CATEGORY_LABELS.temp_rh,
  surface_micro: 'Vi sinh bề mặt',
  air_micro: 'Vi sinh không khí',
  uv_efficacy: 'Hiệu năng đèn UV',
  chem_comfort: CATEGORY_LABELS.chem_comfort,
};

export function getLabScopeForLabo(labo: LaboCode): 'Sinh học' | 'Hóa học' {
  return labo === 'HCCĐ' || labo === 'PTTP' ? 'Hóa học' : 'Sinh học';
}

export function getDefaultLaboForLabScope(labScope: string): LaboCode {
  return labScope === 'Hóa học' ? 'HCCĐ' : 'VSCĐ';
}

export function resolveAreaLaboCode(area: LabAreaConfig): LaboCode {
  if (
    area.laboCode &&
    (PRESET_STANDARD_LABOS as readonly string[]).includes(area.laboCode)
  ) {
    return area.laboCode;
  }
  const inferred = inferLaboFromAreaCode(area.code);
  if (inferred) return inferred;
  return area.labType === 'chem' ? 'HCCĐ' : 'VSCĐ';
}

export function filterAreasByLabo(
  areas: LabAreaConfig[],
  laboCode: LaboCode
): LabAreaConfig[] {
  return sortAreasByCodeAsc(
    areas.filter((area) => resolveAreaLaboCode(area) === laboCode)
  );
}

export function formatStandardCategories(std: CatalogStandardItem): string[] {
  const rawList: MonitoringCategory[] =
    Array.isArray(std.categories) && std.categories.length > 0
      ? std.categories
      : [std.category];
  const unique = Array.from(new Set(rawList));
  return unique.map(
    (cat) => STANDARD_CATEGORY_SHORT_LABELS[cat] || CATEGORY_LABELS[cat] || cat
  );
}

export function formatStandardAreaSummary(
  std: CatalogStandardItem,
  areas: LabAreaConfig[]
): string[] {
  if (Array.isArray(std.areaIds) && std.areaIds.length > 0) {
    const idSet = new Set(std.areaIds);
    const matched = sortAreasByCodeAsc(areas.filter((a) => idSet.has(a.id)));
    if (matched.length > 0) {
      return matched.map((a) => `${a.code} — ${a.name}`);
    }
  }
  const scope = (std.zoneScope || '').trim();
  return scope ? [scope] : ['—'];
}

export interface TempRhStandardOption {
  value: string;
  standardId: string;
  label: string;
  acceptanceCriteria: string;
  formCode: string;
  zoneType: TempRhZoneType;
  limits: CustomTempRhLimits;
}

function parseVnDecimal(raw: string): number {
  return Number(raw.replace(',', '.'));
}

export function parseTempRhLimitsFromText(
  acceptanceCriteria: string,
  fallbackZone: TempRhZoneType = 'micro_testing'
): CustomTempRhLimits {
  const base = getDefaultTempRhLimits(fallbackZone);
  const text = acceptanceCriteria.trim();
  if (!text) return base;

  let minTempC: number | null = base.minTempC ?? null;
  let maxTempC: number = base.maxTempC;
  let minRhPct: number | null = base.minRhPct ?? null;
  let maxRhPct: number = base.maxRhPct;
  let maxRhStrict: boolean = Boolean(base.maxRhStrict);

  const tempRange = text.match(
    /(-?\d+(?:[.,]\d+)?)\s*[–—-]\s*(-?\d+(?:[.,]\d+)?)\s*°?\s*C/i
  );
  if (tempRange) {
    const lo = parseVnDecimal(tempRange[1]);
    const hi = parseVnDecimal(tempRange[2]);
    if (Number.isFinite(lo) && Number.isFinite(hi) && lo <= hi) {
      minTempC = lo;
      maxTempC = hi;
    }
  } else {
    const tempMax = text.match(/(?:≤|<=|<)\s*(-?\d+(?:[.,]\d+)?)\s*°?\s*C/i);
    if (tempMax) {
      const hi = parseVnDecimal(tempMax[1]);
      if (Number.isFinite(hi)) {
        minTempC = null;
        maxTempC = hi;
      }
    }
  }

  const rhRange = text.match(
    /(\d+(?:[.,]\d+)?)\s*[–—-]\s*(\d+(?:[.,]\d+)?)\s*%\s*RH/i
  );
  if (rhRange) {
    const lo = parseVnDecimal(rhRange[1]);
    const hi = parseVnDecimal(rhRange[2]);
    if (Number.isFinite(lo) && Number.isFinite(hi) && lo <= hi) {
      minRhPct = lo;
      maxRhPct = hi;
      maxRhStrict = false;
    }
  } else {
    const rhMax = text.match(/(≤|<=|<)\s*(\d+(?:[.,]\d+)?)\s*%\s*RH/i);
    if (rhMax) {
      const hi = parseVnDecimal(rhMax[2]);
      if (Number.isFinite(hi)) {
        minRhPct = null;
        maxRhPct = hi;
        maxRhStrict = rhMax[1] === '<';
      }
    }
  }

  return { minTempC, maxTempC, minRhPct, maxRhPct, maxRhStrict };
}

export function inferTempRhZoneFromStandard(
  std: CatalogStandardItem
): TempRhZoneType {
  const haystack = stripVietnameseDiacritics(
    `${std.parameterName} ${std.zoneScope} ${std.acceptanceCriteria}`
  ).toLowerCase();
  if (
    haystack.includes('crm') ||
    (haystack.includes('15') && haystack.includes('25') && std.labType === 'chem')
  ) {
    return 'chem_storage';
  }
  if (
    haystack.includes('can') ||
    haystack.includes('hplc') ||
    haystack.includes('35')
  ) {
    return 'chem_balance_instrument';
  }
  if (
    haystack.includes('kho') ||
    haystack.includes('moi truong') ||
    haystack.includes('< 60')
  ) {
    return 'storage_media_chem';
  }
  return std.labType === 'chem' ? 'chem_testing' : 'micro_testing';
}

export function buildTempRhStandardOptions(
  standards: CatalogStandardItem[],
  areas: LabAreaConfig[]
): TempRhStandardOption[] {
  const tempStandards = standards.filter((s) =>
    Array.isArray(s.categories) && s.categories.length > 0
      ? s.categories.includes('temp_rh')
      : s.category === 'temp_rh'
  );
  return tempStandards.map((std) => {
    const zoneType = inferTempRhZoneFromStandard(std);
    const limits = parseTempRhLimitsFromText(std.acceptanceCriteria, zoneType);
    const areaSummary = formatStandardAreaSummary(std, areas)[0] || std.zoneScope;
    const shortArea =
      areaSummary.length > 44 ? `${areaSummary.slice(0, 42)}…` : areaSummary;
    const shortCriteria =
      std.acceptanceCriteria.length > 52
        ? `${std.acceptanceCriteria.slice(0, 50)}…`
        : std.acceptanceCriteria;
    return {
      value: `std::${std.id}`,
      standardId: std.id,
      label: `${shortArea} — ${shortCriteria}`,
      acceptanceCriteria: std.acceptanceCriteria,
      formCode: std.formCode,
      zoneType,
      limits,
    };
  });
}

export function formatStandardZoneScope(
  labScope: string,
  areaIds: string[],
  areas: LabAreaConfig[]
): string {
  const cleanScope = labScope.trim();
  if (!areaIds || areaIds.length === 0) {
    return cleanScope;
  }
  const idSet = new Set(areaIds);
  const selectedAreas = sortAreasByCodeAsc(areas.filter((a) => idSet.has(a.id)));
  if (selectedAreas.length === 0) {
    return cleanScope;
  }
  const areaCodes = selectedAreas.map((a) => a.code).join(', ');
  if (cleanScope && PRESET_STANDARD_LAB_SCOPES.includes(cleanScope)) {
    return `${cleanScope} · ${areaCodes}`;
  }
  return areaCodes;
}

export function extractStandardLabScope(
  zoneScope: string,
  labType: LabType,
  hasAreaIds: boolean
): string {
  const trimmed = zoneScope.trim();
  if (!hasAreaIds) {
    return trimmed;
  }
  if (trimmed.startsWith('Hóa học')) return 'Hóa học';
  if (trimmed.startsWith('Sinh học')) return 'Sinh học';
  return labType === 'chem' ? 'Hóa học' : 'Sinh học';
}

export interface NewStandardDraft {
  id?: string;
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

export function validateStandardDraft(
  draft: NewStandardDraft,
  existingStandards: CatalogStandardItem[]
): { ok: true; item: CatalogStandardItem } | { ok: false; error: string } {
  const formCode = sanitizeString(draft.formCode.replace(/\s+/g, ' '), 40);
  const sopRef = sanitizeString(draft.sopRef, 120);
  const cleanCategories: MonitoringCategory[] = Array.isArray(draft.categories)
    ? Array.from(
        new Set(
          draft.categories.filter((c): c is MonitoringCategory =>
            ['temp_rh', 'surface_micro', 'air_micro', 'uv_efficacy', 'chem_comfort'].includes(c)
          )
        )
      )
    : [draft.category];
  if (cleanCategories.length === 0) {
    return {
      ok: false,
      error: 'Vui lòng chọn ít nhất một hạng mục kiểm soát.',
    };
  }
  const cleanParams = Array.isArray(draft.parameters)
    ? Array.from(
        new Set(
          draft.parameters.map((p) => sanitizeString(p, 60)).filter((p) => p.length > 0)
        )
      )
    : [];
  const rawParameterName = draft.parameterName.trim() || cleanParams.join(' · ');
  const parameterName = sanitizeString(rawParameterName, 160);
  const zoneScope = sanitizeString(draft.zoneScope, 200);
  const cleanAreaIds = Array.isArray(draft.areaIds)
    ? Array.from(
        new Set(
          draft.areaIds.map((id) => sanitizeString(id, 64)).filter((id) => id.length > 0)
        )
      )
    : [];
  const acceptanceCriteria = sanitizeString(draft.acceptanceCriteria, 300);
  const frequency = sanitizeString(draft.frequency, 160);
  const exceedanceAction = sanitizeString(draft.exceedanceAction, 400);

  if (!formCode || formCode.length < 2) {
    return {
      ok: false,
      error: 'Vui lòng nhập mã biểu mẫu tối thiểu 2 ký tự (ví dụ: BM-VS-001/0 hoặc BHVS 001/1).',
    };
  }
  if (!sopRef || sopRef.length < 2) {
    return {
      ok: false,
      error: 'Vui lòng nhập tài liệu / SOP tham chiếu (ví dụ: HDVS 001 - LBH: 08 (§4.1)).',
    };
  }
  if (!parameterName || parameterName.length < 3) {
    return {
      ok: false,
      error: 'Vui lòng chọn ít nhất một chỉ tiêu kiểm soát (tối thiểu 3 ký tự).',
    };
  }
  if (!zoneScope || zoneScope.length < 2) {
    return {
      ok: false,
      error: 'Vui lòng chọn Lab hoặc ít nhất một khu vực áp dụng cho ngưỡng kiểm soát.',
    };
  }
  if (!acceptanceCriteria || acceptanceCriteria.length < 2) {
    return {
      ok: false,
      error: 'Vui lòng nhập ngưỡng chấp nhận ISO/GLP.',
    };
  }
  if (!frequency || frequency.length < 2) {
    return {
      ok: false,
      error: 'Vui lòng nhập tần suất thực hiện giám sát.',
    };
  }
  if (!exceedanceAction || exceedanceAction.length < 3) {
    return {
      ok: false,
      error: 'Vui lòng nhập biện pháp xử lý khi vượt ngưỡng (tối thiểu 3 ký tự).',
    };
  }

  let id = draft.id;
  if (!id) {
    const slug = slugifyAreaCodeToAsciiId(formCode).slice(0, 42);
    const baseId = `std-${slug || 'nguong'}`;
    const existingIds = new Set(existingStandards.map((s) => s.id));
    if (!existingIds.has(baseId)) {
      id = baseId;
    } else {
      let suffix = 2;
      while (existingIds.has(`${baseId}-${suffix}`)) {
        suffix += 1;
      }
      id = `${baseId}-${suffix}`;
    }
  }

  const resolvedLabType: LabType = draft.laboCode
    ? draft.laboCode === 'HCCĐ' || draft.laboCode === 'PTTP'
      ? 'chem'
      : 'micro'
    : draft.labType === 'chem'
    ? 'chem'
    : 'micro';

  return {
    ok: true,
    item: {
      id,
      labType: resolvedLabType,
      ...(draft.laboCode ? { laboCode: draft.laboCode } : {}),
      category: cleanCategories[0],
      ...(cleanCategories.length > 0 ? { categories: cleanCategories } : {}),
      formCode,
      sopRef,
      parameterName,
      ...(cleanParams.length > 0 ? { parameters: cleanParams } : {}),
      zoneScope,
      ...(cleanAreaIds.length > 0 ? { areaIds: cleanAreaIds } : {}),
      acceptanceCriteria,
      frequency,
      exceedanceAction,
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
  const rows = sortAreasByCodeAsc(areas).map((a) => [
    a.code,
    a.name,
    a.laboCode || (a.labType === 'micro' ? 'VSCĐ' : 'HCCĐ'),
    LAB_TYPE_LABELS[a.labType],
    formatAreaCategoryLabels(a).join(' | '),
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
  const headers = ['Mã nhân sự', 'Họ và tên', 'Vai trò', 'Phạm vi', 'Trách nhiệm', 'Trạng thái'];
  const rows = personnel.map((p) => [
    p.code,
    p.fullName,
    PERSONNEL_ROLE_LABELS[p.role] || p.role,
    formatPersonnelScopeLabel(p),
    p.qualification,
    p.active ? 'Đang công tác' : 'Tạm ngưng',
  ]);
  return '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
}

export function generateStandardsCsv(standards: CatalogStandardItem[]): string {
  const headers = [
    'Mã biểu mẫu',
    'Tài liệu / SOP',
    'Lĩnh vực',
    'Hạng mục',
    'Chỉ tiêu kiểm soát',
    'Phạm vi áp dụng',
    'Ngưỡng chấp nhận ISO/GLP',
    'Tần suất',
    'Biện pháp khi vượt ngưỡng',
  ];
  const rows = standards.map((s) => [
    s.formCode,
    s.sopRef,
    LAB_TYPE_LABELS[s.labType],
    CATEGORY_LABELS[s.category],
    s.parameterName,
    s.zoneScope,
    s.acceptanceCriteria,
    s.frequency,
    s.exceedanceAction,
  ]);
  return '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
}

const CATEGORY_EQUIPMENT_KINDS: Record<MonitoringCategory, EquipmentKind[]> = {
  temp_rh: ['thermo_hygrometer'],
  surface_micro: ['bsc_cabinet'],
  air_micro: ['air_sampler', 'bsc_cabinet'],
  uv_efficacy: ['uv_lamp'],
  chem_comfort: ['fume_hood', 'anemometer', 'conductivity_meter'],
};

export interface MonitoringCatalogGroups {
  matchingAreas: LabAreaConfig[];
  otherAreas: LabAreaConfig[];
  matchingEquipment: LabEquipmentItem[];
}

export function buildMonitoringCatalogOptions(
  areas: LabAreaConfig[],
  equipment: LabEquipmentItem[],
  category: MonitoringCategory
): MonitoringCatalogGroups {
  const matchingAreas = sortAreasByCodeAsc(areas.filter((a) => a.categories.includes(category)));
  const otherAreas = sortAreasByCodeAsc(areas.filter((a) => !a.categories.includes(category)));
  const preferredKinds = CATEGORY_EQUIPMENT_KINDS[category] || [];
  const matchingEquipment = equipment.filter((e) => preferredKinds.includes(e.equipmentKind));
  return { matchingAreas, otherAreas, matchingEquipment };
}

export interface ResolvedMonitoringTarget {
  area: LabAreaConfig | null;
  selectedEquipment: LabEquipmentItem | null;
  linkedEquipment: LabEquipmentItem[];
  recommendedEquipmentCode: string | null;
}

export function resolveMonitoringTarget(
  selectionValue: string,
  areas: LabAreaConfig[],
  equipment: LabEquipmentItem[],
  category: MonitoringCategory
): ResolvedMonitoringTarget {
  const preferredKinds = CATEGORY_EQUIPMENT_KINDS[category] || [];

  if (selectionValue.startsWith('eq::')) {
    const eqId = selectionValue.slice(4);
    const selectedEquipment = equipment.find((e) => e.id === eqId) || null;
    const area =
      (selectedEquipment && areas.find((a) => a.id === selectedEquipment.areaId)) ||
      (selectedEquipment &&
        areas.find(
          (a) => a.labType === selectedEquipment.labType && a.categories.includes(category)
        )) ||
      areas.find((a) => a.categories.includes(category)) ||
      areas[0] ||
      null;
    const linkedEquipment = area ? equipment.filter((e) => e.areaId === area.id) : [];
    return {
      area,
      selectedEquipment,
      linkedEquipment,
      recommendedEquipmentCode: selectedEquipment?.code || null,
    };
  }

  const area =
    areas.find((a) => a.id === selectionValue) ||
    areas.find((a) => a.categories.includes(category)) ||
    areas[0] ||
    null;

  const linkedEquipment = area ? equipment.filter((e) => e.areaId === area.id) : [];
  const bestEquipment =
    linkedEquipment.find((e) => preferredKinds.includes(e.equipmentKind)) || null;

  return {
    area,
    selectedEquipment: null,
    linkedEquipment,
    recommendedEquipmentCode: bestEquipment?.code || null,
  };
}

