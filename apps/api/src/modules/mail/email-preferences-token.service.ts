import { Injectable } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';

// ============================================================================
// EMAIL PREFERENCES TOKEN
// ----------------------------------------------------------------------------
// A signed, user-scoped token that lets a worker manage email preferences from
// an email link without logging in. It is deliberately:
//   - audience-scoped (`email-preferences`) so it can never be used as an
//     access token;
//   - signed with a DEDICATED secret (never JWT_SECRET), so even if the
//     audience check were bypassed it is not an access-token credential;
//   - PII-free (only the opaque user UUID in `sub`);
//   - time-limited (30 days) with a login fallback on the web page;
//   - generated at send time, never stored in Notification.actionData, the
//     outbox, or logs.
// ============================================================================

const AUDIENCE = 'email-preferences';
const EXPIRES_IN = '30d';
const DEV_SECRET = 'dev-email-preferences-secret';

@Injectable()
export class EmailPreferencesTokenService {
  private readonly secret: string;

  constructor() {
    const secret = process.env.EMAIL_PREFERENCES_SECRET?.trim();
    // Fail closed everywhere except the Jest environment. A staging/preview
    // deploy with NODE_ENV unset must not accept tokens signed with a value
    // that is in the repository.
    if (!secret && process.env.NODE_ENV !== 'test') {
      throw new Error(
        'EMAIL_PREFERENCES_SECRET is required (generate one with: openssl rand -hex 32)',
      );
    }
    this.secret = secret || DEV_SECRET;
  }

  sign(userId: string): string {
    return jwt.sign({ sub: userId }, this.secret, {
      algorithm: 'HS256',
      audience: AUDIENCE,
      expiresIn: EXPIRES_IN,
    });
  }

  verify(token: string): { userId: string } | null {
    try {
      const payload = jwt.verify(token, this.secret, {
        algorithms: ['HS256'],
        audience: AUDIENCE,
      });
      if (typeof payload === 'string' || !payload.sub || typeof payload.sub !== 'string') {
        return null;
      }
      return { userId: payload.sub };
    } catch {
      return null;
    }
  }
}
