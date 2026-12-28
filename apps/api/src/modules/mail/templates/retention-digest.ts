import { translateEmail } from '../../../i18n/email';
import { companyAddress, EMAIL_COMPANY } from '../../../common/company';
import { escapeHtml, RenderedEmail } from '../email-renderer';

// ============================================================================
// RETENTION DIGEST EMAIL TEMPLATE
// ----------------------------------------------------------------------------
// Pure, locale-aware HTML + plain-text renderer for the worker digest. The
// factual stats are always present; the profile-tips nudge block is rendered
// only when `includeNudge` is true (which requires RETENTION_DIGEST consent).
//
// Privacy rules are enforced by the caller's data shape:
//   - `uniqueViewers` is null when gated (below threshold / selected companies);
//   - no employer identity is ever passed in;
//   - the nudge gap list excludes work authorization and profile visibility.
//
// All interpolated text is escaped. The subject is static/localized, so there
// is no header-injection surface.
// ============================================================================

export type DigestCadence = 'weekly' | 'monthly';
export type DigestGatedReason = 'BELOW_THRESHOLD' | 'SELECTED_COMPANIES' | 'HIDDEN';

export interface RetentionDigestGap {
  code: string;
  current?: number;
  target?: number;
}

export interface RetentionDigestData {
  cadence: DigestCadence;
  firstName?: string | null;
  periodStart: string;
  periodEnd: string;
  uniqueViewers: number | null;
  viewersGated: boolean;
  gatedReason: DigestGatedReason | null;
  selectedCompanyCount?: number;
  offersReceived: number;
  offersAwaitingResponse: number;
  nudgeScore: number;
  nudgeComplete: boolean;
  nudgeGaps: RetentionDigestGap[];
  includeNudge: boolean;
}

export interface RetentionDigestLinks {
  dashboardUrl: string;
  profileEditUrl: string;
  preferencesUrl: string;
  unsubscribeUrl: string;
  privacyUrl: string;
}

function formatDate(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === 'nl' ? 'nl-NL' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    // Period boundaries are Amsterdam-local; never let the server's timezone
    // shift the displayed day.
    timeZone: 'Europe/Amsterdam',
  }).format(date);
}

function viewsSentence(data: RetentionDigestData, locale: string): string {
  if (data.gatedReason === 'HIDDEN') return translateEmail('retention.views_hidden', locale);
  if (data.gatedReason === 'SELECTED_COMPANIES') {
    return translateEmail('retention.views_selected', locale, {
      count: data.selectedCompanyCount ?? 0,
    });
  }
  if (data.viewersGated || data.uniqueViewers === null) {
    return translateEmail('retention.views_few', locale);
  }
  if (data.uniqueViewers === 0) return translateEmail('retention.views_zero', locale);
  return translateEmail('retention.views_count', locale, { count: data.uniqueViewers });
}

function preheaderViews(data: RetentionDigestData, locale: string): string {
  if (data.gatedReason === 'HIDDEN') {
    return translateEmail('retention.preheader_views_hidden', locale);
  }
  if (data.gatedReason === 'SELECTED_COMPANIES') {
    return translateEmail('retention.preheader_views_selected', locale);
  }
  if (data.viewersGated || data.uniqueViewers === null) {
    return translateEmail('retention.preheader_views_few', locale);
  }
  if (data.uniqueViewers === 0) {
    return translateEmail('retention.preheader_views_zero', locale);
  }
  return translateEmail('retention.preheader_views_count', locale, {
    count: data.uniqueViewers,
  });
}

function gapLabel(gap: RetentionDigestGap, locale: string): string {
  const remaining =
    gap.current != null && gap.target != null ? Math.max(0, gap.target - gap.current) : 0;
  return translateEmail(`retention.gaps.${gap.code}`, locale, {
    current: gap.current ?? 0,
    target: gap.target ?? 0,
    remaining,
  });
}

function bulletList(items: string[]): string {
  return items.map((item) => `• ${item}`).join('\n');
}

