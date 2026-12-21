'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Banknote,
  Eye,
  FileDown,
  FileSpreadsheet,
  Loader2,
  Plus,
  RefreshCw,
  Receipt,
} from 'lucide-react';
import { api, downloadFile } from '@/lib/api/client';
import { downloadAccountingReport } from '@/components/accounting/shared';
import { formatCurrency, formatDate, statusColor, statusLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Modal } from '@/components/ui/modal';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';

interface CashRegister {
  id: string;
  name: string;
  code?: string;
}
interface CashSession {
  id: string;
  cashRegister: CashRegister;
  openedBy?: { firstName: string; lastName: string };
  closedBy?: { firstName: string; lastName: string } | null;
  openingAmount: number | string;
  closingAmount?: number | string | null;
  expectedAmount?: number | string | null;
  difference?: number | string | null;
  status: string;
  openedAt: string;
  closedAt?: string | null;
  notes?: string | null;
}
interface CashVoucher {
  id: string;
  voucherNumber: string;
  type: string;
  amount: number | string;
  beneficiary: string;
  concept: string;
  reference?: string | null;
  status: string;
  issuedAt: string;
  createdBy?: { firstName: string; lastName: string };
}
interface ReportSummary {
  opening: number;
  receipts: {
    count: number;
    total: number;
    byMethod: Record<string, number>;
    mixedBreakdown: Record<string, number>;
  };
  vouchers: { count: number; byType: Record<string, number> };
  legacyPayments: { count: number; byMethod: Record<string, number> };
  cashExpected: number;
  expectedAmount: number | null;
  closingAmount: number | null;
  difference: number | null;
  status: string;
}
interface ReportData {
  summary: ReportSummary;
}

const VOUCHER_LABELS: Record<string, string> = {
  INCOME: 'Ingreso',
  EXPENSE: 'Egreso',
  REFUND: 'Devolución',
};

