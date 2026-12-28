import { NotFoundException } from '@nestjs/common';
import { EmailPreferencesService } from '../email-preferences.service';

describe('EmailPreferencesService', () => {
  let prisma: any;
  let service: EmailPreferencesService;

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn(), update: jest.fn() },
      consent: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
      emailOutbox: { deleteMany: jest.fn() },
    };
    service = new EmailPreferencesService(prisma);
  });

  it('returns masked email, frequency and nudge consent', async () => {
    prisma.user.findUnique.mockResolvedValue({
      email: 'jane@example.com',
      digestFrequency: 'AUTO',
    });
    prisma.consent.findFirst.mockResolvedValue({ status: 'GIVEN' });

    await expect(service.getPreferences('user-1')).resolves.toEqual({
      emailMasked: 'j***@example.com',
      digestFrequency: 'AUTO',
      nudgeConsent: true,
    });
  });

  it('throws when the token user no longer exists', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.getPreferences('missing')).rejects.toThrow(NotFoundException);
  });

  it('updates the cadence preference', async () => {
    prisma.user.update.mockResolvedValue({});
    prisma.user.findUnique.mockResolvedValue({
      email: 'jane@example.com',
      digestFrequency: 'MONTHLY',
    });
    prisma.consent.findFirst.mockResolvedValue(null);

    const result = await service.updatePreferences('user-1', {
      digestFrequency: 'MONTHLY',
    });

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { digestFrequency: 'MONTHLY' },
    });
    expect(result.digestFrequency).toBe('MONTHLY');
  });

  it('creates a RETENTION_DIGEST consent row when granted', async () => {
    prisma.consent.findFirst
      .mockResolvedValueOnce(null) // setNudgeConsent lookup
      .mockResolvedValueOnce({ status: 'GIVEN' }); // getPreferences lookup
    prisma.consent.create.mockResolvedValue({});
    prisma.user.findUnique.mockResolvedValue({
      email: 'jane@example.com',
      digestFrequency: 'AUTO',
    });

    const result = await service.updatePreferences(
      'user-1',
      { nudgeConsent: true },
      { ipAddress: '127.0.0.1', userAgent: 'test' },
    );

    expect(prisma.consent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-1',
        consentType: 'RETENTION_DIGEST',
        status: 'GIVEN',
        legalBasis: 'CONSENT',
        ipAddress: '127.0.0.1',
        userAgent: 'test',
      }),
    });
    expect(result.nudgeConsent).toBe(true);
  });

  it('withdraws an existing nudge consent without 404ing', async () => {
    prisma.consent.findFirst
      .mockResolvedValueOnce({ id: 'consent-1', status: 'GIVEN' })
      .mockResolvedValueOnce({ status: 'WITHDRAWN' });
    prisma.consent.update.mockResolvedValue({});
    prisma.user.findUnique.mockResolvedValue({
      email: 'jane@example.com',
      digestFrequency: 'AUTO',
    });

    const result = await service.updatePreferences('user-1', { nudgeConsent: false });

    expect(prisma.consent.update).toHaveBeenCalledWith({
      where: { id: 'consent-1' },
      data: expect.objectContaining({ status: 'WITHDRAWN' }),
    });
    expect(result.nudgeConsent).toBe(false);
  });

  it('one-click unsubscribe sets OFF and deletes pending digest rows', async () => {
    prisma.user.update.mockResolvedValue({});
    prisma.user.findUnique.mockResolvedValue({
      email: 'jane@example.com',
      digestFrequency: 'OFF',
    });
    prisma.consent.findFirst.mockResolvedValue(null);

    const result = await service.unsubscribe('user-1');

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { digestFrequency: 'OFF' },
    });
    expect(prisma.emailOutbox.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', emailType: 'retention_digest', status: 'pending' },
    });
    expect(result.digestFrequency).toBe('OFF');
  });
});
