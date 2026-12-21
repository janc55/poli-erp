import { Test, type TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import ExcelJS from 'exceljs';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/prisma/prisma.service';

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

async function buildWorkbook(sheetName: string, rows: unknown[][]) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  for (const row of rows) sheet.addRow(row);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

async function parseWorkbook(buffer: Buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  return workbook;
}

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

describe('Exports, inventory import/export and fiscal closing E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken = '';
  let receptionToken = '';
  let clinicId = '';
  const suffix = `${Date.now()}`;
  const testYear = 2080 + Math.floor(Math.random() * 15);
  const productCode = `E2E-INV-${suffix}`;
  const productAutoName = `Producto oficina E2E ${suffix}`;
  const invalidProductName = `Producto inválido E2E ${suffix}`;
  const supplierCode = `E2E-PROV-${suffix}`;
  const createdProductIds: string[] = [];
  const createdSupplierIds: string[] = [];
  let fiscalYearId = '';
  let accountCashId = '';
  let accountRevenueId = '';
  let accountExpenseId = '';

  async function cleanupTestYear() {
    const existing = await prisma.fiscalYear.findFirst({
      where: { clinicId, year: testYear },
      include: { periods: { select: { id: true } } },
    });
    if (!existing) return;
    const periodIds = existing.periods.map((period) => period.id);
    if (periodIds.length > 0) {
      const entries = await prisma.journalEntry.findMany({
        where: { fiscalPeriodId: { in: periodIds } },
        select: { id: true },
      });
      const entryIds = entries.map((entry) => entry.id);
      if (entryIds.length > 0) {
        await prisma.journalEntry.updateMany({
          where: { id: { in: entryIds } },
          data: { reversedEntryId: null },
        });
        await prisma.journalEntry.deleteMany({
          where: { id: { in: entryIds } },
        });
        await prisma.audit.deleteMany({
          where: { entityId: { in: entryIds } },
        });
      }
    }
    await prisma.audit.deleteMany({ where: { entityId: existing.id } });
    await prisma.fiscalPeriod.deleteMany({ where: { fiscalYearId: existing.id } });
    await prisma.fiscalYear.delete({ where: { id: existing.id } });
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

    const login = async (email: string, password: string) => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password })
        .expect(201);
      return response.body.accessToken as string;
    };
    adminToken = await login('admin@unior.local', 'Admin123!');
    receptionToken = await login('recepcion@unior.local', 'Recep123!');
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: 'admin@unior.local' },
      select: { clinicId: true },
    });
    clinicId = admin.clinicId;
    await cleanupTestYear();
    const staleProducts = await prisma.product.findMany({
      where: {
        OR: [
          { code: { startsWith: 'E2E-INV-' } },
          { name: { startsWith: 'Producto inventario E2E' } },
          { name: { startsWith: 'Producto oficina E2E' } },
        ],
      },
      select: { id: true },
    });
    if (staleProducts.length > 0) {
      const ids = staleProducts.map((product) => product.id);
      await prisma.inventoryMovement.deleteMany({
        where: { productId: { in: ids } },
      });
      await prisma.audit.deleteMany({ where: { entityId: { in: ids } } });
      await prisma.product.deleteMany({ where: { id: { in: ids } } });
    }
    const staleSuppliers = await prisma.supplier.findMany({
      where: { code: { startsWith: 'E2E-PROV-' } },
      select: { id: true },
    });
    if (staleSuppliers.length > 0) {
      const ids = staleSuppliers.map((supplier) => supplier.id);
      await prisma.audit.deleteMany({ where: { entityId: { in: ids } } });
      await prisma.supplier.deleteMany({ where: { id: { in: ids } } });
    }
    await prisma.clinic.deleteMany({
      where: { code: { startsWith: 'E2E-CLINIC-' } },
    });
  });

  afterAll(async () => {
    if (prisma) {
      const ids = [...createdProductIds, ...createdSupplierIds];
      if (ids.length > 0) {
        await prisma.inventoryMovement.deleteMany({
          where: { productId: { in: createdProductIds } },
        });
        await prisma.audit.deleteMany({ where: { entityId: { in: ids } } });
        await prisma.product.deleteMany({
          where: { id: { in: createdProductIds } },
        });
        await prisma.supplier.deleteMany({
          where: { id: { in: createdSupplierIds } },
        });
      }
      await cleanupTestYear();
    }
    await app?.close();
  });

  it('exporta pacientes solo para SUPER_ADMIN', async () => {
    await request(app.getHttpServer())
      .get('/api/patients/export')
      .set('Authorization', `Bearer ${receptionToken}`)
      .expect(403);

    const response = await request(app.getHttpServer())
      .get('/api/patients/export')
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    expect(response.headers['content-type']).toContain(XLSX_MIME);
    expect(Number(response.headers['content-length'])).toBeGreaterThan(1000);

    const workbook = await parseWorkbook(response.body as Buffer);
    const sheet = workbook.getWorksheet('Pacientes');
    expect(sheet).toBeDefined();
    const headers = (sheet!.getRow(1).values as unknown[]).slice(1);
    expect(headers).toContain('CI');
    expect(headers).toContain('Nombres');
    expect(headers).toContain('Alergias');

    const auditResponse = await request(app.getHttpServer())
      .get('/api/audit?entity=Patient&action=EXPORT&limit=5')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      (auditResponse.body.data as Array<{ action: string; entity: string }>).some(
        (entry) => entry.action === 'EXPORT' && entry.entity === 'Patient',
      ),
    ).toBe(true);

    await request(app.getHttpServer())
      .get('/api/audit')
      .set('Authorization', `Bearer ${receptionToken}`)
      .expect(403);
  });

  it('exporta inventario con hojas de productos, lotes, movimientos y proveedores', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/inventory/products/export')
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    expect(response.headers['content-type']).toContain(XLSX_MIME);
    const workbook = await parseWorkbook(response.body as Buffer);
    expect(workbook.getWorksheet('Productos')).toBeDefined();
    expect(workbook.getWorksheet('Lotes')).toBeDefined();
    expect(workbook.getWorksheet('Movimientos')).toBeDefined();
    expect(workbook.getWorksheet('Proveedores')).toBeDefined();
  });

  it('descarga plantilla, importa productos y actualiza sin sobrescribir stock', async () => {
    const template = await request(app.getHttpServer())
      .get('/api/inventory/products/import-template')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(template.headers['content-type']).toContain(XLSX_MIME);

    const workbook = await buildWorkbook('Productos', [
      [
        'Código',
        'Nombre',
        'Categoría',
        'Precio compra (Bs)',
        'Precio venta (Bs)',
        'Stock inicial',
        'Stock mínimo',
        'Stock máximo',
        'Activo',
      ],
      [
        `EJEMPLO: ${productCode}`,
        'EJEMPLO: Producto de ejemplo',
        'Insumo médico',
        1,
        2,
        1,
        0,
        10,
        'Sí',
      ],
      [
        productCode,
        `Producto inventario E2E ${suffix}`,
        'Insumo médico',
        '10,50',
        '20',
        '15',
        '2',
        '100',
        'Sí',
      ],
      [productAutoName, productAutoName, 'Material de oficina', '5', '8', '7', '1', '50', 'Sí'],
      [invalidProductName, invalidProductName, 'Categoría inexistente', '5', '8', '7', '1', '50', 'Sí'],
    ]);

    const response = await request(app.getHttpServer())
      .post('/api/inventory/products/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', workbook, {
        filename: 'productos.xlsx',
        contentType: XLSX_MIME,
      })
      .expect(201);
    expect(response.body.data.totalRows).toBe(3);
    expect(response.body.data.created).toBe(2);
    expect(response.body.data.updated).toBe(0);
    expect(response.body.data.failed).toBe(1);
    expect(response.body.data.errors).toHaveLength(1);

    const byCode = await prisma.product.findFirstOrThrow({
      where: { clinicId, code: productCode },
    });
    createdProductIds.push(byCode.id);
    expect(byCode.stock).toBe(15);
    expect(Number(byCode.purchasePrice)).toBeCloseTo(10.5);

    const byName = await prisma.product.findFirstOrThrow({
      where: { clinicId, name: productAutoName },
    });
    createdProductIds.push(byName.id);
    expect(byCode.code).toBe(productCode);

    // Segunda importación: actualiza precio pero no el stock existente.
    const updateWorkbook = await buildWorkbook('Productos', [
      [
        'Código',
        'Nombre',
        'Categoría',
        'Precio compra (Bs)',
        'Precio venta (Bs)',
        'Stock inicial',
      ],
      [
        productCode,
        `Producto inventario E2E actualizado ${suffix}`,
        'Insumo médico',
        '12',
        '25',
        '999',
      ],
    ]);
    const updateResponse = await request(app.getHttpServer())
      .post('/api/inventory/products/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', updateWorkbook, {
        filename: 'productos-actualizacion.xlsx',
        contentType: XLSX_MIME,
      })
      .expect(201);
    expect(updateResponse.body.data.updated).toBe(1);
    expect(updateResponse.body.data.created).toBe(0);

    const updated = await prisma.product.findUniqueOrThrow({
      where: { id: byCode.id },
    });
    expect(updated.stock).toBe(15);
    expect(Number(updated.salePrice)).toBeCloseTo(25);
  });

  it('importa y actualiza proveedores por Excel', async () => {
    const template = await request(app.getHttpServer())
      .get('/api/inventory/suppliers/import-template')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(template.headers['content-type']).toContain(XLSX_MIME);

    const createWorkbook = await buildWorkbook('Proveedores', [
      ['Código', 'Nombre', 'Teléfono', 'Correo', 'Dirección', 'Activo'],
      [
        `EJEMPLO: ${supplierCode}`,
        'EJEMPLO: Proveedor',
        '',
        '',
        '',
        'Sí',
      ],
      [
        supplierCode,
        `Proveedor E2E ${suffix}`,
        '700-00000',
        `proveedor-${suffix}@example.com`,
        'Calle 1',
        'Sí',
      ],
    ]);
    const createResponse = await request(app.getHttpServer())
      .post('/api/inventory/suppliers/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', createWorkbook, {
        filename: 'proveedores.xlsx',
        contentType: XLSX_MIME,
      })
      .expect(201);
    expect(createResponse.body.data.created).toBe(1);

    const supplier = await prisma.supplier.findFirstOrThrow({
      where: { clinicId, code: supplierCode },
    });
    createdSupplierIds.push(supplier.id);

    const otherClinic = await prisma.clinic.create({
      data: {
        name: `Clínica E2E ${suffix}`,
        code: `E2E-CLINIC-${suffix}`,
      },
    });
    let otherSupplierId = '';
    try {
      const otherSupplier = await prisma.supplier.create({
        data: {
          clinicId: otherClinic.id,
          code: supplierCode,
          name: `Proveedor otra sede ${suffix}`,
        },
      });
      otherSupplierId = otherSupplier.id;
      const listResponse = await request(app.getHttpServer())
        .get('/api/inventory/suppliers')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const listedIds = (listResponse.body.data as Array<{ id: string }>).map(
        (item) => item.id,
      );
      expect(listedIds).toContain(supplier.id);
      expect(listedIds).not.toContain(otherSupplierId);
    } finally {
      if (otherSupplierId) {
        await prisma.supplier.delete({ where: { id: otherSupplierId } });
      }
      await prisma.clinic.delete({ where: { id: otherClinic.id } });
    }

    const updateWorkbook = await buildWorkbook('Proveedores', [
      ['Código', 'Nombre', 'Teléfono', 'Correo', 'Dirección', 'Activo'],
      [
        supplierCode,
        `Proveedor E2E actualizado ${suffix}`,
        '700-11111',
        `proveedor-${suffix}@example.com`,
        'Calle 2',
        'No',
      ],
    ]);
    const updateResponse = await request(app.getHttpServer())
      .post('/api/inventory/suppliers/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', updateWorkbook, {
        filename: 'proveedores-actualizacion.xlsx',
        contentType: XLSX_MIME,
      })
      .expect(201);
    expect(updateResponse.body.data.updated).toBe(1);
    const updated = await prisma.supplier.findUniqueOrThrow({
      where: { id: supplier.id },
    });
    expect(updated.isActive).toBe(false);
  });

  it('previsualiza, exporta, cierra y reabre la gestión contable', async () => {
    const accountsResponse = await request(app.getHttpServer())
      .get('/api/accounting/accounts?flat=true&allowMovements=true&isActive=true')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const accounts = accountsResponse.body.data as Array<{
      id: string;
      code: string;
    }>;
    accountCashId = accounts.find((a) => a.code === '1.1.01.001')!.id;
    accountRevenueId = accounts.find((a) => a.code === '4.1.01.001')!.id;
    accountExpenseId = accounts.find((a) => a.code === '6.1.01.001')!.id;
    expect(accountCashId).toBeTruthy();
    expect(accountRevenueId).toBeTruthy();
    expect(accountExpenseId).toBeTruthy();

    const yearResponse = await request(app.getHttpServer())
      .post('/api/accounting/fiscal-years')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ year: testYear, name: `Gestión ${testYear}` })
      .expect(201);
    fiscalYearId = yearResponse.body.data.id as string;
    expect(yearResponse.body.data.periods).toHaveLength(12);

    const incomeEntry = await request(app.getHttpServer())
      .post('/api/accounting/journal-entries')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        category: 'INCOME',
        entryDate: `${testYear}-06-15`,
        description: 'Ingreso de prueba cierre E2E',
        post: true,
        lines: [
          { accountId: accountCashId, debit: 1000 },
          { accountId: accountRevenueId, credit: 1000 },
        ],
      })
      .expect(201);
    expect(incomeEntry.body.data.status).toBe('POSTED');

    await request(app.getHttpServer())
      .post('/api/accounting/journal-entries')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        category: 'EXPENSE',
        entryDate: `${testYear}-07-10`,
        description: 'Gasto de prueba cierre E2E',
        post: true,
        lines: [
          { accountId: accountExpenseId, debit: 400 },
          { accountId: accountCashId, credit: 400 },
        ],
      })
      .expect(201);

    const preview = await request(app.getHttpServer())
      .get(`/api/accounting/fiscal-years/${fiscalYearId}/closing-preview`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(Number(preview.body.data.result.revenue)).toBeCloseTo(1000);
    expect(Number(preview.body.data.result.expense)).toBeCloseTo(400);
    expect(Number(preview.body.data.result.netIncome)).toBeCloseTo(600);
    expect(preview.body.data.canClose).toBe(true);
    expect(preview.body.data.blockers).toHaveLength(0);

    for (const format of ['xlsx', 'pdf'] as const) {
      const exported = await request(app.getHttpServer())
        .get(
          `/api/accounting/reports/export?type=closing-summary&format=${format}&year=${testYear}`,
        )
        .set('Authorization', `Bearer ${adminToken}`)
        .buffer(true)
        .parse(binaryParser)
        .expect(200);
      if (format === 'xlsx') {
        expect(exported.headers['content-type']).toContain(XLSX_MIME);
        expect((exported.body as Buffer).subarray(0, 2).toString()).toBe('PK');
      } else {
        expect(exported.headers['content-type']).toContain('application/pdf');
        expect((exported.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
      }
    }

    const journalBook = await request(app.getHttpServer())
      .get(
        `/api/accounting/reports/export?type=journal-book&format=xlsx&start=${testYear}-01-01&end=${testYear}-12-31`,
      )
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(journalBook.headers['content-type']).toContain(XLSX_MIME);

    const receivables = await request(app.getHttpServer())
      .get('/api/accounting/reports/export?type=receivables&format=xlsx')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(receivables.headers['content-type']).toContain(XLSX_MIME);

    const beforeCloseBalance = await request(app.getHttpServer())
      .get(`/api/accounting/reports/balance-sheet?asOf=${testYear}-12-31`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const equityRows = (balance: {
      sections: Array<{
        key: string;
        rows: Array<{ code: string; amount: unknown }>;
      }>;
    }) =>
      balance.sections.find((section) => section.key === 'equity')?.rows ?? [];
    const beforeAccumulated = Number(
      equityRows(beforeCloseBalance.body.data).find(
        (row) => row.code === '3.1.02.001',
      )?.amount ?? 0,
    );

    const closeResponse = await request(app.getHttpServer())
      .post(`/api/accounting/fiscal-years/${fiscalYearId}/close`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Cierre de prueba E2E' })
      .expect(201);
    expect(closeResponse.body.data.fiscalYear.isClosed).toBe(true);
    expect(closeResponse.body.data.closingEntry).toBeTruthy();
    expect(Number(closeResponse.body.data.result.netIncome)).toBeCloseTo(600);
    expect(
      (closeResponse.body.data.fiscalYear.periods as Array<{ status: string }>).every(
        (period) => period.status === 'CLOSED',
      ),
    ).toBe(true);

    const incomeStatement = await request(app.getHttpServer())
      .get(
        `/api/accounting/reports/income-statement?start=${testYear}-01-01&end=${testYear}-12-31`,
      )
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(Number(incomeStatement.body.data.totals.revenue)).toBeCloseTo(1000);
    expect(Number(incomeStatement.body.data.totals.netIncome)).toBeCloseTo(600);

    const trialBalance = await request(app.getHttpServer())
      .get(
        `/api/accounting/reports/trial-balance?start=${testYear}-01-01&end=${testYear}-12-31`,
      )
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(trialBalance.body.data.balanced).toBe(true);

    const trialRows = trialBalance.body.data.rows as Array<{
      code: string;
      debit: unknown;
      credit: unknown;
      balanceDebit: unknown;
      balanceCredit: unknown;
    }>;
    const revenueRow = trialRows.find((row) => row.code === '4.1.01.001');
    expect(Number(revenueRow?.debit)).toBeCloseTo(1000);
    expect(Number(revenueRow?.credit)).toBeCloseTo(1000);
    const expenseRow = trialRows.find((row) => row.code === '6.1.01.001');
    expect(Number(expenseRow?.debit)).toBeCloseTo(400);
    expect(Number(expenseRow?.credit)).toBeCloseTo(400);
    const accumulatedRow = trialRows.find((row) => row.code === '3.1.02.001');
    expect(Number(accumulatedRow?.balanceCredit)).toBeCloseTo(600);

    const balanceSheet = await request(app.getHttpServer())
      .get(`/api/accounting/reports/balance-sheet?asOf=${testYear}-12-31`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(balanceSheet.body.data.balanced).toBe(true);
    const accumulated = equityRows(balanceSheet.body.data).find(
      (row) => row.code === '3.1.02.001',
    );
    expect(Number(accumulated?.amount)).toBeCloseTo(beforeAccumulated + 600);

    const previewClosed = await request(app.getHttpServer())
      .get(`/api/accounting/fiscal-years/${fiscalYearId}/closing-preview`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(previewClosed.body.data.canClose).toBe(false);
    expect(previewClosed.body.data.closingEntry).toBeTruthy();

    const reopenResponse = await request(app.getHttpServer())
      .post(`/api/accounting/fiscal-years/${fiscalYearId}/reopen`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Corrección de prueba E2E' })
      .expect(201);
    expect(reopenResponse.body.data.fiscalYear.isClosed).toBe(false);
    expect(reopenResponse.body.data.reversalEntry).toBeTruthy();

    const previewReopened = await request(app.getHttpServer())
      .get(`/api/accounting/fiscal-years/${fiscalYearId}/closing-preview`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(previewReopened.body.data.canClose).toBe(true);
    expect(previewReopened.body.data.closingEntry).toBeNull();
    expect(Number(previewReopened.body.data.result.netIncome)).toBeCloseTo(600);

    const closingEntries = await prisma.journalEntry.findMany({
      where: {
        clinicId,
        sourceType: 'PERIOD_CLOSING',
        sourceId: { startsWith: `${fiscalYearId}:` },
      },
    });
    expect(closingEntries).toHaveLength(2);
    expect(closingEntries.some((entry) => entry.status === 'REVERSED')).toBe(
      true,
    );
  });
});
