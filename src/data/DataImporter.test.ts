import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCSVDataset, exportRowsToCSV } from './DataImporter';
import { interpolateStationValue } from './DataManager';
import { SAMPLE_CSV_TEMPLATE } from './SourceRegistry';

test('CSV parser validates sample template and marks provenance USER IMPORTED DATA', () => {
  const res = parseCSVDataset(SAMPLE_CSV_TEMPLATE, { title: 'Test Upload' });
  assert.equal(res.report.isValid, true);
  assert.ok(res.dataset !== null);
  assert.equal(res.dataset.metadata.provenance, 'USER IMPORTED DATA');
  assert.equal(res.dataset.rows.length, 9);

  // Midpoint interpolation between 0.0 (48000) and 2.0 (46000) -> 47000
  const interp = interpolateStationValue(res.dataset.rows, 1.0, 'liftNpm');
  assert.equal(interp, 47000);

  // Round-trip CSV export
  const exported = exportRowsToCSV(res.dataset.rows);
  assert.ok(exported.includes('station_m,lift_npm'));
});

test('CSV parser flags missing station column as invalid error', () => {
  const bad = 'foo,bar\n1,2\n3,4';
  const res = parseCSVDataset(bad);
  assert.equal(res.report.isValid, false);
  assert.equal(res.dataset, null);
  assert.ok(res.report.errors.length > 0);
});
