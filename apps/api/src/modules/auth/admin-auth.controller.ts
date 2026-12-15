import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { CookieOptions, Request, Response } from 'express';
import { AuthService } from './auth.service';
import {
  AdminAuthGuard,
  AuthenticatedAdmin,
  CurrentAdmin,
} from '../../common/auth-context';
import { PrismaService } from '../../prisma/prisma.service';
import { CryptoService } from '../../common/crypto.service';

@ApiTags('Admin Auth')
@Controller('api/v1/admin/auth')
export class AdminAuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
  ) {}

  private cookieOpts(httpOnly: boolean, maxAgeMs: number): CookieOptions {
    return {
      httpOnly,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
      maxAge: maxAgeMs,
    };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: { email: string; password: string; totpCode?: string },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const data = await this.authService.loginAdmin(body, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    let csrfToken: string | undefined;
    if (!data.mfaRequired && data.accessToken) {
      res.cookie(
        'gcp_admin_token',
        data.accessToken,
        this.cookieOpts(true, 12 * 60 * 60 * 1000),
      );
      csrfToken = this.crypto.issueCsrfToken();
      res.cookie(
        'gcp_csrf',
        csrfToken,
        this.cookieOpts(false, 12 * 60 * 60 * 1000),
      );
    }
    return { success: true, data: { ...data, ...(csrfToken ? { csrfToken } : {}) } };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @Get('me')
  async me(@CurrentAdmin() admin: AuthenticatedAdmin) {
    return { success: true, data: admin };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @Post('mfa/setup')
  async setupMfa(@CurrentAdmin() admin: AuthenticatedAdmin) {
    const data = await this.authService.setupAdminMfa(admin.adminUserId);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @Post('mfa/enable')
  async enableMfa(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() body: { totpCode: string },
  ) {
    const data = await this.authService.enableAdminMfa(
      admin.adminUserId,
      body.totpCode,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.prisma.adminSession.updateMany({
      where: { id: admin.sessionId },
      data: { revokedAt: new Date() },
    });
    res.clearCookie('gcp_admin_token', {
      path: '/',
      ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
    });
    return { success: true, data: { loggedOut: true } };
  }
}
