import { goLiveHasArrived } from '../src/lib/bookingMode.mjs';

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

export const DASHBOARD_CUSTOMERS_URL = 'https://farmshare-dashboard.vercel.app/api/network-customers';

export const BOOKING_PAGE_QUERY = `query BookingPageBySlug($slug: String) {
  processingPartnersOne(slug: $slug) {
    slug
    isEnabled
    capacitySettings { isEnabled dayOfWeek }
    vendor { _id shop_name }
  }
}`;

const GO_LIVE_DATE = /^\d{4}-\d{2}-\d{2}$/;

function normalizeName(name) {
  return String(name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Read `goLiveDate` only when the feed actually sent the field. */
export function readGoLiveDate(customer) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return { present: false };
  if (!Object.prototype.hasOwnProperty.call(customer, 'goLiveDate')) return { present: false };
  const value = customer.goLiveDate;
  if (value == null || value === '') return { present: true, goLiveDate: null };
  if (typeof value === 'string' && GO_LIVE_DATE.test(value.trim())) {
    return { present: true, goLiveDate: value.trim() };
  }
  return { present: false };
}

export function parseDashboardCustomers(payload) {
  let data = payload;
  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    if (!trimmed.startsWith('[')) return [];
    try {
      data = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(data)) return [];
  return data.filter((row) => row && typeof row === 'object' && !Array.isArray(row));
}

/** HubSpot id first. A single same-state name match is the fallback. */
export function matchFeedCustomer(processor, customers) {
  if (!Array.isArray(customers)) return null;
  const id = String(processor?.hubspotId ?? '').trim();
  if (id) {
    const byId = customers.filter((customer) => String(customer?.hubspotId ?? '').trim() === id);
    if (byId.length === 1) return byId[0];
    if (byId.length > 1) return null;
  }
  const wanted = normalizeName(processor?.name);
  if (!wanted) return null;
  const byName = customers.filter((customer) => {
    if (normalizeName(customer?.name) !== wanted) return false;
    const feedState = String(customer?.state ?? '').trim().toUpperCase();
    const plantState = String(processor?.state ?? '').trim().toUpperCase();
    if (feedState && plantState && feedState !== plantState) return false;
    return true;
  });
  return byName.length === 1 ? byName[0] : null;
}

/**
 * Copy go-live dates from the dashboard feed onto customers.
 * A missing field leaves the stored date alone. Null clears it.
 */
export function applyGoLiveDates(processors, customers) {
  if (!Array.isArray(processors)) throw new Error('processors must be an array');
  let changed = false;
  const next = processors.map((processor) => {
    if (!processor || processor.status !== 'customer') return processor;
    const match = matchFeedCustomer(processor, customers);
    const read = readGoLiveDate(match);
    if (!read.present) return processor;
    const current = processor.goLiveDate ?? null;
    if (current === read.goLiveDate) return processor;
    changed = true;
    const copy = { ...processor };
    if (read.goLiveDate) copy.goLiveDate = read.goLiveDate;
    else delete copy.goLiveDate;
    return copy;
  });
  return { processors: next, changed };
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
export function applyPartnerPageLiveness(processors, liveBySlug, options = {}) {
  if (!Array.isArray(processors)) throw new Error('processors must be an array');
  if (!liveBySlug || typeof liveBySlug !== 'object') throw new Error('liveBySlug must be an object');
  const today = options.today;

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
    if (slugs.some((slug) => !isConfirmed(liveBySlug[slug]))) return processor;

    const dateArrived = goLiveHasArrived(processor.goLiveDate, today);
    const plantLive = dateArrived && slugs.some((slug) => liveBySlug[slug] === true);
    const facilities = Array.isArray(processor.partnerFacilities) ? processor.partnerFacilities : [];
    let facilityChanged = false;
    let updatedFacilities = facilities;
    if (facilities.length > 0) {
      updatedFacilities = facilities.map((facility) => {
        if (!facility || !facility.slug) return facility;
        const live = dateArrived && liveBySlug[facility.slug] === true;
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

function hasOpenCapacity(page) {
  const days = Array.isArray(page?.capacitySettings) ? page.capacitySettings : [];
  return days.some((day) => day && day.isEnabled === true);
}

/**
 * true when the record is enabled and a capacity weekday is on.
 * false when the API confirms there is no processor, the record is disabled,
 * or no capacity weekday is on.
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
  if (page.isEnabled !== true) return 'unknown';
  if (!hasOpenCapacity(page)) return false;
  return true;
}
