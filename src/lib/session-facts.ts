/**
 * Single source of truth for session facts supplied by Lise (Dec 2026). Used by the site (service pages, services index, /book) AND the Worker
 * (format rule, emails), so a price/duration/format can never disagree between two places. Prices are base session prices in CAD.
 * The 20% deposit is STAGED COPY ONLY — no payment is taken by the site (see docs/BOOKING-DEPOSITS.md).
 */
export type SessionService = 'reiki' | 'eft' | 'tarot';
export type SessionFormat = 'in-person' | 'virtual';

export const DEPOSIT_RATE = 0.2;
export const CANCELLATION_HOURS = 48;
export const AVAILABILITY = 'Evenings and weekends only (Windsor local time)';

export const SESSION_FACTS: Record<SessionService, { price: number; duration: string; durationShort: string; formats: SessionFormat[]; formatLabel: string }> = {
  reiki: { price: 75, duration: '60 minutes', durationShort: '60 min', formats: ['in-person'], formatLabel: 'In person only (Windsor, Ontario)' },
  eft: { price: 65, duration: '60 minutes', durationShort: '60 min', formats: ['in-person', 'virtual'], formatLabel: 'In person or virtual' },
  tarot: { price: 70, duration: 'Typically 40–60 minutes — the full hour is reserved', durationShort: '40–60 min', formats: ['in-person', 'virtual'], formatLabel: 'In person or virtual' },
};

export const deposit = (s: SessionService) => Math.round(SESSION_FACTS[s].price * DEPOSIT_RATE);
export const money = (n: number) => `$${n} CAD`;
export const priceLabel = (s: SessionService) => money(SESSION_FACTS[s].price);
export const depositLabel = (s: SessionService) => `${money(deposit(s))} (20% of ${money(SESSION_FACTS[s].price)})`;
/** e.g. "60 min · $75 CAD · In person only" */
export const factLine = (s: SessionService) => `${SESSION_FACTS[s].durationShort} · ${priceLabel(s)} · ${SESSION_FACTS[s].formats.length === 1 ? 'In person only' : 'In person or virtual'}`;
/** Formats a visitor may request for a service ('unsure' allows both; Reiki is in person only). */
export const allowedFormats = (service: string): SessionFormat[] => (service in SESSION_FACTS ? SESSION_FACTS[service as SessionService].formats : ['in-person', 'virtual']);
