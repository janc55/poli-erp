import { ConflictException, NotFoundException } from '@nestjs/common';
import { InventoryMovementType } from '@poli-erp/database';
import { InventoryService } from './inventory.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';

const mockPrisma = {
  product: {
    findFirst: jest.fn(),
    update: jest.fn(),
  },
  productBatch: {
    findFirst: jest.fn(),
    update: jest.fn(),
  },
  inventoryMovement: {
    create: jest.fn(),
  },
  $transaction: jest.fn(),
};

const mockAudit = {
  log: jest.fn().mockResolvedValue(undefined),
};
const mockPosting = {
  postAutomaticEntry: jest.fn().mockResolvedValue(null),
  reverseAutomaticEntry: jest.fn().mockResolvedValue(null),
};
const mockSequences = {
  nextNumber: jest.fn(),
};

describe('InventoryService.createMovement', () => {
  let service: InventoryService;

  beforeEach(() => {
    service = new InventoryService(
      mockPrisma as unknown as PrismaService,
      mockAudit as unknown as AuditService,
      mockPosting as never,
      mockSequences as never,
    );
    jest.clearAllMocks();

    mockPrisma.product.findFirst.mockResolvedValue({
      id: 'product-1',
      clinicId: 'clinic-1',
      stock: 10,
    });
    mockPrisma.productBatch.findFirst.mockResolvedValue({
      id: 'batch-1',
      productId: 'product-1',
      quantity: 5,
    });
    mockPrisma.inventoryMovement.create.mockResolvedValue({
      id: 'movement-1',
    });
    mockPrisma.product.update.mockImplementation(
      async ({ data }: { data: { stock: number } }) => ({
        id: 'product-1',
        stock: data.stock,
      }),
    );
    mockPrisma.productBatch.update.mockImplementation(
      async ({ data }: { data: { quantity: number } }) => ({
        id: 'batch-1',
        quantity: data.quantity,
      }),
    );
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockPrisma) => unknown) => callback(mockPrisma),
    );
  });

  it('actualiza producto y lote atómicamente en una entrada', async () => {
    const result = await service.createMovement('clinic-1', 'user-1', {
      productId: 'product-1',
      batchId: 'batch-1',
      type: InventoryMovementType.IN,
      quantity: 3,
    });

    expect(result.data.product.stock).toBe(13);
    expect(result.data.batch?.quantity).toBe(8);
    expect(mockPrisma.product.update).toHaveBeenCalledWith({
      where: { id: 'product-1' },
      data: { stock: 13 },
    });
    expect(mockPrisma.productBatch.update).toHaveBeenCalledWith({
      where: { id: 'batch-1' },
      data: { quantity: 8 },
    });
    expect(mockAudit.log).toHaveBeenCalled();
  });

  it('revierte todo si el lote no tiene stock suficiente', async () => {
    mockPrisma.productBatch.findFirst.mockResolvedValueOnce({
      id: 'batch-1',
      productId: 'product-1',
      quantity: 2,
    });

    await expect(
      service.createMovement('clinic-1', 'user-1', {
        productId: 'product-1',
        batchId: 'batch-1',
        type: InventoryMovementType.OUT,
        quantity: 3,
      }),
    ).rejects.toThrow(ConflictException);

    expect(mockPrisma.inventoryMovement.create).not.toHaveBeenCalled();
    expect(mockPrisma.product.update).not.toHaveBeenCalled();
    expect(mockPrisma.productBatch.update).not.toHaveBeenCalled();
  });

  it('rechaza un lote que no pertenece al producto', async () => {
    mockPrisma.productBatch.findFirst.mockResolvedValueOnce(null);

    await expect(
      service.createMovement('clinic-1', 'user-1', {
        productId: 'product-1',
        batchId: 'batch-other',
        type: InventoryMovementType.OUT,
        quantity: 1,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('el ajuste fija el stock absoluto de producto y lote', async () => {
    const result = await service.createMovement('clinic-1', 'user-1', {
      productId: 'product-1',
      batchId: 'batch-1',
      type: InventoryMovementType.ADJUSTMENT,
      quantity: 7,
    });

    expect(result.data.product.stock).toBe(7);
    expect(result.data.batch?.quantity).toBe(7);
  });
});
