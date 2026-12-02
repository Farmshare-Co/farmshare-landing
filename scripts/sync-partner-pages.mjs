/**
 * Mark which customer facilities have a published partners.farmshare.co page.
 *
 * Queries landingPagePublicBySlug for each customer facility slug and writes
 * partnerPageLive on src/data/processors.json. The production build does not
 * call this API. The GitHub workflow commits and pushes when the file changes.
 *
 * Usage: node scripts/sync-partner-pages.mjs [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LANDING_PAGE_QUERY,
  PARTNER_GRAPHQL_URL,
  applyPartnerPageLiveness,
  customerFacilitySlugs,
  landingPageIsLive,
} from './partner-pages-lib.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const processorsFile = path.join(root, 'src/data/processors.json');
const dryRun = process.argv.includes('--dry-run');

async function fetchLive(slug) {
  const response = await fetch(PARTNER_GRAPHQL_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      query: LANDING_PAGE_QUERY,
      variables: { slug },
    }),
  });
  if (!response.ok) {
    throw new Error(`partners API ${response.status} for ${slug}`);
  }
  return landingPageIsLive(await response.json());
}

async function main() {
  const processors = JSON.parse(fs.readFileSync(processorsFile, 'utf8'));
  const slugs = [...new Set(processors.flatMap((processor) => customerFacilitySlugs(processor)))];
  const liveBySlug = {};
  const queue = [...slugs];
  const workers = Array.from({ length: Math.min(6, queue.length) }, async () => {
    while (queue.length > 0) {
      const slug = queue.shift();
      liveBySlug[slug] = await fetchLive(slug);
    }
  });
  await Promise.all(workers);

  const { processors: next, changed } = applyPartnerPageLiveness(processors, liveBySlug);
  const liveCount = Object.values(liveBySlug).filter(Boolean).length;
  if (!changed) {
    console.log(`Partner pages unchanged: ${liveCount} live of ${slugs.length} facility slugs.`);
    return;
  }
  if (dryRun) {
    console.log(`Dry run: ${liveCount} live of ${slugs.length} facility slugs. File not written.`);
    return;
  }
  fs.writeFileSync(processorsFile, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`Wrote partnerPageLive: ${liveCount} live of ${slugs.length} facility slugs.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
