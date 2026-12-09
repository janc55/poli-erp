import type { PrismaClient, AccountingEventCode } from '@prisma/client';

type SeedPrisma = PrismaClient;

interface AccountSeed {
  code: string;
  name: string;
  type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'COST' | 'EXPENSE';
  normalBalance?: 'DEBIT' | 'CREDIT';
  allowMovements?: boolean;
}

const ACCOUNTS: AccountSeed[] = [
  // 1 ACTIVO
  { code: '1', name: 'ACTIVO', type: 'ASSET' },
  { code: '1.1', name: 'ACTIVO CORRIENTE', type: 'ASSET' },
  { code: '1.1.01', name: 'DISPONIBILIDADES EN CAJA', type: 'ASSET' },
  {
    code: '1.1.01.001',
    name: 'Caja General Moneda Nacional (Bs.)',
    type: 'ASSET',
    allowMovements: true,
  },
  {
    code: '1.1.01.002',
    name: 'Caja Chica / Fondo Fijo',
    type: 'ASSET',
    allowMovements: true,
  },
  { code: '1.1.02', name: 'BANCOS E INSTITUCIONES FINANCIERAS', type: 'ASSET' },
  {
    code: '1.1.02.001',
    name: 'Bancos Moneda Nacional (Cuentas / QR)',
    type: 'ASSET',
    allowMovements: true,
  },
  { code: '1.1.03', name: 'EXIGIBLE (CUENTAS POR COBRAR)', type: 'ASSET' },
  {
    code: '1.1.03.001',
    name: 'Cuentas por Cobrar Pacientes',
    type: 'ASSET',
    allowMovements: true,
  },
  {
    code: '1.1.03.002',
    name: 'Cuentas por Cobrar Aseguradoras / Convenios',
    type: 'ASSET',
    allowMovements: true,
  },
  { code: '1.1.04', name: 'BIENES DE CAMBIO (INVENTARIOS)', type: 'ASSET' },
  {
    code: '1.1.04.001',
    name: 'Inventario de Medicamentos (Farmacia)',
    type: 'ASSET',
    allowMovements: true,
  },
  {
    code: '1.1.04.002',
    name: 'Inventario de Insumos Médicos',
    type: 'ASSET',
    allowMovements: true,
  },
  { code: '1.2', name: 'ACTIVO NO CORRIENTE', type: 'ASSET' },
  { code: '1.2.01', name: 'EQUIPOS MÉDICOS Y MOBILIARIO', type: 'ASSET' },
  {
    code: '1.2.01.001',
    name: 'Equipos Médicos y Mobiliario',
    type: 'ASSET',
    allowMovements: true,
  },
  {
    code: '1.2.01.002',
    name: '(-) Depreciación Acumulada Equipos',
    type: 'ASSET',
    normalBalance: 'CREDIT',
    allowMovements: true,
  },

  // 2 PASIVO
  { code: '2', name: 'PASIVO', type: 'LIABILITY' },
  { code: '2.1', name: 'PASIVO CORRIENTE', type: 'LIABILITY' },
  { code: '2.1.01', name: 'CUENTAS POR PAGAR', type: 'LIABILITY' },
  {
    code: '2.1.01.001',
    name: 'Cuentas por Pagar Proveedores',
    type: 'LIABILITY',
    allowMovements: true,
  },
  {
    code: '2.1.01.002',
    name: 'Honorarios Médicos por Pagar',
    type: 'LIABILITY',
    allowMovements: true,
  },
  { code: '2.1.02', name: 'OBLIGACIONES LABORALES', type: 'LIABILITY' },
  {
    code: '2.1.02.001',
    name: 'Sueldos y Cargas Sociales por Pagar',
    type: 'LIABILITY',
    allowMovements: true,
  },
  { code: '2.1.03', name: 'ANTICIPOS Y OTROS', type: 'LIABILITY' },
  {
    code: '2.1.03.001',
    name: 'Anticipos de Pacientes',
    type: 'LIABILITY',
    allowMovements: true,
  },

  // 3 PATRIMONIO
  { code: '3', name: 'PATRIMONIO', type: 'EQUITY' },
  { code: '3.1', name: 'PATRIMONIO NETO', type: 'EQUITY' },
  { code: '3.1.01', name: 'CAPITAL', type: 'EQUITY' },
  {
    code: '3.1.01.001',
    name: 'Capital Social / Institucional',
    type: 'EQUITY',
    allowMovements: true,
  },
  { code: '3.1.02', name: 'RESULTADOS ACUMULADOS', type: 'EQUITY' },
  {
    code: '3.1.02.001',
    name: 'Resultados Acumulados',
    type: 'EQUITY',
    allowMovements: true,
  },
  { code: '3.1.03', name: 'RESULTADO DE LA GESTIÓN', type: 'EQUITY' },
  {
    code: '3.1.03.001',
    name: 'Resultado de la Gestión',
    type: 'EQUITY',
    allowMovements: true,
  },

  // 4 INGRESOS
  { code: '4', name: 'INGRESOS', type: 'REVENUE' },
  { code: '4.1', name: 'INGRESOS OPERATIVOS', type: 'REVENUE' },
  { code: '4.1.01', name: 'INGRESOS POR CONSULTAS', type: 'REVENUE' },
  {
    code: '4.1.01.001',
    name: 'Ingresos por Consultas Médicas',
    type: 'REVENUE',
    allowMovements: true,
  },
  { code: '4.1.02', name: 'INGRESOS POR LABORATORIO', type: 'REVENUE' },
  {
    code: '4.1.02.001',
    name: 'Ingresos por Servicios de Laboratorio',
    type: 'REVENUE',
    allowMovements: true,
  },
  { code: '4.1.03', name: 'INGRESOS POR FARMACIA', type: 'REVENUE' },
  {
    code: '4.1.03.001',
    name: 'Ingresos por Farmacia / Medicamentos',
    type: 'REVENUE',
    allowMovements: true,
  },
  { code: '4.1.04', name: 'INGRESOS POR PROCEDIMIENTOS', type: 'REVENUE' },
  {
    code: '4.1.04.001',
    name: 'Ingresos por Procedimientos',
    type: 'REVENUE',
    allowMovements: true,
  },
  { code: '4.2', name: 'OTROS INGRESOS', type: 'REVENUE' },
  { code: '4.2.01', name: 'OTROS INGRESOS / SOBRANTES', type: 'REVENUE' },
  {
    code: '4.2.01.001',
    name: 'Otros Ingresos / Sobrantes de Caja',
    type: 'REVENUE',
    allowMovements: true,
  },

  // 5 COSTOS
  { code: '5', name: 'COSTO DE SERVICIOS Y VENTAS', type: 'COST' },
  { code: '5.1', name: 'COSTO DE SERVICIOS', type: 'COST' },
  { code: '5.1.01', name: 'COSTO DE MEDICAMENTOS', type: 'COST' },
  {
    code: '5.1.01.001',
    name: 'Costo de Medicamentos Dispensados',
    type: 'COST',
    allowMovements: true,
  },
  { code: '5.1.02', name: 'COSTO DE INSUMOS Y REACTIVOS', type: 'COST' },
  {
    code: '5.1.02.001',
    name: 'Costo de Insumos y Reactivos Médicos',
    type: 'COST',
    allowMovements: true,
  },
  { code: '5.1.03', name: 'HONORARIOS MÉDICOS DIRECTOS', type: 'COST' },
  {
    code: '5.1.03.001',
    name: 'Honorarios Médicos Directos',
    type: 'COST',
    allowMovements: true,
  },

  // 6 GASTOS
  { code: '6', name: 'GASTOS OPERATIVOS', type: 'EXPENSE' },
  { code: '6.1', name: 'GASTOS OPERATIVOS', type: 'EXPENSE' },
  { code: '6.1.01', name: 'GASTOS DE PERSONAL', type: 'EXPENSE' },
  {
    code: '6.1.01.001',
    name: 'Sueldos y Salarios Administrativos',
    type: 'EXPENSE',
    allowMovements: true,
  },
  { code: '6.1.02', name: 'SERVICIOS BÁSICOS', type: 'EXPENSE' },
  {
    code: '6.1.02.001',
    name: 'Servicios Básicos (Agua, Luz, Internet)',
    type: 'EXPENSE',
    allowMovements: true,
  },
  { code: '6.1.03', name: 'GASTOS MENORES DE CAJA', type: 'EXPENSE' },
  {
    code: '6.1.03.001',
    name: 'Gastos Menores de Caja',
    type: 'EXPENSE',
    allowMovements: true,
  },
  { code: '6.1.04', name: 'MERMAS Y FALTANTES', type: 'EXPENSE' },
  {
    code: '6.1.04.001',
    name: 'Mermas, Vencimientos y Faltantes de Caja',
    type: 'EXPENSE',
    allowMovements: true,
  },
];

