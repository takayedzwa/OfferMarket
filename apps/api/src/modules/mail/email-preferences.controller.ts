import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { EmailPreferencesTokenService } from './email-preferences-token.service';
import {
  EmailPreferencesService,
  RequestMeta,
} from './email-preferences.service';
import { UpdateEmailPreferencesDto } from './dto/email-preferences.dto';

// ============================================================================
// EMAIL PREFERENCES CONTROLLER (public, token-authenticated)
// ----------------------------------------------------------------------------
// The email footer links here with a signed token so a worker can manage the
// digest without logging in. GET is read-only; all mutations are POST. The
// one-click endpoint is the target of the List-Unsubscribe-Post header, whose
// body is `List-Unsubscribe=One-Click` (hence token in the query string).
//
// No JWT guard: the HMAC/JWT audience-scoped token is the credential. The
// global ProcessingRestrictionGuard allows requests with no user context.
// ============================================================================

@Controller('email-preferences')
export class EmailPreferencesController {
  constructor(
    private readonly tokens: EmailPreferencesTokenService,
    private readonly preferences: EmailPreferencesService,
  ) {}

  /** Read current preferences for the token's user. Never mutates. */
  @Get()
  @Header('Cache-Control', 'no-store')
  @Header('Pragma', 'no-cache')
  @Throttle({ short: { ttl: 60_000, limit: 30 } })
  async get(@Query('token') token?: string) {
    return this.preferences.getPreferences(this.requireUserId(token));
  }

  /** Update cadence and/or nudge consent. */
  @Post()
  @Header('Cache-Control', 'no-store')
  @Throttle({ short: { ttl: 60_000, limit: 20 } })
  async update(@Body() dto: UpdateEmailPreferencesDto, @Req() req: any) {
    const userId = this.requireUserId(dto.token);
    return this.preferences.updatePreferences(
      userId,
      { digestFrequency: dto.digestFrequency, nudgeConsent: dto.nudgeConsent },
      this.requestMeta(req),
    );
  }

  /** RFC 8058 one-click unsubscribe target. Sets digest frequency to OFF. */
  @Post('one-click')
  @HttpCode(200)
  @Throttle({ short: { ttl: 60_000, limit: 20 } })
  async oneClick(@Query('token') token?: string) {
    return this.preferences.unsubscribe(this.requireUserId(token));
  }

  private requireUserId(token?: string): string {
    if (!token) throw new BadRequestException('token is required');
    const payload = this.tokens.verify(token);
    if (!payload) throw new BadRequestException('Invalid or expired token');
    return payload.userId;
  }

  private requestMeta(req: any): RequestMeta {
    return {
      // Express computes req.ip from the trusted proxy hop; never read
      // x-forwarded-for directly (client-spoofable).
      ipAddress: req?.ip ?? null,
      userAgent: req?.headers?.['user-agent'],
    };
  }
}
