'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Banknote,
  Building2,
  FileSpreadsheet,
  Landmark,
  Loader2,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { api } from '@/lib/api/client';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Modal } from '@/components/ui/modal';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import {
  PatientPicker,
  type PickedPatient,
} from '@/components/billing/patient-picker';
import {
  ACCOUNTING_STATUS_LABELS,
  accountingStatusTone,
  downloadAccountingReport,
  money,
  todayISO,
} from './shared';
import type {
  Account,
  BankAccount,
  Payable,
  Receivable,
} from './types';

type FinanceView = 'receivables' | 'payables' | 'banks';

const VIEWS: Array<{ key: FinanceView; label: string; icon: React.ReactNode }> = [
  {
    key: 'receivables',
    label: 'Cuentas por cobrar',
    icon: <Banknote className="h-4 w-4" />,
  },
  {
    key: 'payables',
    label: 'Cuentas por pagar',
    icon: <Building2 className="h-4 w-4" />,
  },
  {
    key: 'banks',
    label: 'Bancos',
    icon: <Landmark className="h-4 w-4" />,
  },
];

export function FinanceTab() {
  const [view, setView] = useState<FinanceView>('receivables');
  const [receivables, setReceivables] = useState<Receivable[]>([]);
  const [payables, setPayables] = useState<Payable[]>([]);
  const [banks, setBanks] = useState<BankAccount[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [payTarget, setPayTarget] = useState<
    { type: 'receivable' | 'payable'; item: Receivable | Payable } | null
  >(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [bankOpen, setBankOpen] = useState(false);
  const [reconcileTarget, setReconcileTarget] = useState<BankAccount | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [receivablesResponse, payablesResponse, banksResponse] =
        await Promise.all([
          api.accounting.receivables.list({
            limit: 50,
            ...(statusFilter && { status: statusFilter }),
          }),
          api.accounting.payables.list({
            limit: 50,
            ...(statusFilter && { status: statusFilter }),
          }),
          api.accounting.bankAccounts.list(),
        ]);
      setReceivables((receivablesResponse.data ?? []) as Receivable[]);
      setPayables((payablesResponse.data ?? []) as Payable[]);
      setBanks((banksResponse.data ?? []) as BankAccount[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar finanzas');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            CxC, CxP y bancos
          </h2>
          <p className="text-sm text-slate-500">
            Cobros, pagos y conciliaciones con asiento contable automático.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="w-40"
          >
            <option value="">Todos los estados</option>
            <option value="OPEN">Abiertos</option>
            <option value="PARTIAL">Parciales</option>
            <option value="OVERDUE">Vencidos</option>
            <option value="PAID">Pagados</option>
          </Select>
          {view !== 'banks' ? (
            <>
              <Button
                variant="secondary"
                onClick={() =>
                  void downloadAccountingReport(
                    view === 'receivables' ? 'receivables' : 'payables',
                    'xlsx',
                    statusFilter ? { status: statusFilter } : {},
                  )
                }
              >
                <FileSpreadsheet className="h-4 w-4" /> Exportar Excel
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  void downloadAccountingReport(
                    view === 'receivables'
                      ? 'receivables-aging'
                      : 'payables-aging',
                    'xlsx',
                    {},
                  )
                }
              >
                <FileSpreadsheet className="h-4 w-4" /> Antigüedad
              </Button>
            </>
          ) : null}
          <Button variant="secondary" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> Actualizar
          </Button>
          {view === 'banks' ? (
            <Button onClick={() => setBankOpen(true)}>
              <Plus className="h-4 w-4" /> Cuenta bancaria
            </Button>
          ) : (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              {view === 'receivables' ? 'Nueva CxC' : 'Nueva CxP'}
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1">
        {VIEWS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setView(item.key)}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors',
              view === item.key
                ? 'bg-primary-50 text-primary-700'
                : 'text-slate-600 hover:bg-slate-50',
            )}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando...
        </div>
      ) : view === 'receivables' ? (
        <ReceivablesTable
          rows={receivables}
          onPay={(item) => setPayTarget({ type: 'receivable', item })}
        />
      ) : view === 'payables' ? (
        <PayablesTable
          rows={payables}
          onPay={(item) => setPayTarget({ type: 'payable', item })}
        />
      ) : (
        <BanksTable rows={banks} onReconcile={setReconcileTarget} />
      )}

      <PayModal
        target={payTarget}
        onClose={() => setPayTarget(null)}
        onSaved={() => {
          setPayTarget(null);
          void load();
        }}
      />

      <CreateFinanceModal
        open={createOpen}
        type={view === 'payables' ? 'payable' : 'receivable'}
        onClose={() => setCreateOpen(false)}
        onSaved={() => {
          setCreateOpen(false);
          void load();
        }}
      />

      <CreateBankModal
        open={bankOpen}
        onClose={() => setBankOpen(false)}
        onSaved={() => {
          setBankOpen(false);
          void load();
        }}
      />

      <ReconcileModal
        bank={reconcileTarget}
        onClose={() => setReconcileTarget(null)}
        onSaved={() => {
          setReconcileTarget(null);
          void load();
        }}
      />
    </div>
  );
}

