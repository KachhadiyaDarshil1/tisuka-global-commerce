import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { CookieOptions, Request, Response } from 'express';
import { AuthService } from './auth.service';
import { CryptoService } from '../../common/crypto.service';

@ApiTags('Auth (Customer)')
@Controller('api/v1/auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly crypto: CryptoService,
  ) {}

  private cookieOpts(httpOnly: boolean, maxAgeMs: number): CookieOptions {
    const isProd = process.env.NODE_ENV === 'production';
    return {
      httpOnly,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
      ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
      maxAge: maxAgeMs,
    };
  }

  private issueAuthAndCsrfCookies(res: Response, accessToken: string) {
    res.cookie(
      'gcp_customer_token',
      accessToken,
      this.cookieOpts(true, 24 * 60 * 60 * 1000),
    );
    const csrfToken = this.crypto.issueCsrfToken();
    res.cookie('gcp_csrf', csrfToken, this.cookieOpts(false, 24 * 60 * 60 * 1000));
    return csrfToken;
  }

  @Get('csrf')
  csrfToken(@Res({ passthrough: true }) res: Response) {
    const csrfToken = this.crypto.issueCsrfToken();
    res.cookie('gcp_csrf', csrfToken, this.cookieOpts(false, 24 * 60 * 60 * 1000));
    return { success: true, data: { csrfToken } };
  }

  @Post('register')
  async register(
    @Body()
    body: {
      email: string;
      password: string;
      firstName: string;
      lastName: string;
      phone?: string;
      preferredCountry?: string;
      preferredCurrency?: string;
    },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const guestToken = req.headers['x-guest-token'] as string | undefined;
    const data = await this.authService.registerCustomer(
      { ...body, guestToken },
      {
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    );
    if (data.accessToken) {
      const csrfToken = this.issueAuthAndCsrfCookies(res, data.accessToken);
      return { success: true, data: { ...data, csrfToken } };
    }
    return { success: true, data };
  }

  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  async verifyOtp(
    @Body() body: { target: string; code: string; purpose?: string },
  ) {
    const data = await this.authService.verifyCustomerOtp(body);
    return { success: true, data };
  }

  @Post('request-otp')
  @HttpCode(HttpStatus.OK)
  async requestOtp(
    @Body() body: { target: string; channel?: 'EMAIL' | 'SMS'; purpose?: string },
  ) {
    const data = await this.authService.requestOtp(body);
    return { success: true, data };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: { email: string; password: string },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const guestToken = req.headers['x-guest-token'] as string | undefined;
    const data = await this.authService.loginCustomer(
      { ...body, guestToken },
      {
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    );
    const csrfToken = this.issueAuthAndCsrfCookies(res, data.accessToken);
    return { success: true, data: { ...data, csrfToken } };
  }

  @Post('login-otp')
  @HttpCode(HttpStatus.OK)
  async loginOtp(
    @Body() body: { target: string; code: string },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const guestToken = req.headers['x-guest-token'] as string | undefined;
    const data = await this.authService.loginCustomerWithOtp(
      { ...body, guestToken },
      {
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    );
    const csrfToken = this.issueAuthAndCsrfCookies(res, data.accessToken);
    return { success: true, data: { ...data, csrfToken } };
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  async forgotPassword(@Body() body: { email: string }) {
    const data = await this.authService.requestPasswordReset(body.email);
    return { success: true, data };
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Body() body: { token: string; newPassword: string }) {
    const data = await this.authService.resetPassword(body.token, body.newPassword);
    return { success: true, data };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie('gcp_customer_token', {
      path: '/',
      ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
    });
    return { success: true, data: { loggedOut: true } };
  }
}
