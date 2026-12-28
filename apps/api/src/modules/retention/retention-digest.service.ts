import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { DigestStats, WorkerStatsService } from '../workers/worker-stats.service';
import type { RetentionDigestData } from '../mail/templates/retention-digest';
import { RetentionDigestConfig, RetentionDigestConfigService } from './retention-digest.config';
import {
  DigestCadence,
  evaluateDigestEligibility,
} from './digest-eligibility';
import { digestCohortBucket, isHoldout } from './digest-cohort';
import {
  DigestPeriod,
  resolveMonthlyPeriod,
  resolveWeeklyPeriod,
} from './digest-period';

// ============================================================================
// RETENTION DIGEST SERVICE
// ----------------------------------------------------------------------------
// Weekly (Mon 09:00) and monthly (1st 09:00) runs in Europe/Amsterdam.
//
// Safety model:
//   - disabled by default (RETENTION_DIGEST_ENABLED / AdminSettings)
//   - dry-run by default (logs decisions, writes nothing)
//   - DigestRun unique (digestType, periodKey) = cross-instance run lock
//   - DigestSend unique (user, digestType, periodKey) = per-user idempotency
//   - no weekly "0 views" email; quiet users get the monthly summary
//   - opt-out / consent / restriction / visibility are re-checked at enqueue
//     and again by the dispatcher at send time
//
// The stored snapshot deliberately omits the worker's name (PII); the
// dispatcher adds the current firstName at render time.
// ============================================================================

export interface DigestRunSummary {
  digestType: DigestCadence;
  periodKey: string;
  enabled: boolean;
  dryRun: boolean;
  candidates: number;
  eligible: number;
  sent: number;
  wouldSend: number;
  holdout: number;
  failed: number;
  skipped: Record<string, number>;
}

export interface DigestRunOptions {
  /**
   * Admin can force a dry-run even while the engine is disabled. It can never
   * force a live send while the configured dry-run is on.
   */
  dryRun?: boolean;
  /** Admin user id, persisted on DigestRun for attribution. */
  triggeredBy?: string;
}

interface Candidate {
  id: string;
  digestFrequency: string;
  status: string;
  emailVerified: boolean;
  deletedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  gdprFlags: { processingRestricted: boolean } | null;
  consents: Array<{ consentType: string; status: string }>;
  worker: {
    id: string;
    profileVisibility: string;
    primaryTrade: string | null;
    deletedAt: Date | null;
  } | null;
}

const DAY_MS = 86_400_000;
const STALE_RUN_MS = 60 * 60_000;
/** Stop the profile-tips block after this many sends until the profile completes. */
const NUDGE_SEND_CAP = 4;

function bump(counts: Record<string, number>, key: string): void {
  counts[key] = (counts[key] ?? 0) + 1;
}

function latestStatus(
  consents: Array<{ consentType: string; status: string }>,
  type: string,
): string | null {
  return consents.find((c) => c.consentType === type)?.status ?? null;
}

function sanitizeReason(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  return raw.replace(/[\r\n\t]/g, ' ').slice(0, 200);
}

function emptySummary(
  cadence: DigestCadence,
  periodKey: string,
  config: RetentionDigestConfig,
): DigestRunSummary {
  return {
    digestType: cadence,
    periodKey,
    enabled: config.enabled,
    dryRun: config.dryRun,
    candidates: 0,
    eligible: 0,
    sent: 0,
    wouldSend: 0,
    holdout: 0,
    failed: 0,
    skipped: {},
  };
}

