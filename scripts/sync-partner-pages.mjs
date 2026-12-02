/**
 * Mark which customer facilities have a live booking page.
 *
 * The booking page is partners.farmshare.co/processors/{slug}, backed by
 * processingPartnersOne. A confirmed miss sets partnerPageLive false. An
 * HTTP error, GraphQL error, or unreadable payload leaves the current flag
 * unchanged. The production build does not call this API.
 *
 * Usage: node scripts/sync-partner-pages.mjs [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BOOKING_PAGE_QUERY,
  DASHBOARD_CUSTOMERS_URL,
  PARTNER_GRAPHQL_URL,
  applyGoLiveDates,
  applyPartnerPageLiveness,
  bookingPageStatus,
  customerFacilitySlugs,
  parseDashboardCustomers,
} from './partner-pages-lib.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const processorsFile = path.join(root, 'src/data/processors.json');
const dryRun = process.argv.includes('--dry-run');
const dashboardUrl = process.env.DASHBOARD_NETWORK_CUSTOMERS_URL || DASHBOARD_CUSTOMERS_URL;

async function fetchStatus(slug) {
  try {
    const response = await fetch(PARTNER_GRAPHQL_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        query: BOOKING_PAGE_QUERY,
        variables: { slug },
      }),
    });
    if (!response.ok) return 'unknown';
    return bookingPageStatus(await response.json());
  } catch {
    return 'unknown';
  }
}

async function fetchGoLiveCustomers() {
  try {
    const response = await fetch(dashboardUrl, { headers: { accept: 'application/json' } });
    if (!response.ok) {
      console.log(`Dashboard go-live feed skipped: HTTP ${response.status}. Stored dates kept.`);
      return [];
    }
    return parseDashboardCustomers(await response.text());
  } catch (error) {
    console.log(`Dashboard go-live feed skipped: ${error instanceof Error ? error.message : error}. Stored dates kept.`);
    return [];
  }
}

async function main() {
  const loaded = JSON.parse(fs.readFileSync(processorsFile, 'utf8'));
  const dated = applyGoLiveDates(loaded, await fetchGoLiveCustomers());
  const processors = dated.processors;
  const slugs = [...new Set(processors.flatMap((processor) => customerFacilitySlugs(processor)))];
  const liveBySlug = {};
  const queue = [...slugs];
  const workers = Array.from({ length: Math.min(6, queue.length) }, async () => {
    while (queue.length > 0) {
      const slug = queue.shift();
      liveBySlug[slug] = await fetchStatus(slug);
    }
  });
  await Promise.all(workers);

  const { processors: next, changed: flagsChanged } = applyPartnerPageLiveness(processors, liveBySlug);
  const changed = dated.changed || flagsChanged;
  const liveCount = Object.values(liveBySlug).filter((value) => value === true).length;
  const unknownCount = Object.values(liveBySlug).filter((value) => value === 'unknown').length;
  if (!changed) {
    console.log(`Partner pages unchanged: ${liveCount} live, ${unknownCount} unknown, of ${slugs.length} facility slugs.`);
    return;
  }
  if (dryRun) {
    console.log(`Dry run: ${liveCount} live, ${unknownCount} unknown, of ${slugs.length} facility slugs. File not written.`);
    return;
  }
  fs.writeFileSync(processorsFile, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`Wrote partnerPageLive: ${liveCount} live, ${unknownCount} unknown, of ${slugs.length} facility slugs.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
