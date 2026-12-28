import { Module } from '@nestjs/common';
import { WorkersController } from './workers.controller';
import { WorkersService } from './workers.service';
import { WorkerStatsService } from './worker-stats.service';
import { ProfileViewService } from './profile-view.service';
import { AnonymousProfilePipe } from './pipes/anonymous-profile.pipe';
import { PrismaModule } from '../../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [WorkersController],
  providers: [WorkersService, WorkerStatsService, ProfileViewService, AnonymousProfilePipe],
  exports: [WorkersService, WorkerStatsService, ProfileViewService],
})
export class WorkersModule {}
