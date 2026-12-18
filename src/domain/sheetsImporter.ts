import {
  AccessPolicy,
  AccessRole,
  CapaSeverity,
  CapaStatus,
  CapaTicket,
  EquipmentKind,
  LabAreaConfig,
  LabEquipmentItem,
  LaboCode,
  LabPersonnelItem,
  LabType,
  MonitoringCategory,
  MonitoringLog,
  PersonnelRole,
} from './types';
import { sanitizeString } from './isoRules';
import { slugifyAreaCodeToAsciiId } from './catalogData';
import { ALL_LABO_CODES, NormalizedSheetGrid } from './governanceData';
import { stripVietnameseDiacritics } from './vietnameseTelex';

export type FecSheetModuleKey =
  | 'logs'
  | 'capas'
  | 'areas'
  | 'equipment'
  | 'personnel'
  | 'accessPolicies';

export interface SheetTabGridInput {
  sheetName: string;
  grid: NormalizedSheetGrid;
}

export interface SheetModuleMatchSummary {
  moduleKey: FecSheetModuleKey;
  moduleLabel: string;
  sheetName: string;
  parsedCount: number;
  skippedRows: number;
}

export interface SheetsImportParseResult {
  spreadsheetTitle: string;
  matchedTabs: SheetModuleMatchSummary[];
  unmatchedSheets: string[];
  warnings: string[];
  data: {
    areas?: LabAreaConfig[];
    equipment?: LabEquipmentItem[];
    personnel?: LabPersonnelItem[];
    logs?: MonitoringLog[];
    capas?: CapaTicket[];
    accessPolicies?: AccessPolicy[];
  };
}

export interface ExistingFecDataset {
  areas: LabAreaConfig[];
  equipment: LabEquipmentItem[];
  personnel: LabPersonnelItem[];
  logs: MonitoringLog[];
  capas: CapaTicket[];
  accessPolicies: AccessPolicy[];
  ownerId?: string;
}

export type SheetsSyncMergeMode = 'merge' | 'replace';

export const MODULE_LABELS: Record<FecSheetModuleKey, string> = {
  logs: 'Sổ quan trắc (Quan trắc)',
  capas: 'Phiếu cảnh báo & CAPA (CAPA)',
  areas: 'Danh mục Khu vực & 4 Labo (Khu vực)',
  equipment: 'Danh mục Thiết bị đo (Thiết bị)',
  personnel: 'Danh mục Nhân sự PTN (Nhân sự)',
  accessPolicies: 'Phân quyền đăng nhập (Phân quyền)',
};

