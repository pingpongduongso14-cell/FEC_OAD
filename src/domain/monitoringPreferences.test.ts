import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyMonitoringPreferences,
  parseMonitoringPreferences,
  resolveRememberedAreaId,
  updateMonitoringPreferences,
} from './monitoringPreferences';

test('parseMonitoringPreferences handles empty, malformed, and valid JSON cleanly', () => {
  assert.deepEqual(parseMonitoringPreferences(null), createEmptyMonitoringPreferences());
  assert.deepEqual(parseMonitoringPreferences('{invalid json'), createEmptyMonitoringPreferences());
  assert.deepEqual(parseMonitoringPreferences('[]'), createEmptyMonitoringPreferences());

  const parsed = parseMonitoringPreferences(
    JSON.stringify({
      lastCategory: 'surface_micro',
      lastAreaByCategory: {
        surface_micro: 'bsc-ii-01',
        chem_comfort: 'kho-hh-crm',
        air_micro: 'eq::ignored-device',
        invalid_cat: 'abc',
      },
      savedAtIso: '2026-12-23T08:00:00.000Z',
    })
  );
  assert.equal(parsed.lastCategory, 'surface_micro');
  assert.deepEqual(parsed.lastAreaByCategory, {
    surface_micro: 'bsc-ii-01',
    temp_rh: 'kho-hh-crm',
  });
  assert.equal(parsed.savedAtIso, '2026-12-23T08:00:00.000Z');
});

test('updateMonitoringPreferences retains remembered areas across categories and skips eq:: IDs', () => {
  const initial = createEmptyMonitoringPreferences();
  const s1 = updateMonitoringPreferences(
    initial,
    'surface_micro',
    'area-surf-1',
    '2026-12-23T08:01:00.000Z'
  );
  assert.equal(s1.lastCategory, 'surface_micro');
  assert.deepEqual(s1.lastAreaByCategory, { surface_micro: 'area-surf-1' });

  const s2 = updateMonitoringPreferences(
    s1,
    'air_micro',
    'area-air-1',
    '2026-12-23T08:02:00.000Z'
  );
  assert.equal(s2.lastCategory, 'air_micro');
  assert.deepEqual(s2.lastAreaByCategory, {
    surface_micro: 'area-surf-1',
    air_micro: 'area-air-1',
  });

  const s3 = updateMonitoringPreferences(
    s2,
    'air_micro',
    'eq::device-123',
    '2026-12-23T08:03:00.000Z'
  );
  assert.equal(s3.lastAreaByCategory.air_micro, 'area-air-1');
});

test('resolveRememberedAreaId prefers explicit areaId, validates remembered ID against live areas', () => {
  const areas = [{ id: 'a1' }, { id: 'a2' }];
  const prefs = {
    lastCategory: 'surface_micro' as const,
    lastAreaByCategory: {
      surface_micro: 'a2',
      air_micro: 'deleted-area',
    },
  };
  assert.equal(resolveRememberedAreaId(prefs, 'surface_micro', areas, 'a1'), 'a1');
  assert.equal(resolveRememberedAreaId(prefs, 'surface_micro', areas, 'missing'), 'a2');
  assert.equal(resolveRememberedAreaId(prefs, 'surface_micro', areas), 'a2');
  assert.equal(resolveRememberedAreaId(prefs, 'air_micro', areas), undefined);
});
