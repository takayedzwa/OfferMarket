import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { RolesGuard } from '../../guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RetentionDigestService } from './retention-digest.service';
import { RunDigestDto } from './dto/run-digest.dto';

// ============================================================================
// RETENTION DIGEST ADMIN API
// ----------------------------------------------------------------------------
// Lets an admin trigger a run for the current period without waiting for the
// cron. `dryRun: true` is allowed even while the engine is disabled, so the
// cohort can be validated before enabling real sends. A real run still obeys
// RETENTION_DIGEST_ENABLED and the per-period run lock.
// ============================================================================

@Controller('admin/retention-digest')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class RetentionDigestAdminController {
  constructor(private readonly digest: RetentionDigestService) {}

  @Post('run')
  @Throttle({ short: { ttl: 60_000, limit: 5 } })
  run(@Body() dto: RunDigestDto) {
    return dto.digestType === 'weekly'
      ? this.digest.runWeekly(undefined, { dryRun: dto.dryRun })
      : this.digest.runMonthly(undefined, { dryRun: dto.dryRun });
  }
}
