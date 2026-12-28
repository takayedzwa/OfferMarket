import { BadRequestException } from '@nestjs/common';
import { RetentionDigestAdminController } from '../retention-digest-admin.controller';

describe('RetentionDigestAdminController', () => {
  const digest = {
    runWeekly: jest.fn().mockResolvedValue({ digestType: 'weekly' }),
    runMonthly: jest.fn().mockResolvedValue({ digestType: 'monthly' }),
  };
  const report = {
    getReport: jest.fn().mockResolvedValue({ digestType: 'weekly', periodKey: '2026-W52' }),
  };
  const controller = new RetentionDigestAdminController(digest as any, report as any);
  const req = { user: { id: 'admin-1' } };

  beforeEach(() => jest.clearAllMocks());

  it('delegates a weekly run with the dry-run override and actor', async () => {
    await controller.run({ digestType: 'weekly', dryRun: true }, req);

    expect(digest.runWeekly).toHaveBeenCalledWith(undefined, {
      dryRun: true,
      triggeredBy: 'admin-1',
    });
    expect(digest.runMonthly).not.toHaveBeenCalled();
  });

  it('delegates a monthly run', async () => {
    await controller.run({ digestType: 'monthly' }, req);

    expect(digest.runMonthly).toHaveBeenCalledWith(undefined, {
      dryRun: undefined,
      triggeredBy: 'admin-1',
    });
    expect(digest.runWeekly).not.toHaveBeenCalled();
  });

  it('delegates a report for a valid period', async () => {
    await controller.reportForPeriod('weekly', '2026-W52');

    expect(report.getReport).toHaveBeenCalledWith('weekly', '2026-W52');
  });

  it('rejects an invalid digest type or missing period', () => {
    expect(() => controller.reportForPeriod('daily', '2026-W52')).toThrow(BadRequestException);
    expect(() => controller.reportForPeriod('weekly', undefined)).toThrow(BadRequestException);
  });

  it('rejects a period key that does not match the digest type', () => {
    expect(() => controller.reportForPeriod('weekly', '2026-11')).toThrow(BadRequestException);
    expect(() => controller.reportForPeriod('monthly', '2026-W52')).toThrow(BadRequestException);
    expect(() => controller.reportForPeriod('weekly', 'not-a-period')).toThrow(BadRequestException);
  });
});
