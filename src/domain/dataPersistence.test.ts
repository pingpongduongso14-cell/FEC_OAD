import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  appendSaveCheckpoint,
  computeDatasetCounts,
  computeDatasetFingerprint,
  describeDatasetChange,
  formatSavedDateTimeVi,
  formatSavedTimeVi,
  parseCheckpointsJson,
  parsePersistedPayload,
  PersistedLabDataset,
  SaveCheckpoint,
  serializePersistedPayload,
} from './dataPersistence';
import { LAB_AREAS } from './isoRules';
import {
  DEFAULT_EQUIPMENT_CATALOG,
  DEFAULT_PERSONNEL_CATALOG,
  ISO_STANDARDS_CATALOG,
} from './catalogData';
import { DEFAULT_ACCESS_POLICIES, DEFAULT_PUBLISH_RECORDS } from './governanceData';
import { SEED_CAPA_TICKETS, SEED_MONITORING_LOGS, SEED_SAVED_REPORTS } from './seedData';

function makeBaseDataset(): PersistedLabDataset {
  return {
    logs: SEED_MONITORING_LOGS,
    capas: SEED_CAPA_TICKETS,
    reports: SEED_SAVED_REPORTS,
    areas: LAB_AREAS,
    equipment: DEFAULT_EQUIPMENT_CATALOG,
    personnel: DEFAULT_PERSONNEL_CATALOG,
    standards: ISO_STANDARDS_CATALOG,
    accessPolicies: DEFAULT_ACCESS_POLICIES,
    publishRecords: DEFAULT_PUBLISH_RECORDS,
    sheetsConfig: null,
  };
}

