import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGoLiveDates,
  applyPartnerPageLiveness,
  bookingPageStatus,
  customerFacilitySlugs,
} from './partner-pages-lib.mjs';

const lawton = {
  slug: 'lawton-meat-processing-lawton-ok',
  status: 'customer',
  phone: '(580) 353-6448',
};

const oneSixty = {
  name: 'One Sixty Processing | 160 Processing',
  slug: 'one-sixty-processing-160-processing-shawnee-ok',
  status: 'customer',
  partnerSlug: 'one-sixty-processing-shawnee-ok',
  partnerPageLive: true,
};

const weimer = {
  slug: 'weimer-meats-bradenville-pa',
  status: 'customer',
  partnerSlug: 'weimer-meats-usda-bradenville-pa',
  partnerFacilities: [
    { slug: 'weimer-meats-usda-bradenville-pa', label: 'USDA facility' },
    { slug: 'weimer-meats-custom-new-alexandria-pa', label: 'Custom facility' },
  ],
};

const prospect = { slug: 'some-prospect', status: 'prospect' };

const oneSixtyPayload = {
  data: {
    processingPartnersOne: {
      slug: 'one-sixty-processing-shawnee-ok',
      isEnabled: true,
      capacitySettings: [{ isEnabled: true, dayOfWeek: 'monday' }],
      vendor: { _id: 'vendor-1', shop_name: 'One Sixty Processing' },
    },
  },
};

test('customer facility slugs follow partner facilities, then partnerSlug, then the directory slug', () => {
  assert.deepEqual(customerFacilitySlugs(weimer), [
    'weimer-meats-usda-bradenville-pa',
    'weimer-meats-custom-new-alexandria-pa',
  ]);
  assert.deepEqual(customerFacilitySlugs(oneSixty), ['one-sixty-processing-shawnee-ok']);
  assert.deepEqual(customerFacilitySlugs(lawton), ['lawton-meat-processing-lawton-ok']);
  assert.deepEqual(customerFacilitySlugs(prospect), []);
});

test('One Sixty is live from the booking query even without a marketing landing page', () => {
  assert.equal(bookingPageStatus(oneSixtyPayload), true);
  assert.equal(bookingPageStatus({ data: { processingPartnersOne: null } }), false);
  assert.equal(bookingPageStatus({ errors: [{ message: 'nope' }] }), 'unknown');
  assert.equal(bookingPageStatus({ data: { landingPagePublicBySlug: null } }), 'unknown');
});

test('a disabled booking record counts as no page', () => {
  assert.equal(bookingPageStatus({
    data: {
      processingPartnersOne: {
        slug: 'triple-c-meats-anna-il',
        isEnabled: false,
        capacitySettings: [{ isEnabled: true, dayOfWeek: 'monday' }],
        vendor: { _id: 'vendor-triple', shop_name: 'Triple C Meats' },
      },
    },
  }), false);
});

test('an enabled record with no open capacity weekday counts as no page', () => {
  assert.equal(bookingPageStatus({
    data: {
      processingPartnersOne: {
        slug: 'busy-bones-butcher-cozad-ne',
        isEnabled: true,
        capacitySettings: [{ isEnabled: false, dayOfWeek: 'monday' }],
        vendor: { _id: 'vendor-busy', shop_name: 'Busy Bones Butcher' },
      },
    },
  }), false);
});

test('a future go-live date keeps the request form, and a passed date flips to the direct link', () => {
  const localCuts = {
    slug: 'local-cuts-meat-company-zephyr-tx',
    status: 'customer',
    partnerSlug: 'local-cuts-meat-company',
    partnerPageLive: true,
    goLiveDate: '2027-01-01',
  };
  const held = applyPartnerPageLiveness([localCuts], {
    'local-cuts-meat-company': true,
  }, { today: '2026-12-02' });
  assert.equal(held.processors[0].partnerPageLive, false);
  assert.equal(held.processors[0].goLiveDate, '2027-01-01');

  const opened = applyPartnerPageLiveness(held.processors, {
    'local-cuts-meat-company': true,
  }, { today: '2027-01-01' });
  assert.equal(opened.processors[0].partnerPageLive, true);
});

test('the dashboard go-live date wins and a missing field leaves the seed alone', () => {
  const seeded = {
    slug: 'local-cuts-meat-company-zephyr-tx',
    name: 'Local Cuts Meat Company',
    state: 'TX',
    status: 'customer',
    hubspotId: '23216153006',
    goLiveDate: '2027-01-01',
  };
  const fromFeed = applyGoLiveDates([seeded], [{
    hubspotId: '23216153006',
    name: 'Different Display Name',
    state: 'TX',
    goLiveDate: '2027-03-01',
  }]);
  assert.equal(fromFeed.processors[0].goLiveDate, '2027-03-01');

  const oldFeed = applyGoLiveDates(fromFeed.processors, [{
    hubspotId: '23216153006',
    name: 'Local Cuts Meat Company',
    state: 'TX',
  }]);
  assert.equal(oldFeed.changed, false);
  assert.equal(oldFeed.processors[0].goLiveDate, '2027-03-01');

  const cleared = applyGoLiveDates(oldFeed.processors, [{
    hubspotId: '23216153006',
    name: 'Local Cuts Meat Company',
    goLiveDate: null,
  }]);
  assert.equal(cleared.processors[0].goLiveDate, undefined);
});

test('the sync writes partnerPageLive per facility and leaves prospects alone', () => {
  const liveBySlug = {
    'lawton-meat-processing-lawton-ok': false,
    'weimer-meats-usda-bradenville-pa': true,
    'weimer-meats-custom-new-alexandria-pa': true,
  };
  const first = applyPartnerPageLiveness([lawton, weimer, prospect], liveBySlug);
  assert.equal(first.changed, true);
  assert.equal(first.processors[0].partnerPageLive, false);
  assert.equal(first.processors[1].partnerPageLive, true);
  assert.equal(first.processors[1].partnerFacilities[0].partnerPageLive, true);
  assert.equal(first.processors[1].partnerFacilities[1].partnerPageLive, true);
  assert.equal(first.processors[1].partnerFacilities[1].label, 'Custom facility');
  assert.equal(first.processors[2].partnerPageLive, undefined);
  assert.equal(first.processors[2], prospect);

  const second = applyPartnerPageLiveness(first.processors, liveBySlug);
  assert.equal(second.changed, false);
  assert.equal(second.processors[0], first.processors[0]);
});

test('an unknown booking result keeps a working direct link', () => {
  const result = applyPartnerPageLiveness([oneSixty], {
    'one-sixty-processing-shawnee-ok': 'unknown',
  });
  assert.equal(result.changed, false);
  assert.equal(result.processors[0], oneSixty);
  assert.equal(result.processors[0].partnerPageLive, true);
});

test('a missing facility result keeps the current flag', () => {
  const current = { ...lawton, partnerPageLive: false };
  const result = applyPartnerPageLiveness([current], {});
  assert.equal(result.changed, false);
  assert.equal(result.processors[0], current);
});

test('a demoted plant drops a stale partnerPageLive flag', () => {
  const demoted = { ...lawton, status: 'prospect', partnerPageLive: true };
  const result = applyPartnerPageLiveness([demoted], {});
  assert.equal(result.changed, true);
  assert.equal(result.processors[0].partnerPageLive, undefined);
  assert.equal(result.processors[0].status, 'prospect');
});
