import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { buildNudgeReport, CompletenessGap } from './profile-completeness';
import { PROFILE_VIEW_K_ANONYMITY_THRESHOLD } from './profile-view.constants';
import { amsterdamDateOnlyDaysAgo, toDateOnlyString } from './zoned-date';

// ============================================================================
// WORKER STATS SERVICE
// ----------------------------------------------------------------------------
// The single source of truth for the numbers shown in the worker dashboard and
// the digest email. Privacy rules are enforced here rather than in the UI:
//
//   - exact unique-employer counts only at >= K_ANONYMITY_THRESHOLD;
//   - below the threshold the UI says "a few employers";
//   - SELECTED_COMPANIES profiles never get a count;
//   - HIDDEN profiles get no count;
//   - no raw view rows or viewer keys ever leave this service.
// ============================================================================

export const VIEW_COUNT_THRESHOLD = PROFILE_VIEW_K_ANONYMITY_THRESHOLD;

export type WorkerStatsGatedReason =
  | 'BELOW_THRESHOLD'
  | 'SELECTED_COMPANIES'
  | 'HIDDEN'
  | 'NO_PROFILE';

export interface WorkerStats {
  range: '7d' | '30d';
  hasProfile: boolean;
  uniqueViewers: number | null;
  viewersGated: boolean;
  gatedReason: WorkerStatsGatedReason | null;
  offersReceived: number;
  offersAwaitingResponse: number;
  nudgeScore: number;
  nudgeComplete: boolean;
  nudgeGaps: CompletenessGap[];
  profileVisibility: string | null;
  selectedCompanyCount: number;
}

/** Digest-specific stats over an explicit period (not "last N days"). */
export interface DigestStats {
  workerId: string;
  profileVisibility: string;
  selectedCompanyCount: number;
  uniqueViewers: number | null;
  viewersGated: boolean;
  gatedReason: Exclude<WorkerStatsGatedReason, 'NO_PROFILE'> | null;
  offersReceived: number;
  offersAwaitingResponse: number;
  nudgeScore: number;
  nudgeComplete: boolean;
  nudgeGaps: CompletenessGap[];
  /** At least one profile view or submitted offer in the period. */
  hasActivity: boolean;
}

@Injectable()
export class WorkerStatsService {
  constructor(private readonly prisma: PrismaService) {}

  async getStats(userId: string, days: 7 | 30): Promise<WorkerStats> {
    const range = `${days}d` as const;
    const worker = await this.loadWorker(userId);

    if (!worker || worker.deletedAt) {
      return {
        range,
        hasProfile: false,
        uniqueViewers: null,
        viewersGated: true,
        gatedReason: 'NO_PROFILE',
        offersReceived: 0,
        offersAwaitingResponse: 0,
        nudgeScore: 0,
        nudgeComplete: false,
        nudgeGaps: [],
        profileVisibility: null,
        selectedCompanyCount: 0,
      };
    }

    // "Last 7/30 days" includes today, so start 6/29 calendar days ago.
    const fromDate = amsterdamDateOnlyDaysAgo(days - 1);
    // No query is needed when the count will be suppressed anyway.
    const unique =
      worker.profileVisibility === 'HIDDEN' ||
      worker.profileVisibility === 'SELECTED_COMPANIES'
        ? 0
        : await this.readUniqueViewers(worker.id, fromDate);

    const { uniqueViewers, viewersGated, gatedReason } = this.gateViewers(
      worker.profileVisibility,
      unique,
    );

    const [offersReceived, offersAwaitingResponse] = await Promise.all([
      this.prisma.offer.count({
        where: {
          workerId: worker.id,
          submittedAt: { gte: fromDate },
          status: { not: 'DRAFT' },
          counterOfferForId: null,
        },
      }),
      this.prisma.offer.count({
        where: {
          workerId: worker.id,
          status: { in: ['SUBMITTED', 'VIEWED', 'SHORTLISTED'] },
          expiresAt: { gt: new Date() },
        },
      }),
    ]);

    const nudge = buildNudgeReport(worker);

    return {
      range,
      hasProfile: true,
      uniqueViewers,
      viewersGated,
      gatedReason,
      offersReceived,
      offersAwaitingResponse,
      nudgeScore: nudge.score,
      nudgeComplete: nudge.complete,
      nudgeGaps: nudge.gaps,
      profileVisibility: worker.profileVisibility,
      selectedCompanyCount: worker._count.visibleCompanies,
    };
  }

