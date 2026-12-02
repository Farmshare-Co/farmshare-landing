/**
 * Pure planning for the partner-page sync.
 *
 * A booking page is the public processor at
 * partners.farmshare.co/processors/{slug}. That page loads
 * processingPartnersOne. landingPagePublicBySlug is a separate marketing
 * page and is not the booking check.
 *
 * true/false are confirmed. 'unknown' (HTTP error, GraphQL error, or a
 * payload we cannot read) leaves the current flag alone.
 */

export const PARTNER_GRAPHQL_URL = 'https://api.partners.farmshare.co/api/graphql';

export const BOOKING_PAGE_QUERY = `query BookingPageBySlug($slug: String) {
  processingPartnersOne(slug: $slug) {
    slug
    isEnabled
    vendor { _id shop_name }
  }
}`;

/** Manual hold. `live: false` keeps the request form until the override is removed. */
export function partnerPageOverrideLive(processor) {
  const override = processor?.partnerPageOverride;
  if (!override || typeof override !== 'object') return null;
  if (override.live === true || override.live === false) return override.live;
  return null;
}

export function customerFacilitySlugs(processor) {
  if (!processor || processor.status !== 'customer') return [];
  const facilities = Array.isArray(processor.partnerFacilities) ? processor.partnerFacilities : [];
  if (facilities.length > 0) {
    return facilities.map((facility) => facility && facility.slug).filter(Boolean);
  }
  const slug = processor.partnerSlug || processor.slug;
  return slug ? [slug] : [];
}

function isConfirmed(value) {
  return value === true || value === false;
}

/**
 * `liveBySlug` values are true, false, or 'unknown'.
 * A plant is skipped entirely when any of its facility slugs is unknown,
 * so a working booking page is never flipped to the request form on a
 * partial or failed response.
 */
export function applyPartnerPageLiveness(processors, liveBySlug) {
  if (!Array.isArray(processors)) throw new Error('processors must be an array');
  if (!liveBySlug || typeof liveBySlug !== 'object') throw new Error('liveBySlug must be an object');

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
    const override = partnerPageOverrideLive(processor);
    if (override === null && slugs.some((slug) => !isConfirmed(liveBySlug[slug]))) return processor;

    const plantLive = override !== null
      ? override
      : slugs.some((slug) => liveBySlug[slug] === true);
    const facilities = Array.isArray(processor.partnerFacilities) ? processor.partnerFacilities : [];
    let facilityChanged = false;
    let updatedFacilities = facilities;
    if (facilities.length > 0) {
      updatedFacilities = facilities.map((facility) => {
        if (!facility || !facility.slug) return facility;
        const live = override !== null ? override : liveBySlug[facility.slug] === true;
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

/**
 * true when the booking page is enabled.
 * false when the API confirms there is no processor, or the record is disabled.
 * 'unknown' for errors or a shape we do not understand.
 */
export function bookingPageStatus(payload) {
  if (!payload || typeof payload !== 'object' || payload.errors) return 'unknown';
  const data = payload.data;
  if (!data || !Object.prototype.hasOwnProperty.call(data, 'processingPartnersOne')) return 'unknown';
  const page = data.processingPartnersOne;
  if (page == null) return false;
  if (typeof page !== 'object' || !page.vendor || !page.vendor._id) return 'unknown';
  if (page.isEnabled === false) return false;
  if (page.isEnabled === true) return true;
  return 'unknown';
}
