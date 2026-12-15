import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { PermissionKey } from '@gcp/shared';
import { PrismaService } from '../prisma/prisma.service';
import { CryptoService } from './crypto.service';
import { getAdminJwtSecret, getCustomerJwtSecret } from './security-config';

export const PERMISSIONS_METADATA_KEY = 'required_permissions';
export const RequirePermissions = (...permissions: PermissionKey[]) =>
  SetMetadata(PERMISSIONS_METADATA_KEY, permissions);

export interface AuthenticatedCustomer {
  userId: string;
  email: string;
  sessionId?: string;
}

export interface AuthenticatedAdmin {
  adminUserId: string;
  email: string;
  fullName: string;
  roles: string[];
  permissions: string[];
  sessionId: string;
  mfaVerified: boolean;
}

export const CurrentCustomer = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedCustomer => {
    const req = ctx.switchToHttp().getRequest();
    return req.customer;
  },
);

export const CurrentAdmin = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedAdmin => {
    const req = ctx.switchToHttp().getRequest();
    return req.admin;
  },
);

@Injectable()
export class CustomerAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const token =
      req.cookies?.['gcp_customer_token'] ||
      this.extractBearer(req.headers?.authorization);

    if (!token) {
      throw new UnauthorizedException('Customer authentication required');
    }

    try {
      const payload = await this.jwtService.verifyAsync<{
        sub: string;
        email: string;
        type: string;
        sessionId?: string;
      }>(token, {
        secret: getCustomerJwtSecret(),
      });
      if (payload.type !== 'customer') {
        throw new UnauthorizedException('Invalid customer token');
      }

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, email: true, status: true },
      });
      if (!user || user.status === 'SUSPENDED' || user.status === 'DELETED') {
        throw new UnauthorizedException('Customer account unavailable');
      }

      if (payload.sessionId) {
        const session = await this.prisma.userSession.findUnique({
          where: { id: payload.sessionId },
        });
        if (!session || session.revokedAt || session.expiresAt < new Date()) {
          throw new UnauthorizedException('Customer session revoked or expired');
        }
      }

      req.customer = {
        userId: user.id,
        email: user.email,
        sessionId: payload.sessionId,
      } satisfies AuthenticatedCustomer;
      return true;
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new UnauthorizedException('Invalid or expired session token');
    }
  }

  private extractBearer(header?: string): string | null {
    if (!header || !header.startsWith('Bearer ')) return null;
    return header.slice(7).trim();
  }
}

@Injectable()
export class OptionalCustomerAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const header = req.headers?.authorization;
    const token =
      req.cookies?.['gcp_customer_token'] ||
      (header?.startsWith('Bearer ') ? header.slice(7).trim() : null);

    if (token) {
      try {
        const payload = await this.jwtService.verifyAsync<{
          sub: string;
          email: string;
          type: string;
        }>(token, {
          secret: getCustomerJwtSecret(),
        });
        if (payload.type === 'customer') {
          req.customer = {
            userId: payload.sub,
            email: payload.email,
          };
        }
      } catch {
        // Optional auth ignores invalid tokens
      }
    }
    return true;
  }
}

@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const header = req.headers?.authorization;
    const token =
      req.cookies?.['gcp_admin_token'] ||
      (header?.startsWith('Bearer ') ? header.slice(7).trim() : null);

    if (!token) {
      throw new UnauthorizedException('Admin authentication required');
    }

    let payload: {
      sub: string;
      email: string;
      type: string;
      sessionId: string;
    };
    try {
      payload = await this.jwtService.verifyAsync(token, {
        secret: getAdminJwtSecret(),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired admin session');
    }

    if (payload.type !== 'admin') {
      throw new UnauthorizedException('Invalid admin token');
    }

    const session = await this.prisma.adminSession.findUnique({
      where: { id: payload.sessionId },
    });
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Admin session revoked or expired');
    }

    const adminUser = await this.prisma.adminUser.findUnique({
      where: { id: payload.sub },
      include: {
        roles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
        permissionOverrides: {
          include: { permission: true },
        },
      },
    });

    if (!adminUser || !adminUser.isActive) {
      throw new UnauthorizedException('Admin account disabled');
    }

    if (adminUser.mfaEnabled && !session.mfaVerified) {
      throw new ForbiddenException('MFA verification required for this admin session');
    }

    const permissionSet = new Set<string>();
    const roleSlugs: string[] = [];
    for (const ur of adminUser.roles) {
      roleSlugs.push(ur.role.slug);
      for (const rp of ur.role.permissions) {
        permissionSet.add(rp.permission.key);
      }
    }
    for (const ov of adminUser.permissionOverrides) {
      if (ov.allow) permissionSet.add(ov.permission.key);
      else permissionSet.delete(ov.permission.key);
    }

    const requiredPermissions =
      this.reflector.getAllAndOverride<PermissionKey[]>(
        PERMISSIONS_METADATA_KEY,
        [context.getHandler(), context.getClass()],
      ) || [];

    const isSuperAdmin = roleSlugs.includes('SUPER_ADMIN');
    if (
      requiredPermissions.length > 0 &&
      !isSuperAdmin &&
      !requiredPermissions.every((p) => permissionSet.has(p))
    ) {
      throw new ForbiddenException(
        `Missing required permissions: ${requiredPermissions.join(', ')}`,
      );
    }

    req.admin = {
      adminUserId: adminUser.id,
      email: adminUser.email,
      fullName: adminUser.fullName,
      roles: roleSlugs,
      permissions: Array.from(permissionSet),
      sessionId: session.id,
      mfaVerified: session.mfaVerified,
    } satisfies AuthenticatedAdmin;

    return true;
  }
}
