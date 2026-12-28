import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { amsterdamDateOnly } from './zoned-date';
import { profileViewPepper, profileViewerKey } from './profile-view-key';

// ============================================================================
// PROFILE VIEW SERVICE
// ----------------------------------------------------------------------------
// Records one de-duplicated row per (worker, employer, local day) after the
// public profile has passed every visibility/block check. The write is
// best-effort and runs fire-and-forget from `getPublicProfile`, so a stats
// failure can never break the employer's profile read.
//
// Only valid employers count: not deleted, ACTIVE, email-verified, not
// processing-restricted, and (for ALL_VERIFIED profiles) verified by
// OfferMarket. The viewer's raw employer id never reaches the table.
// ============================================================================

export interface RecordProfileViewOptions {
  /** ALL_VERIFIED means "all verified employers", so require a verified employer. */
  requireVerified?: boolean;
}

@Injectable()
export class ProfileViewService {
  private readonly logger = new Logger(ProfileViewService.name);
  private readonly pepper = profileViewPepper();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Best-effort record of a profile view. Never throws.
   */
  async record(
    workerId: string,
    employerId: string,
    options: RecordProfileViewOptions = {},
  ): Promise<void> {
    try {
      const employer = await this.prisma.employer.findUnique({
        where: { id: employerId },
        select: {
          id: true,
          deletedAt: true,
          verificationStatus: true,
          user: {
            select: {
              status: true,
              emailVerified: true,
              gdprFlags: { select: { processingRestricted: true } },
            },
          },
        },
      });

      if (!employer || employer.deletedAt) return;

      const user = employer.user;
      if (!user || user.status !== 'ACTIVE' || !user.emailVerified) return;
      if (user.gdprFlags?.processingRestricted) return;

      if (options.requireVerified) {
        const verified =
          employer.verificationStatus === 'BASIC_VERIFIED' ||
          employer.verificationStatus === 'PREMIUM_VERIFIED';
        if (!verified) return;
      }

      const viewerKey = profileViewerKey(employerId, this.pepper);
      const viewDate = amsterdamDateOnly();

      await this.prisma.profileViewDaily.upsert({
        where: {
          workerId_viewerKey_viewDate: { workerId, viewerKey, viewDate },
        },
        update: { lastViewedAt: new Date() },
        create: { workerId, viewerKey, viewDate },
      });
    } catch (error) {
      this.logger.warn(
        `Failed to record profile view for worker ${workerId}: ${(error as Error).message}`,
      );
    }
  }

  /** Delete a worker's view rows for one employer (used when the worker blocks them). */
  async deleteForEmployer(workerId: string, employerId: string): Promise<void> {
    try {
      await this.prisma.profileViewDaily.deleteMany({
        where: { workerId, viewerKey: profileViewerKey(employerId, this.pepper) },
      });
    } catch (error) {
      this.logger.warn(
        `Failed to delete profile views for worker ${workerId}: ${(error as Error).message}`,
      );
    }
  }

  /** Delete all view rows for a worker (used on profile/account erasure). */
  async deleteForWorker(workerId: string): Promise<void> {
    try {
      await this.prisma.profileViewDaily.deleteMany({ where: { workerId } });
    } catch (error) {
      this.logger.warn(
        `Failed to delete profile views for worker ${workerId}: ${(error as Error).message}`,
      );
    }
  }
}