function ReceivablesTable({
  rows,
  onPay,
}: {
  rows: Receivable[];
  onPay: (item: Receivable) => void;
}) {
  if (rows.length === 0) return <EmptyState title="Sin cuentas por cobrar" />;
  return (
    <FinanceTable
      headers={[
        'Documento',
        'Paciente / Aseguradora',
        'Vencimiento',
        'Original',
        'Pagado',
        'Saldo',
        'Estado',
        '',
      ]}
    >
      {rows.map((row) => (
        <tr key={row.id} className="border-t border-slate-100 hover:bg-slate-50">
          <td className="px-4 py-3 font-mono text-xs">{row.documentNumber}</td>
          <td className="px-4 py-3 text-slate-700">
            {row.patient
              ? `${row.patient.firstName} ${row.patient.lastName}`
              : row.insuranceProvider?.name ?? '—'}
          </td>
          <td className="px-4 py-3 text-slate-600">
            {formatDate(row.dueDate)}
          </td>
          <td className="px-4 py-3 text-right font-mono text-xs">
            {money(row.originalAmount)}
          </td>
          <td className="px-4 py-3 text-right font-mono text-xs">
            {money(row.paidAmount)}
          </td>
          <td className="px-4 py-3 text-right font-mono text-xs font-semibold">
            {money(row.balance)}
          </td>
          <td className="px-4 py-3">
            <StatusBadge status={row.status} />
          </td>
          <td className="px-4 py-3 text-right">
            {Number(row.balance) > 0 ? (
              <Button size="sm" variant="secondary" onClick={() => onPay(row)}>
                Cobrar
              </Button>
            ) : null}
          </td>
        </tr>
      ))}
    </FinanceTable>
  );
}

function PayablesTable({
  rows,
  onPay,
}: {
  rows: Payable[];
  onPay: (item: Payable) => void;
}) {
  if (rows.length === 0) return <EmptyState title="Sin cuentas por pagar" />;
  return (
    <FinanceTable
      headers={[
        'Documento',
        'Proveedor / Médico',
        'Vencimiento',
        'Original',
        'Pagado',
        'Saldo',
        'Estado',
        '',
      ]}
    >
      {rows.map((row) => (
        <tr key={row.id} className="border-t border-slate-100 hover:bg-slate-50">
          <td className="px-4 py-3 font-mono text-xs">{row.documentNumber}</td>
          <td className="px-4 py-3 text-slate-700">
            {row.supplier?.name ??
              (row.doctor
                ? `${row.doctor.firstName} ${row.doctor.lastName}`
                : '—')}
          </td>
          <td className="px-4 py-3 text-slate-600">{formatDate(row.dueDate)}</td>
          <td className="px-4 py-3 text-right font-mono text-xs">
            {money(row.originalAmount)}
          </td>
          <td className="px-4 py-3 text-right font-mono text-xs">
            {money(row.paidAmount)}
          </td>
          <td className="px-4 py-3 text-right font-mono text-xs font-semibold">
            {money(row.balance)}
          </td>
          <td className="px-4 py-3">
            <StatusBadge status={row.status} />
          </td>
          <td className="px-4 py-3 text-right">
            {Number(row.balance) > 0 ? (
              <Button size="sm" variant="secondary" onClick={() => onPay(row)}>
                Pagar
              </Button>
            ) : null}
          </td>
        </tr>
      ))}
    </FinanceTable>
  );
}

