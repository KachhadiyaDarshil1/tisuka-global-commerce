import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { MeController } from './me.controller';
import { AdminAuthController } from './admin-auth.controller';

@Module({
  providers: [AuthService],
  controllers: [AuthController, MeController, AdminAuthController],
  exports: [AuthService],
})
export class AuthModule {}
