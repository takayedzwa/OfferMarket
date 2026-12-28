import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

// ============================================================================
// RETENTION DIGEST CONFIG
// ----------------------------------------------------------------------------
// Four controls, all safe by default:
//   enabled       — false unless explicitly turned on (env or AdminSettings)
//   dryRun        — true unless explicitly turned off
//   maxRecipients — 0 = unlimited; >0 is the canary cap on treated users
//   holdoutPct    — 0–100 deterministic holdout for the completion KPI
//
// AdminSettings key `retention_digest` overrides the env values, giving ops a
// no-deploy kill switch / canary bump. (Snake_case because the admin settings
// endpoint rejects dots in keys.)
// ============================================================================

export const RETENTION_DIGEST_SETTINGS_KEY = 'retention_digest';

export interface RetentionDigestConfig {
  enabled: boolean;
  dryRun: boolean;
  maxRecipients: number;
  /** 0–100. Holdout users get no email; their row is recorded for comparison. */
  holdoutPct: number;
}

function envBoolean(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  return raw.trim().toLowerCase() === 'true';
}

function envNonNegativeInt(name: string, fallback: number): number {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : fallback;
}

@Injectable()
export class RetentionDigestConfigService {
  private readonly logger = new Logger(RetentionDigestConfigService.name);

  constructor(private readonly prisma: PrismaService) {}

  async load(): Promise<RetentionDigestConfig> {
    let stored: Partial<RetentionDigestConfig> = {};

    try {
      const row = await this.prisma.adminSettings.findUnique({
        where: { key: RETENTION_DIGEST_SETTINGS_KEY },
      });
      if (row?.value && typeof row.value === 'object' && !Array.isArray(row.value)) {
        stored = row.value as Partial<RetentionDigestConfig>;
      }
    } catch (err) {
      // A config read must never take the cron down.
      this.logger.warn(`Failed to read ${RETENTION_DIGEST_SETTINGS_KEY}: ${(err as Error).message}`);
    }

    return {
      enabled:
        typeof stored.enabled === 'boolean'
          ? stored.enabled
          : envBoolean('RETENTION_DIGEST_ENABLED', false),
      dryRun:
        typeof stored.dryRun === 'boolean'
          ? stored.dryRun
          : envBoolean('RETENTION_DIGEST_DRY_RUN', true),
      maxRecipients:
        typeof stored.maxRecipients === 'number' && stored.maxRecipients >= 0
          ? Math.floor(stored.maxRecipients)
          : envNonNegativeInt('RETENTION_DIGEST_MAX_RECIPIENTS', 0),
      holdoutPct: clampPct(
        typeof stored.holdoutPct === 'number'
          ? stored.holdoutPct
          : envNonNegativeInt('RETENTION_DIGEST_HOLDOUT_PCT', 0),
      ),
    };
  }
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.floor(value)));
}
