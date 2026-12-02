import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPartnerPageLiveness,
  customerFacilitySlugs,
  landingPageIsLive,
} from './partner-pages-lib.mjs';

const lawton = {
  slug: 'lawton-meat-processing-lawton-ok',
  status: 'customer',
  phone: '(580) 353-6448',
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

test('customer facility slugs follow partner facilities, then partnerSlug, then the directory slug', () => {
  assert.deepEqual(customerFacilitySlugs(weimer), [
    'weimer-meats-usda-bradenville-pa',
    'weimer-meats-custom-new-alexandria-pa',
  ]);
  assert.deepEqual(customerFacilitySlugs({ ...lawton, partnerSlug: 'lawton-custom' }), ['lawton-custom']);
  assert.deepEqual(customerFacilitySlugs(lawton), ['lawton-meat-processing-lawton-ok']);
  assert.deepEqual(customerFacilitySlugs(prospect), []);
});

test('a published page is live and a null page is not', () => {
  assert.equal(landingPageIsLive({ data: { landingPagePublicBySlug: { slug: 'flint' } } }), true);
  assert.equal(landingPageIsLive({ data: { landingPagePublicBySlug: null } }), false);
  assert.throws(() => landingPageIsLive({ errors: [{ message: 'nope' }] }));
});

test('the sync writes partnerPageLive per facility and leaves prospects alone', () => {
  const liveBySlug = {
    'lawton-meat-processing-lawton-ok': false,
    'weimer-meats-usda-bradenville-pa': false,
    'weimer-meats-custom-new-alexandria-pa': true,
  };
  const first = applyPartnerPageLiveness([lawton, weimer, prospect], liveBySlug);
  assert.equal(first.changed, true);
  assert.equal(first.processors[0].partnerPageLive, false);
  assert.equal(first.processors[1].partnerPageLive, true);
  assert.equal(first.processors[1].partnerFacilities[0].partnerPageLive, false);
  assert.equal(first.processors[1].partnerFacilities[1].partnerPageLive, true);
  assert.equal(first.processors[1].partnerFacilities[1].label, 'Custom facility');
  assert.equal(first.processors[2].partnerPageLive, undefined);
  assert.equal(first.processors[2], prospect);

  const second = applyPartnerPageLiveness(first.processors, liveBySlug);
  assert.equal(second.changed, false);
  assert.equal(second.processors[0], first.processors[0]);
});

test('a missing facility result refuses to update', () => {
  assert.throws(
    () => applyPartnerPageLiveness([lawton], {}),
    /missing landing-page result for lawton-meat-processing-lawton-ok/,
  );
});

test('a demoted plant drops a stale partnerPageLive flag', () => {
  const demoted = { ...lawton, status: 'prospect', partnerPageLive: true };
  const result = applyPartnerPageLiveness([demoted], {});
  assert.equal(result.changed, true);
  assert.equal(result.processors[0].partnerPageLive, undefined);
  assert.equal(result.processors[0].status, 'prospect');
});
