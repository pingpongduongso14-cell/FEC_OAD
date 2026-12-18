import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TEMPRH_EQUIPMENT_LIST,
  addTempRhEquipmentOption,
  deleteTempRhEquipmentOption,
  restoreDefaultTempRhEquipmentList,
  sanitizeTempRhEquipmentList,
  updateTempRhEquipmentOption,
} from './tempRhEquipmentPresets';

test('DEFAULT_TEMPRH_EQUIPMENT_LIST contains exact 22 Extech devices', () => {
  assert.equal(DEFAULT_TEMPRH_EQUIPMENT_LIST.length, 22);
  assert.equal(DEFAULT_TEMPRH_EQUIPMENT_LIST[0], 'TH-VS-01/Extech');
  assert.equal(DEFAULT_TEMPRH_EQUIPMENT_LIST[16], 'TH-VS-17/Extech');
  assert.deepEqual(DEFAULT_TEMPRH_EQUIPMENT_LIST.slice(17), [
    'NS-TH-01/Extech',
    'NS-TH-02/Extech',
    'NS-TH-04/Extech',
    'NS-TH-06/Extech',
    'NS-TH-07/Extech',
  ]);
});

test('add, edit, delete, and restore operations validate duplicates and blanks', () => {
  const base = restoreDefaultTempRhEquipmentList();

  // Reject empty add
  const emptyRes = addTempRhEquipmentOption(base, '   ');
  assert.equal(emptyRes.ok, false);
  assert.equal(emptyRes.list.length, 22);

  // Reject case-insensitive duplicate add
  const dupRes = addTempRhEquipmentOption(base, 'th-vs-01/extech');
  assert.equal(dupRes.ok, false);

  // Valid add
  const addRes = addTempRhEquipmentOption(base, '  TH-VS-18/Extech  ');
  assert.equal(addRes.ok, true);
  assert.equal(addRes.item, 'TH-VS-18/Extech');
  assert.equal(addRes.list.length, 23);
  assert.equal(addRes.list[22], 'TH-VS-18/Extech');

  // Reject duplicate edit
  const dupEdit = updateTempRhEquipmentOption(addRes.list, 'TH-VS-18/Extech', 'NS-TH-01/Extech');
  assert.equal(dupEdit.ok, false);

  // Valid edit preserves order
  const editRes = updateTempRhEquipmentOption(
    addRes.list,
    'TH-VS-18/Extech',
    'TH-VS-18/Extech-Cal'
  );
  assert.equal(editRes.ok, true);
  assert.equal(editRes.list[22], 'TH-VS-18/Extech-Cal');

  // Valid delete
  const delRes = deleteTempRhEquipmentOption(editRes.list, 'NS-TH-07/Extech');
  assert.equal(delRes.ok, true);
  assert.equal(delRes.list.includes('NS-TH-07/Extech'), false);
  assert.equal(delRes.list.length, 22);

  // Sanitize deduplicates and strips blanks
  const sanitized = sanitizeTempRhEquipmentList([
    ' TH-VS-01/Extech ',
    'th-vs-01/extech',
    '',
    'NS-TH-02/Extech',
  ]);
  assert.deepEqual(sanitized, ['TH-VS-01/Extech', 'NS-TH-02/Extech']);
});
