import * as jwt from 'jsonwebtoken';
import { EmailPreferencesTokenService } from '../email-preferences-token.service';

describe('EmailPreferencesTokenService', () => {
  const service = new EmailPreferencesTokenService();

  it('round-trips a user id', () => {
    const token = service.sign('user-1');
    expect(service.verify(token)).toEqual({ userId: 'user-1' });
  });

  it('rejects malformed and tampered tokens', () => {
    expect(service.verify('not-a-token')).toBeNull();
    const token = service.sign('user-1');
    expect(service.verify(`${token}x`)).toBeNull();
  });

  it('rejects a token minted for another audience', () => {
    const secret =
      process.env.EMAIL_PREFERENCES_SECRET || 'dev-email-preferences-secret';
    const token = jwt.sign({ sub: 'user-1' }, secret, { audience: 'access' });
    expect(service.verify(token)).toBeNull();
  });
});
