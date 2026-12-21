import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  DocumentSequenceType,
  InventoryCountStatus,
  InventoryMovementType,
  Prisma,
  ProductCategory,
  PurchaseOrderStatus,
  ReceivablePayableStatus,
} from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { DocumentSequenceService } from '../../shared/sequences/document-sequence.service';
import { AccountingPostingService } from '../accounting/posting.service';
import { dateOnly } from '../accounting/accounting.utils';
import {
  buildExcelWorkbook,
  excelDate,
  excelDateTime,
} from '../../shared/excel/excel-export';
import {
  buildExcelTemplate,
  cellValue,
  hasColumn,
  normalizeKey,
  parseBoolean,
  parseNonNegativeInteger,
  parseNumber,
  readExcelSheet,
} from '../../shared/excel/excel-import';
import {
  CreateBatchDto,
  CreateMovementDto,
  CreateProductDto,
  CreateSupplierDto,
  UpdateProductDto,
} from './dto/inventory.dto';
import {
  CreatePurchaseOrderDto,
  PurchaseOrderQueryDto,
  ReceivePurchaseOrderDto,
} from './dto/purchase-orders.dto';
import {
  CreateInventoryCountDto,
  UpdateInventoryCountDto,
} from './dto/inventory-counts.dto';
import { PaginationQueryDto } from '../../shared/dto/pagination.dto';

const PRODUCT_CATEGORY_LABELS: Record<ProductCategory, string> = {
  MEDICATION_GENERIC: 'Medicamento genérico',
  MEDICATION_BRAND: 'Medicamento de marca',
  MEDICATION_CONTROLLED: 'Medicamento controlado',
  MEDICAL_SUPPLY: 'Insumo médico',
  EQUIPMENT: 'Equipo médico',
  OFFICE_SUPPLY: 'Material de oficina',
};

const PRODUCT_CATEGORY_ALIASES: Record<string, ProductCategory> = {
  'medicamento generico': ProductCategory.MEDICATION_GENERIC,
  'medicamento generico (generico)': ProductCategory.MEDICATION_GENERIC,
  'generico': ProductCategory.MEDICATION_GENERIC,
  'medication generic': ProductCategory.MEDICATION_GENERIC,
  'medicamento de marca': ProductCategory.MEDICATION_BRAND,
  'medicamento marca': ProductCategory.MEDICATION_BRAND,
  'marca': ProductCategory.MEDICATION_BRAND,
  'medication brand': ProductCategory.MEDICATION_BRAND,
  'medicamento controlado': ProductCategory.MEDICATION_CONTROLLED,
  'controlado': ProductCategory.MEDICATION_CONTROLLED,
  'medication controlled': ProductCategory.MEDICATION_CONTROLLED,
  'insumo medico': ProductCategory.MEDICAL_SUPPLY,
  'insumos medicos': ProductCategory.MEDICAL_SUPPLY,
  'insumo': ProductCategory.MEDICAL_SUPPLY,
  'medical supply': ProductCategory.MEDICAL_SUPPLY,
  'equipo medico': ProductCategory.EQUIPMENT,
  'equipos medicos': ProductCategory.EQUIPMENT,
  'equipo': ProductCategory.EQUIPMENT,
  'equipment': ProductCategory.EQUIPMENT,
  'material de oficina': ProductCategory.OFFICE_SUPPLY,
  'oficina': ProductCategory.OFFICE_SUPPLY,
  'office supply': ProductCategory.OFFICE_SUPPLY,
};

function parseProductCategory(value: string): ProductCategory {
  const key = normalizeKey(value);
  if (key) {
    const matched =
      PRODUCT_CATEGORY_ALIASES[key] ??
      (Object.values(ProductCategory) as string[]).find(
        (category) => normalizeKey(category) === key,
      );
    if (matched) return matched as ProductCategory;
  }
  throw new Error(
    `Categoría inválida: "${value}". Usa: ${Object.values(PRODUCT_CATEGORY_LABELS).join(', ')}`,
  );
}

function parseImportMoney(value: string, label: string): number {
  if (!value.trim()) return 0;
  const parsed = parseNumber(value);
  if (parsed === null || parsed < 0) {
    throw new Error(`${label} debe ser un número mayor o igual a 0`);
  }
  return parsed;
}

const purchaseOrderInclude = {
  supplier: { select: { id: true, name: true, code: true } },
  orderedBy: { select: { id: true, firstName: true, lastName: true } },
  receivedBy: { select: { id: true, firstName: true, lastName: true } },
  items: {
    include: {
      product: {
        select: { id: true, code: true, name: true, unit: true, stock: true },
      },
    },
  },
  payable: {
    select: { id: true, documentNumber: true, balance: true, status: true },
  },
} satisfies Prisma.PurchaseOrderInclude;