export default function CashSessionsPage() {
  const [sessions, setSessions] = useState<CashSession[]>([]);
  const [active, setActive] = useState<CashSession[]>([]);
  const [registers, setRegisters] = useState<CashRegister[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [openModal, setOpenModal] = useState(false);
  const [closeSession, setCloseSession] = useState<CashSession | null>(null);
  const [reportSession, setReportSession] = useState<CashSession | null>(null);
  const [report, setReport] = useState<ReportData | null>(null);
  const [voucherSession, setVoucherSession] = useState<CashSession | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [list, activeResponse, registerResponse] = await Promise.all([
        api.cash.list(),
        api.cash.active(),
        api.cash.registers(),
      ]);
      setSessions((list.data ?? []) as CashSession[]);
      setActive((activeResponse.data ?? []) as CashSession[]);
      setRegisters((registerResponse.data ?? []) as CashRegister[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la caja');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function viewReport(session: CashSession) {
    setReportSession(session);
    setReport(null);
    try {
      const response = await api.cash.report(session.id);
      setReport(
        ((response as unknown as { data?: ReportData }).data ?? null) as ReportData | null,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el arqueo');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Caja y Vales</h1>
          <p className="text-sm text-slate-500">
            Apertura, arqueo, cierre y comprobantes de caja.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> Actualizar
          </Button>
          <Button onClick={() => setOpenModal(true)}>
            <Plus className="h-4 w-4" /> Abrir caja
          </Button>
        </div>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          {loading ? (
            <div className="flex h-40 items-center justify-center text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin" />{' '}
              <span className="ml-2 text-sm">Cargando caja...</span>
            </div>
          ) : sessions.length === 0 ? (
            <EmptyState
              title="Sin sesiones de caja"
              description="Abre una caja para empezar a cobrar en efectivo."
              action={<Button onClick={() => setOpenModal(true)}>Abrir caja</Button>}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Caja</th>
                    <th className="px-4 py-3">Apertura por</th>
                    <th className="px-4 py-3">Abierta</th>
                    <th className="px-4 py-3 text-right">Apertura</th>
                    <th className="px-4 py-3 text-right">Esperado</th>
                    <th className="px-4 py-3 text-right">Declarado</th>
                    <th className="px-4 py-3 text-right">Diferencia</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((session) => (
                    <tr key={session.id} className="border-t border-slate-100">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {session.cashRegister?.name ?? 'Caja'}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {session.openedBy
                          ? `${session.openedBy.firstName} ${session.openedBy.lastName}`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {formatDate(session.openedAt, true)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {formatCurrency(session.openingAmount)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {formatCurrency(session.expectedAmount ?? '—')}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {formatCurrency(session.closingAmount ?? '—')}
                      </td>
                      <td
                        className={cn(
                          'px-4 py-3 text-right font-semibold',
                          Number(session.difference ?? 0) === 0
                            ? 'text-green-700'
                            : 'text-red-600',
                        )}
                      >
                        {session.difference !== null && session.difference !== undefined
                          ? formatCurrency(session.difference)
                          : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-xs font-medium',
                            statusColor(session.status),
                          )}
                        >
                          {statusLabel(session.status)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => void viewReport(session)}
                            className="rounded p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Ver arqueo"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void downloadFile(
                                `/cash-sessions/${session.id}/report/pdf`,
                                `arqueo-${session.id.slice(0, 8)}.pdf`,
                              )
                            }
                            className="rounded p-1.5 text-primary-600 hover:bg-primary-50"
                            title="PDF de arqueo"
                          >
                            <FileDown className="h-4 w-4" />
                          </button>
                          {session.status === 'OPEN' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => setVoucherSession(session)}
                                className="rounded p-1.5 text-amber-600 hover:bg-amber-50"
                                title="Vales de caja"
                              >
                                <Receipt className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setCloseSession(session)}
                                className="rounded p-1.5 text-red-600 hover:bg-red-50"
                                title="Cerrar caja"
                              >
                                <Ban className="h-4 w-4" />
                              </button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Cajas activas</h2>
            {active.length === 0 ? (
              <p className="text-sm text-slate-500">No hay cajas abiertas.</p>
            ) : (
              <ul className="space-y-2">
                {active.map((session) => (
                  <li
                    key={session.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-900">
                        {session.cashRegister?.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatDate(session.openedAt, true)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setVoucherSession(session)}
                    >
                      Vales
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <OpenCashModal
        open={openModal}
        registers={registers}
        onClose={() => setOpenModal(false)}
        onOpened={() => {
          setOpenModal(false);
          void load();
        }}
      />

      <CloseCashModal
        session={closeSession}
        onClose={() => setCloseSession(null)}
        onClosed={() => {
          setCloseSession(null);
          void load();
        }}
      />

      <ReportModal
        session={reportSession}
        report={report}
        onClose={() => {
          setReportSession(null);
          setReport(null);
        }}
      />

      <VouchersModal
        session={voucherSession}
        onClose={() => {
          setVoucherSession(null);
          void load();
        }}
      />
    </div>
  );
}

function OpenCashModal({
  open,
  registers,
  onClose,
  onOpened,
}: {
  open: boolean;
  registers: CashRegister[];
  onClose: () => void;
  onOpened: () => void;
}) {
  const [registerId, setRegisterId] = useState('');
  const [openingAmount, setOpeningAmount] = useState('0');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setRegisterId(registers[0]?.id ?? '');
    setOpeningAmount('0');
    setNotes('');
    setError('');
  }, [open, registers]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.cash.open({
        cashRegisterId: registerId,
        openingAmount: Number.parseFloat(openingAmount) || 0,
        ...(notes && { notes }),
      });
      onOpened();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo abrir la caja');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Abrir caja">
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Caja registradora</span>
          <Select
            value={registerId}
            onChange={(event) => setRegisterId(event.target.value)}
            required
          >
            <option value="">Selecciona...</option>
            {registers.map((register) => (
              <option key={register.id} value={register.id}>
                {register.name} {register.code ? `(${register.code})` : ''}
              </option>
            ))}
          </Select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Monto de apertura</span>
          <Input
            type="number"
            min="0"
            step="0.01"
            value={openingAmount}
            onChange={(event) => setOpeningAmount(event.target.value)}
            required
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Notas</span>
          <Input value={notes} onChange={(event) => setNotes(event.target.value)} />
        </label>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            <Banknote className="h-4 w-4" /> {saving ? 'Abriendo…' : 'Abrir caja'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function CloseCashModal({
  session,
  onClose,
  onClosed,
}: {
  session: CashSession | null;
  onClose: () => void;
  onClosed: () => void;
}) {
  const [closingAmount, setClosingAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (session) {
      setClosingAmount(
        session.expectedAmount !== null && session.expectedAmount !== undefined
          ? String(session.expectedAmount)
          : '',
      );
      setNotes('');
      setError('');
    }
  }, [session]);

  if (!session) return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await api.cash.close(session!.id, {
        closingAmount: Number.parseFloat(closingAmount) || 0,
        ...(notes && { notes }),
      });
      onClosed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cerrar la caja');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Cerrar caja">
      <form onSubmit={submit} className="space-y-4">
        <div className="rounded-lg bg-slate-50 p-3 text-sm">
          <p className="text-xs text-slate-500">Efectivo esperado</p>
          <p className="text-xl font-bold text-slate-900">
            {formatCurrency(session.expectedAmount ?? '—')}
          </p>
        </div>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Monto declarado</span>
          <Input
            type="number"
            min="0"
            step="0.01"
            value={closingAmount}
            onChange={(event) => setClosingAmount(event.target.value)}
            required
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Notas</span>
          <Input value={notes} onChange={(event) => setNotes(event.target.value)} />
        </label>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Volver
          </Button>
          <Button variant="danger" type="submit" disabled={saving}>
            {saving ? 'Cerrando…' : 'Confirmar cierre'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ReportModal({
  session,
  report,
  onClose,
}: {
  session: CashSession | null;
  report: ReportData | null;
  onClose: () => void;
}) {
  if (!session) return null;
  return (
    <Modal open onClose={onClose} title={`Arqueo · ${session.cashRegister?.name ?? 'Caja'}`} size="lg">
      <div className="space-y-4 text-sm">
        {!report ? (
          <div className="flex items-center gap-2 text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando arqueo...
          </div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Summary label="Apertura" value={formatCurrency(report.summary.opening)} />
              <Summary
                label="Esperado"
                value={formatCurrency(report.summary.expectedAmount ?? report.summary.cashExpected)}
              />
              <Summary
                label="Diferencia"
                value={formatCurrency(report.summary.difference ?? 0)}
                tone={Number(report.summary.difference ?? 0) === 0 ? 'ok' : 'bad'}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="mb-1 text-xs font-semibold uppercase text-slate-500">
                  Recibos ({report.summary.receipts.count})
                </p>
                <Row label="Total" value={formatCurrency(report.summary.receipts.total)} />
                {Object.entries(report.summary.receipts.byMethod).map(([method, amount]) =>
                  amount > 0 ? (
                    <Row
                      key={method}
                      label={method}
                      value={formatCurrency(amount)}
                    />
                  ) : null,
                )}
                {Object.entries(report.summary.receipts.mixedBreakdown).map(
                  ([method, amount]) =>
                    amount > 0 ? (
                      <Row
                        key={`mixed-${method}`}
                        label={`Mixto · ${method}`}
                        value={formatCurrency(amount)}
                      />
                    ) : null,
                )}
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="mb-1 text-xs font-semibold uppercase text-slate-500">
                  Vales ({report.summary.vouchers.count})
                </p>
                {Object.entries(report.summary.vouchers.byType).map(([type, amount]) => (
                  <Row
                    key={type}
                    label={VOUCHER_LABELS[type] ?? type}
                    value={formatCurrency(amount)}
                  />
                ))}
                <p className="mt-2 mb-1 text-xs font-semibold uppercase text-slate-500">
                  Pagos legacy
                </p>
                {Object.keys(report.summary.legacyPayments.byMethod).length === 0 ? (
                  <p className="text-slate-500">Sin pagos legacy.</p>
                ) : (
                  Object.entries(report.summary.legacyPayments.byMethod).map(
                    ([method, amount]) => (
                      <Row key={method} label={method} value={formatCurrency(amount)} />
                    ),
                  )
                )}
              </div>
            </div>
          </>
        )}
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <Button
            variant="secondary"
            onClick={() =>
              void downloadFile(
                `/cash-sessions/${session.id}/report/pdf`,
                `arqueo-${session.id.slice(0, 8)}.pdf`,
              )
            }
          >
            <FileDown className="h-4 w-4" /> PDF
          </Button>
          <Button onClick={onClose}>Cerrar</Button>
        </div>
      </div>
    </Modal>
  );
}

function VouchersModal({
  session,
  onClose,
}: {
  session: CashSession | null;
  onClose: () => void;
}) {
  const [vouchers, setVouchers] = useState<CashVoucher[]>([]);
  const [loading, setLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [voidVoucher, setVoidVoucher] = useState<CashVoucher | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      const response = await api.cash.vouchers(session.id);
      setVouchers((response.data ?? []) as CashVoucher[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los vales');
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!session) return null;

  return (
    <>
      <Modal open onClose={onClose} title={`Vales · ${session.cashRegister?.name ?? 'Caja'}`} size="lg">
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-600">
              Ingresos, egresos y devoluciones de la sesión abierta.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  void downloadAccountingReport('cash-vouchers', 'xlsx', {})
                }
              >
                <FileSpreadsheet className="h-4 w-4" /> Exportar vales
              </Button>
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" /> Nuevo vale
              </Button>
            </div>
          </div>

          {error ? <Alert tone="error">{error}</Alert> : null}

          {loading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Cargando vales...
            </div>
          ) : vouchers.length === 0 ? (
            <EmptyState title="Sin vales" description="Registra un ingreso, egreso o devolución." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {vouchers.map((voucher) => (
                <li key={voucher.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div>
                    <p className="font-medium text-slate-900">
                      {voucher.voucherNumber} · {VOUCHER_LABELS[voucher.type] ?? voucher.type}
                    </p>
                    <p className="text-xs text-slate-500">
                      {voucher.beneficiary} · {voucher.concept}
                    </p>
                    <p className="text-xs text-slate-400">{formatDate(voucher.issuedAt, true)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{formatCurrency(voucher.amount)}</span>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-xs font-medium',
                        statusColor(voucher.status),
                      )}
                    >
                      {statusLabel(voucher.status)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void downloadFile(
                          `/cash-sessions/vouchers/${voucher.id}/pdf`,
                          `${voucher.voucherNumber}.pdf`,
                        )
                      }
                      className="rounded p-1.5 text-primary-600 hover:bg-primary-50"
                      title="PDF"
                    >
                      <FileDown className="h-4 w-4" />
                    </button>
                    {voucher.status === 'ISSUED' ? (
                      <button
                        type="button"
                        onClick={() => setVoidVoucher(voucher)}
                        className="rounded p-1.5 text-red-600 hover:bg-red-50"
                        title="Anular vale"
                      >
                        <Ban className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="flex justify-end border-t border-slate-200 pt-3">
            <Button onClick={onClose}>Cerrar</Button>
          </div>
        </div>
      </Modal>

      <CreateVoucherModal
        open={createOpen}
        session={session}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          setCreateOpen(false);
          void load();
        }}
      />

      <VoidVoucherModal
        voucher={voidVoucher}
        onClose={() => setVoidVoucher(null)}
        onVoided={() => {
          setVoidVoucher(null);
          void load();
        }}
      />
    </>
  );
}

function CreateVoucherModal({
  open,
  session,
  onClose,
  onCreated,
}: {
  open: boolean;
  session: CashSession;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [type, setType] = useState('EXPENSE');
  const [amount, setAmount] = useState('');
  const [beneficiary, setBeneficiary] = useState('');
  const [concept, setConcept] = useState('');
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setType('EXPENSE');
    setAmount('');
    setBeneficiary('');
    setConcept('');
    setReference('');
    setError('');
  }, [open]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.cash.createVoucher(session.id, {
        type,
        amount: Number.parseFloat(amount) || 0,
        beneficiary,
        concept,
        ...(reference && { reference }),
      });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo emitir el vale');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Nuevo vale de caja">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Tipo</span>
            <Select value={type} onChange={(event) => setType(event.target.value)}>
              <option value="INCOME">Ingreso</option>
              <option value="EXPENSE">Egreso</option>
              <option value="REFUND">Devolución</option>
            </Select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Monto</span>
            <Input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
          </label>
        </div>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Beneficiario</span>
          <Input
            value={beneficiary}
            onChange={(event) => setBeneficiary(event.target.value)}
            required
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Concepto</span>
          <Input value={concept} onChange={(event) => setConcept(event.target.value)} required />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Referencia</span>
          <Input
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            placeholder="Opcional"
          />
        </label>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Emitiendo…' : 'Emitir vale'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function VoidVoucherModal({
  voucher,
  onClose,
  onVoided,
}: {
  voucher: CashVoucher | null;
  onClose: () => void;
  onVoided: () => void;
}) {
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (voucher) {
      setReason('');
      setError('');
    }
  }, [voucher]);

  if (!voucher) return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!reason.trim()) {
      setError('Indica el motivo.');
      return;
    }
    setSaving(true);
    try {
      await api.cash.voidVoucher(voucher!.id, reason.trim());
      onVoided();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo anular el vale');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={`Anular ${voucher.voucherNumber}`}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Motivo</span>
          <Input value={reason} onChange={(event) => setReason(event.target.value)} required />
        </label>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Volver
          </Button>
          <Button variant="danger" type="submit" disabled={saving}>
            {saving ? 'Anulando…' : 'Confirmar'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function Summary({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'ok' | 'bad';
}) {
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p
        className={cn(
          'text-lg font-bold',
          tone === 'ok' ? 'text-green-700' : tone === 'bad' ? 'text-red-600' : 'text-slate-900',
        )}
      >
        {value}
      </p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between py-0.5 text-sm">
      <span className="text-slate-600">{label}</span>
      <span className="font-medium text-slate-900">{value}</span>
    </div>
  );
}
