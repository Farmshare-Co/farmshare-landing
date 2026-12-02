/**
 * Schedule Online button mode.
 *
 * The Online scheduling filter is `showsOnlineScheduling` and stays tied to
 * customer status. `partnerPageLive` only chooses the button: a direct
 * partners link, or the onboarding request form.
 */

export function showsOnlineScheduling(processor) {
  return Boolean(processor) && processor.status === 'customer' && processor.hasPartnerPage !== false;
}

export function telDigits(phone) {
  return String(phone ?? '').replace(/\D/g, '');
}

/** Display label for a tap-to-call link. The href stays digits-only. */
export function formatPhoneLabel(phone) {
  const raw = String(phone ?? '').trim();
  const digits = telDigits(raw);
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 11 && digits.startsWith('1')) {
    const local = digits.slice(1);
    return `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}`;
  }
  return raw;
}

export function partnerBookingHref(slug) {
  return `https://partners.farmshare.co/processors/${slug}?ref=farmshare-directory`;
}

/** Calendar date in Denver, YYYY-MM-DD. */
export function denverToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Denver',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** No date means the plant is already live. A future Denver date is not. */
export function goLiveHasArrived(goLiveDate, now = new Date()) {
  if (goLiveDate == null || goLiveDate === '') return true;
  const today = typeof now === 'string' ? now : denverToday(now);
  return String(goLiveDate) <= today;
}

/** One entry per booking target. Multi-facility plants use partnerFacilities. */
export function bookingFacilities(processor) {
  const facilities = Array.isArray(processor?.partnerFacilities) ? processor.partnerFacilities : [];
  if (facilities.length > 0) {
    return facilities
      .filter((facility) => facility && facility.slug)
      .map((facility) => ({
        slug: facility.slug,
        label: facility.label || '',
        partnerPageLive: facility.partnerPageLive === true,
      }));
  }
  const slug = processor?.partnerSlug || processor?.slug;
  if (!slug) return [];
  return [{
    slug,
    label: '',
    partnerPageLive: processor?.partnerPageLive === true,
  }];
}

export function liveBookingFacilities(processor) {
  return bookingFacilities(processor).filter((facility) => facility.partnerPageLive);
}

/**
 * 'direct' — an enabled booking page, and the go-live date has arrived in
 * America/Denver. No go-live date means already live. A page with no open
 * days still qualifies, because farmers use it to join a waitlist.
 * 'onboarding' — customer still on the request form.
 * 'info' — customer explicitly opted out with hasPartnerPage false.
 * 'prospect' — not a customer.
 */
export function bookingMode(processor, now = new Date()) {
  if (!processor || processor.status !== 'customer') return 'prospect';
  if (processor.hasPartnerPage === false) return 'info';
  if (!goLiveHasArrived(processor.goLiveDate, now)) return 'onboarding';
  if (liveBookingFacilities(processor).length > 0) return 'direct';
  return 'onboarding';
}
