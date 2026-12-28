import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ERROR_CODES } from '../i18n/error-codes';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service';
import { resolveJwtSecret } from './jwt-secret';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: resolveJwtSecret(),
      algorithms: ['HS256'],
    });
  }

  async validate(payload: any) {
    // A token minted for a non-access audience (e.g. an email-preferences link)
    // must never authenticate an API session — even if it happens to be signed
    // with the access-token secret. Access tokens historically have no `aud`;
    // that remains valid.
    if (payload.aud && payload.aud !== 'access') {
      throw new UnauthorizedException('Invalid token audience');
    }

    // Check if this token has been blacklisted (e.g. user logged out)
    if (payload.jti) {
      const blacklisted = await this.prisma.blacklistedToken.findUnique({
        where: { jti: payload.jti },
      });
      if (blacklisted) {
        throw new UnauthorizedException({ code: ERROR_CODES.AUTH_TOKEN_REVOKED, message: 'Token has been revoked' });
      }
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });

    if (!user) {
      throw new UnauthorizedException({ code: ERROR_CODES.AUTH_USER_NOT_FOUND, message: 'User not found' });
    }

    if (user.deletedAt) {
      throw new UnauthorizedException({ code: ERROR_CODES.AUTH_ACCOUNT_DELETED, message: 'Account has been deleted' });
    }

    if (user.status === 'BANNED') {
      throw new UnauthorizedException({ code: ERROR_CODES.AUTH_ACCOUNT_BANNED, message: 'Account has been banned' });
    }

    if (user.status === 'SUSPENDED') {
      throw new UnauthorizedException({ code: ERROR_CODES.AUTH_ACCOUNT_SUSPENDED, message: 'Account has been suspended' });
    }

    // Also reject if user status is DELETED (e.g. worker profile was deleted)
    if (user.status === 'DELETED') {
      throw new UnauthorizedException({ code: ERROR_CODES.AUTH_ACCOUNT_DELETED, message: 'Account has been deleted' });
    }

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
    };
  }
}