function BanksTable({
  rows,
  onReconcile,
}: {
  rows: BankAccount[];
  onReconcile: (bank: BankAccount) => void;
}) {
  if (rows.length === 0) {
    return <EmptyState title="Sin cuentas bancarias registradas" />;
  }
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {rows.map((bank) => (
        <section
          key={bank.id}
          className="rounded-xl border border-slate-200 bg-white p-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-slate-900">{bank.bankName}</p>
              <p className="font-mono text-xs text-slate-500">
                {bank.accountNumber}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Cuenta contable: {bank.account?.code} {bank.account?.name}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs uppercase text-slate-500">Saldo libro</p>
              <p className="font-mono text-sm font-bold text-slate-900">
                {money(bank.currentBalance)}
              </p>
            </div>
          </div>
          {bank.reconciliations?.[0] ? (
            <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Última conciliación {formatDate(bank.reconciliations[0].periodEnd)} ·
              diferencia {money(bank.reconciliations[0].difference)}
            </p>
          ) : null}
          <div className="mt-3 flex justify-end">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onReconcile(bank)}
            >
              Conciliar
            </Button>
          </div>
        </section>
      ))}
    </div>
  );
}

function FinanceTable({
  headers,
  children,
}: {
  headers: string[];
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
          <tr>
            {headers.map((header, index) => (
              <th
                key={`${header}-${index}`}
                className={cn(
                  'px-4 py-3 font-semibold',
                  index >= 3 && index <= 5 && 'text-right',
                  index === headers.length - 1 && 'text-right',
                )}
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  return (
    <Badge tone={accountingStatusTone(status)}>
      {ACCOUNTING_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

function PayModal({
  target,
  onClose,
  onSaved,
}: {
  target: { type: 'receivable' | 'payable'; item: Receivable | Payable } | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('CASH');
  const [paidAt, setPaidAt] = useState(todayISO());
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!target) return;
    setAmount(String(target.item.balance));
    setMethod('CASH');
    setPaidAt(todayISO());
    setReference('');
    setError('');
  }, [target]);

  async function save() {
    if (!target) return;
    setSaving(true);
    setError('');
    try {
      const payload = {
        amount: Number(amount),
        method,
        paidAt,
        reference: reference.trim() || undefined,
      };
      if (target.type === 'receivable') {
        await api.accounting.receivables.pay(target.item.id, payload);
      } else {
        await api.accounting.payables.pay(target.item.id, payload);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el pago');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={target?.type === 'receivable' ? 'Registrar cobro' : 'Registrar pago'}
    >
      {target ? (
        <div className="space-y-4">
          <div className="rounded-lg bg-slate-50 p-3 text-sm">
            <p className="font-mono text-xs text-slate-500">
              {target.item.documentNumber}
            </p>
            <p className="text-slate-900">
              Saldo pendiente: {money(target.item.balance)}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Importe
              </label>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Método
              </label>
              <Select
                value={method}
                onChange={(event) => setMethod(event.target.value)}
              >
                <option value="CASH">Efectivo</option>
                <option value="TRANSFER">Transferencia</option>
                <option value="QR">QR Simple</option>
                <option value="CARD">Tarjeta</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Fecha
              </label>
              <Input
                type="date"
                value={paidAt}
                onChange={(event) => setPaidAt(event.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Referencia
              </label>
              <Input
                value={reference}
                onChange={(event) => setReference(event.target.value)}
              />
            </div>
          </div>
          {error ? <Alert tone="error">{error}</Alert> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              onClick={() => void save()}
              disabled={
                saving ||
                !amount ||
                Number(amount) <= 0 ||
                Number(amount) > Number(target.item.balance)
              }
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Registrar
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

function CreateFinanceModal({
  open,
  type,
  onClose,
  onSaved,
}: {
  open: boolean;
  type: 'receivable' | 'payable';
  onClose: () => void;
  onSaved: () => void;
}) {
  const [documentNumber, setDocumentNumber] = useState('');
  const [issueDate, setIssueDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState(todayISO());
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setDocumentNumber('');
    setIssueDate(todayISO());
    setDueDate(todayISO());
    setAmount('');
    setNotes('');
    setPatient(null);
    setError('');
  }, [open]);

  async function save() {
    setSaving(true);
    setError('');
    try {
      const payload = {
        documentNumber: documentNumber.trim(),
        issueDate,
        dueDate,
        originalAmount: Number(amount),
        notes: notes.trim() || undefined,
        ...(type === 'receivable' && patient
          ? { patientId: patient.id }
          : {}),
      };
      if (type === 'receivable') {
        await api.accounting.receivables.create(payload);
      } else {
        await api.accounting.payables.create(payload);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el documento');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={type === 'receivable' ? 'Nueva cuenta por cobrar' : 'Nueva cuenta por pagar'}
    >
      <div className="space-y-4">
        {type === 'receivable' ? (
          <PatientPicker value={patient} onChange={setPatient} />
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Documento
            </label>
            <Input
              value={documentNumber}
              onChange={(event) => setDocumentNumber(event.target.value)}
              placeholder="CXC-2026-0001"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Importe
            </label>
            <Input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Emisión
            </label>
            <Input
              type="date"
              value={issueDate}
              onChange={(event) => setIssueDate(event.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Vencimiento
            </label>
            <Input
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Notas
          </label>
          <Input
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </div>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            onClick={() => void save()}
            disabled={
              saving ||
              !documentNumber.trim() ||
              !amount ||
              Number(amount) <= 0
            }
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Crear
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function CreateBankModal({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [balance, setBalance] = useState('0');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    api.accounting
      .accounts({ flat: true, allowMovements: true, type: 'ASSET' })
      .then((response) => {
        const list = (response.data ?? []) as Account[];
        setAccounts(list);
        setAccountId(list[0]?.id ?? '');
      })
      .catch(() => setAccounts([]));
    setBankName('');
    setAccountNumber('');
    setBalance('0');
    setError('');
  }, [open]);

  async function save() {
    setSaving(true);
    setError('');
    try {
      await api.accounting.bankAccounts.create({
        accountId,
        bankName: bankName.trim(),
        accountNumber: accountNumber.trim(),
        currentBalance: Number(balance),
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la cuenta');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Nueva cuenta bancaria">
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Cuenta contable de activo
          </label>
          <Select
            value={accountId}
            onChange={(event) => setAccountId(event.target.value)}
          >
            <option value="">Selecciona una cuenta...</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.code} — {account.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Banco
            </label>
            <Input
              value={bankName}
              onChange={(event) => setBankName(event.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Número de cuenta
            </label>
            <Input
              value={accountNumber}
              onChange={(event) => setAccountNumber(event.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Saldo inicial
            </label>
            <Input
              type="number"
              step="0.01"
              value={balance}
              onChange={(event) => setBalance(event.target.value)}
            />
          </div>
        </div>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            onClick={() => void save()}
            disabled={
              saving ||
              !accountId ||
              !bankName.trim() ||
              !accountNumber.trim()
            }
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Crear
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function ReconcileModal({
  bank,
  onClose,
  onSaved,
}: {
  bank: BankAccount | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [periodEnd, setPeriodEnd] = useState(todayISO());
  const [statementBalance, setStatementBalance] = useState('');
  const [bookBalance, setBookBalance] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!bank) return;
    setPeriodEnd(todayISO());
    setStatementBalance(String(bank.currentBalance));
    setBookBalance(String(bank.currentBalance));
    setNotes('');
    setError('');
  }, [bank]);

  async function save() {
    if (!bank) return;
    setSaving(true);
    setError('');
    try {
      await api.accounting.bankAccounts.reconcile(bank.id, {
        periodEnd,
        statementBalance: Number(statementBalance),
        bookBalance: bookBalance ? Number(bookBalance) : undefined,
        notes: notes.trim() || undefined,
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo conciliar');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={Boolean(bank)}
      onClose={onClose}
      title={`Conciliar ${bank?.bankName ?? ''}`}
    >
      {bank ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Corte
              </label>
              <Input
                type="date"
                value={periodEnd}
                onChange={(event) => setPeriodEnd(event.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Extracto
              </label>
              <Input
                type="number"
                step="0.01"
                value={statementBalance}
                onChange={(event) => setStatementBalance(event.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Saldo libro
              </label>
              <Input
                type="number"
                step="0.01"
                value={bookBalance}
                onChange={(event) => setBookBalance(event.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Notas
            </label>
            <Input
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>
          <div className="rounded-lg bg-slate-50 p-3 text-sm">
            Diferencia:{' '}
            <strong>
              {money(Number(statementBalance || 0) - Number(bookBalance || 0))}
            </strong>
          </div>
          {error ? <Alert tone="error">{error}</Alert> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              onClick={() => void save()}
              disabled={saving || !statementBalance}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Guardar conciliación
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
