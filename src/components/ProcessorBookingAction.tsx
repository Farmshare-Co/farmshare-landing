import { Calendar, ChevronRight, Phone, Send } from 'lucide-react';
import type { Processor } from '../data/processors';
import {
  bookingMode,
  formatPhoneLabel,
  liveBookingFacilities,
  partnerBookingHref,
  telDigits,
} from '../lib/bookingMode.mjs';

export type RequestIntent = 'schedule' | 'info' | 'onboarding';

interface Props {
  processor: Processor;
  onRequest: (processor: Processor, intent: RequestIntent) => void;
  size?: 'card' | 'map';
}

export default function ProcessorBookingAction({ processor, onRequest, size = 'card' }: Props) {
  const mode = bookingMode(processor);
  const compact = size === 'map';
  const primary = compact
    ? 'flex w-full items-center justify-between text-xs font-semibold rounded-md px-2 py-1.5 bg-brand-green text-white hover:bg-brand-green/90 transition-colors'
    : 'flex w-full items-center justify-between text-sm font-semibold rounded-lg px-3 py-2 shadow-sm bg-brand-green text-white hover:bg-brand-green/90 transition-colors';
  const secondary = compact
    ? 'flex w-full items-center justify-between text-xs font-semibold rounded-md px-2 py-1.5 bg-stone-100 text-stone-700 hover:bg-stone-200 transition-colors'
    : 'flex w-full items-center justify-between text-sm rounded-lg px-3 py-2 bg-stone-100 text-stone-600 hover:bg-stone-200 transition-colors';
  const icon = compact ? 'h-3 w-3' : 'h-4 w-4';
  const phoneDigits = telDigits(processor.phone);
  const phoneLabel = formatPhoneLabel(processor.phone);

  if (mode === 'direct') {
    const target = liveBookingFacilities(processor)[0];
    return (
      <a
        href={partnerBookingHref(target.slug)}
        target="_blank"
        rel="noopener noreferrer"
        className={primary}
      >
        <span className="inline-flex items-center">
          <Calendar className={`${icon} mr-1.5`} />
          Schedule Online
        </span>
        <ChevronRight className={icon} />
      </a>
    );
  }

  if (mode === 'onboarding') {
    return (
      <div>
        <button
          type="button"
          onClick={() => onRequest(processor, 'onboarding')}
          className={primary}
        >
          <span className="inline-flex items-center">
            <Calendar className={`${icon} mr-1.5`} />
            Schedule Online
          </span>
          <ChevronRight className={icon} />
        </button>
        {phoneDigits && (
          <a
            href={`tel:${phoneDigits}`}
            className={`mt-2 inline-flex items-center gap-1 font-semibold text-brand-green hover:underline ${compact ? 'text-[11px]' : 'text-xs'}`}
          >
            <Phone className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
            Call {phoneLabel}
          </a>
        )}
      </div>
    );
  }

  const intent: RequestIntent = mode === 'info' ? 'info' : 'schedule';
  const label = mode === 'info' ? 'Request info' : 'Send scheduling request';
  return (
    <button type="button" onClick={() => onRequest(processor, intent)} className={secondary}>
      <span className="inline-flex items-center">
        <Send className={`${icon} mr-1.5`} />
        {label}
      </span>
      <ChevronRight className={icon} />
    </button>
  );
}
