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

function overrideForcesOff(processor) {
  return processor?.partnerPageOverride?.live === false;
}

/** One entry per booking target. Multi-facility plants use partnerFacilities. */
export function bookingFacilities(processor) {
  const forcedOff = overrideForcesOff(processor);
  const facilities = Array.isArray(processor?.partnerFacilities) ? processor.partnerFacilities : [];
  if (facilities.length > 0) {
    return facilities
      .filter((facility) => facility && facility.slug)
      .map((facility) => ({
        slug: facility.slug,
        label: facility.label || '',
        partnerPageLive: forcedOff ? false : facility.partnerPageLive === true,
      }));
  }
  const slug = processor?.partnerSlug || processor?.slug;
  if (!slug) return [];
  return [{
    slug,
    label: '',
    partnerPageLive: forcedOff ? false : processor?.partnerPageLive === true,
  }];
}

export function liveBookingFacilities(processor) {
  return bookingFacilities(processor).filter((facility) => facility.partnerPageLive);
}

/**
 * 'direct' — at least one facility has a published partners page.
 * 'onboarding' — customer whose calendars are not published yet.
 * 'info' — customer explicitly opted out with hasPartnerPage false.
 * 'prospect' — not a customer.
 */
export function bookingMode(processor) {
  if (!processor || processor.status !== 'customer') return 'prospect';
  if (processor.hasPartnerPage === false) return 'info';
  if (liveBookingFacilities(processor).length > 0) return 'direct';
  return 'onboarding';
}