export function renderRetentionDigestEmail(
  data: RetentionDigestData,
  locale: string | null | undefined,
  links: RetentionDigestLinks,
): RenderedEmail {
  const loc = locale === 'nl' ? 'nl' : 'en';
  const subject = translateEmail(
    data.cadence === 'weekly' ? 'retention.weekly_subject' : 'retention.monthly_subject',
    loc,
  );
  const period = `${formatDate(data.periodStart, loc)} – ${formatDate(data.periodEnd, loc)}`;
  const greeting = data.firstName?.trim()
    ? translateEmail('retention.greeting', loc, { firstName: data.firstName.trim() })
    : translateEmail('retention.greeting_fallback', loc);
  const intro = translateEmail(
    data.cadence === 'weekly' ? 'retention.weekly_intro' : 'retention.monthly_intro',
    loc,
    { period },
  );

  const views = viewsSentence(data, loc);
  const offers = translateEmail(
    data.offersReceived > 0 ? 'retention.offers_count' : 'retention.offers_zero',
    loc,
    { count: data.offersReceived },
  );
  const awaiting =
    data.offersAwaitingResponse > 0
      ? translateEmail('retention.offers_awaiting', loc, {
          count: data.offersAwaitingResponse,
        })
      : null;
  const completeness = translateEmail('retention.completeness_line', loc, {
    pct: data.nudgeScore,
  });

  const showNudge = data.includeNudge && !data.nudgeComplete && data.nudgeGaps.length > 0;
  const showComplete = data.includeNudge && data.nudgeComplete;
  const nudgeGaps = showNudge ? data.nudgeGaps.slice(0, 3).map((g) => gapLabel(g, loc)) : [];
  const nudgeTitle = translateEmail('retention.nudge_title', loc);
  const nudgeBody = translateEmail('retention.nudge_body', loc);
  const nudgeCta = translateEmail('retention.nudge_cta', loc);
  const completeBody = translateEmail('retention.complete_body', loc);
  const dashboardCta = translateEmail('retention.dashboard_cta', loc);

  const ctaLabel = showNudge ? nudgeCta : dashboardCta;
  const ctaUrl = showNudge ? links.profileEditUrl : links.dashboardUrl;

  const preheader = translateEmail('retention.preheader', loc, {
    views: preheaderViews(data, loc),
    pct: data.nudgeScore,
  });
  const footerReason = translateEmail(
    showNudge ? 'retention.footer_nudge_reason' : 'retention.footer_reason',
    loc,
  );
  const footerManage = translateEmail('retention.footer_manage', loc);
  const footerUnsubscribe = translateEmail('retention.footer_unsubscribe', loc);
  const footerPrivacy = translateEmail('retention.footer_privacy', loc);
  const fallbackLabel = translateEmail('retention.fallback_url', loc);
  const companyLine = `${EMAIL_COMPANY.legalName} · ${companyAddress(loc)} · KvK ${EMAIL_COMPANY.kvk}`;

  const statViewsValue =
    data.uniqueViewers != null && !data.viewersGated ? String(data.uniqueViewers) : '—';
  const statViewsHint = data.uniqueViewers == null ? preheaderViews(data, loc) : '';
  const statViewsLabel = translateEmail('retention.views_label', loc);
  const statOffersLabel = translateEmail('retention.offers_label', loc);
  const statAwaitingLabel = translateEmail('retention.awaiting_label', loc);

  // ---------------------------------------------------------------------------
  // Plain text
  // ---------------------------------------------------------------------------
  const textLines = [
    greeting,
    '',
    intro,
    '',
    `• ${views}`,
    `• ${offers}`,
    ...(awaiting ? [`• ${awaiting}`] : []),
    `• ${completeness}`,
    '',
  ];

  if (showNudge) {
    textLines.push(nudgeTitle, '', nudgeBody, '', bulletList(nudgeGaps), '', `${ctaLabel}: ${ctaUrl}`, '');
  } else if (showComplete) {
    textLines.push(completeBody, '', `${ctaLabel}: ${ctaUrl}`, '');
  } else {
    textLines.push(`${ctaLabel}: ${ctaUrl}`, '');
  }

  textLines.push(
    footerReason,
    `${footerManage}: ${links.preferencesUrl}`,
    `${footerUnsubscribe}: ${links.unsubscribeUrl}`,
    `${footerPrivacy}: ${links.privacyUrl}`,
    '',
    companyLine,
  );
  const text = textLines.join('\n');

  // ---------------------------------------------------------------------------
  // HTML (table-based, inline CSS, no external assets)
  // ---------------------------------------------------------------------------
  const e = escapeHtml;
  const h = (url: string) => escapeHtml(url);

  const statCell = (label: string, value: string, hint: string, bg: string, color: string) => `
    <td width="33.33%" valign="top" style="padding:6px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${bg};border-radius:10px;">
        <tr>
          <td style="padding:16px;">
            <div style="font-size:12px;font-weight:600;color:${color};text-transform:uppercase;letter-spacing:.04em;">${e(label)}</div>
            <div style="font-size:28px;font-weight:700;color:#111827;line-height:36px;">${e(value)}</div>
            <div style="font-size:12px;color:#6b7280;line-height:18px;">${e(hint)}</div>
          </td>
        </tr>
      </table>
    </td>`;

  const nudgeHtml = showNudge
    ? `
    <tr>
      <td style="padding:8px 32px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;">
          <tr>
            <td style="padding:20px;">
              <div style="font-size:16px;font-weight:700;color:#92400e;line-height:24px;">${e(nudgeTitle)}</div>
              <p style="margin:8px 0 0;font-size:14px;color:#78350f;line-height:22px;">${e(nudgeBody)}</p>
              <ul style="margin:10px 0 0;padding-left:20px;font-size:14px;color:#78350f;line-height:22px;">
                ${nudgeGaps.map((g) => `<li>${e(g)}</li>`).join('')}
              </ul>
            </td>
          </tr>
        </table>
      </td>
    </tr>`
    : '';

  const completeHtml = showComplete
    ? `
    <tr>
      <td style="padding:8px 32px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:10px;">
          <tr><td style="padding:16px 20px;font-size:14px;color:#065f46;line-height:22px;">${e(completeBody)}</td></tr>
        </table>
      </td>
    </tr>`
    : '';

  const html = `<!doctype html>
<html lang="${loc}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>${e(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${e(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#111827;">
          <tr>
            <td style="padding:28px 32px 0;">
              <div style="font-size:20px;font-weight:700;color:#2563eb;letter-spacing:-.01em;">OfferMarket</div>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px 0;">
              <h1 style="margin:0;font-size:24px;line-height:32px;color:#111827;">${e(subject)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px 0;font-size:16px;line-height:24px;color:#374151;">
              <p style="margin:0 0 12px;">${e(greeting)}</p>
              <p style="margin:0;">${e(intro)}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 26px 4px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  ${statCell(statViewsLabel, statViewsValue, statViewsHint, '#eff6ff', '#1d4ed8')}
                  ${statCell(statOffersLabel, String(data.offersReceived), '', '#ecfdf5', '#047857')}
                  ${statCell(statAwaitingLabel, String(data.offersAwaitingResponse), '', '#eef2ff', '#4338ca')}
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 32px 0;font-size:14px;line-height:22px;color:#4b5563;">${e(completeness)}</td>
          </tr>
          ${nudgeHtml}
          ${completeHtml}
          <tr>
            <td style="padding:24px 32px 8px;">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:#2563eb;border-radius:10px;">
                    <a href="${h(ctaUrl)}" style="display:inline-block;padding:14px 24px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;">${e(ctaLabel)}</a>
                  </td>
                </tr>
              </table>
              <p style="margin:14px 0 0;font-size:12px;line-height:18px;color:#6b7280;">${e(fallbackLabel)}<br><a href="${h(ctaUrl)}" style="color:#2563eb;word-break:break-all;">${e(ctaUrl)}</a></p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px 28px;border-top:1px solid #e5e7eb;font-size:12px;line-height:20px;color:#6b7280;">
              <p style="margin:0 0 8px;">${e(footerReason)}</p>
              <p style="margin:0 0 8px;">
                <a href="${h(links.preferencesUrl)}" style="color:#2563eb;text-decoration:underline;">${e(footerManage)}</a>
                &nbsp;·&nbsp;
                <a href="${h(links.unsubscribeUrl)}" style="color:#2563eb;text-decoration:underline;">${e(footerUnsubscribe)}</a>
                &nbsp;·&nbsp;
                <a href="${h(links.privacyUrl)}" style="color:#2563eb;text-decoration:underline;">${e(footerPrivacy)}</a>
              </p>
              <p style="margin:0;color:#9ca3af;">${e(companyLine)}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}