@Injectable()
export class RetentionDigestService {
  private readonly logger = new Logger(RetentionDigestService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: RetentionDigestConfigService,
    private readonly stats: WorkerStatsService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron('0 9 * * 1', { timeZone: 'Europe/Amsterdam' })
  async weeklyCron(): Promise<void> {
    try {
      await this.runWeekly();
    } catch (err) {
      this.logger.error(
        `Weekly retention digest failed: ${(err as Error).message}`,
        (err as Error).stack,
      );
    }
  }

  // Monthly runs 10 minutes after the weekly run so an AUTO worker on a month
  // whose 1st is a Monday cannot receive both emails in the same minute.
  @Cron('10 9 1 * *', { timeZone: 'Europe/Amsterdam' })
  async monthlyCron(): Promise<void> {
    try {
      await this.runMonthly();
    } catch (err) {
      this.logger.error(
        `Monthly retention digest failed: ${(err as Error).message}`,
        (err as Error).stack,
      );
    }
  }

  async runWeekly(
    now: Date = new Date(),
    options?: DigestRunOptions,
  ): Promise<DigestRunSummary> {
    return this.run('weekly', resolveWeeklyPeriod(now), now, options);
  }

  async runMonthly(
    now: Date = new Date(),
    options?: DigestRunOptions,
  ): Promise<DigestRunSummary> {
    return this.run('monthly', resolveMonthlyPeriod(now), now, options);
  }

  private async run(
    cadence: DigestCadence,
    period: DigestPeriod,
    now: Date,
    options?: DigestRunOptions,
  ): Promise<DigestRunSummary> {
    const configured = await this.config.load();
    // A manual call can only ADD safety (force a dry-run). It can never turn a
    // configured dry-run into a live send — that requires changing the config.
    const requestedDryRun = options?.dryRun === true;
    const dryRun = requestedDryRun ? true : configured.dryRun;
    // A forced dry-run is allowed while disabled; a real run is not.
    const enabled = requestedDryRun ? true : configured.enabled;
    const config: RetentionDigestConfig = { ...configured, enabled, dryRun };
    const summary = emptySummary(cadence, period.periodKey, config);

    if (!enabled) {
      this.logger.log(`Retention digest disabled — skipping ${cadence} ${period.periodKey}`);
      return summary;
    }

    // Dry-run never takes the run lock or writes claims, so it is safe to run
    // repeatedly while validating eligibility in production.
    if (dryRun) {
      this.logger.log(`Retention digest DRY RUN — ${cadence} ${period.periodKey}`);
      const result = await this.execute(cadence, period, now, config, summary);
      this.logger.log(`Retention digest dry-run summary: ${JSON.stringify(result)}`);
      return result;
    }

    const run = await this.acquireRun(cadence, period.periodKey, options?.triggeredBy);
    if (!run) {
      this.logger.log(`Retention digest already ran — ${cadence} ${period.periodKey}`);
      return summary;
    }

    try {
      const result = await this.execute(cadence, period, now, config, summary);
      await this.prisma.digestRun.update({
        where: { id: run.id },
        data: {
          status: 'completed',
          summary: result as any,
          finishedAt: new Date(),
        },
      });
      this.logger.log(`Retention digest summary: ${JSON.stringify(result)}`);
      return result;
    } catch (err) {
      this.logger.error(
        `Retention digest run failed — ${cadence} ${period.periodKey}: ${(err as Error).message}`,
      );
      await this.prisma.digestRun
        .update({
          where: { id: run.id },
          data: { status: 'failed', summary: summary as any, finishedAt: new Date() },
        })
        .catch(() => undefined);
      throw err;
    }
  }

  private async execute(
    cadence: DigestCadence,
    period: DigestPeriod,
    now: Date,
    config: RetentionDigestConfig,
    summary: DigestRunSummary,
  ): Promise<DigestRunSummary> {
    const candidates = await this.loadCandidates(cadence, now);
    summary.candidates = candidates.length;

    const weeklySent =
      cadence === 'monthly'
        ? await this.loadRecentWeeklyWithin30Days(
            candidates.map((c) => c.id),
            now,
          )
        : new Set<string>();
    const nudgeCounts = await this.loadNudgeCounts(candidates.map((c) => c.id));

    const eligible: Array<{
      candidate: Candidate;
      stats: DigestStats;
      includeNudge: boolean;
    }> = [];

    for (const candidate of candidates) {
      const stats = await this.stats.getDigestStats(
        candidate.id,
        period.periodStart,
        period.periodEnd,
        period.startDate,
        period.endDate,
      );
      if (!stats) {
        bump(summary.skipped, 'no-worker');
        continue;
      }

      const decision = evaluateDigestEligibility({
        cadence,
        digestFrequency: candidate.digestFrequency as never,
        status: candidate.status,
        emailVerified: candidate.emailVerified,
        deletedAt: candidate.deletedAt,
        processingRestricted: candidate.gdprFlags?.processingRestricted ?? false,
        lastLoginAt: candidate.lastLoginAt,
        createdAt: candidate.createdAt,
        worker: candidate.worker,
        notificationConsent: latestStatus(
          candidate.consents,
          'EMAIL_NOTIFICATIONS',
        ) as never,
        nudgeConsentGiven:
          latestStatus(candidate.consents, 'RETENTION_DIGEST') === 'GIVEN',
        hasActivity: stats.hasActivity,
        weeklySentWithin30Days: weeklySent.has(candidate.id),
        now,
        nurseVerticalEnabled: process.env.ENABLE_NURSE_VERTICAL === 'true',
      });

      if (!decision.eligible) {
        bump(summary.skipped, decision.reason ?? 'ineligible');
        continue;
      }

      const includeNudge =
        decision.includeNudge &&
        (stats.nudgeComplete || (nudgeCounts.get(candidate.id) ?? 0) < NUDGE_SEND_CAP);

      eligible.push({ candidate, stats, includeNudge });
    }

    summary.eligible = eligible.length;

    // Deterministic holdout: record the row for comparison but send nothing.
    const treated: typeof eligible = [];
    const holdout: typeof eligible = [];
    for (const item of eligible) {
      if (isHoldout(item.candidate.id, config.holdoutPct)) holdout.push(item);
      else treated.push(item);
    }

    if (config.dryRun) {
      summary.holdout = holdout.length;
    } else {
      for (const { candidate, stats, includeNudge } of holdout) {
        const snapshot = this.buildSnapshot(cadence, period, stats, includeNudge);
        await this.recordHoldout(candidate, cadence, period, snapshot, summary);
      }
    }

    // Canary cap: take a deterministic hash sample of treated users, not the
    // first N candidates (which are the oldest accounts and bias the KPI).
    let capped = treated;
    if (config.maxRecipients > 0 && treated.length > config.maxRecipients) {
      capped = [...treated]
        .sort(
          (a, b) =>
            digestCohortBucket(a.candidate.id) - digestCohortBucket(b.candidate.id) ||
            a.candidate.id.localeCompare(b.candidate.id),
        )
        .slice(0, config.maxRecipients);
      summary.skipped['max-recipients'] =
        (summary.skipped['max-recipients'] ?? 0) + (treated.length - capped.length);
    }

    for (const { candidate, stats, includeNudge } of capped) {
      const snapshot = this.buildSnapshot(cadence, period, stats, includeNudge);

      if (config.dryRun) {
        summary.wouldSend += 1;
        continue;
      }

      await this.deliver(candidate, cadence, period, snapshot, includeNudge, summary);
    }

    return summary;
  }

  private async recordHoldout(
    candidate: Candidate,
    cadence: DigestCadence,
    period: DigestPeriod,
    snapshot: Omit<RetentionDigestData, 'firstName'>,
    summary: DigestRunSummary,
  ): Promise<void> {
    try {
      await this.prisma.digestSend.create({
        data: {
          userId: candidate.id,
          digestType: cadence,
          periodKey: period.periodKey,
          status: 'holdout',
          reason: 'holdout',
          nudgeSent: false,
          stats: snapshot as any,
        },
      });
      summary.holdout += 1;
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') {
        bump(summary.skipped, 'already-claimed');
      } else {
        bump(summary.skipped, 'holdout-claim-failed');
        this.logger.error(
          `Failed to record digest holdout for ${candidate.id}: ${(err as Error).message}`,
        );
      }
    }
  }

