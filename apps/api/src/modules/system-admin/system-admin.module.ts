import { Module } from '@nestjs/common';
import { SystemAdminService } from './system-admin.service';
import { SystemAdminController } from './system-admin.controller';
import { JobsService } from './jobs.service';

@Module({
  providers: [SystemAdminService, JobsService],
  controllers: [SystemAdminController],
  exports: [SystemAdminService, JobsService],
})
export class SystemAdminModule {}
