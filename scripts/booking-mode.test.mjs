import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bookingMode,
  formatPhoneLabel,
  liveBookingFacilities,
  showsOnlineScheduling,
  telDigits,
} from '../src/lib/bookingMode.mjs';

const customer = {
  name: 'Lawton Meat Processing',
  slug: 'lawton-meat-processing-lawton-ok',
  status: 'customer',
  phone: '(580) 353-6448',
  partnerPageLive: false,
};

test('a manual override keeps Local Cuts on the request form', () => {
  const held = {
    ...customer,
    slug: 'local-cuts-meat-company-zephyr-tx',
    partnerSlug: 'local-cuts-meat-company',
    partnerPageLive: true,
    partnerPageOverride: { live: false, reason: 'Billing starts January 1, 2027', until: '2027-01-01' },
  };
  assert.equal(bookingMode(held), 'onboarding');
  assert.equal(showsOnlineScheduling(held), true);
});

test('a customer with a live page keeps the direct booking link', () => {
  const live = { ...customer, partnerPageLive: true };
  assert.equal(bookingMode(live), 'direct');
  assert.equal(showsOnlineScheduling(live), true);
  assert.deepEqual(liveBookingFacilities(live).map((facility) => facility.slug), [
    'lawton-meat-processing-lawton-ok',
  ]);
});

test('a customer without a live page uses the onboarding form and stays in the filter', () => {
  assert.equal(bookingMode(customer), 'onboarding');
  assert.equal(showsOnlineScheduling(customer), true);
  assert.equal(showsOnlineScheduling({ ...customer, partnerPageLive: false }), true);
  assert.deepEqual(liveBookingFacilities(customer), []);
});

test('hasPartnerPage false stays an info request and the filter ignores partnerPageLive', () => {
  const optedOut = { ...customer, hasPartnerPage: false, partnerPageLive: true };
  assert.equal(bookingMode(optedOut), 'info');
  assert.equal(showsOnlineScheduling(optedOut), false);
  assert.equal(showsOnlineScheduling({ ...customer, partnerPageLive: false }), true);
  assert.equal(showsOnlineScheduling({ ...customer, partnerPageLive: true }), true);
});

test('prospects stay on the scheduling-request path and out of the filter', () => {
  const prospect = { ...customer, status: 'prospect', partnerPageLive: true };
  assert.equal(bookingMode(prospect), 'prospect');
  assert.equal(showsOnlineScheduling(prospect), false);
});

test('Weimer keeps a direct link only for facilities whose page is live', () => {
  const weimer = {
    slug: 'weimer-meats-bradenville-pa',
    status: 'customer',
    partnerPageLive: true,
    partnerFacilities: [
      { slug: 'weimer-meats-usda-bradenville-pa', label: 'USDA facility', partnerPageLive: false },
      { slug: 'weimer-meats-custom-new-alexandria-pa', label: 'Custom facility', partnerPageLive: true },
    ],
  };
  assert.equal(bookingMode(weimer), 'direct');
  assert.deepEqual(liveBookingFacilities(weimer), [
    { slug: 'weimer-meats-custom-new-alexandria-pa', label: 'Custom facility', partnerPageLive: true },
  ]);
});

test('phone links use digits only and a formatted label', () => {
  assert.equal(telDigits('(580) 353-6448'), '5803536448');
  assert.equal(telDigits('+1 618-833-5986'), '16188335986');
  assert.equal(formatPhoneLabel('(580) 353-6448'), '(580) 353-6448');
  assert.equal(formatPhoneLabel('+16188335986'), '(618) 833-5986');
  assert.equal(formatPhoneLabel('2074632645'), '(207) 463-2645');
});
