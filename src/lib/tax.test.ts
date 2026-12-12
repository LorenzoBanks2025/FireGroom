import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTax,
  formatTaxLine,
  normalizeTaxConfig,
  taxFromGross,
} from './tax.ts';

const included = {
  enabled: true,
  label: 'Sales tax',
  ratePercent: 10,
  pricesIncludeTax: true,
  taxNumber: 'GB-123',
};

const added = { ...included, pricesIncludeTax: false };

test('a disabled tax setting leaves the money alone', () => {
  const result = computeTax({ totalCents: 8000, config: { ...included, enabled: false } });
  assert.equal(result.taxCents, 0);
  assert.equal(result.netCents, 8000);
  assert.equal(result.totalCents, 8000);
});

test('a zero rate adds nothing', () => {
  const result = computeTax({ totalCents: 8000, config: { ...added, ratePercent: 0 } });
  assert.equal(result.taxCents, 0);
  assert.equal(result.totalCents, 8000);
});

test('tax inside the price comes out of the total', () => {
  const result = computeTax({ totalCents: 10000, config: included });
  // 100.00 at 10% inside: tax = 9.09, net = 90.91
  assert.equal(result.taxCents, 909);
  assert.equal(result.netCents, 9091);
  assert.equal(result.totalCents, 10000);
});

test('tax added on top grows the total', () => {
  const result = computeTax({ totalCents: 10000, config: added });
  assert.equal(result.taxCents, 1000);
  assert.equal(result.netCents, 10000);
  assert.equal(result.totalCents, 11000);
});

test('net plus tax always equals the total when tax is inside', () => {
  for (const cents of [1, 7, 999, 4800, 8000, 12345, 100000, 999999]) {
    const result = computeTax({ totalCents: cents, config: included });
    assert.equal(result.netCents + result.taxCents, result.totalCents);
    assert.ok(result.taxCents >= 0);
  }
});

test('an odd rate rounds up at the half', () => {
  const result = computeTax({ totalCents: 5, config: { ...added, ratePercent: 10 } });
  // 0.05 * 10% = 0.005 -> half a cent rounds up to one cent
  assert.equal(result.taxCents, 1);

  const quarter = computeTax({ totalCents: 8000, config: { ...added, ratePercent: 7.25 } });
  assert.equal(quarter.taxCents, 580);
  assert.equal(quarter.totalCents, 8580);
});

test('the tax inside a stored booking total can be worked out later', () => {
  assert.equal(taxFromGross(10800, included), 982);
  assert.equal(taxFromGross(10800, { ...included, enabled: false }), 0);
});

test('a broken saved setting falls back to safe values', () => {
  const config = normalizeTaxConfig({ ratePercent: 250, label: '  ' });
  assert.equal(config.ratePercent, 100);
  assert.equal(config.label, 'Sales tax');
  assert.equal(config.pricesIncludeTax, true);
  assert.equal(config.enabled, false);
});

test('the tax line reads like a sentence for the client', () => {
  const result = computeTax({ totalCents: 10000, config: added });
  assert.equal(formatTaxLine(result, 'GBP'), 'Sales tax (10%) £10.00');
  assert.equal(formatTaxLine({ ...result, enabled: false }, 'GBP'), '');
});