  /**
   * Digest stats for an explicit period. `startDate`/`endDate` are UTC-midnight
   * date markers for ProfileViewDaily; `periodStart`/`periodEnd` are instants
   * for Offer.submittedAt. Returns null for a missing/deleted worker.
   */
  async getDigestStats(
    userId: string,
    periodStart: Date,
    periodEnd: Date,
    startDate: Date,
    endDate: Date,
  ): Promise<DigestStats | null> {
    const worker = await this.loadWorker(userId);
    if (!worker || worker.deletedAt) return null;

    // For the digest we still need the raw count for SELECTED_COMPANIES to
    // decide whether there was activity; only HIDDEN can skip the query.
    const unique =
      worker.profileVisibility === 'HIDDEN'
        ? 0
        : await this.readUniqueViewers(worker.id, startDate, endDate);
    const { uniqueViewers, viewersGated, gatedReason } = this.gateViewers(
      worker.profileVisibility,
      unique,
    );

    const [offersReceived, offersAwaitingResponse] = await Promise.all([
      this.prisma.offer.count({
        where: {
          workerId: worker.id,
          submittedAt: { gte: periodStart, lte: periodEnd },
          status: { not: 'DRAFT' },
          counterOfferForId: null,
        },
      }),
      this.prisma.offer.count({
        where: {
          workerId: worker.id,
          status: { in: ['SUBMITTED', 'VIEWED', 'SHORTLISTED'] },
          expiresAt: { gt: new Date() },
        },
      }),
    ]);

    const nudge = buildNudgeReport(worker);

    return {
      workerId: worker.id,
      profileVisibility: worker.profileVisibility,
      selectedCompanyCount: worker._count.visibleCompanies,
      uniqueViewers,
      viewersGated,
      gatedReason,
      offersReceived,
      offersAwaitingResponse,
      nudgeScore: nudge.score,
      nudgeComplete: nudge.complete,
      nudgeGaps: nudge.gaps,
      hasActivity: unique > 0 || offersReceived > 0,
    };
  }

  private async loadWorker(userId: string) {
    return this.prisma.worker.findUnique({
      where: { userId },
      include: {
        skills: true,
        certifications: true,
        languages: true,
        education: true,
        projectExperiences: true,
        _count: { select: { visibleCompanies: true } },
      },
    });
  }

  private gateViewers(
    profileVisibility: string,
    unique: number,
  ): {
    uniqueViewers: number | null;
    viewersGated: boolean;
    gatedReason: Exclude<WorkerStatsGatedReason, 'NO_PROFILE'> | null;
  } {
    if (profileVisibility === 'HIDDEN') {
      return { uniqueViewers: null, viewersGated: true, gatedReason: 'HIDDEN' };
    }
    if (profileVisibility === 'SELECTED_COMPANIES') {
      return { uniqueViewers: null, viewersGated: true, gatedReason: 'SELECTED_COMPANIES' };
    }
    // Zero is not a re-identification risk and must not read as "a few".
    if (unique === 0) {
      return { uniqueViewers: 0, viewersGated: false, gatedReason: null };
    }
    if (unique < VIEW_COUNT_THRESHOLD) {
      return { uniqueViewers: null, viewersGated: true, gatedReason: 'BELOW_THRESHOLD' };
    }
    return { uniqueViewers: unique, viewersGated: false, gatedReason: null };
  }

  private async readUniqueViewers(
    workerId: string,
    startDate: Date,
    endDate?: Date,
  ): Promise<number> {
    const start = toDateOnlyString(startDate);
    const rows = endDate
      ? await this.prisma.$queryRaw<Array<{ count: bigint | number }>>`
          SELECT COUNT(DISTINCT "viewerKey") AS count
          FROM "ProfileViewDaily"
          WHERE "workerId" = ${workerId}
            AND "viewDate" >= ${start}::date
            AND "viewDate" <= ${toDateOnlyString(endDate)}::date
        `
      : await this.prisma.$queryRaw<Array<{ count: bigint | number }>>`
          SELECT COUNT(DISTINCT "viewerKey") AS count
          FROM "ProfileViewDaily"
          WHERE "workerId" = ${workerId}
            AND "viewDate" >= ${start}::date
        `;
    return Number(rows[0]?.count ?? 0);
  }
}