describe('dataPersistence', () => {
  it('computes identical fingerprints for equivalent datasets regardless of object key order', () => {
    const base = makeBaseDataset();
    const reorderedArea = {
      name: base.areas[0].name,
      id: base.areas[0].id,
      code: base.areas[0].code,
      labType: base.areas[0].labType,
      laboCode: base.areas[0].laboCode,
      categories: base.areas[0].categories,
      tempRhZone: base.areas[0].tempRhZone,
      surfaceZone: base.areas[0].surfaceZone,
      airZone: base.areas[0].airZone,
      monitorTemperature: base.areas[0].monitorTemperature,
      monitorHumidity: base.areas[0].monitorHumidity,
      chemPressureZone: base.areas[0].chemPressureZone,
      customTempRh: base.areas[0].customTempRh,
      customSurface: base.areas[0].customSurface,
      customAir: base.areas[0].customAir,
    };
    const copy: PersistedLabDataset = {
      ...base,
      areas: [reorderedArea, ...base.areas.slice(1)],
    };

    assert.equal(computeDatasetFingerprint(base), computeDatasetFingerprint(copy));
  });

  it('changes fingerprint when any nested field or standard is adjusted', () => {
    const base = makeBaseDataset();
    const edited: PersistedLabDataset = {
      ...base,
      standards: base.standards.map((s, idx) =>
        idx === 0 ? { ...s, acceptanceCriteria: '18 – 24 °C (đã điều chỉnh)' } : s
      ),
    };

    assert.notEqual(computeDatasetFingerprint(base), computeDatasetFingerprint(edited));
  });

  it('describes dataset diffs accurately in Vietnamese', () => {
    const baseCounts = computeDatasetCounts(makeBaseDataset());
    assert.equal(describeDatasetChange(null, baseCounts), 'Lưu dữ liệu ban đầu');
    assert.equal(
      describeDatasetChange(baseCounts, { ...baseCounts }),
      'Cập nhật điều chỉnh dữ liệu'
    );
    assert.equal(
      describeDatasetChange(baseCounts, {
        ...baseCounts,
        logs: baseCounts.logs + 2,
        areas: baseCounts.areas + 1,
      }),
      '+2 quan trắc, +1 khu vực'
    );
    assert.equal(
      describeDatasetChange(baseCounts, {
        ...baseCounts,
        standards: baseCounts.standards - 1,
      }),
      '-1 ngưỡng chuẩn'
    );
  });

  it('round-trips serialized envelope with metadata and supports legacy flat JSON', () => {
    const base = makeBaseDataset();
    const fp = computeDatasetFingerprint(base);
    const savedAtIso = '2026-12-12T10:30:45.000Z';
    const raw = serializePersistedPayload(base, {
      savedAtIso,
      fingerprint: fp,
      target: 'local',
      label: 'Tự động lưu',
    });

    const parsed = parsePersistedPayload(raw);
    assert.ok(parsed);
    assert.equal(parsed.meta?.fingerprint, fp);
    assert.equal(parsed.meta?.savedAtIso, savedAtIso);
    assert.equal(parsed.meta?.target, 'local');
    assert.equal(parsed.data.areas?.length, base.areas.length);

    // Legacy flat JSON without _meta
    const legacy = parsePersistedPayload(JSON.stringify(base));
    assert.ok(legacy);
    assert.equal(legacy.meta, null);
    assert.equal(legacy.data.logs?.length, base.logs.length);
  });

  it('deduplicates checkpoints by fingerprint and caps count & serialized byte size', () => {
    const base = makeBaseDataset();
    const counts = computeDatasetCounts(base);
    const makeCp = (id: string, fp: string, iso: string): SaveCheckpoint => ({
      id,
      savedAtIso: iso,
      label: `Mốc ${id}`,
      target: 'local',
      fingerprint: fp,
      counts,
      data: base,
    });

    let list: SaveCheckpoint[] = [];
    list = appendSaveCheckpoint(list, makeCp('cp-1', 'fp-1', '2026-12-12T08:00:00.000Z'), {
      maxCount: 3,
    });
    list = appendSaveCheckpoint(list, makeCp('cp-2', 'fp-2', '2026-12-12T08:05:00.000Z'), {
      maxCount: 3,
    });
    // Same fingerprint replaces previous entry at top without creating duplicate
    list = appendSaveCheckpoint(list, makeCp('cp-2b', 'fp-2', '2026-12-12T08:06:00.000Z'), {
      maxCount: 3,
    });
    assert.equal(list.length, 2);
    assert.equal(list[0].id, 'cp-2b');

    list = appendSaveCheckpoint(list, makeCp('cp-3', 'fp-3', '2026-12-12T08:10:00.000Z'), {
      maxCount: 3,
    });
    list = appendSaveCheckpoint(list, makeCp('cp-4', 'fp-4', '2026-12-12T08:15:00.000Z'), {
      maxCount: 3,
    });
    assert.equal(list.length, 3);
    assert.deepEqual(
      list.map((c) => c.id),
      ['cp-4', 'cp-3', 'cp-2b']
    );

    // Byte budget cap trims to minimum 1 entry
    const tight = appendSaveCheckpoint(list, makeCp('cp-5', 'fp-5', '2026-12-12T08:20:00.000Z'), {
      maxCount: 5,
      maxBytes: 100,
    });
    assert.equal(tight.length, 1);
    assert.equal(tight[0].id, 'cp-5');

    // JSON parse validation filters malformed items
    const validRaw = JSON.stringify([tight[0], { bad: true }]);
    const restored = parseCheckpointsJson(validRaw);
    assert.equal(restored.length, 1);
    assert.equal(restored[0].id, 'cp-5');
  });

  it('formats Vietnamese timestamps safely', () => {
    assert.equal(formatSavedTimeVi(null), '');
    assert.equal(formatSavedTimeVi('not-a-date'), '');
    assert.match(formatSavedTimeVi('2026-12-12T10:05:09.000Z'), /^\d{2}:\d{2}$/);
    assert.match(formatSavedTimeVi('2026-12-12T10:05:09.000Z', true), /^\d{2}:\d{2}:\d{2}$/);
    assert.match(formatSavedDateTimeVi('2026-12-12T10:05:09.000Z'), /^\d{2}\/\d{2} \d{2}:\d{2}:\d{2}$/);
  });
});
