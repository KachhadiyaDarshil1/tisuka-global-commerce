import { Module } from '@nestjs/common';
import { MarketingCrmController } from './marketing-crm.controller';

@Module({
  controllers: [MarketingCrmController],
})
export class MarketingCrmModule {}
