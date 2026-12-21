import { downloadFile } from '@/lib/api/client';
import { formatCurrency } from '@/lib/format';
import type { Amount } from './types';

export const ACCOUNTING_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Borrador',
  POSTED: 'Contabilizado',
  REVERSED: 'Revertido',
  OPEN: 'Abierto',
  CLOSED: 'Cerrado',
  LOCKED: 'Bloqueado',
  ISSUED: 'Emitido',
  VOIDED: 'Anulado',
  PAID: 'Pagado',
  PARTIAL: 'Parcial',
  OVERDUE: 'Vencido',
  CANCELLED: 'Cancelado',
};

export const CATEGORY_LABELS: Record<string, string> = {
  INCOME: 'CI — Ingreso',
  EXPENSE: 'CE — Egreso',
  TRANSFER: 'CT — Traspaso',
};

export const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  ASSET: 'Activo',
  LIABILITY: 'Pasivo',
  EQUITY: 'Patrimonio',
  REVENUE: 'Ingreso',
  COST: 'Costo',
  EXPENSE: 'Gasto',
};

export const NORMAL_BALANCE_LABELS: Record<string, string> = {
  DEBIT: 'Deudor',
  CREDIT: 'Acreedor',
};

export function accountingStatusTone(
  status: string,
): 'slate' | 'blue' | 'green' | 'amber' | 'red' | 'purple' {
  if (status === 'POSTED' || status === 'PAID' || status === 'OPEN') return 'green';
  if (status === 'REVERSED' || status === 'VOIDED' || status === 'OVERDUE') return 'red';
  if (status === 'DRAFT' || status === 'CLOSED' || status === 'CANCELLED') return 'slate';
  if (status === 'PARTIAL' || status === 'LOCKED') return 'amber';
  return 'blue';
}

export const money = (value: Amount | null | undefined) =>
  formatCurrency(value ?? 0);

export const todayISO = () => new Date().toISOString().slice(0, 10);

export const startOfYearISO = () =>
  `${new Date().getFullYear()}-01-01`;

export const endOfYearISO = () =>
  `${new Date().getFullYear()}-12-31`;

export function downloadAccountingReport(
  type:
    | 'general-ledger'
    | 'trial-balance'
    | 'income-statement'
    | 'balance-sheet'
    | 'journal-book'
    | 'closing-summary'
    | 'receivables'
    | 'payables'
    | 'receivables-aging'
    | 'payables-aging'
    | 'receipts'
    | 'cash-vouchers',
  format: 'pdf' | 'xlsx',
  params: Record<string, string | undefined>,
) {
  const query = new URLSearchParams({ type, format });
  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, value);
  }
  return downloadFile(
    `/accounting/reports/export?${query.toString()}`,
    `${type}.${format}`,
  );
}
