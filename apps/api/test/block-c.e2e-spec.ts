import { Test, type TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/prisma/prisma.service';

process.env.NOTIFICATIONS_DRY_RUN = 'true';
process.env.NODE_ENV = 'test';

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function binaryParser(
  res: any,
  callback: (error: Error | null, body?: any) => void,
) {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer | string) => {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  });
  res.on('end', () => callback(null, Buffer.concat(chunks)));
  res.on('error', (error: Error) => callback(error));
}

describe('Bloque C: inventario, exportaciones y recordatorios E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken = '';
  let receptionToken = '';
  let clinicId = '';
  const suffix = `${Date.now()}`;
  const productCode = `E2E-BC-${suffix}`;
  const supplierCode = `E2E-BC-${suffix}`;
  let productId = '';
  let supplierId = '';
  let orderId = '';
  let countId = '';
  let itemId = '';

  async function cleanupCreated() {
    if (!prisma) return;
    const movementIds = new Set<string>();
    const cleanupProductIds = new Set<string>([productId].filter(Boolean));
    const cleanupSupplierIds = new Set<string>([supplierId].filter(Boolean));
    const cleanupOrderIds = new Set<string>([orderId].filter(Boolean));
    const cleanupCountIds = new Set<string>([countId].filter(Boolean));

    const products = await prisma.product.findMany({
      where: {
        OR: [
          { code: { startsWith: 'E2E-BC-' } },
          ...(cleanupProductIds.size
            ? [{ id: { in: [...cleanupProductIds] } }]
            : []),
        ],
      },
      select: { id: true },
    });
    for (const product of products) cleanupProductIds.add(product.id);

    const suppliers = await prisma.supplier.findMany({
      where: {
        OR: [
          { code: { startsWith: 'E2E-BC-' } },
          ...(cleanupSupplierIds.size
            ? [{ id: { in: [...cleanupSupplierIds] } }]
            : []),
        ],
      },
      select: { id: true },
    });
    for (const supplier of suppliers) cleanupSupplierIds.add(supplier.id);

    const orderFilters: Array<Record<string, unknown>> = [];
    if (cleanupSupplierIds.size) {
      orderFilters.push({ supplierId: { in: [...cleanupSupplierIds] } });
    }
    if (cleanupOrderIds.size) {
      orderFilters.push({ id: { in: [...cleanupOrderIds] } });
    }
    const orders = orderFilters.length
      ? await prisma.purchaseOrder.findMany({
          where: { OR: orderFilters as never[] },
          select: { id: true },
        })
      : [];
    for (const order of orders) cleanupOrderIds.add(order.id);

    const countFilters: Array<Record<string, unknown>> = [
      { notes: { startsWith: 'E2E-BC-' } },
    ];
    if (cleanupProductIds.size) {
      countFilters.push({
        items: { some: { productId: { in: [...cleanupProductIds] } } },
      });
    }
    if (cleanupCountIds.size) {
      countFilters.push({ id: { in: [...cleanupCountIds] } });
    }
    const counts = await prisma.inventoryCount.findMany({
      where: { OR: countFilters as never[] },
      select: { id: true },
    });
    for (const count of counts) cleanupCountIds.add(count.id);

    const movements = cleanupProductIds.size
      ? await prisma.inventoryMovement.findMany({
          where: { productId: { in: [...cleanupProductIds] } },
          select: { id: true },
        })
      : [];
    for (const movement of movements) movementIds.add(movement.id);

    if (movementIds.size) {
      await prisma.journalEntry.updateMany({
        where: {
          sourceType: 'INVENTORY_MOVEMENT',
          sourceId: { in: [...movementIds] },
        },
        data: { reversedEntryId: null },
      });
      await prisma.journalEntry.deleteMany({
        where: {
          sourceType: 'INVENTORY_MOVEMENT',
          sourceId: { in: [...movementIds] },
        },
      });
      await prisma.inventoryMovement.deleteMany({
        where: { id: { in: [...movementIds] } },
      });
    }
    if (cleanupCountIds.size) {
      await prisma.inventoryCount.deleteMany({
        where: { id: { in: [...cleanupCountIds] } },
      });
    }
    if (cleanupOrderIds.size) {
      await prisma.accountsPayable.deleteMany({
        where: { purchaseOrderId: { in: [...cleanupOrderIds] } },
      });
      await prisma.purchaseOrder.deleteMany({
        where: { id: { in: [...cleanupOrderIds] } },
      });
    }
    if (cleanupProductIds.size) {
      await prisma.product.deleteMany({
        where: { id: { in: [...cleanupProductIds] } },
      });
    }
    if (cleanupSupplierIds.size) {
      await prisma.supplier.deleteMany({
        where: { id: { in: [...cleanupSupplierIds] } },
      });
    }
  }

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);
    await cleanupCreated();

    const login = async (email: string, password: string) => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password });
      if (response.status !== 201) {
        throw new Error(
          `login ${email} failed: ${response.status} ${JSON.stringify(response.body)}`,
        );
      }
      return response.body.accessToken as string;
    };
    adminToken = await login('admin@unior.local', 'Admin123!');
    receptionToken = await login('recepcion@unior.local', 'Recep123!');
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: 'admin@unior.local' },
      select: { clinicId: true },
    });
    clinicId = admin.clinicId;
  });

  afterAll(async () => {
    await cleanupCreated();
    await app?.close();
  });

  it('registra apertura, orden de compra con CxP y conteo físico con ajuste', async () => {
    const productResponse = await request(app.getHttpServer())
      .post('/api/inventory/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: productCode,
        name: `E2E Block C ${suffix}`,
        category: 'MEDICAL_SUPPLY',
        unit: 'unidad',
        stock: 12,
        minStock: 1,
        purchasePrice: 10,
        salePrice: 15,
      })
      .expect(201);
    productId = productResponse.body.data.id;
    expect(productResponse.body.data.stock).toBe(12);

    const opening = await prisma.inventoryMovement.findFirst({
      where: { productId, type: 'OPENING' },
    });
    expect(opening?.quantity).toBe(12);
    expect(opening?.reference).toBe('APERTURA');

    const supplierResponse = await request(app.getHttpServer())
      .post('/api/inventory/suppliers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: supplierCode, name: `Proveedor Block C ${suffix}` })
      .expect(201);
    supplierId = supplierResponse.body.data.id;

    const orderResponse = await request(app.getHttpServer())
      .post('/api/inventory/purchase-orders')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        supplierId,
        notes: `E2E-BC-${suffix}`,
        items: [{ productId, quantity: 5, unitCost: 12 }],
      })
      .expect(201);
    orderId = orderResponse.body.data.id;
    itemId = orderResponse.body.data.items[0].id;
    expect(orderResponse.body.data.orderNumber).toMatch(/^OC-\d{4}-\d{6}$/);
    expect(orderResponse.body.data.status).toBe('DRAFT');

    const placed = await request(app.getHttpServer())
      .post(`/api/inventory/purchase-orders/${orderId}/order`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
    expect(placed.body.data.status).toBe('ORDERED');

    const partial = await request(app.getHttpServer())
      .post(`/api/inventory/purchase-orders/${orderId}/receive`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ items: [{ itemId, quantity: 2 }] })
      .expect(201);
    expect(partial.body.data.status).toBe('PARTIAL');
    const productAfterPartial = await prisma.product.findUniqueOrThrow({
      where: { id: productId },
    });
    expect(productAfterPartial.stock).toBe(14);
    const payablePartial = await prisma.accountsPayable.findFirstOrThrow({
      where: { purchaseOrderId: orderId },
    });
    expect(Number(payablePartial.balance)).toBeCloseTo(24);

    const full = await request(app.getHttpServer())
      .post(`/api/inventory/purchase-orders/${orderId}/receive`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({})
      .expect(201);
    expect(full.body.data.status).toBe('RECEIVED');
    const productAfterFull = await prisma.product.findUniqueOrThrow({
      where: { id: productId },
    });
    expect(productAfterFull.stock).toBe(17);
    expect(Number(productAfterFull.purchasePrice)).toBeCloseTo(12);
    const payableFull = await prisma.accountsPayable.findFirstOrThrow({
      where: { purchaseOrderId: orderId },
    });
    expect(Number(payableFull.balance)).toBeCloseTo(60);

    const countResponse = await request(app.getHttpServer())
      .post('/api/inventory/counts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: `E2E-BC-${suffix}`, productIds: [productId] })
      .expect(201);
    countId = countResponse.body.data.id;
    const countItemId = countResponse.body.data.items[0].id;

    const updatedCount = await request(app.getHttpServer())
      .put(`/api/inventory/counts/${countId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ items: [{ itemId: countItemId, countedStock: 15 }] })
      .expect(200);
    expect(updatedCount.body.data.items[0].difference).toBe(-2);

    const applied = await request(app.getHttpServer())
      .post(`/api/inventory/counts/${countId}/apply`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
    expect(applied.body.data.status).toBe('APPLIED');
    const productAfterCount = await prisma.product.findUniqueOrThrow({
      where: { id: productId },
    });
    expect(productAfterCount.stock).toBe(15);
    const adjustment = await prisma.inventoryMovement.findFirst({
      where: { productId, type: 'ADJUSTMENT' },
      orderBy: { createdAt: 'desc' },
    });
    expect(adjustment?.quantity).toBe(15);
    expect(adjustment?.reason).toContain('Conteo físico');
  });

  it('exporta reportes operativos y contables en Excel', async () => {
    const accountingExports = [
      '/api/accounting/reports/export?type=receipts&format=xlsx',
      '/api/accounting/reports/export?type=cash-vouchers&format=xlsx',
      '/api/accounting/reports/export?type=receivables-aging&format=xlsx',
      '/api/accounting/reports/export?type=payables-aging&format=xlsx',
    ];
    for (const url of accountingExports) {
      const response = await request(app.getHttpServer())
        .get(url)
        .set('Authorization', `Bearer ${adminToken}`)
        .buffer(true)
        .parse(binaryParser)
        .expect(200);
      expect(response.headers['content-type']).toContain(XLSX_MIME);
      expect(Buffer.isBuffer(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThan(100);
    }

    const end = new Date().toISOString().slice(0, 10);
    const start = new Date(Date.now() - 30 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const reportExports = [
      `/api/reports/export?type=appointments-by-date&start=${start}&end=${end}&groupBy=day`,
      `/api/reports/export?type=doctor-productivity&start=${start}&end=${end}`,
      `/api/reports/export?type=financial&start=${start}&end=${end}`,
      `/api/reports/export?type=clinical&start=${start}&end=${end}`,
      `/api/reports/export?type=laboratory&start=${start}&end=${end}`,
      `/api/reports/export?type=imaging&start=${start}&end=${end}`,
      `/api/reports/export?type=invoices&start=${start}&end=${end}`,
    ];
    for (const url of reportExports) {
      const response = await request(app.getHttpServer())
        .get(url)
        .set('Authorization', `Bearer ${adminToken}`)
        .buffer(true)
        .parse(binaryParser)
        .expect(200);
      expect(response.headers['content-type']).toContain(XLSX_MIME);
      expect(Buffer.isBuffer(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThan(100);
    }

    await request(app.getHttpServer())
      .get('/api/reports/export?type=clinical')
      .set('Authorization', `Bearer ${receptionToken}`)
      .expect(403);
  });
});
