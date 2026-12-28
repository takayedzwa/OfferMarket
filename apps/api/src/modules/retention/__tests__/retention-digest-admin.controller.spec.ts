import { RetentionDigestAdminController } from '../retention-digest-admin.controller';

describe('RetentionDigestAdminController', () => {
  const digest = {
    runWeekly: jest.fn().mockResolvedValue({ digestType: 'weekly' }),
    runMonthly: jest.fn().mockResolvedValue({ digestType: 'monthly' }),
  };
  const controller = new RetentionDigestAdminController(digest as any);

  beforeEach(() => jest.clearAllMocks());

  it('delegates a weekly run with the dry-run override', async () => {
    await controller.run({ digestType: 'weekly', dryRun: true });

    expect(digest.runWeekly).toHaveBeenCalledWith(undefined, { dryRun: true });
    expect(digest.runMonthly).not.toHaveBeenCalled();
  });

  it('delegates a monthly run', async () => {
    await controller.run({ digestType: 'monthly' });

    expect(digest.runMonthly).toHaveBeenCalledWith(undefined, { dryRun: undefined });
    expect(digest.runWeekly).not.toHaveBeenCalled();
  });
});
