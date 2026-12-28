import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from '../../prisma/prisma.module';
import { WorkersModule } from '../workers/workers.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { RetentionDigestConfigService } from './retention-digest.config';
import { RetentionDigestService } from './retention-digest.service';
import { RetentionDigestReportService } from './retention-digest-report.service';
import { RetentionDigestAdminController } from './retention-digest-admin.controller';

// ============================================================================
// RETENTION MODULE
// ----------------------------------------------------------------------------
// Owns the weekly/monthly digest engine. The cron is schedule-driven but safe
// by default: disabled + dry-run until explicitly enabled through
// RETENTION_DIGEST_ENABLED / AdminSettings `retention_digest`.
// ============================================================================

@Module({
  imports: [
    PrismaModule,
    ScheduleModule.forRoot(),
    WorkersModule,
    NotificationsModule,
  ],
  providers: [RetentionDigestConfigService, RetentionDigestService, RetentionDigestReportService],
  controllers: [RetentionDigestAdminController],
  exports: [RetentionDigestService],
})
export class RetentionModule {}