function normKey(value: string): string {
  return stripVietnameseDiacritics(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function makeSafeId(prefix: string, raw: string, fallbackIndex: number): string {
  const cleaned = stripVietnameseDiacritics(raw)
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  if (cleaned && /^[a-zA-Z0-9_-]{1,128}$/.test(cleaned)) {
    return cleaned;
  }
  return `${prefix}-${fallbackIndex + 1}`;
}

function findColumnIndex(headers: string[], aliases: string[]): number {
  const normalizedHeaders = headers.map(normKey);
  const normalizedAliases = aliases.map(normKey);

  // Exact match first
  for (const alias of normalizedAliases) {
    const exact = normalizedHeaders.findIndex((h) => h === alias);
    if (exact >= 0) return exact;
  }
  // Substring fallback
  for (const alias of normalizedAliases) {
    const partial = normalizedHeaders.findIndex((h) => h.includes(alias) || alias.includes(h));
    if (partial >= 0 && normalizedHeaders[partial].length > 0) return partial;
  }
  return -1;
}

function getCell(row: string[], index: number): string {
  if (index < 0 || index >= row.length) return '';
  return (row[index] || '').trim();
}

function parseLaboCode(raw: string, fallbackLabType: LabType): LaboCode {
  const n = normKey(raw).replace(/\s+/g, '');
  if (n.includes('shpt') || n.includes('pcr')) return 'SHPT';
  if (n.includes('vscd') || n.includes('visinhcodien')) return 'VSCĐ';
  if (n.includes('pttp') || n.includes('thucpham') || n.includes('hplc')) return 'PTTP';
  if (n.includes('hccd') || n.includes('hoacodien')) return 'HCCĐ';
  return fallbackLabType === 'chem' ? 'HCCĐ' : 'VSCĐ';
}

function parseLabType(raw: string, laboCode?: LaboCode): LabType {
  const n = normKey(raw);
  if (n.includes('hoa') || n.includes('chem') || n.includes('hccd') || n.includes('pttp')) {
    return 'chem';
  }
  if (n.includes('sinh') || n.includes('micro') || n.includes('vscd') || n.includes('shpt')) {
    return 'micro';
  }
  if (laboCode === 'HCCĐ' || laboCode === 'PTTP') return 'chem';
  return 'micro';
}

function parseCategory(raw: string, formCode?: string, labType?: LabType): MonitoringCategory {
  const n = normKey(raw);
  if (n.includes('be mat') || n.includes('surface') || n.includes('001 1') && labType !== 'chem') {
    return 'surface_micro';
  }
  if (n.includes('khong khi') || n.includes('air') || n.includes('001 2')) {
    return 'air_micro';
  }
  if (n.includes('uv') || n.includes('cuc tim') || n.includes('001 3')) {
    return 'uv_efficacy';
  }
  if (
    n.includes('tien nghi') ||
    n.includes('an toan phong hoa') ||
    n.includes('chem comfort') ||
    n.includes('tu hut')
  ) {
    return 'chem_comfort';
  }
  if (n.includes('nhiet') || n.includes('do am') || n.includes('temp')) {
    return 'temp_rh';
  }

  const fc = normKey(formCode || '');
  if (fc.includes('bhvs 001 1')) return 'surface_micro';
  if (fc.includes('bhvs 001 2')) return 'air_micro';
  if (fc.includes('bhvs 001 3')) return 'uv_efficacy';
  if (fc.includes('bhhh 001 1')) return 'chem_comfort';
  return 'temp_rh';
}

function parseCategoriesList(raw: string, labType: LabType): MonitoringCategory[] {
  if (!raw.trim()) return ['temp_rh'];
  const parts = raw.split(/[|,;]+/).map((p) => p.trim()).filter(Boolean);
  const parsed = parts.map((p) => parseCategory(p, undefined, labType));
  const unique = Array.from(new Set(parsed));
  return unique.length > 0 ? unique : ['temp_rh'];
}

function parseEquipmentKind(raw: string, name: string): EquipmentKind {
  const n = normKey(`${raw} ${name}`);
  if (n.includes('uv') || n.includes('cuc tim')) return 'uv_lamp';
  if (n.includes('bsc') || n.includes('an toan sinh hoc')) return 'bsc_cabinet';
  if (n.includes('tu hut') || n.includes('fume')) return 'fume_hood';
  if (n.includes('khong khi') || n.includes('air sampler')) return 'air_sampler';
  if (n.includes('toc do gio') || n.includes('chenh ap') || n.includes('anemometer')) {
    return 'anemometer';
  }
  if (n.includes('do dan') || n.includes('nuoc loai i') || n.includes('conductivity')) {
    return 'conductivity_meter';
  }
  return 'thermo_hygrometer';
}

function parsePersonnelRole(raw: string): PersonnelRole {
  const n = normKey(raw);
  if (n.includes('pho truong phong') || n.includes('pho phong') || n.includes('deputy') || n.includes('qa') || n.includes('chat luong')) {
    return 'deputy_head';
  }
  if (n.includes('truong labo') || n.includes('labo head')) {
    return 'labo_head';
  }
  if (n.includes('truong phong') || n.includes('lab manager') || n.includes('head of dept') || n.includes('quan ly')) {
    return 'head_of_dept';
  }
  return 'staff';
}

function parseAccessRole(raw: string): AccessRole {
  const n = normKey(raw);
  if (n.includes('admin') || n.includes('quan tri')) return 'admin';
  if (n.includes('pho truong phong') || n.includes('pho phong') || n.includes('deputy') || n.includes('qa') || n.includes('chat luong')) {
    return 'qa_manager';
  }
  if (n.includes('truong labo') || n.includes('labo head') || n === 'labo_head') return 'labo_head';
  if (n.includes('truong phong') || n.includes('lab manager')) return 'lab_manager';
  if (n.includes('danh gia') || n.includes('chi xem') || n.includes('viewer')) return 'viewer';
  return 'analyst';
}

function parseActiveFlag(raw: string): boolean {
  const n = normKey(raw);
  if (!n) return true;
  if (
    n.includes('tam ngung') ||
    n.includes('ngung') ||
    n.includes('khoa') ||
    n === 'false' ||
    n === '0' ||
    n === 'khong' ||
    n === 'inactive'
  ) {
    return false;
  }
  return true;
}

function parseCapaStatus(raw: string): CapaStatus {
  const n = normKey(raw);
  if (n.includes('closed') || n.includes('da dong') || n.includes('hoan tat')) return 'closed';
  if (n.includes('retest') || n.includes('tai kiem')) return 'retesting';
  if (n.includes('progress') || n.includes('dang xu ly')) return 'in_progress';
  return 'open';
}

function parseIsoDate(raw: string, fallback = ''): string {
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return trimmed.slice(0, 40);
}

/**
 * Identifies which FEC module a Google Sheet tab corresponds to,
 * first by normalized tab title and then by column header signature.
 */
export function matchSheetToFecModule(
  sheetName: string,
  headers: string[]
): FecSheetModuleKey | null {
  const title = normKey(sheetName);

  if (
    title === 'quan trac' ||
    title.includes('quan trac') ||
    title.includes('giam sat') ||
    title === 'monitoring' ||
    title === 'logs'
  ) {
    return 'logs';
  }
  if (title === 'capa' || title.includes('capa') || title.includes('khac phuc')) {
    return 'capas';
  }
  if (
    title === 'khu vuc' ||
    title.includes('khu vuc') ||
    title.includes('phong tn') ||
    title === 'areas'
  ) {
    return 'areas';
  }
  if (
    title === 'thiet bi' ||
    title.includes('thiet bi') ||
    title.includes('hieu chuan') ||
    title === 'equipment'
  ) {
    return 'equipment';
  }
  if (title === 'nhan su' || title.includes('nhan su') || title === 'personnel') {
    return 'personnel';
  }
  if (
    title === 'phan quyen' ||
    title.includes('phan quyen') ||
    title.includes('access')
  ) {
    return 'accessPolicies';
  }

  // Fallback: detect by header columns (works for custom tab names like "Sheet1" / "Trang tính1")
  const joined = headers.map(normKey).join(' | ');
  if (!joined) return null;

  if (joined.includes('ma capa') || (joined.includes('nguyen nhan goc') && joined.includes('hanh dong khac phuc'))) {
    return 'capas';
  }
  if (joined.includes('ma ban ghi') || (joined.includes('gia tri do') && joined.includes('nguong'))) {
    return 'logs';
  }
  if (joined.includes('ma thiet bi') || joined.includes('han hieu chuan') || joined.includes('so gcn hieu chuan')) {
    return 'equipment';
  }
  if (joined.includes('email') && joined.includes('vai tro') && joined.includes('labo')) {
    return 'accessPolicies';
  }
  if (joined.includes('ma nhan su') || (joined.includes('ho va ten') && joined.includes('vai tro'))) {
    return 'personnel';
  }
  if (joined.includes('ma khu vuc') || (joined.includes('ten khu vuc') && joined.includes('hang muc'))) {
    return 'areas';
  }

  return null;
}

function parseAreasTab(
  grid: NormalizedSheetGrid,
  existingAreas: LabAreaConfig[]
): { items: LabAreaConfig[]; skipped: number } {
  const codeIdx = findColumnIndex(grid.headers, ['Mã khu vực', 'Ma khu vuc', 'code']);
  const nameIdx = findColumnIndex(grid.headers, ['Tên khu vực / Thiết bị', 'Tên khu vực', 'Ten khu vuc', 'name']);
  const laboIdx = findColumnIndex(grid.headers, ['Labo', 'Mã Labo', 'laboCode']);
  const labTypeIdx = findColumnIndex(grid.headers, ['Lĩnh vực', 'Linh vuc', 'labType']);
  const catIdx = findColumnIndex(grid.headers, ['Hạng mục kiểm soát', 'Hạng mục', 'categories']);

  const existingByCode = new Map(existingAreas.map((a) => [normKey(a.code), a]));
  const existingByName = new Map(existingAreas.map((a) => [normKey(a.name), a]));

  const items: LabAreaConfig[] = [];
  let skipped = 0;

  grid.rows.forEach((row, idx) => {
    const code = sanitizeString(getCell(row, codeIdx), 40);
    const name = sanitizeString(getCell(row, nameIdx), 120);
    if (!code && !name) {
      skipped++;
      return;
    }

    const existing =
      (code ? existingByCode.get(normKey(code)) : undefined) ||
      (name ? existingByName.get(normKey(name)) : undefined);

    const rawLabType = getCell(row, labTypeIdx);
    const rawLabo = getCell(row, laboIdx);
    const provisionalLabType = parseLabType(rawLabType, existing?.laboCode);
    const laboCode = rawLabo
      ? parseLaboCode(rawLabo, provisionalLabType)
      : existing?.laboCode || parseLaboCode('', provisionalLabType);
    const labType = rawLabType ? parseLabType(rawLabType, laboCode) : parseLabType('', laboCode);

    const rawCats = getCell(row, catIdx);
    const categories = rawCats
      ? parseCategoriesList(rawCats, labType)
      : existing?.categories || ['temp_rh'];

    const finalCode = code || existing?.code || `KV-${idx + 1}`;
    const finalName = name || existing?.name || finalCode;
    const id = existing?.id || slugifyAreaCodeToAsciiId(finalCode);

    const lowerName = normKey(finalName);
    const area: LabAreaConfig = {
      id,
      code: finalCode,
      name: finalName,
      labType,
      laboCode,
      categories,
    };

    if (categories.includes('temp_rh')) {
      if (rawCats) {
        const normCats = normKey(rawCats);
        const hasTemp =
          normCats.includes('nhiet') || normCats.includes('temp');
        const hasRh =
          normCats.includes('do am') || normCats.includes('humidity') || normCats.includes('rh');
        if (hasTemp && !hasRh) {
          area.monitorTemperature = true;
          area.monitorHumidity = false;
        } else if (!hasTemp && hasRh) {
          area.monitorTemperature = false;
          area.monitorHumidity = true;
        } else {
          area.monitorTemperature = true;
          area.monitorHumidity = true;
        }
      } else {
        if (existing?.monitorTemperature !== undefined) {
          area.monitorTemperature = existing.monitorTemperature;
        }
        if (existing?.monitorHumidity !== undefined) {
          area.monitorHumidity = existing.monitorHumidity;
        }
      }
      area.tempRhZone =
        existing?.tempRhZone ||
        (labType === 'chem'
          ? lowerName.includes('kho')
            ? 'chem_storage'
            : lowerName.includes('can') || lowerName.includes('hplc')
              ? 'chem_balance_instrument'
              : 'chem_testing'
          : lowerName.includes('kho')
            ? 'storage_media_chem'
            : 'micro_testing');
      if (existing?.customTempRh) {
        area.customTempRh = existing.customTempRh;
      }
    }
    if (categories.includes('surface_micro')) {
      area.surfaceZone =
        existing?.surfaceZone ||
        (lowerName.includes('bsc') || lowerName.includes('an toan sinh hoc')
          ? 'bsc'
          : lowerName.includes('phu tro') || lowerName.includes('rua')
            ? 'other'
            : 'processing');
      if (existing?.customSurface) {
        area.customSurface = existing.customSurface;
      }
    }
    if (existing?.assignments) {
      area.assignments = existing.assignments;
    }
    if (categories.includes('air_micro')) {
      area.airZone =
        existing?.airZone ||
        (lowerName.includes('bsc') || lowerName.includes('an toan sinh hoc')
          ? 'bsc'
          : lowerName.includes('phu tro') || lowerName.includes('rua')
            ? 'other'
            : 'processing');
      if (existing?.customAir) {
        area.customAir = existing.customAir;
      }
    }
    if (categories.includes('uv_efficacy')) {
      if (existing?.uvZone) area.uvZone = existing.uvZone;
      if (existing?.customUv) area.customUv = existing.customUv;
    }
    if (existing?.monitorMass) {
      area.monitorMass = existing.monitorMass;
      if (existing.massZone) area.massZone = existing.massZone;
      if (existing.customMass) area.customMass = existing.customMass;
    }
    if (existing?.monitorOvenTemp) {
      area.monitorOvenTemp = existing.monitorOvenTemp;
      if (existing.ovenTempZone) area.ovenTempZone = existing.ovenTempZone;
      if (existing.customOvenTemp) area.customOvenTemp = existing.customOvenTemp;
    }
    if (categories.includes('chem_comfort')) {
      area.chemPressureZone =
        existing?.chemPressureZone ||
        (lowerName.includes('can') || lowerName.includes('hplc')
          ? 'positive_balance_room'
          : 'negative_chem_lab');
    }

    items.push(area);
  });

  return { items, skipped };
}

function parseEquipmentTab(
  grid: NormalizedSheetGrid,
  existingEquipment: LabEquipmentItem[],
  resolvedAreas: LabAreaConfig[]
): { items: LabEquipmentItem[]; skipped: number } {
  const codeIdx = findColumnIndex(grid.headers, ['Mã thiết bị', 'Ma thiet bi', 'code']);
  const nameIdx = findColumnIndex(grid.headers, ['Tên thiết bị', 'Ten thiet bi', 'name']);
  const kindIdx = findColumnIndex(grid.headers, ['Phân loại', 'Loai thiet bi', 'equipmentKind']);
  const labTypeIdx = findColumnIndex(grid.headers, ['Lĩnh vực', 'Linh vuc', 'labType']);
  const areaIdx = findColumnIndex(grid.headers, ['Khu vực lắp đặt', 'Khu vực', 'areaName']);
  const certIdx = findColumnIndex(grid.headers, ['Số GCN hiệu chuẩn', 'GCN hiệu chuẩn', 'calibrationCert']);
  const dueIdx = findColumnIndex(grid.headers, ['Hạn hiệu chuẩn', 'calibrationDueDate']);
  const notesIdx = findColumnIndex(grid.headers, ['Ghi chú', 'notes']);

  const existingByCode = new Map(existingEquipment.map((e) => [normKey(e.code), e]));
  const areasByName = new Map(resolvedAreas.map((a) => [normKey(a.name), a]));
  const areasByCode = new Map(resolvedAreas.map((a) => [normKey(a.code), a]));

  const items: LabEquipmentItem[] = [];
  let skipped = 0;

  grid.rows.forEach((row, idx) => {
    const code = sanitizeString(getCell(row, codeIdx).toUpperCase(), 40);
    const name = sanitizeString(getCell(row, nameIdx), 120);
    if (!code && !name) {
      skipped++;
      return;
    }

    const existing = code ? existingByCode.get(normKey(code)) : undefined;
    const rawArea = sanitizeString(getCell(row, areaIdx), 120);
    const matchedArea =
      (rawArea ? areasByName.get(normKey(rawArea)) || areasByCode.get(normKey(rawArea)) : undefined) ||
      resolvedAreas.find((a) => a.id === existing?.areaId);

    const rawLab = getCell(row, labTypeIdx);
    const labType = rawLab
      ? parseLabType(rawLab)
      : matchedArea?.labType || existing?.labType || 'micro';

    const finalCode = code || existing?.code || `TB-${idx + 1}`;
    const finalName = name || existing?.name || finalCode;

    items.push({
      id: existing?.id || makeSafeId('eq', `eq-${finalCode.toLowerCase()}`, idx),
      code: finalCode,
      name: finalName,
      labType,
      equipmentKind: parseEquipmentKind(getCell(row, kindIdx), finalName),
      areaId: matchedArea?.id || existing?.areaId || resolvedAreas[0]?.id || 'vs-testing-1',
      areaName: matchedArea?.name || rawArea || existing?.areaName || '',
      calibrationCert: sanitizeString(getCell(row, certIdx) || existing?.calibrationCert || '', 120),
      calibrationDueDate: parseIsoDate(
        getCell(row, dueIdx),
        existing?.calibrationDueDate || new Date().toISOString().slice(0, 10)
      ),
      notes: sanitizeString(getCell(row, notesIdx) || '', 300),
    });
  });

  return { items, skipped };
}

function parsePersonnelTab(
  grid: NormalizedSheetGrid,
  existingPersonnel: LabPersonnelItem[]
): { items: LabPersonnelItem[]; skipped: number } {
  const codeIdx = findColumnIndex(grid.headers, ['Mã nhân sự', 'Ma nhan su', 'code']);
  const nameIdx = findColumnIndex(grid.headers, ['Họ và tên', 'Ho va ten', 'Họ tên', 'fullName']);
  const roleIdx = findColumnIndex(grid.headers, ['Vai trò', 'Vai tro', 'role']);
  const scopeIdx = findColumnIndex(grid.headers, ['Phạm vi', 'Phạm vi PTN', 'labScope']);
  const qualIdx = findColumnIndex(grid.headers, [
    'Trách nhiệm',
    'Trach nhiem',
    'Năng lực / Chứng chỉ',
    'Chứng chỉ',
    'qualification',
  ]);
  const statusIdx = findColumnIndex(grid.headers, ['Trạng thái', 'active']);

  const existingByCode = new Map(existingPersonnel.map((p) => [normKey(p.code), p]));
  const existingByName = new Map(existingPersonnel.map((p) => [normKey(p.fullName), p]));

  const items: LabPersonnelItem[] = [];
  let skipped = 0;

  grid.rows.forEach((row, idx) => {
    const code = sanitizeString(getCell(row, codeIdx).toUpperCase(), 32);
    const fullName = sanitizeString(getCell(row, nameIdx), 100);
    if (!code && !fullName) {
      skipped++;
      return;
    }

    const existing =
      (code ? existingByCode.get(normKey(code)) : undefined) ||
      (fullName ? existingByName.get(normKey(fullName)) : undefined);

    const rawScope = normKey(getCell(row, scopeIdx));
    let labScope: LabPersonnelItem['labScope'] = existing?.labScope || 'VSCĐ';
    let labScopes: LaboCode[] | undefined = existing?.labScopes;
    if (rawScope) {
      const matchedLabos: LaboCode[] = [];
      const compact = rawScope.replace(/\s+/g, '');
      if (compact.includes('vscd')) matchedLabos.push('VSCĐ');
      if (compact.includes('shpt')) matchedLabos.push('SHPT');
      if (compact.includes('hccd')) matchedLabos.push('HCCĐ');
      if (compact.includes('pttp')) matchedLabos.push('PTTP');

      if (matchedLabos.length > 0) {
        labScopes = matchedLabos;
        if (matchedLabos.length === 1) {
          labScope = matchedLabos[0];
        } else if (matchedLabos.length === 4) {
          labScope = 'all';
        } else if (matchedLabos.every((c) => c === 'VSCĐ' || c === 'SHPT')) {
          labScope = 'micro';
        } else if (matchedLabos.every((c) => c === 'HCCĐ' || c === 'PTTP')) {
          labScope = 'chem';
        } else {
          labScope = 'all';
        }
      } else if (rawScope.includes('ca hai') || rawScope.includes('tat ca') || rawScope.includes('all') || (rawScope.includes('sinh') && rawScope.includes('hoa'))) {
        labScope = 'all';
        labScopes = ['VSCĐ', 'SHPT', 'HCCĐ', 'PTTP'];
      } else if (rawScope.includes('hoa') || rawScope.includes('chem')) {
        labScope = 'chem';
        labScopes = ['HCCĐ', 'PTTP'];
      } else if (rawScope.includes('sinh') || rawScope.includes('micro')) {
        labScope = 'micro';
        labScopes = ['VSCĐ', 'SHPT'];
      }
    }

    const finalCode = code || existing?.code || `NV-${idx + 1}`;
    const finalName = fullName || existing?.fullName || finalCode;

    items.push({
      id: existing?.id || makeSafeId('per', `per-${finalCode.toLowerCase()}`, idx),
      code: finalCode,
      fullName: finalName,
      role: getCell(row, roleIdx) ? parsePersonnelRole(getCell(row, roleIdx)) : existing?.role || 'staff',
      labScope,
      ...(labScopes && labScopes.length > 0 ? { labScopes } : {}),
      qualification: sanitizeString(getCell(row, qualIdx) || existing?.qualification || '', 200),
      active: parseActiveFlag(getCell(row, statusIdx)),
    });
  });

  return { items, skipped };
}

function parseLogsTab(
  grid: NormalizedSheetGrid,
  existingLogs: MonitoringLog[],
  resolvedAreas: LabAreaConfig[],
  ownerId: string
): { items: MonitoringLog[]; skipped: number } {
  const idIdx = findColumnIndex(grid.headers, ['Mã bản ghi', 'Ma ban ghi', 'id']);
  const timeIdx = findColumnIndex(grid.headers, ['Thời gian đo', 'Thoi gian', 'recordedAt']);
  const labIdx = findColumnIndex(grid.headers, ['Lĩnh vực', 'Linh vuc', 'labType']);
  const catIdx = findColumnIndex(grid.headers, ['Hạng mục', 'Hang muc', 'category']);
  const formIdx = findColumnIndex(grid.headers, ['Biểu mẫu', 'Bieu mau', 'formCode']);
  const areaIdx = findColumnIndex(grid.headers, ['Khu vực / Phòng TN', 'Khu vực', 'areaName']);
  const byIdx = findColumnIndex(grid.headers, ['Người thực hiện', 'Nguoi thuc hien', 'recordedBy']);
  const statusIdx = findColumnIndex(grid.headers, ['Kết quả', 'Ket qua', 'status']);
  const summaryIdx = findColumnIndex(grid.headers, ['Giá trị đo', 'Gia tri do', 'summaryText']);
  const thresholdIdx = findColumnIndex(grid.headers, ['Ngưỡng ISO 17025/GLP', 'Ngưỡng', 'thresholdText']);
  const violIdx = findColumnIndex(grid.headers, ['Chi tiết vượt ngưỡng', 'violationDetails']);
  const capaIdx = findColumnIndex(grid.headers, ['Mã CAPA', 'capaId']);
  const notesIdx = findColumnIndex(grid.headers, ['Ghi chú', 'notes']);

  const existingById = new Map(existingLogs.map((l) => [l.id, l]));
  const areasByName = new Map(resolvedAreas.map((a) => [normKey(a.name), a]));
  const areasByCode = new Map(resolvedAreas.map((a) => [normKey(a.code), a]));

  const items: MonitoringLog[] = [];
  let skipped = 0;

  grid.rows.forEach((row, idx) => {
    const rawId = getCell(row, idIdx);
    const rawArea = sanitizeString(getCell(row, areaIdx), 120);
    const rawSummary = sanitizeString(getCell(row, summaryIdx), 300);
    if (!rawId && !rawArea && !rawSummary) {
      skipped++;
      return;
    }

    const id = rawId ? makeSafeId('LOG-GS', rawId, idx) : makeSafeId('LOG-GS', `LOG-GS-${idx + 1}`, idx);
    const existing = existingById.get(id);
    const matchedArea =
      (rawArea ? areasByName.get(normKey(rawArea)) || areasByCode.get(normKey(rawArea)) : undefined) ||
      resolvedAreas.find((a) => a.id === existing?.areaId);

    const formCode = sanitizeString(getCell(row, formIdx) || existing?.formCode || 'BM-VS-001/0', 40);
    const labType = getCell(row, labIdx)
      ? parseLabType(getCell(row, labIdx))
      : matchedArea?.labType || existing?.labType || (normKey(formCode).includes('hh') ? 'chem' : 'micro');
    const category = parseCategory(getCell(row, catIdx), formCode, labType);

    const statusNorm = normKey(getCell(row, statusIdx));
    const status =
      statusNorm.includes('khong dat') || statusNorm === 'fail' || statusNorm.includes('vuot')
        ? 'fail'
        : 'pass';

    items.push({
      id,
      ownerId: existing?.ownerId || ownerId,
      labType,
      category,
      formCode,
      areaId: matchedArea?.id || existing?.areaId || resolvedAreas[0]?.id || 'vs-testing-1',
      areaName: rawArea || matchedArea?.name || existing?.areaName || 'Khu vực PTN',
      recordedAt: sanitizeString(
        getCell(row, timeIdx) || existing?.recordedAt || new Date().toISOString().slice(0, 16).replace('T', ' '),
        40
      ),
      recordedBy: sanitizeString(getCell(row, byIdx) || existing?.recordedBy || 'Cán bộ PTN', 100),
      status,
      summaryText: rawSummary || existing?.summaryText || 'Đã đồng bộ từ Google Sheets',
      thresholdText: sanitizeString(
        getCell(row, thresholdIdx) || existing?.thresholdText || 'Theo ISO/IEC 17025:2017',
        200
      ),
      violationDetails: sanitizeString(getCell(row, violIdx) || '', 500),
      notes: sanitizeString(getCell(row, notesIdx) || '', 500),
      metrics: existing?.metrics || { source: 'google_sheets' },
      capaId: sanitizeString(getCell(row, capaIdx) || '', 128),
    });
  });

  return { items, skipped };
}

function parseCapasTab(
  grid: NormalizedSheetGrid,
  existingCapas: CapaTicket[],
  resolvedLogs: MonitoringLog[],
  ownerId: string
): { items: CapaTicket[]; skipped: number } {
  const idIdx = findColumnIndex(grid.headers, ['Mã CAPA', 'Ma CAPA', 'id']);
  const logIdx = findColumnIndex(grid.headers, ['Mã quan trắc', 'Ma quan trac', 'logId']);
  const areaIdx = findColumnIndex(grid.headers, ['Khu vực', 'areaName']);
  const formIdx = findColumnIndex(grid.headers, ['Biểu mẫu', 'formCode']);
  const sevIdx = findColumnIndex(grid.headers, ['Mức độ', 'severity']);
  const statusIdx = findColumnIndex(grid.headers, ['Trạng thái', 'status']);
  const devIdx = findColumnIndex(grid.headers, ['Mô tả vượt ngưỡng', 'deviationSummary']);
  const rootIdx = findColumnIndex(grid.headers, ['Nguyên nhân gốc', 'rootCause']);
  const actIdx = findColumnIndex(grid.headers, ['Hành động khắc phục', 'selectedAction', 'recommendedAction']);
  const retestIdx = findColumnIndex(grid.headers, ['Kết quả tái kiểm', 'retestResult']);
  const assignIdx = findColumnIndex(grid.headers, ['Người phụ trách', 'assignee']);
  const verifyIdx = findColumnIndex(grid.headers, ['Người phê duyệt', 'verifiedBy']);
  const dueIdx = findColumnIndex(grid.headers, ['Hạn xử lý', 'dueDate']);
  const closedIdx = findColumnIndex(grid.headers, ['Ngày đóng', 'closedAt']);

  const existingById = new Map(existingCapas.map((c) => [c.id, c]));
  const logsById = new Map(resolvedLogs.map((l) => [l.id, l]));

  const items: CapaTicket[] = [];
  let skipped = 0;

  grid.rows.forEach((row, idx) => {
    const rawId = getCell(row, idIdx);
    const rawDev = sanitizeString(getCell(row, devIdx), 400);
    const rawArea = sanitizeString(getCell(row, areaIdx), 120);
    if (!rawId && !rawDev && !rawArea) {
      skipped++;
      return;
    }

    const id = rawId ? makeSafeId('CAPA-GS', rawId, idx) : makeSafeId('CAPA-GS', `CAPA-GS-${idx + 1}`, idx);
    const existing = existingById.get(id);
    const logId = sanitizeString(getCell(row, logIdx) || existing?.logId || `LOG-REF-${idx + 1}`, 128);
    const linkedLog = logsById.get(logId);

    const formCode = sanitizeString(
      getCell(row, formIdx) || linkedLog?.formCode || existing?.formCode || 'BM-VS-001/0',
      40
    );
    const labType: LabType =
      linkedLog?.labType ||
      existing?.labType ||
      (normKey(formCode).includes('hh') ? 'chem' : 'micro');
    const category =
      linkedLog?.category || existing?.category || parseCategory('', formCode, labType);

    const sevNorm = normKey(getCell(row, sevIdx));
    const severity: CapaSeverity =
      sevNorm.includes('nghiem trong') || sevNorm === 'critical' ? 'critical' : 'high';
    const actionText = sanitizeString(getCell(row, actIdx), 500);

    items.push({
      id,
      ownerId: existing?.ownerId || ownerId,
      logId,
      labType,
      category,
      formCode,
      areaName: rawArea || linkedLog?.areaName || existing?.areaName || 'Khu vực PTN',
      severity,
      status: parseCapaStatus(getCell(row, statusIdx)),
      deviationSummary: rawDev || existing?.deviationSummary || 'Vượt ngưỡng theo Google Sheets',
      recommendedAction: existing?.recommendedAction || actionText || 'Kiểm tra và khắc phục theo SOP.',
      selectedAction: actionText || existing?.selectedAction || '',
      rootCause: sanitizeString(getCell(row, rootIdx) || '', 500),
      retestResult: sanitizeString(getCell(row, retestIdx) || '', 300),
      assignee: sanitizeString(getCell(row, assignIdx) || '', 100),
      verifiedBy: sanitizeString(getCell(row, verifyIdx) || '', 100),
      dueDate: parseIsoDate(getCell(row, dueIdx), existing?.dueDate || ''),
      closedAt: parseIsoDate(getCell(row, closedIdx), ''),
      createdAtIso: existing?.createdAtIso || new Date().toISOString(),
    });
  });

  return { items, skipped };
}

function parseAccessPoliciesTab(
  grid: NormalizedSheetGrid,
  existingPolicies: AccessPolicy[]
): { items: AccessPolicy[]; skipped: number } {
  const emailIdx = findColumnIndex(grid.headers, ['Email', 'Email đăng nhập', 'email']);
  const nameIdx = findColumnIndex(grid.headers, ['Họ và tên', 'Họ tên', 'displayName']);
  const codeIdx = findColumnIndex(grid.headers, ['Mã nhân sự', 'personnelCode']);
  const roleIdx = findColumnIndex(grid.headers, ['Vai trò', 'role']);
  const laboIdx = findColumnIndex(grid.headers, ['Phạm vi Labo', 'Labo', 'allowedLabos']);
  const statusIdx = findColumnIndex(grid.headers, ['Trạng thái', 'active']);
  const notesIdx = findColumnIndex(grid.headers, ['Ghi chú', 'notes']);

  const existingByEmail = new Map(existingPolicies.map((p) => [p.email.toLowerCase(), p]));
  const items: AccessPolicy[] = [];
  let skipped = 0;

  grid.rows.forEach((row, idx) => {
    const email = sanitizeString(getCell(row, emailIdx).toLowerCase(), 120);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      skipped++;
      return;
    }

    const existing = existingByEmail.get(email);
    const rawLabos = getCell(row, laboIdx);
    const parsedLabos = rawLabos
      ? Array.from(
          new Set(
            rawLabos
              .split(/[,|;]+/)
              .map((tok) => tok.trim())
              .filter(Boolean)
              .map((tok) => parseLaboCode(tok, 'micro'))
          )
        )
      : existing?.allowedLabos || [...ALL_LABO_CODES];

    items.push({
      id: existing?.id || makeSafeId('acc', `acc-${email}`, idx),
      email,
      displayName: sanitizeString(getCell(row, nameIdx) || existing?.displayName || email.split('@')[0], 120),
      personnelCode: sanitizeString(getCell(row, codeIdx).toUpperCase() || existing?.personnelCode || '', 32),
      role: getCell(row, roleIdx) ? parseAccessRole(getCell(row, roleIdx)) : existing?.role || 'analyst',
      allowedLabos: parsedLabos.length > 0 ? parsedLabos : [...ALL_LABO_CODES],
      active: parseActiveFlag(getCell(row, statusIdx)),
      notes: sanitizeString(getCell(row, notesIdx) || '', 300),
      updatedAtIso: new Date().toISOString(),
    });
  });

  return { items, skipped };
}

/**
 * Parses all sheets read from a linked Google Spreadsheet into strongly-typed FEC datasets.
 * Resolves Areas first so Equipment and Monitoring Logs link cleanly to updated areaIds.
 */
export function parseSpreadsheetToFecData(
  spreadsheetTitle: string,
  tabs: SheetTabGridInput[],
  existing: ExistingFecDataset
): SheetsImportParseResult {
  const ownerId = existing.ownerId || 'demo-local';
  const tabByModule = new Map<FecSheetModuleKey, SheetTabGridInput>();
  const unmatchedSheets: string[] = [];
  const warnings: string[] = [];

  for (const tab of tabs) {
    const matchedKey = matchSheetToFecModule(tab.sheetName, tab.grid.headers);
    if (!matchedKey) {
      unmatchedSheets.push(tab.sheetName);
      continue;
    }
    if (tabByModule.has(matchedKey)) {
      warnings.push(
        `Phát hiện nhiều trang tính khớp với "${MODULE_LABELS[matchedKey]}" — ưu tiên trang "${tabByModule.get(matchedKey)?.sheetName}".`
      );
      continue;
    }
    tabByModule.set(matchedKey, tab);
  }

  const matchedTabs: SheetModuleMatchSummary[] = [];
  const data: SheetsImportParseResult['data'] = {};

  // 1. Parse Areas first (foreign key target for Equipment & Monitoring Logs)
  let resolvedAreas = existing.areas;
  const areasTab = tabByModule.get('areas');
  if (areasTab) {
    const { items, skipped } = parseAreasTab(areasTab.grid, existing.areas);
    data.areas = items;
    if (items.length > 0) {
      resolvedAreas = mergeById(existing.areas, items);
    }
    matchedTabs.push({
      moduleKey: 'areas',
      moduleLabel: MODULE_LABELS.areas,
      sheetName: areasTab.sheetName,
      parsedCount: items.length,
      skippedRows: skipped,
    });
  }

  // 2. Parse Equipment
  const eqTab = tabByModule.get('equipment');
  if (eqTab) {
    const { items, skipped } = parseEquipmentTab(eqTab.grid, existing.equipment, resolvedAreas);
    data.equipment = items;
    matchedTabs.push({
      moduleKey: 'equipment',
      moduleLabel: MODULE_LABELS.equipment,
      sheetName: eqTab.sheetName,
      parsedCount: items.length,
      skippedRows: skipped,
    });
  }

  // 3. Parse Personnel
  const perTab = tabByModule.get('personnel');
  if (perTab) {
    const { items, skipped } = parsePersonnelTab(perTab.grid, existing.personnel);
    data.personnel = items;
    matchedTabs.push({
      moduleKey: 'personnel',
      moduleLabel: MODULE_LABELS.personnel,
      sheetName: perTab.sheetName,
      parsedCount: items.length,
      skippedRows: skipped,
    });
  }

  // 4. Parse Monitoring Logs
  let resolvedLogs = existing.logs;
  const logsTab = tabByModule.get('logs');
  if (logsTab) {
    const { items, skipped } = parseLogsTab(logsTab.grid, existing.logs, resolvedAreas, ownerId);
    data.logs = items;
    if (items.length > 0) {
      resolvedLogs = mergeById(existing.logs, items);
    }
    matchedTabs.push({
      moduleKey: 'logs',
      moduleLabel: MODULE_LABELS.logs,
      sheetName: logsTab.sheetName,
      parsedCount: items.length,
      skippedRows: skipped,
    });
  }

  // 5. Parse CAPA Tickets (links to resolvedLogs)
  const capaTab = tabByModule.get('capas');
  if (capaTab) {
    const { items, skipped } = parseCapasTab(capaTab.grid, existing.capas, resolvedLogs, ownerId);
    data.capas = items;
    matchedTabs.push({
      moduleKey: 'capas',
      moduleLabel: MODULE_LABELS.capas,
      sheetName: capaTab.sheetName,
      parsedCount: items.length,
      skippedRows: skipped,
    });
  }

  // 6. Optional Access Policies tab
  const accessTab = tabByModule.get('accessPolicies');
  if (accessTab) {
    const { items, skipped } = parseAccessPoliciesTab(accessTab.grid, existing.accessPolicies);
    data.accessPolicies = items;
    matchedTabs.push({
      moduleKey: 'accessPolicies',
      moduleLabel: MODULE_LABELS.accessPolicies,
      sheetName: accessTab.sheetName,
      parsedCount: items.length,
      skippedRows: skipped,
    });
  }

  if (matchedTabs.length === 0) {
    warnings.push(
      'Không tìm thấy trang tính nào khớp cấu trúc FEC (Quan trắc, CAPA, Khu vực, Thiết bị, Nhân sự hoặc tiêu đề cột tương ứng). Bạn có thể nhấn "Đồng bộ FEC lên Sheets" trước để tạo 5 trang tính mẫu.'
    );
  }

  return {
    spreadsheetTitle,
    matchedTabs,
    unmatchedSheets,
    warnings,
    data,
  };
}

export function mergeById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  existing.forEach((item) => map.set(item.id, item));
  incoming.forEach((item) => map.set(item.id, item));
  return Array.from(map.values());
}

export function applySheetsImportToDataset(
  existing: ExistingFecDataset,
  parsed: SheetsImportParseResult,
  mode: SheetsSyncMergeMode
): ExistingFecDataset {
  const applyField = <T extends { id: string }>(
    current: T[],
    incoming: T[] | undefined,
    allowEmptyReplace: boolean
  ): T[] => {
    if (incoming === undefined) return current;
    if (mode === 'replace') {
      if (incoming.length === 0 && !allowEmptyReplace) return current;
      return incoming;
    }
    return mergeById(current, incoming);
  };

  return {
    ownerId: existing.ownerId,
    areas: applyField(existing.areas, parsed.data.areas, false),
    equipment: applyField(existing.equipment, parsed.data.equipment, false),
    personnel: applyField(existing.personnel, parsed.data.personnel, false),
    logs: applyField(existing.logs, parsed.data.logs, true),
    capas: applyField(existing.capas, parsed.data.capas, true),
    accessPolicies: applyField(existing.accessPolicies, parsed.data.accessPolicies, false),
  };
}
