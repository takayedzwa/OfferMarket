// Legal-identity facts used in outbound email footers. Keep in sync with
// apps/web/src/lib/company.ts (the web source of truth) — the API cannot import
// from the web workspace.
export const EMAIL_COMPANY = {
  name: 'OfferMarket',
  legalName: 'Offermarket',
  kvk: '94632634',
} as const;

export function companyAddress(locale?: string | null): string {
  return locale === 'nl'
    ? 'Tulastraat 17, 3084BZ, Rotterdam, Nederland'
    : 'Tulastraat 17, 3084BZ, Rotterdam, Netherlands';
}
