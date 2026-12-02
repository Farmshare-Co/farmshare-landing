import React, { useEffect, useState } from 'react';
import { useParams, Link, Navigate } from 'react-router-dom';
import { MapPin, Calendar, ArrowLeft, ExternalLink, Globe, CheckCircle2, Send, Phone, Star, Clock, Map as MapIcon } from 'lucide-react';
import { processors, stateNames, showsPartnerBooking, type Processor } from '../data/processors';
import { processorAboutContent } from '../data/processorAboutContent';
import { displayLocation } from '../lib/listingPlace.mjs';
import { displayedProse } from '../lib/listingProse.mjs';
import {
  bookingFacilities,
  bookingMode,
  formatPhoneLabel,
  liveBookingFacilities,
  partnerBookingHref,
  telDigits,
} from '../lib/bookingMode.mjs';
import RequestSchedulingModal from '../components/RequestSchedulingModal';

function initialsFor(name: string): string {
  return name.split(' ').map(w => w[0]).filter(c => c && c.match(/[A-Z0-9]/i)).slice(0, 2).join('').toUpperCase();
}

function HeroLogo({ processor }: { processor: Processor }) {
  const [failed, setFailed] = useState(false);
  if (!processor.logo || failed) {
    return (
      <div className="w-24 h-24 mx-auto mb-6 rounded-xl bg-white/10 flex items-center justify-center">
        <span className="text-white font-bold text-3xl">{initialsFor(processor.name)}</span>
      </div>
    );
  }
  return (
    <img
      src={processor.logo}
      alt={processor.name}
      className="w-24 h-24 mx-auto mb-6 rounded-xl object-contain"
      onError={() => setFailed(true)}
    />
  );
}

interface ReviewItem { author: string; rating: number | null; text: string; relativeTime: string | null; }

function StarRow({ rating }: { rating: number }) {
  return (
    <div className="flex items-center gap-0.5 flex-shrink-0">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={`h-3.5 w-3.5 ${n <= Math.round(rating) ? 'fill-amber-400 text-amber-400' : 'text-stone-300'}`} />
      ))}
    </div>
  );
}

/** Live Google reviews for a listing, fetched from /api/reviews (edge-cached).
 *  Renders nothing until reviews load, and nothing if there are none. */