const COST_CENTERS = [
  { code: 'CC-MED', name: 'Medicina / Consultas' },
  { code: 'CC-FARM', name: 'Farmacia' },
  { code: 'CC-LAB', name: 'Laboratorio' },
  { code: 'CC-ADM', name: 'Administración' },
];

const MAPPINGS: Array<{
  eventCode: AccountingEventCode;
  debit: string;
  credit: string;
  description: string;
}> = [
  {
    eventCode: 'RECEIPT_CASH',
    debit: '1.1.01.001',
    credit: '4.1.01.001',
    description: 'Cobro en efectivo de servicios',
  },
  {
    eventCode: 'RECEIPT_BANK_QR_CARD',
    debit: '1.1.02.001',
    credit: '4.1.01.001',
    description: 'Cobro por QR, tarjeta o transferencia',
  },
  {
    eventCode: 'RECEIPT_INSURANCE',
    debit: '1.1.03.002',
    credit: '4.1.01.001',
    description: 'Cobertura de seguro / convenio',
  },
  {
    eventCode: 'CASH_VOUCHER_INCOME',
    debit: '1.1.01.001',
    credit: '4.2.01.001',
    description: 'Ingreso extraordinario de caja',
  },
  {
    eventCode: 'CASH_VOUCHER_EXPENSE',
    debit: '6.1.03.001',
    credit: '1.1.01.001',
    description: 'Egreso menor de caja',
  },
  {
    eventCode: 'CASH_VOUCHER_REFUND',
    debit: '4.1.01.001',
    credit: '1.1.01.001',
    description: 'Devolución a paciente desde caja',
  },
  {
    eventCode: 'CASH_SHORTAGE',
    debit: '6.1.04.001',
    credit: '1.1.01.001',
    description: 'Faltante de caja al cierre',
  },
  {
    eventCode: 'CASH_OVERAGE',
    debit: '1.1.01.001',
    credit: '4.2.01.001',
    description: 'Sobrante de caja al cierre',
  },
  {
    eventCode: 'INVENTORY_PURCHASE',
    debit: '1.1.04.001',
    credit: '2.1.01.001',
    description: 'Compra de inventario a crédito',
  },
  {
    eventCode: 'INVENTORY_CONSUMPTION',
    debit: '5.1.01.001',
    credit: '1.1.04.001',
    description: 'Consumo/dispensación de inventario',
  },
  {
    eventCode: 'INVENTORY_ADJUSTMENT_LOSS',
    debit: '6.1.04.001',
    credit: '1.1.04.001',
    description: 'Pérdida por ajuste de inventario',
  },
  {
    eventCode: 'INVENTORY_ADJUSTMENT_GAIN',
    debit: '1.1.04.001',
    credit: '4.2.01.001',
    description: 'Ganancia por ajuste de inventario',
  },
  {
    eventCode: 'RECEIVABLE_PAYMENT_CASH',
    debit: '1.1.01.001',
    credit: '1.1.03.001',
    description: 'Cobro en efectivo de cuenta por cobrar',
  },
  {
    eventCode: 'RECEIVABLE_PAYMENT_BANK',
    debit: '1.1.02.001',
    credit: '1.1.03.001',
    description: 'Cobro bancario de cuenta por cobrar',
  },
  {
    eventCode: 'PAYABLE_PAYMENT_CASH',
    debit: '2.1.01.001',
    credit: '1.1.01.001',
    description: 'Pago en efectivo de cuenta por pagar',
  },
  {
    eventCode: 'PAYABLE_PAYMENT_BANK',
    debit: '2.1.01.001',
    credit: '1.1.02.001',
    description: 'Pago bancario de cuenta por pagar',
  },
];

