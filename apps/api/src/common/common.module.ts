import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { CryptoService } from './crypto.service';
import { RedisService } from './redis.service';
import { AuditService } from './audit.service';
import { ShiprocketService } from './shiprocket.service';
import { CsrfGuard } from './csrf.guard';
import {
  AdminAuthGuard,
  CustomerAuthGuard,
  OptionalCustomerAuthGuard,
} from './auth-context';

@Global()
@Module({
  imports: [JwtModule.register({})],
  providers: [
    CryptoService,
    RedisService,
    AuditService,
    ShiprocketService,
    CsrfGuard,
    CustomerAuthGuard,
    OptionalCustomerAuthGuard,
    AdminAuthGuard,
  ],
  exports: [
    JwtModule,
    CryptoService,
    RedisService,
    AuditService,
    ShiprocketService,
    CsrfGuard,
    CustomerAuthGuard,
    OptionalCustomerAuthGuard,
    AdminAuthGuard,
  ],
})
export class CommonModule {}
