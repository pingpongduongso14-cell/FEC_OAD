import { LabAreaConfig, MonitoringCategory } from './types';

export type MonitoringProtocolTab = 'temp_rh' | 'surface_micro' | 'air_micro' | 'uv_efficacy';

export const MONITORING_PREFS_STORAGE_KEY = 'fec_monitoring_prefs_v1';

const VALID_PROTOCOL_TABS = new Set<MonitoringProtocolTab>([
  'temp_rh',
  'surface_micro',
  'air_micro',
  'uv_efficacy',
]);

export interface MonitoringPreferences {
  lastCategory?: MonitoringProtocolTab;
  lastAreaByCategory: Partial<Record<MonitoringProtocolTab, string>>;
  savedAtIso?: string;
}

export function createEmptyMonitoringPreferences(): MonitoringPreferences {
  return { lastAreaByCategory: {} };
}

export function normalizeMonitoringCategory(
  raw: MonitoringCategory | string | undefined
): MonitoringProtocolTab | undefined {
  if (!raw) return undefined;
  const candidate = raw === 'chem_comfort' ? 'temp_rh' : raw;
  return VALID_PROTOCOL_TABS.has(candidate as MonitoringProtocolTab)
    ? (candidate as MonitoringProtocolTab)
    : undefined;
}

export function parseMonitoringPreferences(raw: string | null | undefined): MonitoringPreferences {
  if (!raw || typeof raw !== 'string') {
    return createEmptyMonitoringPreferences();
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createEmptyMonitoringPreferences();
    }
    const lastCategory = normalizeMonitoringCategory(
      typeof parsed.lastCategory === 'string' ? parsed.lastCategory : undefined
    );
    const lastAreaByCategory: Partial<Record<MonitoringProtocolTab, string>> = {};
    if (
      parsed.lastAreaByCategory &&
      typeof parsed.lastAreaByCategory === 'object' &&
      !Array.isArray(parsed.lastAreaByCategory)
    ) {
      for (const [key, val] of Object.entries(parsed.lastAreaByCategory)) {
        const normalizedTab = normalizeMonitoringCategory(key);
        if (!normalizedTab) continue;
        if (typeof val === 'string') {
          const cleanId = val.trim();
          if (cleanId && !cleanId.startsWith('eq::') && cleanId.length <= 128) {
            lastAreaByCategory[normalizedTab] = cleanId;
          }
        }
      }
    }
    const savedAtIso =
      typeof parsed.savedAtIso === 'string' && parsed.savedAtIso.trim()
        ? parsed.savedAtIso.trim().slice(0, 40)
        : undefined;
    return {
      ...(lastCategory ? { lastCategory } : {}),
      lastAreaByCategory,
      ...(savedAtIso ? { savedAtIso } : {}),
    };
  } catch {
    return createEmptyMonitoringPreferences();
  }
}

export function loadMonitoringPreferences(): MonitoringPreferences {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createEmptyMonitoringPreferences();
  }
  try {
    return parseMonitoringPreferences(window.localStorage.getItem(MONITORING_PREFS_STORAGE_KEY));
  } catch {
    return createEmptyMonitoringPreferences();
  }
}

export function saveMonitoringPreferences(prefs: MonitoringPreferences): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(MONITORING_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

export function updateMonitoringPreferences(
  current: MonitoringPreferences,
  category: MonitoringProtocolTab,
  areaId?: string,
  nowIso: string = new Date().toISOString()
): MonitoringPreferences {
  const cleanAreaId = typeof areaId === 'string' ? areaId.trim() : '';
  const shouldStoreArea =
    Boolean(cleanAreaId) && !cleanAreaId.startsWith('eq::') && cleanAreaId.length <= 128;
  return {
    lastCategory: category,
    lastAreaByCategory: {
      ...current.lastAreaByCategory,
      ...(shouldStoreArea ? { [category]: cleanAreaId } : {}),
    },
    savedAtIso: nowIso,
  };
}

export function rememberMonitoringSelection(
  category: MonitoringProtocolTab,
  areaId?: string
): MonitoringPreferences {
  const next = updateMonitoringPreferences(loadMonitoringPreferences(), category, areaId);
  saveMonitoringPreferences(next);
  return next;
}

export function clearMonitoringPreferences(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(MONITORING_PREFS_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function resolveRememberedAreaId(
  prefs: MonitoringPreferences,
  category: MonitoringProtocolTab,
  areas: readonly Pick<LabAreaConfig, 'id'>[],
  explicitAreaId?: string
): string | undefined {
  if (explicitAreaId && areas.some((a) => a.id === explicitAreaId)) {
    return explicitAreaId;
  }
  const remembered = prefs.lastAreaByCategory[category];
  if (remembered && areas.some((a) => a.id === remembered)) {
    return remembered;
  }
  return undefined;
}
