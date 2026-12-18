import {
  AIR_SAMPLING_METHOD_OPTIONS,
  PRESET_CONTROL_ITEM_FREQUENCIES,
  SURFACE_SAMPLING_METHOD_OPTIONS,
} from './catalogData';

export type ManagedFieldKind =
  | 'frequency'
  | 'performer'
  | 'approver'
  | 'surface_sampling_method'
  | 'air_sampling_method';

export const MANAGED_FIELD_STORAGE_KEYS: Record<ManagedFieldKind, string> = {
  frequency: 'fec_managed_field_frequency_v1',
  performer: 'fec_managed_field_performer_v1',
  approver: 'fec_managed_field_approver_v1',
  surface_sampling_method: 'fec_managed_field_surface_sampling_method_v1',
  air_sampling_method: 'fec_managed_field_air_sampling_method_v1',
};

export interface ManagedOptionMutationResult {
  ok: boolean;
  list: string[];
  item?: string;
  error?: string;
}

export function sanitizeOptionList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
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

/**
 * Unified default frequency list shared across all 4 control items
 * (Nhiệt độ & Độ ẩm, Vi sinh bề mặt, Vi sinh không khí, Hiệu năng đèn UV).
 */
export const DEFAULT_FREQUENCY_OPTIONS: readonly string[] = sanitizeOptionList([
  ...PRESET_CONTROL_ITEM_FREQUENCIES.temp_rh,
  ...PRESET_CONTROL_ITEM_FREQUENCIES.surface_micro,
  ...PRESET_CONTROL_ITEM_FREQUENCIES.air_micro,
  ...PRESET_CONTROL_ITEM_FREQUENCIES.uv_efficacy,
]);

export const DEFAULT_SURFACE_SAMPLING_METHOD_OPTIONS: readonly string[] = sanitizeOptionList(
  SURFACE_SAMPLING_METHOD_OPTIONS.map((o) => o.label)
);

export const DEFAULT_AIR_SAMPLING_METHOD_OPTIONS: readonly string[] = sanitizeOptionList(
  AIR_SAMPLING_METHOD_OPTIONS.map((o) => o.label)
);

export function addManagedOption(
  currentList: readonly string[],
  rawValue: string,
  fieldLabel: string
): ManagedOptionMutationResult {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return {
      ok: false,
      list: [...currentList],
      error: `Vui lòng nhập ${fieldLabel.toLowerCase()}.`,
    };
  }
  const key = trimmed.toLowerCase();
  if (currentList.some((item) => item.trim().toLowerCase() === key)) {
    return {
      ok: false,
      list: [...currentList],
      error: `"${trimmed}" đã tồn tại trong danh sách ${fieldLabel.toLowerCase()}.`,
    };
  }
  return {
    ok: true,
    list: [...currentList, trimmed],
    item: trimmed,
  };
}

export function updateManagedOption(
  currentList: readonly string[],
  oldValue: string,
  rawNewValue: string,
  fieldLabel: string
): ManagedOptionMutationResult {
  const trimmed = rawNewValue.trim();
  if (!trimmed) {
    return {
      ok: false,
      list: [...currentList],
      error: `${fieldLabel} không được để trống.`,
    };
  }
  const idx = currentList.findIndex((item) => item === oldValue);
  if (idx === -1) {
    return {
      ok: false,
      list: [...currentList],
      error: `Không tìm thấy mục cần chỉnh sửa.`,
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
      error: `"${trimmed}" đã tồn tại trong danh sách ${fieldLabel.toLowerCase()}.`,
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

export function deleteManagedOption(
  currentList: readonly string[],
  targetValue: string
): ManagedOptionMutationResult {
  return {
    ok: true,
    list: currentList.filter((item) => item !== targetValue),
  };
}

export function loadManagedFieldOptions(
  kind: ManagedFieldKind,
  fallbackDefaults: readonly string[]
): string[] {
  const cleanDefaults = sanitizeOptionList(fallbackDefaults);
  if (typeof window === 'undefined' || !window.localStorage) {
    return cleanDefaults;
  }
  try {
    const raw = window.localStorage.getItem(MANAGED_FIELD_STORAGE_KEYS[kind]);
    if (raw === null) {
      return cleanDefaults;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return cleanDefaults;
    }
    return sanitizeOptionList(parsed);
  } catch {
    return cleanDefaults;
  }
}

export function saveManagedFieldOptions(
  kind: ManagedFieldKind,
  list: readonly string[]
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      MANAGED_FIELD_STORAGE_KEYS[kind],
      JSON.stringify(sanitizeOptionList(list))
    );
  } catch {
    // Ignore storage quota errors
  }
}
