import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  airPresetToCustomLimits,
  cloneDefaultThresholdCatalog,
  deleteThresholdPreset,
  findMatchingAirPresetLabel,
  findMatchingSurfacePresetLabel,
  formatAirPresetOptionLabel,
  formatAirThresholdSummary,
  formatHumidityPresetOptionLabel,
  formatSurfacePresetOptionLabel,
  formatSurfaceThresholdSummary,
  formatTempPresetOptionLabel,
  formatUvPresetOptionLabel,
  getActiveMicroParamModes,
  getDefaultParameterThreshold,
  matchAirPresetId,
  matchHumidityPresetId,
  matchSurfacePresetId,
  matchTempPresetId,
  matchUvPresetId,
  resolveActiveAirAcceptancePreset,
  resolveActiveSurfaceAcceptancePreset,
  resolveSelectedAirPresets,
  resolveSelectedSurfacePresets,
  restoreDefaultCategoryPresets,
  sanitizeThresholdPresetsCatalog,
  surfacePresetToCustomLimits,
  upsertAirPreset,
  upsertHumidityPreset,
  upsertSurfacePreset,
  upsertTemperaturePreset,
  upsertUvPreset,
  uvPresetToCustomLimits,
} from './thresholdPresets';
import { parseMultiSelectTokens, toggleMultiSelectToken } from './sopData';

