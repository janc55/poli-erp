import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  InventoryMovementType,
  Prisma,
  ProductCategory,
} from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { AccountingPostingService } from '../accounting/posting.service';
import {
  CreateBatchDto,
  CreateMovementDto,
  CreateProductDto,
  CreateSupplierDto,
  UpdateProductDto,
} from './dto/inventory.dto';
import { PaginationQueryDto } from '../../shared/dto/pagination.dto';

@Injectable()
export class InventoryService {
  private readonly logger = new Logger('Inventory');

  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private posting: AccountingPostingService,
  ) {}

  // ─── Products ─────────────────────────────────────────────

  async findAllProducts(clinicId: string, query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where = {
      clinicId,
      isActive: true,
      ...(query.search && {
        OR: [
          { code: { contains: query.search, mode: 'insensitive' as const } },
          { name: { contains: query.search, mode: 'insensitive' as const } },
        ],
      }),
    };

    const [data, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        include: { supplier: true, batches: { take: 5 } },
        orderBy: { name: 'asc' },
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      success: true,
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findProduct(clinicId: string, id: string) {
    const product = await this.prisma.product.findFirst({
      where: { id, clinicId },
      include: {
        supplier: true,
        batches: { orderBy: { expiryDate: 'asc' } },
        movements: {
          include: { user: { select: { firstName: true, lastName: true } } },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });
    if (!product) throw new NotFoundException('Producto no encontrado');
    return { success: true, data: product };
  }

  async lowStock(clinicId: string) {
    const data = await this.prisma.product.findMany({
      where: {
        clinicId,
        isActive: true,
        stock: { lte: this.prisma.product.fields.minStock },
      },
      include: { supplier: true },
      orderBy: { stock: 'asc' },
    });
    return { success: true, data };
  }

  async expiringSoon(clinicId: string, days = 30) {
    const future = new Date();
    future.setDate(future.getDate() + days);
    const batches = await this.prisma.productBatch.findMany({
      where: {
        expiryDate: { lte: future, gte: new Date() },
        product: { clinicId, isActive: true },
      },
      include: { product: true },
      orderBy: { expiryDate: 'asc' },
    });
    return { success: true, data: batches };
  }

  async createProduct(clinicId: string, userId: string, dto: CreateProductDto) {
    let code = dto.code;
    if (!code) {
      const count = await this.prisma.product.count({ where: { clinicId } });
      code = `P-${(count + 1).toString().padStart(5, '0')}`;
    }
    const product = await this.prisma.product.create({
      data: {
        clinicId,
        code,
        name: dto.name,
        description: dto.description,
        category: dto.category,
        supplierId: dto.supplierId,
        manufacturer: dto.manufacturer,
        presentation: dto.presentation,
        concentration: dto.concentration,
        unit: dto.unit,
        purchasePrice: dto.purchasePrice,
        salePrice: dto.salePrice,
        stock: dto.stock,
        minStock: dto.minStock,
        maxStock: dto.maxStock ?? 1000,
        location: dto.location,
      },
    });
    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'Product',
      entityId: product.id,
      newData: product,
    });
    return { success: true, data: product };
  }

  async updateProduct(clinicId: string, userId: string, id: string, dto: UpdateProductDto) {
    await this.findProduct(clinicId, id);
    const updated = await this.prisma.product.update({ where: { id }, data: dto });
    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'Product',
      entityId: id,
      newData: updated,
    });
    return { success: true, data: updated };
  }

  async deactivateProduct(clinicId: string, userId: string, id: string) {
    await this.findProduct(clinicId, id);
    await this.prisma.product.update({
      where: { id },
      data: { isActive: false },
    });
    await this.audit.log({
      userId,
      action: 'DEACTIVATE',
      entity: 'Product',
      entityId: id,
    });
    return { success: true, message: 'Producto desactivado' };
  }

  // ─── Batches ──────────────────────────────────────────────

  async createBatch(clinicId: string, userId: string, dto: CreateBatchDto) {
    await this.findProduct(clinicId, dto.productId);
    const batch = await this.prisma.productBatch.create({
      data: {
        productId: dto.productId,
        batch: dto.batch,
        expiryDate: new Date(dto.expiryDate),
        quantity: dto.quantity,
      },
    });
    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'ProductBatch',
      entityId: batch.id,
      newData: batch,
    });
    return { success: true, data: batch };
  }

  // ─── Movements ────────────────────────────────────────────

  async createMovement(clinicId: string, userId: string, dto: CreateMovementDto) {
    return this.prisma.$transaction((tx) =>
      this.applyMovement(tx, clinicId, userId, dto),
    );
  }

  /**
   * Consume insumos dentro de una transacción existente (por ejemplo,
   * al tomar una muestra de laboratorio). Si algún producto no tiene stock,
   * se revierte toda la transacción del llamador.
   */
  async consumeForReference(
    tx: Prisma.TransactionClient,
    clinicId: string,
    userId: string,
    lines: Array<{
      productId: string;
      quantity: number;
      reason?: string;
      reference?: string;
    }>,
  ) {
    const results = [];
    for (const line of lines) {
      results.push(
        await this.applyMovement(tx, clinicId, userId, {
          productId: line.productId,
          type: InventoryMovementType.OUT,
          quantity: line.quantity,
          reason: line.reason ?? 'Consumo de laboratorio',
          reference: line.reference,
        }),
      );
    }
    return results;
  }

  private async applyMovement(
    tx: Prisma.TransactionClient,
    clinicId: string,
    userId: string,
    dto: CreateMovementDto,
  ) {
    if (dto.quantity < 0) {
      throw new BadRequestException('La cantidad no puede ser negativa');
    }
    if (dto.type !== InventoryMovementType.ADJUSTMENT && dto.quantity === 0) {
      throw new BadRequestException(
        'La cantidad debe ser mayor que cero para este tipo de movimiento',
      );
    }

    const product = await tx.product.findFirst({
      where: { id: dto.productId, clinicId },
    });
    if (!product) throw new NotFoundException('Producto no encontrado');

    let batch = null;
    if (dto.batchId) {
      batch = await tx.productBatch.findFirst({
        where: { id: dto.batchId, productId: dto.productId },
      });
      if (!batch) {
        throw new NotFoundException(
          'El lote no existe o no pertenece al producto',
        );
      }
    }

    let newStock = product.stock;
    let newBatchStock = batch?.quantity ?? 0;

    switch (dto.type) {
      case InventoryMovementType.IN:
      case InventoryMovementType.RETURN:
        newStock += dto.quantity;
        if (batch) newBatchStock += dto.quantity;
        break;
      case InventoryMovementType.OUT:
        newStock -= dto.quantity;
        if (batch) newBatchStock -= dto.quantity;
        break;
      case InventoryMovementType.ADJUSTMENT:
        newStock = dto.quantity;
        if (batch) newBatchStock = dto.quantity;
        break;
      case InventoryMovementType.TRANSFER:
        // Movimiento informativo entre ubicaciones: no altera stock neto.
        break;
      default:
        throw new BadRequestException('Tipo de movimiento inválido');
    }

    if (newStock < 0) {
      throw new ConflictException(
        `Stock insuficiente de ${product.name} (disponible: ${product.stock})`,
      );
    }
    if (batch && newBatchStock < 0) {
      throw new ConflictException('Stock insuficiente en el lote');
    }

    const movement = await tx.inventoryMovement.create({
      data: {
        productId: dto.productId,
        batchId: batch?.id,
        userId,
        type: dto.type,
        quantity: dto.quantity,
        reason: dto.reason,
        reference: dto.reference,
      },
    });

    const productUpdated = await tx.product.update({
      where: { id: product.id },
      data: { stock: newStock },
    });

    const batchUpdated = batch
      ? await tx.productBatch.update({
          where: { id: batch.id },
          data: { quantity: newBatchStock },
        })
      : null;

    await this.audit.log(
      {
        userId,
        action: 'OTHER',
        entity: 'InventoryMovement',
        entityId: movement.id,
        newData: {
          movement,
          productStock: { from: product.stock, to: newStock },
          ...(batch && {
            batchStock: { from: batch.quantity, to: newBatchStock },
          }),
        },
      },
      tx,
    );

    await this.postInventoryMovement(
      tx,
      clinicId,
      userId,
      product,
      movement,
      dto,
      newStock,
      product.stock,
    );

    return {
      success: true,
      data: { movement, product: productUpdated, batch: batchUpdated },
    };
  }

  private async postInventoryMovement(
    tx: Prisma.TransactionClient,
    clinicId: string,
    userId: string,
    product: {
      id: string;
      name: string;
      category: ProductCategory;
      purchasePrice: Prisma.Decimal;
    },
    movement: { id: string },
    dto: { type: InventoryMovementType; quantity: number; reference?: string },
    newStock: number,
    previousStock: number,
  ) {
    const unitCost = Number(product.purchasePrice) || 0;
    if (unitCost <= 0) {
      this.logger.warn(
        `Movimiento ${movement.id}: producto ${product.name} sin costo de compra`,
      );
      return null;
    }

    const isMedication =
      product.category === ProductCategory.MEDICATION_GENERIC ||
      product.category === ProductCategory.MEDICATION_BRAND ||
      product.category === ProductCategory.MEDICATION_CONTROLLED;
    const inventoryCode = isMedication ? '1.1.04.001' : '1.1.04.002';
    const costCode = isMedication ? '5.1.01.001' : '5.1.02.001';

    let quantity = dto.quantity;
    let eventCode:
      | 'INVENTORY_PURCHASE'
      | 'INVENTORY_CONSUMPTION'
      | 'INVENTORY_ADJUSTMENT_LOSS'
      | 'INVENTORY_ADJUSTMENT_GAIN' = 'INVENTORY_PURCHASE';
    let debitCode = inventoryCode;
    let creditCode = '2.1.01.001';

    switch (dto.type) {
      case InventoryMovementType.IN:
        eventCode = 'INVENTORY_PURCHASE';
        break;
      case InventoryMovementType.RETURN:
        eventCode = 'INVENTORY_ADJUSTMENT_GAIN';
        debitCode = inventoryCode;
        creditCode = '4.2.01.001';
        break;
      case InventoryMovementType.OUT:
        eventCode = 'INVENTORY_CONSUMPTION';
        debitCode = costCode;
        creditCode = inventoryCode;
        break;
      case InventoryMovementType.ADJUSTMENT: {
        quantity = Math.abs(newStock - previousStock);
        if (quantity === 0) return null;
        if (newStock < previousStock) {
          eventCode = 'INVENTORY_ADJUSTMENT_LOSS';
          debitCode = '6.1.04.001';
          creditCode = inventoryCode;
        } else {
          eventCode = 'INVENTORY_ADJUSTMENT_GAIN';
          debitCode = inventoryCode;
          creditCode = '4.2.01.001';
        }
        break;
      }
      default:
        return null;
    }

    const amount = new Prisma.Decimal(unitCost).times(quantity).toDecimalPlaces(2);
    if (amount.lte(0)) return null;

    return this.posting.postAutomaticEntry(
      tx,
      clinicId,
      userId,
      eventCode,
      {
        description: `Movimiento ${dto.type} de ${product.name}`,
        reference: dto.reference,
        sourceType: 'INVENTORY_MOVEMENT',
        sourceId: movement.id,
        amount,
        lines: [
          { accountCode: debitCode, debit: amount },
          { accountCode: creditCode, credit: amount },
        ],
      },
    );
  }

  async listMovements(clinicId: string, productId: string) {
    await this.findProduct(clinicId, productId);
    const data = await this.prisma.inventoryMovement.findMany({
      where: { productId },
      include: {
        user: { select: { firstName: true, lastName: true } },
        batch: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return { success: true, data };
  }

  // ─── Suppliers ────────────────────────────────────────────

  async listSuppliers() {
    const data = await this.prisma.supplier.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
    return { success: true, data };
  }

  async createSupplier(userId: string, dto: CreateSupplierDto) {
    const supplier = await this.prisma.supplier.create({ data: dto });
    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'Supplier',
      entityId: supplier.id,
      newData: supplier,
    });
    return { success: true, data: supplier };
  }
}
