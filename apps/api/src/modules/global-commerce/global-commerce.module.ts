import { Global, Module } from '@nestjs/common';
import { GlobalCommerceService } from './global-commerce.service';
import { GlobalCommerceController } from './global-commerce.controller';

@Global()
@Module({
  providers: [GlobalCommerceService],
  controllers: [GlobalCommerceController],
  exports: [GlobalCommerceService],
})
export class GlobalCommerceModule {}
