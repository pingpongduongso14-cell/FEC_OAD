import {
  MICRO_CULTURE_MEDIA_PRESETS,
  PRESET_MICRO_PARAMETERS,
} from './catalogData';
import { sanitizeOptionList } from './managedFieldOptions';

export type ManagedCultureMediaCatalog = Record<string, string[]>;

export const MANAGED_CULTURE_MEDIA_STORAGE_KEY = 'fec_managed_culture_media_v1';

export interface CultureMediaMutationResult {
  ok: boolean;
  catalog: ManagedCultureMediaCatalog;
  item?: string;
  error?: string;
}

export function getDefaultCultureMediaOptionsForParam(param: string): string[] {
  const preset = MICRO_CULTURE_MEDIA_PRESETS[param];
  if (!preset) return [];
  return sanitizeOptionList([preset.defaultMedium, ...preset.options]);
}

export function getDefaultCultureMediaCatalog(): ManagedCultureMediaCatalog {
  const catalog: ManagedCultureMediaCatalog = {};
  for (const param of PRESET_MICRO_PARAMETERS) {
    if (MICRO_CULTURE_MEDIA_PRESETS[param]) {
      catalog[param] = getDefaultCultureMediaOptionsForParam(param);
    }
  }
  for (const param of Object.keys(MICRO_CULTURE_MEDIA_PRESETS)) {
    if (!catalog[param]) {
      catalog[param] = getDefaultCultureMediaOptionsForParam(param);
    }
  }
  return catalog;
}

export function sanitizeCultureMediaCatalog(raw: unknown): ManagedCultureMediaCatalog {
  const defaults = getDefaultCultureMediaCatalog();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaults;
  }
  const source = raw as Record<string, unknown>;
  const result: ManagedCultureMediaCatalog = {};

  for (const param of Object.keys(defaults)) {
    if (Object.prototype.hasOwnProperty.call(source, param) && Array.isArray(source[param])) {
      result[param] = sanitizeOptionList(source[param]);
    } else {
      result[param] = [...defaults[param]];
    }
  }

  for (const [param, value] of Object.entries(source)) {
    if (!Object.prototype.hasOwnProperty.call(result, param) && Array.isArray(value)) {
      const cleanParam = param.trim();
      if (cleanParam) {
        result[cleanParam] = sanitizeOptionList(value);
      }
    }
  }

  return result;
}

export function getManagedCultureMediaOptions(
  catalog: ManagedCultureMediaCatalog,
  param: string
): string[] {
  if (Object.prototype.hasOwnProperty.call(catalog, param)) {
    return catalog[param];
  }
  return getDefaultCultureMediaOptionsForParam(param);
}

export function getManagedDefaultCultureMedium(
  catalog: ManagedCultureMediaCatalog,
  param: string
): string {
  const options = getManagedCultureMediaOptions(catalog, param);
  if (options.length > 0) return options[0];
  return MICRO_CULTURE_MEDIA_PRESETS[param]?.defaultMedium || '';
}

export function addCultureMediumOption(
  catalog: ManagedCultureMediaCatalog,
  param: string,
  rawMedium: string
): CultureMediaMutationResult {
  const trimmed = rawMedium.trim();
  if (!trimmed) {
    return {
      ok: false,
      catalog,
      error: 'Vui lòng nhập tên môi trường nuôi cấy.',
    };
  }
  const currentList = getManagedCultureMediaOptions(catalog, param);
  const key = trimmed.toLowerCase();
  if (currentList.some((item) => item.trim().toLowerCase() === key)) {
    return {
      ok: false,
      catalog,
      error: `"${trimmed}" đã tồn tại trong danh sách môi trường cho ${param}.`,
    };
  }
  return {
    ok: true,
    item: trimmed,
    catalog: {
      ...catalog,
      [param]: [...currentList, trimmed],
    },
  };
}

export function updateCultureMediumOption(
  catalog: ManagedCultureMediaCatalog,
  param: string,
  oldMedium: string,
  rawNewMedium: string
): CultureMediaMutationResult {
  const trimmed = rawNewMedium.trim();
  if (!trimmed) {
    return {
      ok: false,
      catalog,
      error: 'Tên môi trường nuôi cấy không được để trống.',
    };
  }
  const currentList = getManagedCultureMediaOptions(catalog, param);
  const idx = currentList.findIndex((item) => item === oldMedium);
  if (idx === -1) {
    return {
      ok: false,
      catalog,
      error: 'Không tìm thấy loại môi trường cần cập nhật.',
    };
  }
  const newKey = trimmed.toLowerCase();
  const duplicateIdx = currentList.findIndex(
    (item, i) => i !== idx && item.trim().toLowerCase() === newKey
  );
  if (duplicateIdx !== -1) {
    return {
      ok: false,
      catalog,
      error: `"${trimmed}" đã tồn tại trong danh sách môi trường cho ${param}.`,
    };
  }
  const nextList = [...currentList];
  nextList[idx] = trimmed;
  return {
    ok: true,
    item: trimmed,
    catalog: {
      ...catalog,
      [param]: nextList,
    },
  };
}

export function deleteCultureMediumOption(
  catalog: ManagedCultureMediaCatalog,
  param: string,
  targetMedium: string
): CultureMediaMutationResult {
  const currentList = getManagedCultureMediaOptions(catalog, param);
  const nextList = currentList.filter((item) => item !== targetMedium);
  return {
    ok: true,
    catalog: {
      ...catalog,
      [param]: nextList,
    },
  };
}

export function setDefaultCultureMediumOption(
  catalog: ManagedCultureMediaCatalog,
  param: string,
  targetMedium: string
): CultureMediaMutationResult {
  const currentList = getManagedCultureMediaOptions(catalog, param);
  const idx = currentList.findIndex((item) => item === targetMedium);
  if (idx === -1) {
    return {
      ok: false,
      catalog,
      error: 'Không tìm thấy loại môi trường để đặt mặc định.',
    };
  }
  if (idx === 0) {
    return {
      ok: true,
      item: targetMedium,
      catalog,
    };
  }
  const nextList = [targetMedium, ...currentList.filter((_, i) => i !== idx)];
  return {
    ok: true,
    item: targetMedium,
    catalog: {
      ...catalog,
      [param]: nextList,
    },
  };
}

export function restoreCultureMediaForParam(
  catalog: ManagedCultureMediaCatalog,
  param: string
): ManagedCultureMediaCatalog {
  return {
    ...catalog,
    [param]: getDefaultCultureMediaOptionsForParam(param),
  };
}

export function loadManagedCultureMediaCatalog(): ManagedCultureMediaCatalog {
  const defaults = getDefaultCultureMediaCatalog();
  if (typeof window === 'undefined' || !window.localStorage) {
    return defaults;
  }
  try {
    const raw = window.localStorage.getItem(MANAGED_CULTURE_MEDIA_STORAGE_KEY);
    if (raw === null) {
      return defaults;
    }
    const parsed: unknown = JSON.parse(raw);
    return sanitizeCultureMediaCatalog(parsed);
  } catch {
    return defaults;
  }
}

export function saveManagedCultureMediaCatalog(catalog: ManagedCultureMediaCatalog): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      MANAGED_CULTURE_MEDIA_STORAGE_KEY,
      JSON.stringify(sanitizeCultureMediaCatalog(catalog))
    );
  } catch {
    // Ignore storage quota errors
  }
}
