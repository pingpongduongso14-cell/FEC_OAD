import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCultureMediumOption,
  deleteCultureMediumOption,
  getDefaultCultureMediaCatalog,
  getManagedCultureMediaOptions,
  getManagedDefaultCultureMedium,
  restoreCultureMediaForParam,
  sanitizeCultureMediaCatalog,
  setDefaultCultureMediumOption,
  updateCultureMediumOption,
} from './cultureMediaPresets';
import { MICRO_CULTURE_MEDIA_PRESETS } from './catalogData';

test('getDefaultCultureMediaCatalog initializes every microbiological parameter with its ISO default first', () => {
  const catalog = getDefaultCultureMediaCatalog();
  const keys = Object.keys(MICRO_CULTURE_MEDIA_PRESETS);
  assert.ok(keys.length >= 10);
  for (const param of keys) {
    const opts = getManagedCultureMediaOptions(catalog, param);
    assert.ok(opts.length >= 3, `Expected at least 3 media options for ${param}`);
    assert.equal(opts[0], MICRO_CULTURE_MEDIA_PRESETS[param].defaultMedium);
    assert.equal(getManagedDefaultCultureMedium(catalog, param), opts[0]);
  }
});

test('culture media CRUD supports add, duplicate/blank validation, update, set-default, delete, and restore', () => {
  let catalog = getDefaultCultureMediaCatalog();

  // Reject blank add
  const blankRes = addCultureMediumOption(catalog, 'TPC', '   ');
  assert.equal(blankRes.ok, false);
  assert.ok(blankRes.error);

  // Reject case-insensitive duplicate
  const dupRes = addCultureMediumOption(catalog, 'TPC', 'pca (plate count agar)');
  assert.equal(dupRes.ok, false);

  // Add new medium
  const addRes = addCultureMediumOption(catalog, 'TPC', '  PCA + Lecithin & Tween 80  ');
  assert.equal(addRes.ok, true);
  assert.equal(addRes.item, 'PCA + Lecithin & Tween 80');
  catalog = addRes.catalog;
  assert.ok(catalog.TPC.includes('PCA + Lecithin & Tween 80'));

  // Reject duplicate rename
  const dupEdit = updateCultureMediumOption(
    catalog,
    'TPC',
    'PCA + Lecithin & Tween 80',
    'R2A agar'
  );
  assert.equal(dupEdit.ok, false);

  // Update in place
  const editRes = updateCultureMediumOption(
    catalog,
    'TPC',
    'PCA + Lecithin & Tween 80',
    'PCA + Lecithin 0.1%'
  );
  assert.equal(editRes.ok, true);
  assert.equal(editRes.item, 'PCA + Lecithin 0.1%');
  catalog = editRes.catalog;
  assert.ok(catalog.TPC.includes('PCA + Lecithin 0.1%'));
  assert.ok(!catalog.TPC.includes('PCA + Lecithin & Tween 80'));

  // Promote to default (index 0)
  const defRes = setDefaultCultureMediumOption(catalog, 'TPC', 'PCA + Lecithin 0.1%');
  assert.equal(defRes.ok, true);
  catalog = defRes.catalog;
  assert.equal(getManagedDefaultCultureMedium(catalog, 'TPC'), 'PCA + Lecithin 0.1%');
  assert.equal(catalog.TPC[0], 'PCA + Lecithin 0.1%');

  // Delete an item
  const delRes = deleteCultureMediumOption(catalog, 'TPC', 'R2A Agar');
  assert.equal(delRes.ok, true);
  catalog = delRes.catalog;
  assert.ok(!catalog.TPC.includes('R2A Agar'));

  // Restore defaults for TPC only (leaving other indicators intact)
  const addMold = addCultureMediumOption(catalog, 'Men-Mốc', 'PDA (Potato Dextrose Agar)');
  assert.equal(addMold.ok, true);
  catalog = addMold.catalog;

  const restored = restoreCultureMediaForParam(catalog, 'TPC');
  assert.equal(
    getManagedDefaultCultureMedium(restored, 'TPC'),
    MICRO_CULTURE_MEDIA_PRESETS.TPC.defaultMedium
  );
  assert.ok(restored['Men-Mốc'].includes('PDA (Potato Dextrose Agar)'));
});

test('sanitizeCultureMediaCatalog preserves intentionally emptied lists and backfills missing parameters', () => {
  const sanitized = sanitizeCultureMediaCatalog({
    TPC: ['Custom PCA', 'custom pca', '  '],
    'E. coli': [],
  });
  assert.deepEqual(sanitized.TPC, ['Custom PCA']);
  assert.deepEqual(sanitized['E. coli'], []);
  assert.equal(
    sanitized['Men-Mốc'][0],
    MICRO_CULTURE_MEDIA_PRESETS['Men-Mốc'].defaultMedium
  );
});
