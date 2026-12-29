// Locale-aware public URLs for outbound email links. OfferMarket uses
// domain-based locale routing (offermarket.eu → en, offermarket.nl → nl), so
// links cannot be built from a single FRONTEND_URL. Dedicated env vars make
// the mapping explicit in every environment; production falls back to the
// canonical domains, dev to the *.localhost subdomains.

const DEV_BASE: Record<'en' | 'nl', string> = {
  en: 'http://offermarket.localhost:3000',
  nl: 'http://offermarket-nl.localhost:3000',
};

const PROD_BASE: Record<'en' | 'nl', string> = {
  en: 'https://offermarket.eu',
  nl: 'https://offermarket.nl',
};

export function frontendBaseUrlForLocale(locale?: string | null): string {
  const loc = locale === 'nl' ? 'nl' : 'en';
  const configured =
    loc === 'nl' ? process.env.FRONTEND_URL_NL : process.env.FRONTEND_URL_EN;
  const fallback = process.env.NODE_ENV === 'production' ? PROD_BASE[loc] : DEV_BASE[loc];
  return (configured?.trim() || fallback).replace(/\/+$/, '');
}

/**
 * Public base URL of the API (including the /api/v1 prefix), used for the
 * RFC 8058 one-click unsubscribe target. Configure API_PUBLIC_URL in prod.
 */
export function apiPublicBaseUrl(): string {
  const fallback =
    process.env.NODE_ENV === 'production'
      ? 'https://api.offermarket.eu/api/v1'
      : 'http://localhost:3001/api/v1';
  return (process.env.API_PUBLIC_URL?.trim() || fallback).replace(/\/+$/, '');
}
