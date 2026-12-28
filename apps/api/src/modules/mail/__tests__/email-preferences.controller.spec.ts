import { BadRequestException } from '@nestjs/common';
import { EmailPreferencesController } from '../email-preferences.controller';

describe('EmailPreferencesController', () => {
  let controller: EmailPreferencesController;
  let tokens: { verify: jest.Mock };
  let preferences: {
    getPreferences: jest.Mock;
    updatePreferences: jest.Mock;
    unsubscribe: jest.Mock;
  };

  beforeEach(() => {
    tokens = { verify: jest.fn() };
    preferences = {
      getPreferences: jest.fn().mockResolvedValue({ emailMasked: 'j***@x.test' }),
      updatePreferences: jest.fn().mockResolvedValue({}),
      unsubscribe: jest.fn().mockResolvedValue({ digestFrequency: 'OFF' }),
    };
    controller = new EmailPreferencesController(tokens as any, preferences as any);
  });

  it('rejects a missing or invalid token', async () => {
    await expect(controller.get(undefined)).rejects.toThrow(BadRequestException);
    tokens.verify.mockReturnValue(null);
    await expect(controller.get('bad')).rejects.toThrow(BadRequestException);
  });

  it('GET is read-only and delegates to getPreferences', async () => {
    tokens.verify.mockReturnValue({ userId: 'user-1' });

    await controller.get('tok');

    expect(preferences.getPreferences).toHaveBeenCalledWith('user-1');
    expect(preferences.updatePreferences).not.toHaveBeenCalled();
  });

  it('POST delegates the update with request metadata', async () => {
    tokens.verify.mockReturnValue({ userId: 'user-1' });

    await controller.update(
      { token: 'tok', digestFrequency: 'OFF', nudgeConsent: false },
      { ip: '1.2.3.4', headers: { 'user-agent': 'ua' } },
    );

    expect(preferences.updatePreferences).toHaveBeenCalledWith(
      'user-1',
      { digestFrequency: 'OFF', nudgeConsent: false },
      { ipAddress: '1.2.3.4', userAgent: 'ua' },
    );
  });

  it('one-click unsubscribes the token user', async () => {
    tokens.verify.mockReturnValue({ userId: 'user-1' });

    await controller.oneClick('tok');

    expect(preferences.unsubscribe).toHaveBeenCalledWith('user-1');
  });
});