function defaultNormalBalance(
  type: AccountSeed['type'],
): 'DEBIT' | 'CREDIT' {
  return type === 'ASSET' || type === 'COST' || type === 'EXPENSE'
    ? 'DEBIT'
    : 'CREDIT';
}

export async function seedAccounting(prisma: SeedPrisma, clinicId: string) {
  const accountIds = new Map<string, string>();

  const sorted = [...ACCOUNTS].sort((a, b) => {
    const levelDiff = a.code.split('.').length - b.code.split('.').length;
    return levelDiff !== 0 ? levelDiff : a.code.localeCompare(b.code);
  });

  for (const account of sorted) {
    const level = account.code.split('.').length;
    const parentCode = level > 1
      ? account.code.split('.').slice(0, -1).join('.')
      : null;
    const parentId = parentCode ? accountIds.get(parentCode) ?? null : null;

    const record = await prisma.account.upsert({
      where: { clinicId_code: { clinicId, code: account.code } },
      update: {
        name: account.name,
        level,
        type: account.type,
        normalBalance:
          account.normalBalance ?? defaultNormalBalance(account.type),
        allowMovements: account.allowMovements ?? false,
        isSystem: true,
        isActive: true,
        parentId,
      },
      create: {
        clinicId,
        code: account.code,
        name: account.name,
        level,
        type: account.type,
        normalBalance:
          account.normalBalance ?? defaultNormalBalance(account.type),
        allowMovements: account.allowMovements ?? false,
        isSystem: true,
        parentId,
      },
    });
    accountIds.set(account.code, record.id);
  }

  for (const center of COST_CENTERS) {
    await prisma.costCenter.upsert({
      where: { clinicId_code: { clinicId, code: center.code } },
      update: { name: center.name, isActive: true },
      create: { clinicId, ...center },
    });
  }

  const year = new Date().getFullYear();
  const startDate = new Date(Date.UTC(year, 0, 1));
  const endDate = new Date(Date.UTC(year, 11, 31));
  const fiscalYear = await prisma.fiscalYear.upsert({
    where: { clinicId_year: { clinicId, year } },
    update: { name: `Gestión ${year}`, startDate, endDate },
    create: {
      clinicId,
      year,
      name: `Gestión ${year}`,
      startDate,
      endDate,
    },
  });

  let periods = 0;
  for (let month = 1; month <= 12; month += 1) {
    const periodStart = new Date(Date.UTC(year, month - 1, 1));
    const periodEnd = new Date(Date.UTC(year, month, 0));
    await prisma.fiscalPeriod.upsert({
      where: { clinicId_startDate: { clinicId, startDate: periodStart } },
      update: {
        fiscalYearId: fiscalYear.id,
        month,
        name: `${year}-${String(month).padStart(2, '0')}`,
        endDate: periodEnd,
      },
      create: {
        clinicId,
        fiscalYearId: fiscalYear.id,
        month,
        name: `${year}-${String(month).padStart(2, '0')}`,
        startDate: periodStart,
        endDate: periodEnd,
        status: 'OPEN',
      },
    });
    periods += 1;
  }

  let mappings = 0;
  for (const mapping of MAPPINGS) {
    const debitAccountId = accountIds.get(mapping.debit);
    const creditAccountId = accountIds.get(mapping.credit);
    if (!debitAccountId || !creditAccountId) {
      throw new Error(
        `[accounting-seed] Faltan cuentas para ${mapping.eventCode}`,
      );
    }
    await prisma.accountingMapping.upsert({
      where: {
        clinicId_eventCode: { clinicId, eventCode: mapping.eventCode },
      },
      update: {
        debitAccountId,
        creditAccountId,
        description: mapping.description,
        isActive: true,
      },
      create: {
        clinicId,
        eventCode: mapping.eventCode,
        debitAccountId,
        creditAccountId,
        description: mapping.description,
      },
    });
    mappings += 1;
  }

  return {
    accounts: ACCOUNTS.length,
    costCenters: COST_CENTERS.length,
    fiscalYear: year,
    periods,
    mappings,
  };
}
