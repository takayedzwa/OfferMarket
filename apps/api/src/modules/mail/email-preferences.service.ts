import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConsentStatus, DigestFrequency, LegalBasis } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

// ============================================================================
// EMAIL PREFERENCES SERVICE
// ----------------------------------------------------------------------------
// Manages the two independent digest controls:
//   - `digestFrequency` (AUTO / WEEKLY / MONTHLY / OFF) — cadence preference;
//   - `RETENTION_DIGEST` consent — explicit opt-in for the profile-tips nudge.
//
// They are intentionally separate: a worker can keep the factual stats email
// while turning off profile tips, and vice versa. Unsubscribing sets the
// frequency OFF and deletes pending digest outbox rows; it does NOT withdraw
// EMAIL_NOTIFICATIONS (offer/message emails keep working).
// ============================================================================

const CONSENT_VERSION = 'retention-digest-2026-12-28';

export interface EmailPreferencesView {
  emailMasked: string;
  digestFrequency: DigestFrequency;
  nudgeConsent: boolean;
}

export interface UpdateEmailPreferencesInput {
  digestFrequency?: DigestFrequency;
  nudgeConsent?: boolean;
}

export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, 1);
  const hidden = '*'.repeat(Math.max(2, Math.min(6, local.length - 1)));
  return `${visible}${hidden}@${domain}`;
}

@Injectable()
export class EmailPreferencesService {
  private readonly logger = new Logger(EmailPreferencesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getPreferences(userId: string): Promise<EmailPreferencesView> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        digestFrequency: true,
        deletedAt: true,
        status: true,
      },
    });
    if (!user || user.deletedAt || user.status === 'DELETED') {
      throw new NotFoundException('User not found');
    }

    const consent = await this.prisma.consent.findFirst({
      where: { userId, consentType: 'RETENTION_DIGEST' },
      orderBy: { createdAt: 'desc' },
      select: { status: true },
    });

    return {
      emailMasked: maskEmail(user.email),
      digestFrequency: user.digestFrequency,
      nudgeConsent: consent?.status === ConsentStatus.GIVEN,
    };
  }

  async updatePreferences(
    userId: string,
    input: UpdateEmailPreferencesInput,
    meta: RequestMeta = {},
  ): Promise<EmailPreferencesView> {
    await this.assertActiveUser(userId);

    if (input.digestFrequency) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { digestFrequency: input.digestFrequency },
      });

      if (input.digestFrequency === DigestFrequency.OFF) {
        await this.prisma.emailOutbox.deleteMany({
          where: { userId, emailType: 'retention_digest', status: 'pending' },
        });
      }
    }

    if (input.nudgeConsent !== undefined) {
      await this.setNudgeConsent(userId, input.nudgeConsent, meta);
    }

    return this.getPreferences(userId);
  }

  /** One-click unsubscribe: stop the digest immediately and drop queued rows. */
  async unsubscribe(userId: string): Promise<EmailPreferencesView> {
    await this.assertActiveUser(userId);

    await this.prisma.user.update({
      where: { id: userId },
      data: { digestFrequency: DigestFrequency.OFF },
    });

    await this.prisma.emailOutbox.deleteMany({
      where: {
        userId,
        emailType: 'retention_digest',
        status: 'pending',
      },
    });

    this.logger.log(`Digest unsubscribed for user ${userId}`);
    return this.getPreferences(userId);
  }

  private async assertActiveUser(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { deletedAt: true, status: true },
    });
    if (!user || user.deletedAt || user.status === 'DELETED') {
      throw new NotFoundException('User not found');
    }
  }

  private async setNudgeConsent(
    userId: string,
    granted: boolean,
    meta: RequestMeta,
  ): Promise<void> {
    const latest = await this.prisma.consent.findFirst({
      where: { userId, consentType: 'RETENTION_DIGEST' },
      orderBy: { createdAt: 'desc' },
      select: { id: true, status: true },
    });

    if (granted) {
      if (latest?.status === ConsentStatus.GIVEN) return;
      await this.prisma.consent.create({
        data: {
          userId,
          consentType: 'RETENTION_DIGEST',
          status: ConsentStatus.GIVEN,
          version: CONSENT_VERSION,
          legalBasis: LegalBasis.CONSENT,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ?? null,
        },
      });
      return;
    }

    if (latest?.status === ConsentStatus.GIVEN) {
      await this.prisma.consent.update({
        where: { id: latest.id },
        data: { status: ConsentStatus.WITHDRAWN, withdrawnAt: new Date() },
      });
    }
  }
}
