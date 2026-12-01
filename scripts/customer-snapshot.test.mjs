import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { planCustomerSync, parseNetworkCustomers } from './customer-logos-lib.mjs';
import { statsFromDirectory } from './network-stats-lib.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const logoFiles = fs.readdirSync(path.join(root, 'public/logos'));

const processors = JSON.parse(fs.readFileSync(new URL('../src/data/processors.json', import.meta.url), 'utf8'));
const customers = parseNetworkCustomers(
  fs.readFileSync(new URL('./fixtures/network-customers-2026-11-05.json', import.meta.url), 'utf8'),
);
const published = JSON.parse(fs.readFileSync(new URL('../src/data/network-stats.json', import.meta.url), 'utf8'));

function bySlug(rows) {
  return new Map(rows.map((row) => [row.slug, row]));
}

test('homepage snapshot matches directory customers, including the manual Cataldo promotion', () => {
  const directoryCustomers = processors.filter((row) => row.status === 'customer');
  const stats = statsFromDirectory(processors, published.updatedAt);
  const fixtureIds = new Set(customers.map((row) => row.hubspotId));
  const outsideFixture = directoryCustomers.filter((row) => !row.hubspotId || !fixtureIds.has(row.hubspotId));
  assert.equal(customers.length, 50);
  assert.equal(directoryCustomers.length, 51);
  assert.deepEqual(outsideFixture.map((row) => row.slug), ['country-meats-cataldo-id']);
  assert.equal(stats.plants, directoryCustomers.length);
  assert.equal(stats.states, 29);
  assert.equal(published.plants, stats.plants);
  assert.equal(published.states, stats.states);
});

test('reapplying the Nov 5 feed demotes the manual Cataldo promotion and rewrites nothing else', () => {
  const plan = planCustomerSync(processors, customers, logoFiles);
  assert.equal(plan.promoted, 0);
  assert.equal(plan.demoted, 1);
  assert.deepEqual(plan.created, []);
  assert.deepEqual(plan.unmatched, []);
  assert.deepEqual(plan.ambiguous, []);
  assert.equal(plan.downloads.length, 0);

  const before = bySlug(processors);
  const preserve = ['name', 'slug', 'address', 'description', 'website', 'partnerSlug', 'phone', 'zip', 'location', 'lat', 'lng', 'hours', 'species', 'logo'];
  for (const row of plan.processors) {
    const original = before.get(row.slug);
    assert.ok(original, row.slug);
    for (const key of preserve) {
      assert.deepEqual(row[key], original[key], `${row.slug} ${key}`);
    }
    if (row.slug === 'country-meats-cataldo-id') {
      assert.equal(original.status, 'customer');
      assert.equal(row.status, 'prospect');
    } else {
      assert.equal(row.status, original.status);
    }
    assert.equal(row.hubspotId, original.hubspotId);
  }
});

test('Cataldo stays a manual customer without the Florida hubspot id', () => {
  const rows = bySlug(processors);
  const cataldo = rows.get('country-meats-cataldo-id');
  assert.equal(cataldo.status, 'customer');
  assert.equal(cataldo.hubspotId, undefined);
  assert.equal(cataldo.state, 'ID');
  assert.equal(rows.has('country-meats-llc-fl'), false);
  assert.equal(processors.some((row) => row.hubspotId === '23221205291'), false);

  assert.equal(rows.get('q-bar-s-custom-meats-laketown-ut').status, 'prospect');
  assert.equal(rows.get('the-butchers-block-va-llc-dry-fork-va').status, 'prospect');
  assert.equal(rows.get('the-butchers-block-va-llc-dry-fork-va').address, '4655 Dry Fork Rd');
  assert.equal(rows.get('caver-meats-clyde-ny').status, 'prospect');
  assert.equal(rows.get('caver-meats-clyde-ny').hubspotId, undefined);
  assert.equal(rows.get('shale-spring-meats-ex-caver-meats-clyde-ny').status, 'customer');
  assert.equal(rows.get('shale-spring-meats-ex-caver-meats-clyde-ny').hubspotId, '20396379018');
  assert.equal(rows.get('sunnyside-meat-packers-sunnyside-wa').status, 'prospect');
  assert.equal(rows.get('sunnyside-meats-inc-durango-co').status, 'customer');
  assert.equal(rows.get('flint-packers-ga').location, 'Oglethorpe, GA');
  assert.equal(rows.get('flint-packers-ga').status, 'customer');

  const stillwater = rows.get('stillwater-packing-co-mt');
  assert.equal(stillwater.status, 'customer');
  assert.equal(stillwater.hubspotId, '57564541204');
  assert.equal(stillwater.location, 'Columbus, MT');
  assert.equal(stillwater.address, '42 Hersrud Road');
  assert.equal(stillwater.description, undefined);
  assert.equal(stillwater.hasPartnerPage, undefined);

  const stockmans = rows.get('vera-earl-ranch-az');
  assert.equal(stockmans.status, 'customer');
  assert.equal(stockmans.name, "Stockman's Processing");
  assert.equal(stockmans.slug, 'vera-earl-ranch-az');
  assert.equal(stockmans.logo, '/logos/vera-earl-ranch-az.png');
  assert.equal(stockmans.hubspotId, '54223093374');
  assert.equal(stockmans.location, 'Sonoita, AZ');
  assert.equal(stockmans.address, '354 Santa Rita Rd');
  assert.equal(stockmans.description, undefined);
  assert.equal(stockmans.hasPartnerPage, undefined);
});
