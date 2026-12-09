import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';

function controllerWithFlag(value: string) {
  const service = {
    findAll: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    registerPayment: jest.fn(),
    cancel: jest.fn(),
  };
  const config = {
    get: jest.fn((key: string, fallback?: string) =>
      key === 'ENABLE_LEGACY_BILLING_WRITES' ? value : fallback,
    ),
  };
  const controller = new BillingController(
    service as unknown as BillingService,
    config as unknown as ConfigService,
  );
  return { controller, service };
}

const user = {
  id: 'user-1',
  clinicId: 'clinic-1',
  email: 'admin@test.local',
  role: 'ADMIN',
} as never;

describe('BillingController legacy flag', () => {
  it('bloquea escrituras cuando ENABLE_LEGACY_BILLING_WRITES=false', () => {
    const { controller, service } = controllerWithFlag('false');

    expect(() => controller.create(user, {} as never)).toThrow(
      ForbiddenException,
    );
    expect(() => controller.update(user, 'id', {} as never)).toThrow(
      ForbiddenException,
    );
    expect(() =>
      controller.pay(user, 'id', {} as never),
    ).toThrow(ForbiddenException);
    expect(() => controller.cancel(user, 'id', { reason: 'x' })).toThrow(
      ForbiddenException,
    );
    expect(service.create).not.toHaveBeenCalled();
  });

  it('permite escrituras cuando el flag es true', () => {
    const { controller, service } = controllerWithFlag('true');
    service.create.mockReturnValue({ success: true });

    expect(controller.create(user, {} as never)).toEqual({ success: true });
    expect(service.create).toHaveBeenCalled();
  });
});
