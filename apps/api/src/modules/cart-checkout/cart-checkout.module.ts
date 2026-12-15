import { Global, Module } from '@nestjs/common';
import { CartService } from './cart.service';
import { CartController } from './cart.controller';

@Global()
@Module({
  providers: [CartService],
  controllers: [CartController],
  exports: [CartService],
})
export class CartCheckoutModule {}