  private async deliver(
    candidate: Candidate,
    cadence: DigestCadence,
    period: DigestPeriod,
    snapshot: Omit<RetentionDigestData, 'firstName'>,
    includeNudge: boolean,
    summary: DigestRunSummary,
  ): Promise<void> {
    let claim: { id: string };
    const claimKey = {
      userId: candidate.id,
      digestType: cadence,
      periodKey: period.periodKey,
    };
    const existing = await this.prisma.digestSend.findUnique({
      where: { userId_digestType_periodKey: claimKey },
      select: { id: true, status: true },
    });

    if (existing) {
      // `failed` claims are retryable, and a `holdout` row may need to become a
      // real send if the holdout percentage changed before a retry.
      if (existing.status !== 'failed' && existing.status !== 'holdout') {
        bump(summary.skipped, 'already-claimed');
        return;
      }
      // Re-use the row instead of creating a duplicate.
      claim = await this.prisma.digestSend.update({
        where: { id: existing.id },
        data: {
          status: 'claimed',
          reason: null,
          nudgeSent: includeNudge,
          stats: snapshot as any,
        },
        select: { id: true },
      });
    } else {
      try {
        claim = await this.prisma.digestSend.create({
          data: {
            userId: candidate.id,
            digestType: cadence,
            periodKey: period.periodKey,
            status: 'claimed',
            nudgeSent: includeNudge,
            stats: snapshot as any,
          },
          select: { id: true },
        });
      } catch (err) {
        if ((err as { code?: string }).code === 'P2002') {
          bump(summary.skipped, 'already-claimed');
        } else {
          bump(summary.skipped, 'claim-failed');
          this.logger.error(
            `Failed to claim digest for ${candidate.id}: ${(err as Error).message}`,
          );
        }
        return;
      }
    }

    try {
      const notification = await this.notifications.createRetentionDigest({
        userId: candidate.id,
        cadence,
        includeNudge,
        title:
          cadence === 'weekly'
            ? 'Your week on OfferMarket'
            : 'Your month on OfferMarket',
        body: 'Your profile summary is ready.',
        snapshot: snapshot as unknown as Record<string, unknown>,
      });

      if (!notification) {
        await this.prisma.digestSend.update({
          where: { id: claim.id },
          data: { status: 'skipped', reason: 'enqueue-skipped' },
        });
        bump(summary.skipped, 'enqueue-skipped');
        return;
      }

      await this.prisma.digestSend.update({
        where: { id: claim.id },
        data: {
          status: 'sent',
          sentAt: new Date(),
          notificationId: notification.id,
        },
      });
      summary.sent += 1;
    } catch (err) {
      await this.prisma.digestSend
        .update({
          where: { id: claim.id },
          data: { status: 'failed', reason: sanitizeReason(err) },
        })
        .catch(() => undefined);
      summary.failed += 1;
      this.logger.error(
        `Failed to enqueue digest for ${candidate.id}: ${(err as Error).message}`,
      );
    }
  }