@Injectable()
export class InventoryService {
  private readonly logger = new Logger('Inventory');

  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private posting: AccountingPostingService,
    private sequences: DocumentSequenceService,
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
    if (dto.supplierId) {
      const supplier = await this.prisma.supplier.findFirst({
        where: { id: dto.supplierId, clinicId },
        select: { id: true },
      });
      if (!supplier) throw new NotFoundException('Proveedor no encontrado');
    }
    const product = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`product-code:${clinicId}`}), 0)`;
      let code = dto.code;
      if (!code) {
        const existing = await tx.product.findMany({
          where: { clinicId, code: { startsWith: 'P-' } },
          select: { code: true },
        });
        let next = 1;
        for (const row of existing) {
          const match = /^P-(\d+)$/.exec(row.code);
          if (match) next = Math.max(next, Number(match[1]) + 1);
        }
        code = `P-${next.toString().padStart(5, '0')}`;
      }
      const created = await tx.product.create({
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
          stock: 0,
          minStock: dto.minStock,
          maxStock: dto.maxStock ?? 1000,
          location: dto.location,
        },
      });
      if (dto.stock <= 0) return created;
      const result = await this.applyMovement(tx, clinicId, userId, {
        productId: created.id,
        type: InventoryMovementType.OPENING,
        quantity: dto.stock,
        reason: 'Stock inicial',
        reference: 'APERTURA',
      });
      return result.data.product;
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
      case InventoryMovementType.OPENING:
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
      case InventoryMovementType.OPENING:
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

  async listSuppliers(clinicId: string) {
    const data = await this.prisma.supplier.findMany({
      where: { clinicId, isActive: true },
      orderBy: { name: 'asc' },
    });
    return { success: true, data };
  }

  async createSupplier(
    clinicId: string,
    userId: string,
    dto: CreateSupplierDto,
  ) {
    const code = dto.code.trim();
    const existing = await this.prisma.supplier.findFirst({
      where: { clinicId, code },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`El código ${code} ya existe en esta sede`);
    }
    const supplier = await this.prisma.supplier.create({
      data: { ...dto, clinicId, code },
    });
    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'Supplier',
      entityId: supplier.id,
      newData: supplier,
    });
    return { success: true, data: supplier };
  }

  // ─── Purchase orders ──────────────────────────────────────

  async listPurchaseOrders(clinicId: string, query: PurchaseOrderQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const where: Prisma.PurchaseOrderWhereInput = {
      clinicId,
      ...(query.status && { status: query.status }),
      ...(query.supplierId && { supplierId: query.supplierId }),
    };
    const [data, total] = await Promise.all([
      this.prisma.purchaseOrder.findMany({
        where,
        skip,
        take: limit,
        include: purchaseOrderInclude,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.purchaseOrder.count({ where }),
    ]);
    return {
      success: true,
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findPurchaseOrder(clinicId: string, id: string) {
    const order = await this.prisma.purchaseOrder.findFirst({
      where: { id, clinicId },
      include: purchaseOrderInclude,
    });
    if (!order) throw new NotFoundException('Orden de compra no encontrada');
    return { success: true, data: order };
  }

  async createPurchaseOrder(
    clinicId: string,
    userId: string,
    dto: CreatePurchaseOrderDto,
  ) {
    const supplier = await this.prisma.supplier.findFirst({
      where: { id: dto.supplierId, clinicId, isActive: true },
      select: { id: true },
    });
    if (!supplier) throw new NotFoundException('Proveedor no encontrado');

    const productIds = dto.items.map((item) => item.productId);
    if (new Set(productIds).size !== productIds.length) {
      throw new BadRequestException(
        'No se puede repetir el mismo producto en una orden de compra',
      );
    }
    const products = await this.prisma.product.findMany({
      where: { clinicId, id: { in: productIds } },
      select: { id: true, isActive: true },
    });
    if (products.length !== productIds.length) {
      throw new NotFoundException('Uno o más productos no pertenecen a la sede');
    }
    if (products.some((product) => !product.isActive)) {
      throw new BadRequestException('Uno o más productos están inactivos');
    }

    const items = dto.items.map((item) => {
      const subtotal = new Prisma.Decimal(item.unitCost)
        .times(item.quantity)
        .toDecimalPlaces(2);
      return {
        productId: item.productId,
        quantity: item.quantity,
        unitCost: new Prisma.Decimal(item.unitCost).toDecimalPlaces(2),
        subtotal,
      };
    });
    const total = items
      .reduce((sum, item) => sum.plus(item.subtotal), new Prisma.Decimal(0))
      .toDecimalPlaces(2);

    const order = await this.prisma.$transaction(async (tx) => {
      const orderNumber = await this.sequences.nextNumber(
        tx,
        clinicId,
        DocumentSequenceType.PURCHASE_ORDER,
        'OC',
      );
      return tx.purchaseOrder.create({
        data: {
          clinicId,
          supplierId: dto.supplierId,
          orderedById: userId,
          orderNumber,
          status: PurchaseOrderStatus.DRAFT,
          expectedDate: dto.expectedDate ? dateOnly(dto.expectedDate) : null,
          notes: dto.notes,
          subtotal: total,
          total,
          items: { create: items },
        },
        include: purchaseOrderInclude,
      });
    });

    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'PurchaseOrder',
      entityId: order.id,
      newData: order,
    });
    return { success: true, data: order };
  }

  async placePurchaseOrder(clinicId: string, userId: string, id: string) {
    const order = await this.prisma.purchaseOrder.findFirst({
      where: { id, clinicId },
    });
    if (!order) throw new NotFoundException('Orden de compra no encontrada');
    if (order.status !== PurchaseOrderStatus.DRAFT) {
      throw new BadRequestException('Solo se pueden emitir órdenes en borrador');
    }
    const updated = await this.prisma.purchaseOrder.update({
      where: { id },
      data: { status: PurchaseOrderStatus.ORDERED, orderedAt: new Date() },
      include: purchaseOrderInclude,
    });
    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'PurchaseOrder',
      entityId: id,
      oldData: { status: order.status },
      newData: { status: updated.status, orderedAt: updated.orderedAt },
    });
    return { success: true, data: updated };
  }

  async receivePurchaseOrder(
    clinicId: string,
    userId: string,
    id: string,
    dto: ReceivePurchaseOrderDto,
  ) {
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`purchase-order:${id}`}), 0)`;
      const order = await tx.purchaseOrder.findFirst({
        where: { id, clinicId },
        include: { items: true },
      });
      if (!order) throw new NotFoundException('Orden de compra no encontrada');
      if (
        order.status !== PurchaseOrderStatus.ORDERED &&
        order.status !== PurchaseOrderStatus.PARTIAL
      ) {
        throw new BadRequestException(
          'Solo se pueden recepcionar órdenes emitidas o parciales',
        );
      }

      let requested = dto.items;
      if (requested && requested.length > 0) {
        const seen = new Set<string>();
        for (const line of requested) {
          if (seen.has(line.itemId)) {
            throw new BadRequestException(
              'No se puede repetir la misma línea en la recepción',
            );
          }
          seen.add(line.itemId);
          const item = order.items.find((candidate) => candidate.id === line.itemId);
          if (!item) {
            throw new BadRequestException(
              'Una línea no pertenece a la orden de compra',
            );
          }
          const remaining = item.quantity - item.receivedQuantity;
          if (line.quantity > remaining) {
            throw new BadRequestException(
              `La cantidad recibida supera lo pendiente (${remaining})`,
            );
          }
        }
      } else {
        requested = order.items
          .filter((item) => item.receivedQuantity < item.quantity)
          .map((item) => ({
            itemId: item.id,
            quantity: item.quantity - item.receivedQuantity,
          }));
      }
      if (!requested || requested.length === 0) {
        throw new BadRequestException('La orden ya fue recibida por completo');
      }

      let receivedValue = new Prisma.Decimal(0);
      for (const line of requested) {
        const item = order.items.find((candidate) => candidate.id === line.itemId);
        if (!item) continue;
        await tx.product.update({
          where: { id: item.productId },
          data: { purchasePrice: item.unitCost },
        });
        await this.applyMovement(tx, clinicId, userId, {
          productId: item.productId,
          type: InventoryMovementType.IN,
          quantity: line.quantity,
          reason: `Recepción orden de compra ${order.orderNumber}`,
          reference: order.orderNumber,
        });
        const receivedQuantity = item.receivedQuantity + line.quantity;
        await tx.purchaseOrderItem.update({
          where: { id: item.id },
          data: { receivedQuantity },
        });
        item.receivedQuantity = receivedQuantity;
        receivedValue = receivedValue.plus(
          item.unitCost.times(line.quantity),
        );
      }
      receivedValue = receivedValue.toDecimalPlaces(2);

      const fullyReceived = order.items.every(
        (item) => item.receivedQuantity >= item.quantity,
      );
      const updatedOrder = await tx.purchaseOrder.update({
        where: { id },
        data: {
          status: fullyReceived
            ? PurchaseOrderStatus.RECEIVED
            : PurchaseOrderStatus.PARTIAL,
          receivedById: userId,
          ...(fullyReceived && { receivedAt: new Date() }),
        },
      });

      const existingPayable = await tx.accountsPayable.findFirst({
        where: { purchaseOrderId: order.id },
      });
      if (existingPayable) {
        const originalAmount = existingPayable.originalAmount.plus(receivedValue);
        const balance = existingPayable.balance.plus(receivedValue);
        const paidAmount = existingPayable.paidAmount;
        await tx.accountsPayable.update({
          where: { id: existingPayable.id },
          data: {
            originalAmount,
            balance,
            status: balance.lte(0)
              ? ReceivablePayableStatus.PAID
              : paidAmount.gt(0)
                ? ReceivablePayableStatus.PARTIAL
                : ReceivablePayableStatus.OPEN,
          },
        });
      } else {
        const dueDate = order.expectedDate
          ? order.expectedDate
          : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        await tx.accountsPayable.create({
          data: {
            clinicId,
            supplierId: order.supplierId,
            purchaseOrderId: order.id,
            documentNumber: `OC-${order.orderNumber}`,
            issueDate: dateOnly(new Date()),
            dueDate: dateOnly(dueDate),
            originalAmount: receivedValue,
            paidAmount: new Prisma.Decimal(0),
            balance: receivedValue,
            status: ReceivablePayableStatus.OPEN,
            notes: `Recepción orden de compra ${order.orderNumber}`,
          },
        });
      }

      await this.audit.log(
        {
          userId,
          action: 'UPDATE',
          entity: 'PurchaseOrder',
          entityId: order.id,
          oldData: { status: order.status },
          newData: {
            status: updatedOrder.status,
            receivedValue,
            items: requested,
          },
        },
        tx,
      );

      return tx.purchaseOrder.findUniqueOrThrow({
        where: { id },
        include: purchaseOrderInclude,
      });
    });

    return { success: true, data: updated };
  }

  async cancelPurchaseOrder(clinicId: string, userId: string, id: string) {
    const order = await this.prisma.purchaseOrder.findFirst({
      where: { id, clinicId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Orden de compra no encontrada');
    if (
      order.status !== PurchaseOrderStatus.DRAFT &&
      order.status !== PurchaseOrderStatus.ORDERED
    ) {
      throw new BadRequestException('No se puede cancelar esta orden de compra');
    }
    if (order.items.some((item) => item.receivedQuantity > 0)) {
      throw new BadRequestException(
        'No se puede cancelar una orden con recepciones registradas',
      );
    }
    const updated = await this.prisma.purchaseOrder.update({
      where: { id },
      data: { status: PurchaseOrderStatus.CANCELLED },
      include: purchaseOrderInclude,
    });
    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'PurchaseOrder',
      entityId: id,
      oldData: { status: order.status },
      newData: { status: updated.status },
    });
    return { success: true, data: updated };
  }

  // ─── Physical inventory counts ────────────────────────────

  async listInventoryCounts(clinicId: string, query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const where: Prisma.InventoryCountWhereInput = {
      clinicId,
      ...(query.status && { status: query.status as InventoryCountStatus }),
    };
    const [data, total] = await Promise.all([
      this.prisma.inventoryCount.findMany({
        where,
        skip,
        take: limit,
        include: {
          createdBy: { select: { id: true, firstName: true, lastName: true } },
          appliedBy: { select: { id: true, firstName: true, lastName: true } },
          _count: { select: { items: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.inventoryCount.count({ where }),
    ]);
    return {
      success: true,
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findInventoryCount(clinicId: string, id: string) {
    const count = await this.prisma.inventoryCount.findFirst({
      where: { id, clinicId },
      include: {
        createdBy: { select: { id: true, firstName: true, lastName: true } },
        appliedBy: { select: { id: true, firstName: true, lastName: true } },
        items: {
          include: {
            product: {
              select: {
                id: true,
                code: true,
                name: true,
                unit: true,
                stock: true,
                purchasePrice: true,
              },
            },
          },
        },
      },
    });
    if (!count) throw new NotFoundException('Conteo de inventario no encontrado');
    count.items.sort((a, b) =>
      a.product.name.localeCompare(b.product.name, 'es'),
    );
    return { success: true, data: count };
  }

  async createInventoryCount(
    clinicId: string,
    userId: string,
    dto: CreateInventoryCountDto,
  ) {
    const productWhere: Prisma.ProductWhereInput = {
      clinicId,
      isActive: true,
      ...(dto.productIds?.length && { id: { in: dto.productIds } }),
    };
    const products = await this.prisma.product.findMany({
      where: productWhere,
      select: { id: true, stock: true },
      orderBy: { name: 'asc' },
    });
    if (products.length === 0) {
      throw new BadRequestException(
        'No hay productos activos para incluir en el conteo',
      );
    }
    const count = await this.prisma.inventoryCount.create({
      data: {
        clinicId,
        createdById: userId,
        status: InventoryCountStatus.DRAFT,
        notes: dto.notes,
        items: {
          create: products.map((product) => ({
            productId: product.id,
            expectedStock: product.stock,
          })),
        },
      },
      include: { items: true },
    });
    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'InventoryCount',
      entityId: count.id,
      newData: { notes: count.notes, items: count.items.length },
    });
    return { success: true, data: count };
  }

  async updateInventoryCount(
    clinicId: string,
    userId: string,
    id: string,
    dto: UpdateInventoryCountDto,
  ) {
    const count = await this.prisma.inventoryCount.findFirst({
      where: { id, clinicId },
      include: { items: true },
    });
    if (!count) throw new NotFoundException('Conteo de inventario no encontrado');
    if (count.status !== InventoryCountStatus.DRAFT) {
      throw new BadRequestException('Solo se pueden editar conteos en borrador');
    }
    const itemMap = new Map(count.items.map((item) => [item.id, item]));
    for (const input of dto.items) {
      const item = itemMap.get(input.itemId);
      if (!item) {
        throw new BadRequestException(
          'Una línea no pertenece al conteo de inventario',
        );
      }
    }
    await this.prisma.$transaction(async (tx) => {
      for (const input of dto.items) {
        const item = itemMap.get(input.itemId)!;
        await tx.inventoryCountItem.update({
          where: { id: item.id },
          data: {
            countedStock: input.countedStock,
            difference: input.countedStock - item.expectedStock,
            ...(input.notes !== undefined && { notes: input.notes }),
          },
        });
      }
      if (dto.notes !== undefined) {
        await tx.inventoryCount.update({
          where: { id },
          data: { notes: dto.notes },
        });
      }
    });
    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'InventoryCount',
      entityId: id,
      oldData: { notes: count.notes },
      newData: { notes: dto.notes ?? count.notes, updatedItems: dto.items.length },
    });
    return this.findInventoryCount(clinicId, id);
  }

  async applyInventoryCount(clinicId: string, userId: string, id: string) {
    const adjusted = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`inventory-count:${id}`}), 0)`;
      const count = await tx.inventoryCount.findFirst({
        where: { id, clinicId },
        include: { items: true },
      });
      if (!count) throw new NotFoundException('Conteo de inventario no encontrado');
      if (count.status !== InventoryCountStatus.DRAFT) {
        throw new BadRequestException('Solo se pueden aplicar conteos en borrador');
      }
      const countedItems = count.items.filter(
        (item) => item.countedStock !== null,
      );
      if (countedItems.length === 0) {
        throw new BadRequestException(
          'Registra al menos una cantidad contada antes de aplicar',
        );
      }
      let adjustments = 0;
      for (const item of countedItems) {
        const countedStock = item.countedStock as number;
        const difference = countedStock - item.expectedStock;
        await tx.inventoryCountItem.update({
          where: { id: item.id },
          data: { difference },
        });
        if (difference === 0) continue;
        await this.applyMovement(tx, clinicId, userId, {
          productId: item.productId,
          type: InventoryMovementType.ADJUSTMENT,
          quantity: countedStock,
          reason: `Conteo físico ${count.id.slice(0, 8).toUpperCase()}`,
          reference: `CON-${count.id.slice(0, 8).toUpperCase()}`,
        });
        adjustments += 1;
      }
      await tx.inventoryCount.update({
        where: { id },
        data: {
          status: InventoryCountStatus.APPLIED,
          appliedById: userId,
          appliedAt: new Date(),
          ...(count.notes !== null && { notes: count.notes }),
        },
      });
      await this.audit.log(
        {
          userId,
          action: 'UPDATE',
          entity: 'InventoryCount',
          entityId: id,
          oldData: { status: count.status },
          newData: {
            status: InventoryCountStatus.APPLIED,
            countedItems: countedItems.length,
            adjustments,
          },
        },
        tx,
      );
      return { countedItems: countedItems.length, adjustments };
    });
    const result = await this.findInventoryCount(clinicId, id);
    return { ...result, message: `Conteo aplicado (${adjusted.adjustments} ajustes)` };
  }

  async cancelInventoryCount(clinicId: string, userId: string, id: string) {
    const count = await this.prisma.inventoryCount.findFirst({
      where: { id, clinicId },
    });
    if (!count) throw new NotFoundException('Conteo de inventario no encontrado');
    if (count.status !== InventoryCountStatus.DRAFT) {
      throw new BadRequestException('Solo se pueden cancelar conteos en borrador');
    }
    const updated = await this.prisma.inventoryCount.update({
      where: { id },
      data: { status: InventoryCountStatus.CANCELLED },
    });
    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'InventoryCount',
      entityId: id,
      oldData: { status: count.status },
      newData: { status: updated.status },
    });
    return { success: true, data: updated };
  }

  // Importación y exportación de inventario

  async inventoryProductImportTemplate(): Promise<Buffer> {
    return buildExcelTemplate({
      sheetName: 'Productos',
      columns: [
        { header: 'Código', width: 16 },
        { header: 'Nombre', width: 34 },
        { header: 'Categoría', width: 24 },
        { header: 'Descripción', width: 32 },
        { header: 'Unidad', width: 14 },
        { header: 'Precio compra (Bs)', width: 16 },
        { header: 'Precio venta (Bs)', width: 16 },
        { header: 'Stock inicial', width: 14 },
        { header: 'Stock mínimo', width: 14 },
        { header: 'Stock máximo', width: 14 },
        { header: 'Ubicación', width: 18 },
        { header: 'Fabricante', width: 20 },
        { header: 'Presentación', width: 18 },
        { header: 'Concentración', width: 16 },
        { header: 'Código proveedor', width: 18 },
        { header: 'Activo', width: 10 },
      ],
      sampleRows: [
        [
          'EJEMPLO: PARA-500',
          'EJEMPLO: Paracetamol 500mg',
          'Medicamento genérico',
          'Analgésico y antipirético',
          'tabletas',
          '25',
          '50',
          '100',
          '20',
          '500',
          'Estante A1',
          'Laboratorio Ejemplo',
          'Caja x 100',
          '500mg',
          'PROV-001',
          'Sí',
        ],
      ],
      instructions: [
        'Completa una fila por producto. Las filas que comienzan con "EJEMPLO:" se ignoran automáticamente.',
        'Columnas obligatorias: Nombre y Categoría. El resto son opcionales.',
        'Categorías válidas: Medicamento genérico, Medicamento de marca, Medicamento controlado, Insumo médico, Equipo médico, Material de oficina.',
        'Si indicas Código y el producto existe, se actualizan sus datos básicos sin sobrescribir el stock actual.',
        'Si no indicas Código, el producto se busca por Nombre; si no existe se crea y se genera un código automático.',
        'Stock inicial solo se aplica al crear un producto nuevo y se registra como movimiento de apertura. Para productos existentes usa Movimientos de inventario.',
        'Precio compra, Precio venta, Stock inicial, Stock mínimo y Stock máximo por defecto son 0 (Stock máximo 1000).',
        'Código proveedor debe existir en el catálogo de proveedores; si lo dejas vacío no se asigna proveedor.',
        'Activo acepta Sí o No; por defecto Sí. Usa el formato .xlsx sin cambiar los nombres de las columnas.',
      ],
    });
  }

  async importProducts(
    clinicId: string,
    actorId: string,
    file: Express.Multer.File | undefined,
  ) {
    if (!file) {
      throw new BadRequestException(
        'Debe adjuntar un archivo Excel (.xlsx) en el campo "file"',
      );
    }
    const sheet = await readExcelSheet(file.buffer);
    if (
      !hasColumn(sheet, 'Nombre', 'Producto') ||
      !hasColumn(sheet, 'Categoría', 'Categoria', 'Tipo')
    ) {
      throw new BadRequestException(
        'La plantilla debe incluir al menos las columnas Nombre y Categoría',
      );
    }

    const [existingProducts, suppliers] = await Promise.all([
      this.prisma.product.findMany({
        where: { clinicId },
        select: { id: true, code: true, name: true },
      }),
      this.prisma.supplier.findMany({
        where: { clinicId },
        select: { id: true, code: true },
      }),
    ]);
    const byCode = new Map(
      existingProducts.map((product) => [
        product.code.trim().toLowerCase(),
        product,
      ]),
    );
    const byName = new Map(
      existingProducts.map((product) => [
        product.name.trim().toLowerCase(),
        product,
      ]),
    );
    const supplierByCode = new Map(
      suppliers.map((supplier) => [supplier.code.trim().toLowerCase(), supplier]),
    );
    let generatedSequence = existingProducts.length + 1;
    const seenCodes = new Set<string>();
    const seenNames = new Set<string>();
    const errors: Array<{ row: number; name: string; message: string }> = [];
    let totalRows = 0;
    let created = 0;
    let updated = 0;

    for (const row of sheet.rows) {
      const rawName = cellValue(row, 'Nombre', 'Producto');
      if (/^ejemplo\b/i.test(rawName)) continue;
      totalRows += 1;
      try {
        const name = rawName.trim();
        if (!name) throw new Error('El nombre del producto es obligatorio');
        const rawCode = cellValue(
          row,
          'Código',
          'Codigo',
          'SKU',
          'Código interno',
          'Codigo interno',
        ).trim();
        const codeKey = rawCode.toLowerCase();
        const nameKey = name.toLowerCase();
        if (codeKey && seenCodes.has(codeKey)) {
          throw new Error(`El código "${rawCode}" está repetido en el archivo`);
        }
        if (!codeKey && seenNames.has(nameKey)) {
          throw new Error(`El producto "${name}" está repetido en el archivo`);
        }
        if (codeKey) seenCodes.add(codeKey);
        else seenNames.add(nameKey);

        const rawCategory = cellValue(row, 'Categoría', 'Categoria', 'Tipo', 'Grupo');
        if (!rawCategory.trim()) {
          throw new Error('La categoría es obligatoria');
        }
        const category = parseProductCategory(rawCategory);
        const description =
          cellValue(row, 'Descripción', 'Descripcion', 'Detalle') || undefined;
        const unit = cellValue(row, 'Unidad', 'Unidad de medida') || 'unidad';
        const purchasePrice = parseImportMoney(
          cellValue(
            row,
            'Precio compra (Bs)',
            'Precio compra',
            'Precio de compra',
            'Costo',
          ),
          'Precio compra',
        );
        const salePrice = parseImportMoney(
          cellValue(row, 'Precio venta (Bs)', 'Precio venta', 'Precio de venta', 'Precio'),
          'Precio venta',
        );
        const stock =
          parseNonNegativeInteger(
            cellValue(row, 'Stock inicial', 'Stock', 'Cantidad'),
            'Stock inicial',
          ) ?? 0;
        const minStock =
          parseNonNegativeInteger(
            cellValue(row, 'Stock mínimo', 'Stock minimo', 'Mínimo', 'Minimo'),
            'Stock mínimo',
          ) ?? 0;
        const maxStock =
          parseNonNegativeInteger(
            cellValue(row, 'Stock máximo', 'Stock maximo', 'Máximo', 'Maximo'),
            'Stock máximo',
          ) ?? 1000;
        if (maxStock < minStock) {
          throw new Error('El stock máximo no puede ser menor que el stock mínimo');
        }
        const location =
          cellValue(row, 'Ubicación', 'Ubicacion') || undefined;
        const manufacturer =
          cellValue(row, 'Fabricante', 'Laboratorio') || undefined;
        const presentation =
          cellValue(row, 'Presentación', 'Presentacion') || undefined;
        const concentration =
          cellValue(row, 'Concentración', 'Concentracion') || undefined;
        const supplierCode = cellValue(
          row,
          'Código proveedor',
          'Codigo proveedor',
          'Proveedor',
        ).trim();
        let supplierId: string | undefined;
        if (supplierCode) {
          const supplier = supplierByCode.get(supplierCode.toLowerCase());
          if (!supplier) {
            throw new Error(`Proveedor no encontrado: "${supplierCode}"`);
          }
          supplierId = supplier.id;
        }
        const active = parseBoolean(
          cellValue(row, 'Activo', 'Habilitado', 'Estado'),
        );

        const existing = codeKey
          ? byCode.get(codeKey)
          : byName.get(nameKey);
        if (existing) {
          const saved = await this.prisma.product.update({
            where: { id: existing.id },
            data: {
              name,
              description,
              category,
              manufacturer,
              presentation,
              concentration,
              unit,
              purchasePrice,
              salePrice,
              minStock,
              maxStock,
              location,
              ...(supplierId ? { supplierId } : {}),
              ...(active !== undefined ? { isActive: active } : {}),
            },
          });
          updated += 1;
          byCode.set(saved.code.trim().toLowerCase(), {
            id: saved.id,
            code: saved.code,
            name: saved.name,
          });
          byName.set(saved.name.trim().toLowerCase(), {
            id: saved.id,
            code: saved.code,
            name: saved.name,
          });
          await this.audit.log({
            userId: actorId,
            action: 'UPDATE',
            entity: 'Product',
            entityId: saved.id,
            newData: saved,
          });
        } else {
          let code = rawCode;
          if (!code) {
            do {
              code = `P-${String(generatedSequence).padStart(5, '0')}`;
              generatedSequence += 1;
            } while (byCode.has(code.toLowerCase()));
          }
          const saved = await this.prisma.$transaction(async (tx) => {
            const createdProduct = await tx.product.create({
              data: {
                clinicId,
                code,
                name,
                description,
                category,
                supplierId,
                manufacturer,
                presentation,
                concentration,
                unit,
                purchasePrice,
                salePrice,
                stock: 0,
                minStock,
                maxStock,
                location,
                isActive: active ?? true,
              },
            });
            if (stock <= 0) return createdProduct;
            const result = await this.applyMovement(tx, clinicId, actorId, {
              productId: createdProduct.id,
              type: InventoryMovementType.OPENING,
              quantity: stock,
              reason: 'Stock inicial (importación)',
              reference: 'APERTURA',
            });
            return result.data.product;
          });
          created += 1;
          byCode.set(saved.code.trim().toLowerCase(), {
            id: saved.id,
            code: saved.code,
            name: saved.name,
          });
          byName.set(saved.name.trim().toLowerCase(), {
            id: saved.id,
            code: saved.code,
            name: saved.name,
          });
          await this.audit.log({
            userId: actorId,
            action: 'CREATE',
            entity: 'Product',
            entityId: saved.id,
            newData: saved,
          });
        }
      } catch (error) {
        errors.push({
          row: row.rowNumber,
          name: cellValue(row, 'Nombre', 'Producto').trim() || '(sin nombre)',
          message:
            error instanceof Error
              ? error.message
              : 'No se pudo importar la fila',
        });
      }
    }

    return {
      success: true,
      data: {
        totalRows,
        created,
        updated,
        failed: errors.length,
        errors,
      },
    };
  }

  async inventorySupplierImportTemplate(): Promise<Buffer> {
    return buildExcelTemplate({
      sheetName: 'Proveedores',
      columns: [
        { header: 'Código', width: 16 },
        { header: 'Nombre', width: 36 },
        { header: 'Teléfono', width: 18 },
        { header: 'Correo', width: 28 },
        { header: 'Dirección', width: 36 },
        { header: 'Activo', width: 10 },
      ],
      sampleRows: [
        [
          'EJEMPLO: PROV-001',
          'EJEMPLO: Distribuidora Farma',
          '700-00000',
          'ventas@ejemplo.com',
          'Av. Ejemplo 123',
          'Sí',
        ],
      ],
      instructions: [
        'Completa una fila por proveedor. Las filas que comienzan con "EJEMPLO:" se ignoran automáticamente.',
        'Columnas obligatorias: Código y Nombre.',
        'Si el Código ya existe se actualizan sus datos; si no existe se crea el proveedor.',
        'Activo acepta Sí o No; por defecto Sí. Usa el formato .xlsx.',
      ],
    });
  }

  async importSuppliers(
    clinicId: string,
    actorId: string,
    file: Express.Multer.File | undefined,
  ) {
    if (!file) {
      throw new BadRequestException(
        'Debe adjuntar un archivo Excel (.xlsx) en el campo "file"',
      );
    }
    const sheet = await readExcelSheet(file.buffer);
    if (
      !hasColumn(sheet, 'Código', 'Codigo') ||
      !hasColumn(sheet, 'Nombre', 'Proveedor')
    ) {
      throw new BadRequestException(
        'La plantilla debe incluir al menos las columnas Código y Nombre',
      );
    }
    const existing = await this.prisma.supplier.findMany({
      where: { clinicId },
      select: { id: true, code: true },
    });
    const byCode = new Map(
      existing.map((supplier) => [supplier.code.trim().toLowerCase(), supplier]),
    );
    const seenCodes = new Set<string>();
    const errors: Array<{ row: number; name: string; message: string }> = [];
    let totalRows = 0;
    let created = 0;
    let updated = 0;

    for (const row of sheet.rows) {
      const rawCode = cellValue(row, 'Código', 'Codigo').trim();
      const rawName = cellValue(row, 'Nombre', 'Proveedor');
      if (/^ejemplo\b/i.test(rawCode) || /^ejemplo\b/i.test(rawName)) continue;
      totalRows += 1;
      try {
        const code = rawCode;
        const name = rawName.trim();
        if (!code) throw new Error('El código del proveedor es obligatorio');
        if (!name) throw new Error('El nombre del proveedor es obligatorio');
        const key = code.toLowerCase();
        if (seenCodes.has(key)) {
          throw new Error(`El código "${code}" está repetido en el archivo`);
        }
        seenCodes.add(key);
        const phone = cellValue(row, 'Teléfono', 'Telefono') || undefined;
        const email = cellValue(row, 'Correo', 'Correo electrónico', 'Email') || undefined;
        const address = cellValue(row, 'Dirección', 'Direccion') || undefined;
        const active = parseBoolean(cellValue(row, 'Activo', 'Estado'));
        const current = byCode.get(key);
        if (current) {
          const saved = await this.prisma.supplier.update({
            where: { id: current.id },
            data: {
              name,
              phone,
              email,
              address,
              ...(active !== undefined ? { isActive: active } : {}),
            },
          });
          updated += 1;
          await this.audit.log({
            userId: actorId,
            action: 'UPDATE',
            entity: 'Supplier',
            entityId: saved.id,
            newData: saved,
          });
        } else {
          const saved = await this.prisma.supplier.create({
            data: {
              clinicId,
              code,
              name,
              phone,
              email,
              address,
              isActive: active ?? true,
            },
          });
          byCode.set(key, { id: saved.id, code: saved.code });
          created += 1;
          await this.audit.log({
            userId: actorId,
            action: 'CREATE',
            entity: 'Supplier',
            entityId: saved.id,
            newData: saved,
          });
        }
      } catch (error) {
        errors.push({
          row: row.rowNumber,
          name: rawName.trim() || rawCode || '(sin nombre)',
          message:
            error instanceof Error
              ? error.message
              : 'No se pudo importar la fila',
        });
      }
    }

    return {
      success: true,
      data: {
        totalRows,
        created,
        updated,
        failed: errors.length,
        errors,
      },
    };
  }

  async exportInventory(clinicId: string, actorId: string) {
    const [products, batches, movements, suppliers] = await Promise.all([
      this.prisma.product.findMany({
        where: { clinicId },
        include: { supplier: { select: { code: true, name: true } } },
        orderBy: { code: 'asc' },
      }),
      this.prisma.productBatch.findMany({
        where: { product: { clinicId } },
        include: { product: { select: { code: true, name: true } } },
        orderBy: [{ expiryDate: 'asc' }, { batch: 'asc' }],
      }),
      this.prisma.inventoryMovement.findMany({
        where: { product: { clinicId } },
        include: {
          product: { select: { code: true, name: true } },
          batch: { select: { batch: true } },
          user: { select: { firstName: true, lastName: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.supplier.findMany({
        where: { clinicId },
        orderBy: { name: 'asc' },
      }),
    ]);

    const buffer = await buildExcelWorkbook([
      {
        name: 'Productos',
        columns: [
          { header: 'Código', width: 16 },
          { header: 'Nombre', width: 34 },
          { header: 'Categoría', width: 24 },
          { header: 'Descripción', width: 32 },
          { header: 'Unidad', width: 14 },
          { header: 'Precio compra (Bs)', width: 16 },
          { header: 'Precio venta (Bs)', width: 16 },
          { header: 'Stock', width: 12 },
          { header: 'Stock mínimo', width: 14 },
          { header: 'Stock máximo', width: 14 },
          { header: 'Ubicación', width: 18 },
          { header: 'Fabricante', width: 20 },
          { header: 'Presentación', width: 18 },
          { header: 'Concentración', width: 16 },
          { header: 'Código proveedor', width: 18 },
          { header: 'Proveedor', width: 28 },
          { header: 'Activo', width: 10 },
          { header: 'Creado', width: 14 },
          { header: 'Actualizado', width: 18 },
        ],
        rows: products.map((product) => [
          product.code,
          product.name,
          PRODUCT_CATEGORY_LABELS[product.category] ?? product.category,
          product.description ?? '',
          product.unit,
          Number(product.purchasePrice),
          Number(product.salePrice),
          product.stock,
          product.minStock,
          product.maxStock,
          product.location ?? '',
          product.manufacturer ?? '',
          product.presentation ?? '',
          product.concentration ?? '',
          product.supplier?.code ?? '',
          product.supplier?.name ?? '',
          product.isActive ? 'Sí' : 'No',
          excelDate(product.createdAt),
          excelDateTime(product.updatedAt),
        ]),
      },
      {
        name: 'Lotes',
        columns: [
          { header: 'Código producto', width: 16 },
          { header: 'Producto', width: 34 },
          { header: 'Lote', width: 18 },
          { header: 'Vencimiento', width: 14 },
          { header: 'Cantidad', width: 12 },
        ],
        rows: batches.map((batch) => [
          batch.product.code,
          batch.product.name,
          batch.batch,
          excelDate(batch.expiryDate),
          batch.quantity,
        ]),
      },
      {
        name: 'Movimientos',
        columns: [
          { header: 'Fecha', width: 18 },
          { header: 'Código producto', width: 16 },
          { header: 'Producto', width: 34 },
          { header: 'Tipo', width: 14 },
          { header: 'Cantidad', width: 12 },
          { header: 'Lote', width: 18 },
          { header: 'Motivo', width: 28 },
          { header: 'Referencia', width: 20 },
          { header: 'Usuario', width: 24 },
        ],
        rows: movements.map((movement) => [
          excelDateTime(movement.createdAt),
          movement.product.code,
          movement.product.name,
          movement.type,
          movement.quantity,
          movement.batch?.batch ?? '',
          movement.reason ?? '',
          movement.reference ?? '',
          `${movement.user.firstName} ${movement.user.lastName}`.trim(),
        ]),
      },
      {
        name: 'Proveedores',
        columns: [
          { header: 'Código', width: 16 },
          { header: 'Nombre', width: 36 },
          { header: 'Teléfono', width: 18 },
          { header: 'Correo', width: 28 },
          { header: 'Dirección', width: 36 },
          { header: 'Activo', width: 10 },
        ],
        rows: suppliers.map((supplier) => [
          supplier.code,
          supplier.name,
          supplier.phone ?? '',
          supplier.email ?? '',
          supplier.address ?? '',
          supplier.isActive ? 'Sí' : 'No',
        ]),
      },
    ]);

    await this.audit.log({
      userId: actorId,
      action: 'EXPORT',
      entity: 'Inventory',
      entityId: clinicId,
      newData: {
        format: 'xlsx',
        products: products.length,
        batches: batches.length,
        movements: movements.length,
        suppliers: suppliers.length,
      },
    });

    const stamp = new Date().toISOString().slice(0, 10);
    return {
      buffer,
      filename: `inventario-${stamp}.xlsx`,
    };
  }
}
