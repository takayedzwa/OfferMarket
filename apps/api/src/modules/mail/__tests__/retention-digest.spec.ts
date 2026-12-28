import {
  RetentionDigestData,
  RetentionDigestLinks,
  renderRetentionDigestEmail,
} from '../templates/retention-digest';

const links: RetentionDigestLinks = {
  dashboardUrl: 'https://offermarket.nl/dashboard/worker',
  profileEditUrl: 'https://offermarket.nl/profile/edit',
  preferencesUrl: 'https://offermarket.nl/email-preferences?token=tok',
  unsubscribeUrl: 'https://offermarket.nl/email-preferences?token=tok',
  privacyUrl: 'https://offermarket.nl/privacy',
};

const base: RetentionDigestData = {
  cadence: 'weekly',
  firstName: 'Alex',
  periodStart: '2026-12-21T00:00:00.000Z',
  periodEnd: '2026-12-27T23:59:59.000Z',
  uniqueViewers: 7,
  viewersGated: false,
  gatedReason: null,
  offersReceived: 2,
  offersAwaitingResponse: 1,
  nudgeScore: 65,
  nudgeComplete: false,
  nudgeGaps: [],
  includeNudge: false,
};

describe('renderRetentionDigestEmail', () => {
  it('renders the factual English weekly email without a nudge', () => {
    const email = renderRetentionDigestEmail(base, 'en', links);

    expect(email.subject).toBe('Your week on OfferMarket');
    expect(email.text).toContain('7 employers viewed your profile');
    expect(email.text).toContain('You received 2 new offer(s)');
    expect(email.text).toContain('Profile completeness: 65%');
    expect(email.text).toContain(links.dashboardUrl);
    expect(email.text).not.toContain('Complete your profile');
    expect(email.html).toContain('OfferMarket');
    expect(email.html).toContain(links.dashboardUrl);
    expect(email.html).not.toContain('A stronger profile');
  });

  it('renders the Dutch monthly email', () => {
    const email = renderRetentionDigestEmail(
      { ...base, cadence: 'monthly' },
      'nl',
      links,
    );

    expect(email.subject).toBe('Je maand op OfferMarket');
    expect(email.text).toContain('7 werkgevers bekeken je profiel');
    expect(email.text).toContain('Profielvolledigheid: 65%');
  });

  it('does not expose a viewer count for SELECTED_COMPANIES', () => {
    const email = renderRetentionDigestEmail(
      {
        ...base,
        uniqueViewers: null,
        viewersGated: true,
        gatedReason: 'SELECTED_COMPANIES',
        selectedCompanyCount: 3,
      },
      'en',
      links,
    );

    expect(email.text).toContain('3 companies you selected');
    expect(email.text).not.toContain('7 employers');
  });

  it('renders the opt-in nudge block and CTA', () => {
    const email = renderRetentionDigestEmail(
      {
        ...base,
        includeNudge: true,
        nudgeGaps: [{ code: 'skills', current: 2, target: 5 }],
      },
      'en',
      links,
    );

    expect(email.text).toContain('Add 3 more skills');
    expect(email.text).toContain('Complete your profile');
    expect(email.html).toContain('Complete your profile');
    expect(email.html).toContain(links.profileEditUrl);
  });

  it('omits the nudge when the profile is complete', () => {
    const email = renderRetentionDigestEmail(
      { ...base, includeNudge: true, nudgeScore: 100, nudgeComplete: true },
      'en',
      links,
    );

    expect(email.text).toContain('Your profile is complete');
    expect(email.text).not.toContain('Complete your profile');
  });

  it('escapes user-provided names in HTML', () => {
    const email = renderRetentionDigestEmail(
      { ...base, firstName: '<b>Alex</b>' },
      'en',
      links,
    );

    expect(email.html).toContain('&lt;b&gt;Alex&lt;/b&gt;');
    expect(email.html).not.toContain('<b>Alex</b>');
  });
});
