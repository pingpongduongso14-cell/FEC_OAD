/**
 * Managed droplist options for the Temp & RH measuring equipment field
 * (`#cat-temprh-equipment`) in the Master Data Area editor.
 */

export const TEMPRH_EQUIPMENT_STORAGE_KEY = 'fec_temprh_equipment_droplist_v1';

export const DEFAULT_TEMPRH_EQUIPMENT_LIST: readonly string[] = [
  'TH-VS-01/Extech',
  'TH-VS-02/Extech',
  'TH-VS-03/Extech',
  'TH-VS-04/Extech',
  'TH-VS-05/Extech',
  'TH-VS-06/Extech',
  'TH-VS-07/Extech',
  'TH-VS-08/Extech',
  'TH-VS-09/Extech',
  'TH-VS-10/Extech',
  'TH-VS-11/Extech',
  'TH-VS-12/Extech',
  'TH-VS-13/Extech',
  'TH-VS-14/Extech',
  'TH-VS-15/Extech',
  'TH-VS-16/Extech',
  'TH-VS-17/Extech',
  'NS-TH-01/Extech',
  'NS-TH-02/Extech',
  'NS-TH-04/Extech',
  'NS-TH-06/Extech',
  'NS-TH-07/Extech',
];

export interface EquipmentListMutationResult {
  ok: boolean;
  list: string[];
  item?: string;
  error?: string;
}

export function restoreDefaultTempRhEquipmentList(): string[] {
  return [...DEFAULT_TEMPRH_EQUIPMENT_LIST];
}

export function sanitizeTempRhEquipmentList(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return restoreDefaultTempRhEquipmentList();
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export function addTempRhEquipmentOption(
  currentList: readonly string[],
  rawValue: string
): EquipmentListMutationResult {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return {
      ok: false,
      list: [...currentList],
      error: 'Vui lòng nhập mã / tên thiết bị đo.',
    };
  }
  const key = trimmed.toLowerCase();
  if (currentList.some((item) => item.trim().toLowerCase() === key)) {
    return {
      ok: false,
      list: [...currentList],
      error: `Thiết bị "${trimmed}" đã tồn tại trong danh sách.`,
    };
  }
  return {
    ok: true,
    list: [...currentList, trimmed],
    item: trimmed,
  };
}

export function updateTempRhEquipmentOption(
  currentList: readonly string[],
  oldValue: string,
  rawNewValue: string
): EquipmentListMutationResult {
  const trimmed = rawNewValue.trim();
  if (!trimmed) {
    return {
      ok: false,
      list: [...currentList],
      error: 'Tên thiết bị đo không được để trống.',
    };
  }
  const idx = currentList.findIndex((item) => item === oldValue);
  if (idx === -1) {
    return {
      ok: false,
      list: [...currentList],
      error: 'Không tìm thấy thiết bị cần cập nhật.',
    };
  }
  const newKey = trimmed.toLowerCase();
  const duplicateIdx = currentList.findIndex(
    (item, i) => i !== idx && item.trim().toLowerCase() === newKey
  );
  if (duplicateIdx !== -1) {
    return {
      ok: false,
      list: [...currentList],
      error: `Thiết bị "${trimmed}" đã tồn tại trong danh sách.`,
    };
  }
  const next = [...currentList];
  next[idx] = trimmed;
  return {
    ok: true,
    list: next,
    item: trimmed,
  };
}

export function deleteTempRhEquipmentOption(
  currentList: readonly string[],
  targetValue: string
): EquipmentListMutationResult {
  return {
    ok: true,
    list: currentList.filter((item) => item !== targetValue),
  };
}

export function loadTempRhEquipmentList(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return restoreDefaultTempRhEquipmentList();
  }
  try {
    const raw = window.localStorage.getItem(TEMPRH_EQUIPMENT_STORAGE_KEY);
    if (raw === null) {
      return restoreDefaultTempRhEquipmentList();
    }
    const parsed: unknown = JSON.parse(raw);
    return sanitizeTempRhEquipmentList(parsed);
  } catch {
    return restoreDefaultTempRhEquipmentList();
  }
}

export function saveTempRhEquipmentList(list: readonly string[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      TEMPRH_EQUIPMENT_STORAGE_KEY,
      JSON.stringify(sanitizeTempRhEquipmentList(list))
    );
  } catch {
    // Ignore storage quota errors
  }
}
