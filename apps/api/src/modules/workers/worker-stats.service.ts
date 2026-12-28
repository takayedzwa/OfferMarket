import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { buildNudgeReport, CompletenessGap } from './profile-completeness';
import { PROFILE_VIEW_K_ANONYMITY_THRESHOLD } from './profile-view.constants';
import { amsterdamDateOnlyDaysAgo, toDateOnlyString } from './zoned-date';

// ============================================================================
// WORKER STATS SERVICE
// ----------------------------------------------------------------------------
// The single source of truth for the numbers shown in the worker dashboard
// (and, later, the digest email). Privacy rules are enforced here rather than
// in the UI:
//
//   - exact unique-employer counts only at >= VIEW_COUNT_THRESHOLD;
//   - below the threshold the UI says "a few employers";
//   - SELECTED_COMPANIES profiles never get a count (a count of 1 would reveal
//     which selected company viewed);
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

@Injectable()
export class WorkerStatsService {
  constructor(private readonly prisma: PrismaService) {}

  async getStats(userId: string, days: 7 | 30): Promise<WorkerStats> {
    const range = `${days}d` as const;

    const worker = await this.prisma.worker.findUnique({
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
    const fromDateString = toDateOnlyString(fromDate);

    let uniqueViewers: number | null = null;
    let viewersGated = false;
    let gatedReason: WorkerStatsGatedReason | null = null;

    if (worker.profileVisibility === 'HIDDEN') {
      viewersGated = true;
      gatedReason = 'HIDDEN';
    } else if (worker.profileVisibility === 'SELECTED_COMPANIES') {
      viewersGated = true;
      gatedReason = 'SELECTED_COMPANIES';
    } else {
      const rows = await this.prisma.$queryRaw<Array<{ count: bigint | number }>>`
        SELECT COUNT(DISTINCT "viewerKey") AS count
        FROM "ProfileViewDaily"
        WHERE "workerId" = ${worker.id}
          AND "viewDate" >= ${fromDateString}::date
      `;
      const count = Number(rows[0]?.count ?? 0);

      if (count < VIEW_COUNT_THRESHOLD) {
        viewersGated = true;
        gatedReason = 'BELOW_THRESHOLD';
      } else {
        uniqueViewers = count;
      }
    }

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
}