function GoogleReviews({ name, location, rating, count }: { name: string; location: string; rating?: number; count?: number }) {
  const [reviews, setReviews] = useState<ReviewItem[] | null>(null);
  const [apiRating, setApiRating] = useState<number | null>(rating ?? null);
  const [apiCount, setApiCount] = useState<number | null>(count ?? null);

  useEffect(() => {
    let cancelled = false;
    const qs = `name=${encodeURIComponent(name)}&location=${encodeURIComponent(location)}`;
    fetch(`/api/reviews?${qs}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { rating: number | null; userRatingCount: number | null; reviews: ReviewItem[] }) => {
        if (cancelled) return;
        setReviews(data.reviews || []);
        if (data.rating != null) setApiRating(data.rating);
        if (data.userRatingCount != null) setApiCount(data.userRatingCount);
      })
      .catch(() => { if (!cancelled) setReviews([]); });
    return () => { cancelled = true; };
  }, [name, location]);

  if (!reviews || reviews.length === 0) return null;

  return (
    <div className="mb-6">
      <div className="flex items-center gap-2 text-brand-green font-bold mb-3">
        <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
        Google reviews
        {apiRating != null && (
          <span className="text-sm font-normal text-stone-600">
            {apiRating.toFixed(1)}{apiCount != null ? ` · ${apiCount} reviews` : ''}
          </span>
        )}
      </div>
      <div className="space-y-3">
        {reviews.slice(0, 5).map((r, i) => (
          <div key={i} className="bg-brand-cream rounded-lg p-4">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="font-semibold text-stone-800 text-sm">{r.author}</span>
              {r.rating != null && <StarRow rating={r.rating} />}
            </div>
            {r.relativeTime && <div className="text-xs text-stone-400 mb-1">{r.relativeTime}</div>}
            <p className="text-sm text-stone-700 whitespace-pre-line">{r.text}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-stone-400 mt-2">Reviews from Google.</p>
    </div>
  );
}

const bookingCtaClass = 'bg-brand-orange text-white text-lg px-8 py-4 rounded-lg hover:bg-brand-yellow transition-colors inline-flex items-center font-bold';

function BookingCtas({ processor, variant, onOnboarding }: { processor: Processor; variant: 'hero' | 'footer'; onOnboarding: () => void }) {
  const live = liveBookingFacilities(processor);
  const unpublished = bookingFacilities(processor).filter((facility: { partnerPageLive: boolean }) => !facility.partnerPageLive);
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
        {live.map((facility: { slug: string; label: string }) => (
          <a
            key={facility.slug}
            href={partnerBookingHref(facility.slug)}
            target="_blank"
            rel="noopener noreferrer"
            className={bookingCtaClass}
          >
            <Calendar className="mr-2 h-5 w-5" />
            {facility.label
              ? (variant === 'hero' ? `Schedule — ${facility.label}` : `${facility.label} dates`)
              : (variant === 'hero' ? 'Schedule Online' : 'View Available Dates')}
            <ExternalLink className="ml-2 h-4 w-4" />
          </a>
        ))}
        {unpublished.map((facility: { slug: string; label: string }) => (
          <button
            key={facility.slug}
            type="button"
            onClick={onOnboarding}
            className={bookingCtaClass}
          >
            <Calendar className="mr-2 h-5 w-5" />
            {facility.label ? `Schedule Online — ${facility.label}` : 'Schedule Online'}
          </button>
        ))}
      </div>
    </div>
  );
}

function OnboardingCtas({ processor, onRequest, tone }: { processor: Processor; onRequest: () => void; tone: 'onGreen' | 'onWhite' }) {
  const digits = telDigits(processor.phone);
  const phoneClass = tone === 'onGreen'
    ? 'text-white/90 hover:text-white'
    : 'text-brand-green hover:text-brand-orange';
  return (
    <div className="flex flex-col items-center gap-3">
      <button type="button" onClick={onRequest} className={bookingCtaClass}>
        <Calendar className="mr-2 h-5 w-5" />
        Schedule Online
      </button>
      {digits && (
        <a href={`tel:${digits}`} className={`inline-flex items-center gap-1.5 text-sm font-semibold hover:underline ${phoneClass}`}>
          <Phone className="h-4 w-4" />
          Call {formatPhoneLabel(processor.phone)}
        </a>
      )}
    </div>
  );
}

function InfoRequestCtas({ processor, onRequest, tone }: { processor: Processor; onRequest: () => void; tone: 'onGreen' | 'onWhite' }) {
  const tel = processor.phone?.replace(/[^0-9+]/g, '');
  const phoneClass = tone === 'onGreen'
    ? 'border-2 border-white/70 text-white text-lg px-8 py-4 rounded-lg hover:bg-white/10 transition-colors inline-flex items-center font-bold'
    : 'border-2 border-brand-green text-brand-green text-lg px-8 py-4 rounded-lg hover:bg-brand-cream transition-colors inline-flex items-center font-bold';
  return (
    <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
      <button type="button" onClick={onRequest} className={bookingCtaClass}>
        <Send className="mr-2 h-5 w-5" />
        Request info
      </button>
      {tel && (
        <a href={`tel:${tel}`} className={phoneClass}>
          <Phone className="mr-2 h-5 w-5 flex-shrink-0" />
          <span className="text-left leading-tight">
            <span className="block text-xs font-semibold uppercase tracking-wide opacity-80">Contact this processor</span>
            <span className="whitespace-nowrap">{processor.phone}</span>
          </span>
        </a>
      )}
    </div>
  );
}

function ScheduleRequestButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={bookingCtaClass}>
      <Send className="mr-2 h-5 w-5" />
      Send scheduling request
    </button>
  );
}

export default function ProcessorDetail() {
  const { stateSlug: slug } = useParams<{ stateSlug: string }>();
  const processor = processors.find(p => p.slug === slug);
  const [requestIntent, setRequestIntent] = useState<'schedule' | 'info' | 'onboarding' | null>(null);

  useEffect(() => {
    if (!processor) return;

    // SEO title and meta
    const placeLabel = displayLocation(processor);
    const rawCity = placeLabel.split(',')[0].trim();
    const city = /^\d/.test(rawCity) ? '' : rawCity;
    const stateFull = stateNames[processor.state] || processor.state;
    document.title = `${processor.name} — Custom Meat Processor in ${city ? `${city}, ` : ''}${stateFull} | Farmshare`;

    const bookable = showsPartnerBooking(processor);
    const mode = bookingMode(processor);
    const liveSlug = liveBookingFacilities(processor)[0]?.slug;
    const metaDescription = document.querySelector('meta[name="description"]');
    if (metaDescription) {
      const action = bookable
        ? 'Book your harvest slot online with Farmshare — digital cut sheets, online scheduling, and order tracking.'
        : 'Request info through Farmshare, or contact the plant directly.';
      metaDescription.setAttribute('content',
        `${processor.name} in ${placeLabel}${processor.species.length > 0 ? ` processes ${processor.species.join(', ')}` : ''}. ${action}`
      );
    }

    // Inject LocalBusiness JSON-LD structured data
    const existingScript = document.querySelector('#processor-schema');
    if (existingScript) existingScript.remove();

    const schema = {
      "@context": "https://schema.org",
      "@type": "LocalBusiness",
      "name": processor.name,
      "description": bookable
        ? `${processor.name} is an independent custom meat processor in ${placeLabel} offering online scheduling and digital cut sheets through Farmshare.${processor.species.length > 0 ? ` Species processed: ${processor.species.join(', ')}.` : ''}`
        : `${processor.name} is an independent custom meat processor in ${placeLabel}.${processor.species.length > 0 ? ` Species processed: ${processor.species.join(', ')}.` : ''}`,
      "address": {
        "@type": "PostalAddress",
        "addressLocality": city || undefined,
        "addressRegion": stateFull,
        "addressCountry": "US"
      },
      "url": `https://farmshare.co/find-a-processor/${processor.slug}`,
      "image": processor.logo || "https://farmshare.co/og-image.png",
      ...(mode === 'direct' && liveSlug ? {
        "potentialAction": {
          "@type": "ReserveAction",
          "target": {
            "@type": "EntryPoint",
            "urlTemplate": `https://partners.farmshare.co/processors/${liveSlug}`,
            "actionPlatform": ["http://schema.org/DesktopWebPlatform", "http://schema.org/MobileWebPlatform"]
          },
          "result": {
            "@type": "Reservation",
            "name": "Harvest Appointment"
          }
        }
      } : {}),
      "makesOffer": processor.species.map(s => ({
        "@type": "Offer",
        "itemOffered": {
          "@type": "Service",
          "name": `${s} Processing`,
          "description": bookable
            ? `Custom ${s.toLowerCase()} processing with online scheduling and digital cut sheets`
            : `Custom ${s.toLowerCase()} processing`
        }
      }))
    };

    const script = document.createElement('script');
    script.id = 'processor-schema';
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify(schema);
    document.head.appendChild(script);

    return () => {
      const el = document.querySelector('#processor-schema');
      if (el) el.remove();
    };
  }, [processor]);

  if (!processor) {
    return <Navigate to="/find-a-processor" replace />;
  }

  const placeLabel = displayLocation(processor);
  const rawCity = placeLabel.split(',')[0].trim();
  const city = /^\d/.test(rawCity) ? '' : rawCity;
  const stateFull = stateNames[processor.state] || processor.state;
  const bookable = showsPartnerBooking(processor);
  const mode = bookingMode(processor);
  const infoRequest = mode === 'info';
  const content = processorAboutContent[processor.slug];
  const prose = displayedProse({
    description: processor.description,
    about: content?.about,
    editorialSummary: processor.editorialSummary,
  });

  return (
    <div className="min-h-screen bg-brand-cream">
      {/* Hero */}
      <section className="relative py-16 md:py-24 overflow-hidden bg-brand-green">
        <div className="container mx-auto px-4 relative">
          <div className="max-w-3xl mx-auto text-center">
            <HeroLogo processor={processor} />
            <h1 className="text-4xl md:text-5xl lg:text-6xl mb-4 leading-tight text-white font-roca tracking-tight">
              {processor.name}
            </h1>
            {content?.established && (
              <p className="text-brand-cream/60 text-sm font-medium mb-2">Est. {content.established}</p>
            )}
            <div className="flex flex-col items-center text-brand-cream/80 mb-6">
              <div className="flex items-center text-xl">
                <MapPin className="h-5 w-5 mr-2" />
                {placeLabel}
              </div>
              {processor.address && (
                <div className="text-sm text-brand-cream/60 mt-1">
                  {processor.address}{processor.zip ? `, ${processor.zip}` : ''}
                </div>
              )}
            </div>
            <div className="flex flex-wrap justify-center gap-2 mb-4">
              {processor.species.map(s => (
                <span key={s} className="bg-white/10 text-white text-sm font-bold px-3 py-1 rounded-full">
                  {s}
                </span>
              ))}
            </div>
            {processor.rating != null && (
              <div className="flex items-center justify-center gap-1.5 text-brand-cream/90 text-sm mb-8">
                <Star className="h-4 w-4 fill-brand-yellow text-brand-yellow" />
                <span className="font-bold">{processor.rating}</span>
                {processor.userRatingCount != null && (
                  <span className="text-brand-cream/60">({processor.userRatingCount} {processor.userRatingCount === 1 ? 'review' : 'reviews'})</span>
                )}
                {processor.businessStatus === 'CLOSED_PERMANENTLY' && (
                  <span className="ml-3 bg-red-500/20 text-red-200 text-xs font-bold px-2 py-0.5 rounded-full">Permanently closed</span>
                )}
                {processor.businessStatus === 'CLOSED_TEMPORARILY' && (
                  <span className="ml-3 bg-amber-500/20 text-amber-200 text-xs font-bold px-2 py-0.5 rounded-full">Temporarily closed</span>
                )}
              </div>
            )}
            {mode === 'direct' ? (
              <BookingCtas processor={processor} variant="hero" onOnboarding={() => setRequestIntent('onboarding')} />
            ) : mode === 'onboarding' ? (
              <OnboardingCtas processor={processor} onRequest={() => setRequestIntent('onboarding')} tone="onGreen" />
            ) : infoRequest ? (
              <InfoRequestCtas processor={processor} onRequest={() => setRequestIntent('info')} tone="onGreen" />
            ) : (
              <ScheduleRequestButton onClick={() => setRequestIntent('schedule')} />
            )}
          </div>
        </div>
      </section>

      {/* Content */}
      <section className="py-12">
        <div className="container mx-auto px-4">
          <div className="max-w-3xl mx-auto">
            <Link
              to="/find-a-processor"
              className="inline-flex items-center text-brand-green font-medium hover:text-brand-orange transition-colors mb-8"
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to All Processors
            </Link>

            <div className="bg-white rounded-lg shadow-md p-8 mb-8">
              <h2 className="text-2xl font-roca text-brand-green mb-4">
                About {processor.name}
              </h2>

              {prose ? (
                <p className="text-stone-700 mb-6">{prose}</p>
              ) : (
                <p className="text-stone-700 mb-6">
                  {processor.name} is an independent custom meat processor located in {city ? `${city}, ` : ''}{stateFull}.{processor.species.length > 0 ? ` They process ${processor.species.join(', ').replace(/, ([^,]*)$/, ' and $1')}` : ''}{bookable ? ' They offer online scheduling and digital cut sheets through Farmshare' : ''}.
                </p>
              )}

              {/* Certifications */}
              {content?.certifications && content.certifications.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-6">
                  {content.certifications.map(cert => (
                    <span key={cert} className="bg-brand-green/10 text-brand-green text-xs font-bold px-3 py-1 rounded-full">
                      {cert}
                    </span>
                  ))}
                </div>
              )}

              {/* Highlights */}
              {content?.highlights && content.highlights.length > 0 && (
                <div className="mb-6">
                  <ul className="space-y-2">
                    {content.highlights.map(h => (
                      <li key={h} className="flex items-start gap-2 text-stone-700 text-sm">
                        <CheckCircle2 className="h-4 w-4 text-brand-orange mt-0.5 flex-shrink-0" />
                        {h}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Visit Website / Contact Info */}
              {(content?.website || processor.website || processor.phone || processor.googleMapsUri) && (
                <div className="mb-6 flex flex-wrap gap-2">
                  {(content?.website || processor.website) && (
                    <a
                      href={content?.website || processor.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 bg-brand-cream rounded-lg text-brand-green font-medium hover:text-brand-orange transition-colors"
                    >
                      <Globe className="h-4 w-4" />
                      Visit Website
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {!bookable && processor.phone && (
                    <a
                      href={`tel:${processor.phone.replace(/[^0-9+]/g, '')}`}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-brand-cream rounded-lg text-brand-green font-medium hover:text-brand-orange transition-colors"
                    >
                      <Phone className="h-4 w-4" />
                      {processor.phone}
                    </a>
                  )}
                  {processor.googleMapsUri && (
                    <a
                      href={processor.googleMapsUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 bg-brand-cream rounded-lg text-brand-green font-medium hover:text-brand-orange transition-colors"
                    >
                      <MapIcon className="h-4 w-4" />
                      View on Google Maps
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}

              {/* Hours */}
              {processor.hours && processor.hours.length > 0 && (
                <div className="mb-6 bg-brand-cream rounded-lg p-4">
                  <div className="flex items-center gap-2 text-brand-green font-bold mb-2">
                    <Clock className="h-4 w-4" />
                    Hours
                  </div>
                  <ul className="text-sm text-stone-700 space-y-0.5">
                    {processor.hours.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Google reviews (live, edge-cached) */}
              <GoogleReviews name={processor.name} location={placeLabel} rating={processor.rating} count={processor.userRatingCount} />

              {bookable ? (
                <>
                  <h3 className="text-lg font-bold text-brand-green mb-3">What You Get with Farmshare</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                    <div className="bg-brand-cream rounded-lg p-4 text-center">
                      <Calendar className="h-8 w-8 text-brand-orange mx-auto mb-2" />
                      <p className="font-bold text-stone-800 text-sm">Online Scheduling</p>
                      <p className="text-stone-600 text-sm">Book your harvest slot from your phone</p>
                    </div>
                    <div className="bg-brand-cream rounded-lg p-4 text-center">
                      <svg className="h-8 w-8 text-brand-orange mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                      <p className="font-bold text-stone-800 text-sm">Digital Cut Sheets</p>
                      <p className="text-stone-600 text-sm">Submit your cutting instructions online</p>
                    </div>
                    <div className="bg-brand-cream rounded-lg p-4 text-center">
                      <svg className="h-8 w-8 text-brand-orange mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
                      <p className="font-bold text-stone-800 text-sm">Order Updates</p>
                      <p className="text-stone-600 text-sm">Text & email updates on your order</p>
                    </div>
                  </div>
                </>
              ) : infoRequest ? (
                <div className="bg-brand-cream rounded-lg p-5 mb-6">
                  <h3 className="text-lg font-bold text-brand-green mb-2">Request info about {processor.name}</h3>
                  <p className="text-stone-700 text-sm mb-2">
                    Send an info request and Farmshare will follow up within 1–2 business days.
                  </p>
                  {processor.phone && (
                    <p className="text-stone-700 text-sm mb-2">
                      Contact this processor at{' '}
                      <a href={`tel:${processor.phone.replace(/[^0-9+]/g, '')}`} className="text-brand-green font-semibold hover:underline">
                        {processor.phone}
                      </a>
                      .
                    </p>
                  )}
                  <p className="text-stone-600 text-sm mb-0">
                    Need to book right now?{' '}
                    <Link to="/find-a-processor?online=true" className="text-brand-green font-semibold hover:underline">
                      See processors with online scheduling →
                    </Link>
                  </p>
                </div>
              ) : (
                <div className="bg-brand-cream rounded-lg p-5 mb-6">
                  <h3 className="text-lg font-bold text-brand-green mb-2">Want to book with {processor.name}?</h3>
                  <p className="text-stone-700 text-sm mb-2">
                    Send us your request and we'll get back to you within 1–2 business days.
                  </p>
                  <p className="text-stone-600 text-sm mb-0">
                    Need to book right now?{' '}
                    <Link to="/find-a-processor?online=true" className="text-brand-green font-semibold hover:underline">
                      See processors with online scheduling →
                    </Link>
                  </p>
                </div>
              )}

              <div className="text-center">
                {mode === 'direct' ? (
                  <BookingCtas processor={processor} variant="footer" onOnboarding={() => setRequestIntent('onboarding')} />
                ) : mode === 'onboarding' ? (
                  <OnboardingCtas processor={processor} onRequest={() => setRequestIntent('onboarding')} tone="onWhite" />
                ) : infoRequest ? (
                  <InfoRequestCtas processor={processor} onRequest={() => setRequestIntent('info')} tone="onWhite" />
                ) : (
                  <ScheduleRequestButton onClick={() => setRequestIntent('schedule')} />
                )}
              </div>
            </div>

            {/* SEO Content */}
            <div className="bg-white rounded-lg shadow-md p-8">
              <h2 className="text-2xl font-roca text-brand-green mb-4">
                Custom Meat Processing in {city ? `${city}, ` : ''}{stateFull}
              </h2>
              <p className="text-stone-700 mb-4">
                Looking for a meat processor {city ? `near ${city}, ${stateFull}` : `in ${stateFull}`}? {processor.name} offers custom {processor.species.length > 0 ? `${processor.species.join(', ').replace(/, ([^,]*)$/, ' and $1').toLowerCase()} ` : ''}processing{bookable ? ' with modern tools that make the experience easier for farmers and ranchers' : ' for farmers and ranchers in the region'}.
              </p>
              {mode === 'direct' ? (
                <p className="text-stone-700 mb-4">
                  Instead of playing phone tag to book a harvest slot, you can schedule online through Farmshare. Submit your cut sheet digitally from your phone—no more handwriting instructions on paper. And you'll get automatic text and email updates on your order status from drop-off to pickup.
                </p>
              ) : mode === 'onboarding' ? (
                <p className="text-stone-700 mb-4">
                  Schedule Online sends your preferred dates to Farmshare. The team handles the request with {processor.name} while the plant's online calendar is being set up.{processor.phone ? ` You can also call the plant at ${formatPhoneLabel(processor.phone)}.` : ''}
                </p>
              ) : infoRequest ? (
                <p className="text-stone-700 mb-4">
                  Request info about {processor.name} and Farmshare will follow up.{processor.phone ? ` You can also contact this processor at ${processor.phone}.` : ''}
                </p>
              ) : (
                <p className="text-stone-700 mb-4">
                  {processor.name} isn't on the Farmshare network yet — bookings still happen by phone or in person. If you'd like to see them offer online scheduling, digital cut sheets, and order updates, request it above and we'll reach out on your behalf.
                </p>
              )}
              <p className="text-stone-700">
                Browse more processors in <Link to={`/find-a-processor/${stateFull.toLowerCase().replace(/\s+/g, '-')}`} className="text-brand-orange font-bold hover:underline">{stateFull}</Link> or view <Link to="/find-a-processor" className="text-brand-orange font-bold hover:underline">all processors</Link> in the Farmshare network.
              </p>
            </div>
          </div>
        </div>
      </section>

      <RequestSchedulingModal
        open={requestIntent !== null}
        onClose={() => setRequestIntent(null)}
        processorSlug={processor.slug}
        processorName={processor.name}
        intent={requestIntent ?? 'schedule'}
        processorPhone={processor.phone}
      />
    </div>
  );
}
