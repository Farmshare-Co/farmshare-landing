/**
 * Pure planning for the partner-page sync.
 *
 * The script asks landingPagePublicBySlug once per customer facility slug
 * and writes `partnerPageLive`. Prospects are left alone except that a stale
 * plant-level flag is removed if a customer is later demoted.
 */

export const PARTNER_GRAPHQL_URL = 'https://api.partners.farmshare.co/api/graphql';

export const LANDING_PAGE_QUERY = `query LandingPagePublicBySlug($slug: String!) {
  landingPagePublicBySlug(slug: $slug) { slug }
}`;

export function customerFacilitySlugs(processor) {
  if (!processor || processor.status !== 'customer') return [];
  const facilities = Array.isArray(processor.partnerFacilities) ? processor.partnerFacilities : [];
  if (facilities.length > 0) {
    return facilities.map((facility) => facility && facility.slug).filter(Boolean);
  }
  const slug = processor.partnerSlug || processor.slug;
  return slug ? [slug] : [];
}

/**
 * `liveBySlug` must include a boolean for every customer facility slug.
 * A missing result throws so a partial API response cannot mark pages offline.
 * Returns the next directory and whether any flag changed.
 */
export function applyPartnerPageLiveness(processors, liveBySlug) {
  if (!Array.isArray(processors)) throw new Error('processors must be an array');
  if (!liveBySlug || typeof liveBySlug !== 'object') throw new Error('liveBySlug must be an object');

  for (const processor of processors) {
    for (const slug of customerFacilitySlugs(processor)) {
      if (typeof liveBySlug[slug] !== 'boolean') {
        throw new Error(`missing landing-page result for ${slug}`);
      }
    }
  }

  let changed = false;
  const next = processors.map((processor) => {
    if (!processor || processor.status !== 'customer') {
      if (processor && Object.prototype.hasOwnProperty.call(processor, 'partnerPageLive')) {
        changed = true;
        const copy = { ...processor };
        delete copy.partnerPageLive;
        return copy;
      }
      return processor;
    }

    const slugs = customerFacilitySlugs(processor);
    const plantLive = slugs.some((slug) => liveBySlug[slug] === true);
    const facilities = Array.isArray(processor.partnerFacilities) ? processor.partnerFacilities : [];
    let facilityChanged = false;
    let updatedFacilities = facilities;
    if (facilities.length > 0) {
      updatedFacilities = facilities.map((facility) => {
        if (!facility || !facility.slug) return facility;
        const live = liveBySlug[facility.slug] === true;
        if (facility.partnerPageLive === live) return facility;
        facilityChanged = true;
        return { ...facility, partnerPageLive: live };
      });
    }

    if (!facilityChanged && processor.partnerPageLive === plantLive) return processor;
    changed = true;
    const copy = { ...processor, partnerPageLive: plantLive };
    if (facilityChanged) copy.partnerFacilities = updatedFacilities;
    return copy;
  });

  return { processors: next, changed };
}

export function landingPageIsLive(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('partners response was not an object');
  }
  if (payload.errors) {
    throw new Error('partners landing-page query failed');
  }
  const page = payload.data && payload.data.landingPagePublicBySlug;
  if (page == null) return false;
  if (typeof page !== 'object') {
    throw new Error('partners landing-page payload was unexpected');
  }
  return true;
}