  private buildSnapshot(
    cadence: DigestCadence,
    period: DigestPeriod,
    stats: DigestStats,
    includeNudge: boolean,
  ): Omit<RetentionDigestData, 'firstName'> {
    return {
      cadence,
      periodStart: period.periodStart.toISOString(),
      periodEnd: period.periodEnd.toISOString(),
      uniqueViewers: stats.uniqueViewers,
      viewersGated: stats.viewersGated,
      gatedReason: stats.gatedReason,
      selectedCompanyCount: stats.selectedCompanyCount,
      offersReceived: stats.offersReceived,
      offersAwaitingResponse: stats.offersAwaitingResponse,
      nudgeScore: stats.nudgeScore,
      nudgeComplete: stats.nudgeComplete,
      nudgeGaps: stats.nudgeGaps.slice(0, 3).map((gap) => {
        const mapped: { code: string; current?: number; target?: number } = {
          code: gap.code,
        };
        if (gap.current !== undefined) mapped.current = gap.current;
        if (gap.target !== undefined) mapped.target = gap.target;
        return mapped;
      }),
      includeNudge,
    };
  }

  private async loadCandidates(
    cadence: DigestCadence,
    now: Date,
  ): Promise<Candidate[]> {
    const minAgeDays = cadence === 'weekly' ? 7 : 30;

    return this.prisma.user.findMany({
      where: {
        role: 'WORKER',
        status: 'ACTIVE',
        emailVerified: true,
        deletedAt: null,
        digestFrequency: {
          in: cadence === 'weekly' ? ['WEEKLY', 'AUTO'] : ['MONTHLY', 'AUTO'],
        },
        lastLoginAt: { gte: new Date(now.getTime() - 60 * DAY_MS) },
        createdAt: { lte: new Date(now.getTime() - minAgeDays * DAY_MS) },
        worker: {
          is: { deletedAt: null, profileVisibility: { not: 'HIDDEN' } },
        },
      },
      select: {
        id: true,
        digestFrequency: true,
        status: true,
        emailVerified: true,
        deletedAt: true,
        lastLoginAt: true,
        createdAt: true,
        gdprFlags: { select: { processingRestricted: true } },
        consents: {
          where: { consentType: { in: ['EMAIL_NOTIFICATIONS', 'RETENTION_DIGEST'] } },
          orderBy: { createdAt: 'desc' },
          select: { consentType: true, status: true },
        },
        worker: {
          select: {
            id: true,
            profileVisibility: true,
            primaryTrade: true,
            deletedAt: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  private async loadRecentWeeklyWithin30Days(
    userIds: string[],
    now: Date,
  ): Promise<Set<string>> {
    if (userIds.length === 0) return new Set();

    const rows = await this.prisma.digestSend.findMany({
      where: {
        userId: { in: userIds },
        digestType: 'weekly',
        // Count holdout rows too: the monthly cadence exclusion must apply to
        // the treated and holdout cohorts alike, or the KPI compares different
        // populations (holdout users would keep receiving monthly rows).
        OR: [
          { status: 'sent', sentAt: { gte: new Date(now.getTime() - 30 * DAY_MS) } },
          { status: 'holdout', createdAt: { gte: new Date(now.getTime() - 30 * DAY_MS) } },
        ],
      },
      select: { userId: true },
    });
    return new Set(rows.map((row) => row.userId));
  }

  private async loadNudgeCounts(userIds: string[]): Promise<Map<string, number>> {
    if (userIds.length === 0) return new Map();

    const rows = await this.prisma.digestSend.groupBy({
      by: ['userId'],
      where: { userId: { in: userIds }, nudgeSent: true, status: 'sent' },
      _count: { _all: true },
    });

    return new Map(rows.map((row) => [row.userId, row._count._all]));
  }

  /**
   * Acquire the per-period run lock. Returns null when this period is already
   * completed or another instance is actively running it. A stale `running`
   * row (crashed process) is re-claimed after an hour so a retry can finish.
   */
  private async acquireRun(
    cadence: DigestCadence,
    periodKey: string,
    triggeredBy?: string,
  ): Promise<{ id: string } | null> {
    const existing = await this.prisma.digestRun.findUnique({
      where: { digestType_periodKey: { digestType: cadence, periodKey } },
    });

    if (existing) {
      if (existing.status === 'completed') return null;
      if (
        existing.status === 'running' &&
        Date.now() - existing.startedAt.getTime() < STALE_RUN_MS
      ) {
        return null;
      }
      return this.prisma.digestRun.update({
        where: { id: existing.id },
        data: {
          status: 'running',
          startedAt: new Date(),
          finishedAt: null,
          ...(triggeredBy ? { triggeredBy } : {}),
        },
        select: { id: true },
      });
    }

    try {
      return await this.prisma.digestRun.create({
        data: {
          digestType: cadence,
          periodKey,
          status: 'running',
          triggeredBy: triggeredBy ?? null,
        },
        select: { id: true },
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') return null;
      throw err;
    }
  }
}
