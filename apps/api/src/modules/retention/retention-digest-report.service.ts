import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { buildNudgeReport } from '../workers/profile-completeness';
import { NUDGE_WORKER_SELECT } from '../workers/nudge-worker-select';

// ============================================================================
// RETENTION DIGEST REPORT
// ----------------------------------------------------------------------------
// Read-only KPI report for one digest period. Primary metric: profile
// completion, treated vs holdout. Delivery counts come from the outbox; the
// digest row itself only records enqueue intent.
//
// `liftPct` is the difference in completion rate in percentage points
// (treated − holdout), not a relative lift.
// ============================================================================

export interface CohortCompletion {
  /** Users in the cohort whose current profile could be measured. */
  users: number;
  avgScoreAtSend: number | null;
  avgCurrentScore: number | null;
  completed: number;
  completionRate: number | null;
}

export interface DigestReport {
  digestType: string;
  periodKey: string;
  sends: {
    total: number;
    sent: number;
    holdout: number;
    failed: number;
    skipped: number;
    claimed: number;
  };
  delivery: {
    pending: number;
    sending: number;
    sent: number;
    failed: number;
    suppressed: number;
  };
  completion: {
    treated: CohortCompletion;
    holdout: CohortCompletion;
    liftPct: number | null;
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function scoreFromStats(stats: unknown): number | null {
  if (!stats || typeof stats !== 'object') return null;
  const score = (stats as { nudgeScore?: unknown }).nudgeScore;
  return typeof score === 'number' && Number.isFinite(score) ? score : null;
}

@Injectable()
export class RetentionDigestReportService {
  constructor(private readonly prisma: PrismaService) {}

  async getReport(digestType: string, periodKey: string): Promise<DigestReport> {
    const rows = await this.prisma.digestSend.findMany({
      where: { digestType, periodKey },
      select: {
        userId: true,
        status: true,
        notificationId: true,
        stats: true,
      },
    });

    const sends = {
      total: rows.length,
      sent: 0,
      holdout: 0,
      failed: 0,
      skipped: 0,
      claimed: 0,
    };
    for (const row of rows) {
      switch (row.status) {
        case 'sent': sends.sent += 1; break;
        case 'holdout': sends.holdout += 1; break;
        case 'failed': sends.failed += 1; break;
        case 'skipped': sends.skipped += 1; break;
        case 'claimed': sends.claimed += 1; break;
        default: break;
      }
    }

    const notificationIds = rows
      .map((row) => row.notificationId)
      .filter((id): id is string => !!id);
    // Chunk the IN list: a large period can exceed Postgres's parameter limit.
    const outboxRows: Array<{ status: string }> = [];
    for (let i = 0; i < notificationIds.length; i += 500) {
      const chunk = notificationIds.slice(i, i + 500);
      const found = await this.prisma.emailOutbox.findMany({
        where: { notificationId: { in: chunk } },
        select: { status: true },
      });
      outboxRows.push(...found);
    }

    const delivery = {
      pending: 0,
      sending: 0,
      sent: 0,
      failed: 0,
      suppressed: 0,
    };
    for (const row of outboxRows) {
      switch (row.status) {
        case 'pending': delivery.pending += 1; break;
        case 'sending': delivery.sending += 1; break;
        case 'sent': delivery.sent += 1; break;
        case 'failed': delivery.failed += 1; break;
        case 'suppressed': delivery.suppressed += 1; break;
        default: break;
      }
    }

    // `claimed` is intent-to-treat: the enqueue may have succeeded even if the
    // final status update was lost, so it belongs in the treated cohort.
    const treatedRows = rows.filter(
      (row) => row.status === 'sent' || row.status === 'claimed',
    );
    const holdoutRows = rows.filter((row) => row.status === 'holdout');
    const userIds = [...new Set(rows.map((row) => row.userId))];

    const workers = userIds.length
      ? await this.prisma.worker.findMany({
          where: { userId: { in: userIds }, deletedAt: null },
          select: NUDGE_WORKER_SELECT,
        })
      : [];
    const workerByUser = new Map(workers.map((worker) => [worker.userId, worker]));

    const treated = this.summarizeCohort(treatedRows, workerByUser);
    const holdout = this.summarizeCohort(holdoutRows, workerByUser);
    const liftPct =
      treated.completionRate !== null && holdout.completionRate !== null
        ? round1(treated.completionRate - holdout.completionRate)
        : null;

    return {
      digestType,
      periodKey,
      sends,
      delivery,
      completion: { treated, holdout, liftPct },
    };
  }

  private summarizeCohort(
    rows: Array<{ userId: string; status: string; stats: unknown }>,
    workerByUser: Map<string, any>,
  ): CohortCompletion {
    let users = 0;
    let scoreAtSendSum = 0;
    let scoreAtSendCount = 0;
    let currentSum = 0;
    let currentCount = 0;
    let completed = 0;

    for (const row of rows) {
      const atSend = scoreFromStats(row.stats);
      if (atSend !== null) {
        scoreAtSendSum += atSend;
        scoreAtSendCount += 1;
      }

      const worker = workerByUser.get(row.userId);
      if (worker) {
        // `users` is the completion denominator: users whose current profile
        // could be measured. Deleted profiles are excluded so `users` and
        // `completionRate` stay consistent.
        users += 1;
        const current = buildNudgeReport(worker);
        currentSum += current.score;
        currentCount += 1;
        if (current.complete) completed += 1;
      }
    }

    return {
      users,
      avgScoreAtSend: scoreAtSendCount ? round1(scoreAtSendSum / scoreAtSendCount) : null,
      avgCurrentScore: currentCount ? round1(currentSum / currentCount) : null,
      completed,
      completionRate: currentCount ? round1((completed / currentCount) * 100) : null,
    };
  }
}
