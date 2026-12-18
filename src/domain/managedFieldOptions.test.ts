import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_AIR_SAMPLING_METHOD_OPTIONS,
  DEFAULT_FREQUENCY_OPTIONS,
  DEFAULT_SURFACE_SAMPLING_METHOD_OPTIONS,
  addManagedOption,
  deleteManagedOption,
  sanitizeOptionList,
  updateManagedOption,
} from './managedFieldOptions';
import {
  normalizeAirSamplingMethodLabel,
  normalizeSurfaceSamplingMethodLabel,
  resolveAirMethodKey,
  resolveSurfaceMethodKey,
} from './catalogData';

test('DEFAULT_FREQUENCY_OPTIONS deduplicates and includes SOP frequencies across all 4 control items', () => {
  assert.ok(DEFAULT_FREQUENCY_OPTIONS.length >= 12);
  assert.ok(DEFAULT_FREQUENCY_OPTIONS.includes('Hàng ngày (2 lần/ngày: 08:00 & 14:00)'));
  assert.ok(DEFAULT_FREQUENCY_OPTIONS.includes('Định kỳ hàng tháng & sau sự cố nhiễm chéo'));
  assert.ok(DEFAULT_FREQUENCY_OPTIONS.includes('Mỗi buổi cấy mẫu'));
  assert.ok(DEFAULT_FREQUENCY_OPTIONS.includes('6 tháng / lần hoặc khi thay bóng / nghi suy giảm'));

  // Ensure no duplicates
  const lowerSet = new Set(DEFAULT_FREQUENCY_OPTIONS.map((v) => v.toLowerCase()));
  assert.equal(lowerSet.size, DEFAULT_FREQUENCY_OPTIONS.length);
});

test('managedFieldOptions CRUD validates blanks, case-insensitive duplicates, preserves order, and deletes cleanly', () => {
  const base = ['Nguyễn Văn A', 'Trần Thị B'];

  // Blank add fails
  const blankRes = addManagedOption(base, '   ', 'Người thực hiện');
  assert.equal(blankRes.ok, false);
  assert.equal(blankRes.list.length, 2);

  // Duplicate add fails (case-insensitive)
  const dupRes = addManagedOption(base, 'nguyễn văn a', 'Người thực hiện');
  assert.equal(dupRes.ok, false);

  // Valid add appends trimmed item
  const addRes = addManagedOption(base, '  Lê Minh C  ', 'Người thực hiện');
  assert.equal(addRes.ok, true);
  assert.equal(addRes.item, 'Lê Minh C');
  assert.deepEqual(addRes.list, ['Nguyễn Văn A', 'Trần Thị B', 'Lê Minh C']);

  // Duplicate edit fails
  const dupEdit = updateManagedOption(addRes.list, 'Lê Minh C', 'trần thị b', 'Người thực hiện');
  assert.equal(dupEdit.ok, false);

  // Valid edit updates in place
  const editRes = updateManagedOption(addRes.list, 'Trần Thị B', 'Trần Thị B (KTV)', 'Người thực hiện');
  assert.equal(editRes.ok, true);
  assert.deepEqual(editRes.list, ['Nguyễn Văn A', 'Trần Thị B (KTV)', 'Lê Minh C']);

  // Delete removes target cleanly
  const delRes = deleteManagedOption(editRes.list, 'Nguyễn Văn A');
  assert.equal(delRes.ok, true);
  assert.deepEqual(delRes.list, ['Trần Thị B (KTV)', 'Lê Minh C']);

  // Sanitize strips blanks and duplicates
  assert.deepEqual(sanitizeOptionList([' A ', 'a', '', 'B']), ['A', 'B']);
});

test('sampling method options support add/edit/delete and legacy-key/custom-label normalization', () => {
  assert.equal(DEFAULT_SURFACE_SAMPLING_METHOD_OPTIONS.length, 3);
  assert.equal(DEFAULT_AIR_SAMPLING_METHOD_OPTIONS.length, 3);

  const added = addManagedOption(
    DEFAULT_SURFACE_SAMPLING_METHOD_OPTIONS,
    'Màng lọc tiếp xúc 50 cm²',
    'Kỹ thuật lấy mẫu'
  );
  assert.equal(added.ok, true);
  assert.equal(added.list.length, 4);

  const edited = updateManagedOption(
    added.list,
    'Màng lọc tiếp xúc 50 cm²',
    'Màng lọc tiếp xúc 50 cm² (HDVS 001)',
    'Kỹ thuật lấy mẫu'
  );
  assert.equal(edited.ok, true);
  assert.ok(edited.list.includes('Màng lọc tiếp xúc 50 cm² (HDVS 001)'));

  const deleted = deleteManagedOption(edited.list, 'Màng lọc tiếp xúc 50 cm² (HDVS 001)');
  assert.equal(deleted.list.length, 3);

  // Legacy key normalization
  assert.equal(normalizeSurfaceSamplingMethodLabel('swab'), 'Tăm bông (100 cm², 10 mL dịch)');
  assert.equal(
    normalizeSurfaceSamplingMethodLabel('Màng lọc tiếp xúc 50 cm²'),
    'Màng lọc tiếp xúc 50 cm²'
  );
  assert.equal(
    normalizeAirSamplingMethodLabel('air_sampler'),
    'Hút bụi máy lấy mẫu không khí (CFU/m³)'
  );
  assert.equal(resolveSurfaceMethodKey('Tăm bông (100 cm², 10 mL dịch)'), 'swab');
  assert.equal(resolveSurfaceMethodKey('Gạc vải 2x2 cm (200 cm², 25 mL canh thang)'), 'gauze');
  assert.equal(resolveSurfaceMethodKey('Màng lọc tiếp xúc 50 cm²'), 'contact_plate');
  assert.equal(resolveAirMethodKey('Hút bụi máy lấy mẫu không khí (CFU/m³)'), 'air_sampler');
  assert.equal(resolveAirMethodKey('DNA ngoại nhiễm (ống 0,5 mL BPW mở 30 phút)'), 'dna_check');
  assert.equal(resolveAirMethodKey('Phương pháp tùy chỉnh'), 'settle_plate');
});
