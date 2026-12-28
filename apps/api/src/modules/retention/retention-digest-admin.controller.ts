import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { RolesGuard } from '../../guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RetentionDigestService } from './retention-digest.service';
import { RetentionDigestReportService } from './retention-digest-report.service';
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
  constructor(
    private readonly digest: RetentionDigestService,
    private readonly report: RetentionDigestReportService,
  ) {}

  @Post('run')
  @Throttle({ short: { ttl: 60_000, limit: 5 } })
  run(@Body() dto: RunDigestDto, @Req() req: any) {
    const options = { dryRun: dto.dryRun, triggeredBy: req.user?.id };
    return dto.digestType === 'weekly'
      ? this.digest.runWeekly(undefined, options)
      : this.digest.runMonthly(undefined, options);
  }

  /** Treated-vs-holdout KPI report for one period. */
  @Get('report')
  @Throttle({ short: { ttl: 60_000, limit: 30 } })
  reportForPeriod(
    @Query('digestType') digestType?: string,
    @Query('periodKey') periodKey?: string,
  ) {
    if (digestType !== 'weekly' && digestType !== 'monthly') {
      throw new BadRequestException('digestType must be weekly or monthly');
    }
    const periodPattern = digestType === 'weekly' ? /^\d{4}-W\d{2}$/ : /^\d{4}-\d{2}$/;
    if (!periodKey || !periodPattern.test(periodKey)) {
      throw new BadRequestException(
        digestType === 'weekly'
          ? 'periodKey must look like 2026-W52'
          : 'periodKey must look like 2026-11',
      );
    }
    return this.report.getReport(digestType, periodKey);
  }
}