describe('thresholdPresets domain logic', () => {
  it('seeds all 5 allowable threshold lists with expected SOP defaults', () => {
    const catalog = cloneDefaultThresholdCatalog();
    assert.equal(catalog.temperature.length, 5);
    assert.equal(catalog.humidity.length, 4);
    assert.equal(catalog.surface.length, 3);
    assert.equal(catalog.air.length, 3);
    assert.equal(catalog.uv.length, 3);
    assert.equal(
      formatTempPresetOptionLabel(catalog.temperature[0]),
      'Lab Sinh / Hóa lý (18–27 °C)'
    );
    assert.equal(
      formatHumidityPresetOptionLabel(catalog.humidity[1]),
      'Lưu MT chưa pha / Hóa chất (< 60 %RH)'
    );
    assert.equal(
      formatSurfacePresetOptionLabel(catalog.surface[0]),
      'Tủ ATSH (< 1 CFU/cm²)'
    );
    assert.equal(
      formatAirPresetOptionLabel(catalog.air[1]),
      'Xử lý / Cấy (≤ 5 lắng / ≤ 10 m³ · Nấm ≤ 5)'
    );
    assert.equal(
      formatUvPresetOptionLabel(catalog.uv[2]),
      'Vô trùng nghiêm ngặt (Giảm ≥ 90% · ≤ 1500 giờ)'
    );
  });

  it('adds, edits, matches, and deletes temperature presets with validation', () => {
    const catalog = cloneDefaultThresholdCatalog();

    const invalidEmpty = upsertTemperaturePreset(catalog.temperature, {
      areaLabel: '   ',
      minTempC: 2,
      maxTempC: 8,
    });
    assert.equal(invalidEmpty.ok, false);

    const invalidRange = upsertTemperaturePreset(catalog.temperature, {
      areaLabel: 'Tủ lạnh mẫu',
      minTempC: 10,
      maxTempC: 4,
    });
    assert.equal(invalidRange.ok, false);

    const added = upsertTemperaturePreset(catalog.temperature, {
      areaLabel: 'Tủ lạnh bảo quản mẫu',
      minTempC: 2,
      maxTempC: 8,
    });
    assert.equal(added.ok, true);
    if (!added.ok) return;
    assert.equal(added.items.length, 6);
    assert.equal(matchTempPresetId(added.items, 2, 8), added.saved.id);

    const edited = upsertTemperaturePreset(added.items, {
      id: 'temp_store_25',
      areaLabel: 'Kho môi trường / hóa chất Vi sinh',
      minTempC: null,
      maxTempC: 24,
    });
    assert.equal(edited.ok, true);
    if (!edited.ok) return;
    assert.equal(matchTempPresetId(edited.items, null, 24), 'temp_store_25');
    assert.equal(matchTempPresetId(edited.items, null, 25), 'custom');

    const afterDelete = deleteThresholdPreset(edited.items, added.saved.id);
    assert.equal(afterDelete.length, 5);
    assert.equal(matchTempPresetId(afterDelete, 2, 8), 'custom');
  });

  it('validates and updates humidity presets', () => {
    const catalog = cloneDefaultThresholdCatalog();
    const invalid = upsertHumidityPreset(catalog.humidity, {
      areaLabel: 'Phòng sấy',
      minRhPct: 60,
      maxRhPct: 40,
      maxRhStrict: false,
    });
    assert.equal(invalid.ok, false);

    const added = upsertHumidityPreset(catalog.humidity, {
      areaLabel: 'Phòng bảo quản khô',
      minRhPct: 20,
      maxRhPct: 45,
      maxRhStrict: false,
    });
    assert.equal(added.ok, true);
    if (!added.ok) return;
    assert.equal(matchHumidityPresetId(added.items, 20, 45, false), added.saved.id);
    assert.equal(matchHumidityPresetId(added.items, 20, 45, true), 'custom');
  });

  it('supports adding/editing surface, air, and UV presets and converting custom limits cleanly', () => {
    const catalog = cloneDefaultThresholdCatalog();

    assert.equal(surfacePresetToCustomLimits(catalog.surface[0]), null);

    const addedSurface = upsertSurfacePreset(catalog.surface, {
      areaLabel: 'Phòng sạch ISO 7',
      maxTpcCfu: 2,
      maxMoldCfu: 1,
      strictLess: false,
    });
    assert.equal(addedSurface.ok, true);
    if (!addedSurface.ok) return;
    const surfaceCustom = surfacePresetToCustomLimits(addedSurface.saved);
    assert.deepEqual(surfaceCustom, { maxTpcCfu: 2, maxMoldCfu: 1, strictLess: false });
    assert.equal(
      matchSurfacePresetId(addedSurface.items, { maxTpcCfu: 2, maxMoldCfu: 1, strictLess: false }),
      addedSurface.saved.id
    );

    const addedAir = upsertAirPreset(catalog.air, {
      areaLabel: 'Phòng cấy vô trùng ISO 6',
      settleMaxTpc: 3,
      samplerMaxTpc: 6,
      maxMold: 2,
      strictLess: false,
    });
    assert.equal(addedAir.ok, true);
    if (!addedAir.ok) return;
    assert.deepEqual(airPresetToCustomLimits(addedAir.saved), {
      settleMaxTpc: 3,
      samplerMaxTpc: 6,
      maxMold: 2,
      strictLess: false,
    });
    assert.equal(
      matchAirPresetId(addedAir.items, {
        settleMaxTpc: 3,
        samplerMaxTpc: 6,
        maxMold: 2,
        strictLess: false,
      }),
      addedAir.saved.id
    );

    const invalidUv = upsertUvPreset(catalog.uv, {
      areaLabel: 'Đèn UV lỗi',
      minReductionPct: 120,
      maxLampHours: 1000,
    });
    assert.equal(invalidUv.ok, false);

    const addedUv = upsertUvPreset(catalog.uv, {
      areaLabel: 'Đèn UV phòng PCR',
      minReductionPct: 95,
      maxLampHours: 1200,
    });
    assert.equal(addedUv.ok, true);
    if (!addedUv.ok) return;
    assert.deepEqual(uvPresetToCustomLimits(addedUv.saved), {
      minReductionPct: 95,
      maxLampHours: 1200,
    });
    assert.equal(
      matchUvPresetId(addedUv.items, { minReductionPct: 95, maxLampHours: 1200 }),
      addedUv.saved.id
    );
  });

  it('adapts surface and air thresholds strictly to selected control indicators', () => {
    const emptyModes = getActiveMicroParamModes([]);
    assert.equal(emptyModes.isDefaultUnfiltered, true);
    assert.equal(emptyModes.hasTpc, true);
    assert.equal(emptyModes.hasMold, true);

    const pcrModes = getActiveMicroParamModes(['TPC', 'E. coli', 'DNA ngoại nhiễm']);
    assert.equal(pcrModes.isDefaultUnfiltered, false);
    assert.equal(pcrModes.hasTpc, true);
    assert.equal(pcrModes.hasMold, false);
    assert.deepEqual(pcrModes.otherParams, ['E. coli', 'DNA ngoại nhiễm']);
    assert.equal(getDefaultParameterThreshold('DNA ngoại nhiễm', 'surface'), 'Âm tính (KPH DNA)');
    assert.equal(getDefaultParameterThreshold('E. coli', 'surface'), 'Không phát hiện (KPH)');

    // Surface summary omits Men-Mốc when only TPC + E. coli + DNA ngoại nhiễm are selected
    const surfSummary = formatSurfaceThresholdSummary(
      { maxTpcCfu: 2, maxMoldCfu: 5, strictLess: false },
      ['TPC', 'E. coli', 'DNA ngoại nhiễm'],
      { 'E. coli': '0 CFU/25 cm²', 'DNA ngoại nhiễm': 'Âm tính (Ct > 40)' }
    );
    assert.equal(
      surfSummary,
      'TPC ≤ 2 CFU/cm² · E. coli: 0 CFU/25 cm² · DNA ngoại nhiễm: Âm tính (Ct > 40)'
    );

    // Pathogen-only surface selection omits both TPC and Men-Mốc
    const pathogenOnly = formatSurfaceThresholdSummary(
      { maxTpcCfu: 5, maxMoldCfu: 5, strictLess: false },
      ['Salmonella spp.', 'Listeria spp.']
    );
    assert.equal(
      pathogenOnly,
      'Salmonella spp.: Không phát hiện (KPH) · Listeria spp.: Không phát hiện (KPH)'
    );

    // Air summary formats only selected indicators
    const airSummary = formatAirThresholdSummary(
      { settleMaxTpc: 3, samplerMaxTpc: 6, maxMold: 5, strictLess: false },
      ['TPC', 'DNA ngoại nhiễm'],
      { 'DNA ngoại nhiễm': 'Âm tính (KPH DNA)' }
    );
    assert.equal(
      airSummary,
      'TPC ≤ 3 lắng / ≤ 6 m³ · DNA ngoại nhiễm: Âm tính (KPH DNA)'
    );

    // Upsert + match + sanitize preserves per-indicator parameterLimits
    const catalog = cloneDefaultThresholdCatalog();
    const addedSurf = upsertSurfacePreset(catalog.surface, {
      areaLabel: 'Phòng PCR vô trùng',
      maxTpcCfu: 2,
      maxMoldCfu: 5,
      strictLess: false,
      parameterLimits: {
        'E. coli': '0 CFU/25 cm²',
        'DNA ngoại nhiễm': 'Âm tính (Ct > 40)',
      },
    });
    assert.equal(addedSurf.ok, true);
    if (!addedSurf.ok) return;

    assert.equal(
      matchSurfacePresetId(
        addedSurf.items,
        { maxTpcCfu: 2, maxMoldCfu: 5, strictLess: false },
        undefined,
        ['TPC', 'E. coli', 'DNA ngoại nhiễm'],
        { 'E. coli': '0 CFU/25 cm²', 'DNA ngoại nhiễm': 'Âm tính (Ct > 40)' }
      ),
      addedSurf.saved.id
    );

    const sanitized = sanitizeThresholdPresetsCatalog(
      JSON.parse(JSON.stringify({ ...catalog, surface: addedSurf.items }))
    );
    const persisted = sanitized.surface.find((p) => p.id === addedSurf.saved.id);
    assert.deepEqual(persisted?.parameterLimits, {
      'E. coli': '0 CFU/25 cm²',
      'DNA ngoại nhiễm': 'Âm tính (Ct > 40)',
    });
  });

  it('sanitizes persisted catalogs and restores individual category defaults', () => {
    const catalog = cloneDefaultThresholdCatalog();
    const addedTemp = upsertTemperaturePreset(catalog.temperature, {
      areaLabel: 'Kho lạnh -20 °C',
      minTempC: -25,
      maxTempC: -15,
    });
    assert.equal(addedTemp.ok, true);
    if (!addedTemp.ok) return;

    const customized = {
      ...catalog,
      temperature: addedTemp.items,
      uv: deleteThresholdPreset(catalog.uv, 'uv_strict'),
    };
    const roundTripped = sanitizeThresholdPresetsCatalog(JSON.parse(JSON.stringify(customized)));
    assert.equal(roundTripped.temperature.length, 6);
    assert.equal(roundTripped.uv.length, 2);

    const restored = restoreDefaultCategoryPresets(roundTripped, 'uv');
    assert.equal(restored.uv.length, 3);
    assert.equal(restored.temperature.length, 6);
  });

  it('pins preferredPresetId in matchSurfacePresetId even when numeric limits overlap with default zones', () => {
    const catalog = cloneDefaultThresholdCatalog();
    // Same numeric limits as default 'processing' (TPC <= 5, Mold <= 5, strictLess: false)
    const added = upsertSurfacePreset(catalog.surface, {
      areaLabel: 'Phòng cấy VIP',
      maxTpcCfu: 5,
      maxMoldCfu: 5,
      strictLess: false,
    });
    assert.equal(added.ok, true);
    if (!added.ok) return;

    // Without preferredPresetId, falls back to baseZone 'processing'
    assert.equal(
      matchSurfacePresetId(
        added.items,
        { maxTpcCfu: 5, maxMoldCfu: 5, strictLess: false },
        'processing'
      ),
      'processing'
    );

    // With preferredPresetId set to the new preset ID, stays pinned to 'Phòng cấy VIP'
    assert.equal(
      matchSurfacePresetId(
        added.items,
        { maxTpcCfu: 5, maxMoldCfu: 5, strictLess: false },
        'processing',
        undefined,
        undefined,
        undefined,
        added.saved.id
      ),
      added.saved.id
    );

    // If numeric limits diverge from the pinned preset, resolves cleanly to 'custom'
    assert.equal(
      matchSurfacePresetId(
        added.items,
        { maxTpcCfu: 2, maxMoldCfu: 2, strictLess: false },
        'processing',
        undefined,
        undefined,
        undefined,
        added.saved.id
      ),
      'custom'
    );
  });

  it('keeps multi-selected surface presets matched across indicator changes via findMatchingSurfacePresetLabel', () => {
    const catalog = cloneDefaultThresholdCatalog();
    const bsc = catalog.surface[0];
    const processing = catalog.surface[1];
    const other = catalog.surface[2];

    const savedBeforeIndicator =
      'Tủ ATSH (< 1 CFU/cm²) · Chuẩn bị / Cấy mẫu (≤ 5 CFU/cm²)';
    assert.equal(
      findMatchingSurfacePresetLabel(savedBeforeIndicator, bsc, ['TPC', 'E. coli']),
      'Tủ ATSH (< 1 CFU/cm²)'
    );
    assert.equal(
      findMatchingSurfacePresetLabel(savedBeforeIndicator, processing, ['TPC', 'E. coli']),
      'Chuẩn bị / Cấy mẫu (≤ 5 CFU/cm²)'
    );
    assert.equal(
      findMatchingSurfacePresetLabel(savedBeforeIndicator, other, ['TPC', 'E. coli']),
      null
    );

    const savedWithNestedParens =
      'Tủ ATSH (< 1 CFU/cm² · E. coli: Không phát hiện (KPH)) · Khu vực khác (≤ 10 CFU/cm²)';
    assert.equal(
      findMatchingSurfacePresetLabel(savedWithNestedParens, bsc, ['TPC', 'E. coli', 'Salmonella spp.']),
      'Tủ ATSH (< 1 CFU/cm² · E. coli: Không phát hiện (KPH))'
    );
    assert.equal(
      findMatchingSurfacePresetLabel(savedWithNestedParens, processing, ['TPC', 'E. coli']),
      null
    );

    // Must not falsely match a shorter preset label prefix
    const bsc2 = { ...bsc, id: 'bsc_2', areaLabel: 'Tủ ATSH cấp II' };
    assert.equal(
      findMatchingSurfacePresetLabel('Tủ ATSH cấp II (< 1 CFU/cm²)', bsc),
      null
    );
    assert.equal(
      findMatchingSurfacePresetLabel('Tủ ATSH cấp II (< 1 CFU/cm²)', bsc2),
      'Tủ ATSH cấp II (< 1 CFU/cm²)'
    );
  });

  it('keeps multi-selected air presets matched across indicator changes via findMatchingAirPresetLabel', () => {
    const catalog = cloneDefaultThresholdCatalog();
    const bsc = catalog.air[0];
    const processing = catalog.air[1];
    const other = catalog.air[2];

    const saved = `${formatAirPresetOptionLabel(bsc)} · ${formatAirPresetOptionLabel(processing)}`;
    assert.equal(
      findMatchingAirPresetLabel(saved, bsc, ['TPC', 'Men-Mốc', 'E. coli']),
      formatAirPresetOptionLabel(bsc)
    );
    assert.equal(
      findMatchingAirPresetLabel(saved, processing, ['TPC', 'Men-Mốc', 'E. coli']),
      formatAirPresetOptionLabel(processing)
    );
    assert.equal(
      findMatchingAirPresetLabel(saved, other, ['TPC', 'Men-Mốc']),
      null
    );
  });

  it('parses and toggles multi-select sampling method tokens accurately', () => {
    const a = 'Đĩa tiếp xúc (RODAC 25 cm²)';
    const b = 'Tăm bông (Swab 100 cm²)';
    assert.deepEqual(parseMultiSelectTokens(''), []);
    let value = toggleMultiSelectToken('', a);
    assert.equal(value, a);
    value = toggleMultiSelectToken(value, b);
    assert.equal(value, `${a} · ${b}`);
    assert.deepEqual(parseMultiSelectTokens(value), [a, b]);
    // Adding duplicate keeps unique order
    assert.deepEqual(parseMultiSelectTokens(`${a} · ${b} · ${a}`), [a, b]);
    value = toggleMultiSelectToken(value, a);
    assert.equal(value, b);
    value = toggleMultiSelectToken(value, b);
    assert.equal(value, '');
  });

  it('matches a previously truncated trailing surface preset segment for clean removal', () => {
    const catalog = cloneDefaultThresholdCatalog();
    const bsc = catalog.surface[0];
    const processing = catalog.surface[1];
    const other = catalog.surface[2];

    const truncated =
      'Tủ ATSH (TPC & Men-Mốc < 1 CFU/cm²) · Chuẩn bị / Cấy mẫu (TPC & Men-Mốc ≤ 5 CFU/cm² · Listeria spp.: Không phát h';
    assert.equal(
      findMatchingSurfacePresetLabel(truncated, bsc),
      'Tủ ATSH (TPC & Men-Mốc < 1 CFU/cm²)'
    );
    assert.equal(
      findMatchingSurfacePresetLabel(truncated, processing),
      'Chuẩn bị / Cấy mẫu (TPC & Men-Mốc ≤ 5 CFU/cm² · Listeria spp.: Không phát h'
    );
    assert.equal(findMatchingSurfacePresetLabel(truncated, other), null);
  });

  it('resolves selected and active surface/air acceptance presets with proper precedence', () => {
    const catalog = cloneDefaultThresholdCatalog();
    const bscSurf = catalog.surface[0];
    const procSurf = catalog.surface[1];
    const otherSurf = catalog.surface[2];

    const multiSurfCriteria = [
      formatSurfacePresetOptionLabel(bscSurf),
      formatSurfacePresetOptionLabel(otherSurf),
    ].join(' · ');

    const selectedSurf = resolveSelectedSurfacePresets(multiSurfCriteria, catalog.surface);
    assert.deepEqual(
      selectedSurf.map((p) => p.id),
      [bscSurf.id, otherSurf.id]
    );

    // 1. Explicit preferredPresetId wins if present in selected presets
    assert.equal(
      resolveActiveSurfaceAcceptancePreset(
        {
          surfaceZone: 'bsc',
          assignments: {
            surfaceAcceptanceCriteria: multiSurfCriteria,
            surfacePresetId: bscSurf.id,
          },
        },
        catalog.surface,
        otherSurf.id
      )?.id,
      otherSurf.id
    );

    // 2. Ignored preferredPresetId not in selected presets -> falls back to saved surfacePresetId
    assert.equal(
      resolveActiveSurfaceAcceptancePreset(
        {
          surfaceZone: 'bsc',
          assignments: {
            surfaceAcceptanceCriteria: multiSurfCriteria,
            surfacePresetId: otherSurf.id,
          },
        },
        catalog.surface,
        procSurf.id
      )?.id,
      otherSurf.id
    );

    // 3. Falls back to surfaceZone match, then first selected
    assert.equal(
      resolveActiveSurfaceAcceptancePreset(
        {
          surfaceZone: 'other',
          assignments: {
            surfaceAcceptanceCriteria: multiSurfCriteria,
          },
        },
        catalog.surface
      )?.id,
      otherSurf.id
    );
    assert.equal(
      resolveActiveSurfaceAcceptancePreset(
        {
          surfaceZone: 'processing',
          assignments: {
            surfaceAcceptanceCriteria: multiSurfCriteria,
          },
        },
        catalog.surface
      )?.id,
      bscSurf.id
    );

    // Air presets precedence: preferredPresetId -> airZone -> first selected
    const bscAir = catalog.air[0];
    const procAir = catalog.air[1];
    const otherAir = catalog.air[2];
    const multiAirCriteria = [
      formatAirPresetOptionLabel(bscAir),
      formatAirPresetOptionLabel(procAir),
    ].join(' · ');

    assert.deepEqual(
      resolveSelectedAirPresets(multiAirCriteria, catalog.air).map((p) => p.id),
      [bscAir.id, procAir.id]
    );
    assert.equal(
      resolveActiveAirAcceptancePreset(
        {
          airZone: 'bsc',
          assignments: { airAcceptanceCriteria: multiAirCriteria },
        },
        catalog.air,
        procAir.id
      )?.id,
      procAir.id
    );
    assert.equal(
      resolveActiveAirAcceptancePreset(
        {
          airZone: 'processing',
          assignments: { airAcceptanceCriteria: multiAirCriteria },
        },
        catalog.air
      )?.id,
      procAir.id
    );
    assert.equal(
      resolveActiveAirAcceptancePreset(
        {
          airZone: 'other',
          assignments: { airAcceptanceCriteria: multiAirCriteria },
        },
        catalog.air,
        otherAir.id
      )?.id,
      bscAir.id
    );
    assert.equal(
      resolveActiveAirAcceptancePreset(
        {
          airZone: 'processing',
          assignments: { airAcceptanceCriteria: '' },
        },
        catalog.air
      ),
      null
    );
  });
});
