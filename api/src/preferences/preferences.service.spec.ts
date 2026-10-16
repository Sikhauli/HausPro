import { BadRequestException } from '@nestjs/common';
import { PreferencesService } from './preferences.service';

describe('PreferencesService', () => {
  const prisma: any = {
    notificationPreference: { upsert: jest.fn() },
    user: { findUnique: jest.fn() },
  };
  let service: PreferencesService;
  beforeEach(() => { jest.clearAllMocks(); service = new PreferencesService(prisma); });

  it('requires a verified phone number before enabling SMS', async () => {
    prisma.user.findUnique.mockResolvedValue({ phone: null, verification: null });
    await expect(service.update('u1', { smsEnabled: true })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.notificationPreference.upsert).not.toHaveBeenCalled();
  });

  it('persists a partial preference update', async () => {
    prisma.notificationPreference.upsert.mockResolvedValue({ userId: 'u1', emailEnabled: false });
    await expect(service.update('u1', { emailEnabled: false })).resolves.toMatchObject({ emailEnabled: false });
    expect(prisma.notificationPreference.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { emailEnabled: false } }));
  });
});
