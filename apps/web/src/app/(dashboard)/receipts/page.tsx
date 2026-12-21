'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Eye,
  FileDown,
  FileSpreadsheet,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  Search,
} from 'lucide-react';
import { api, downloadFile } from '@/lib/api/client';
import { downloadAccountingReport } from '@/components/accounting/shared';
import {
  formatCurrency,
  formatDate,
  PAYMENT_METHOD_LABELS,
  statusColor,
  statusLabel,
} from '@/lib/format';
import { cn } from '@/lib/utils';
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

interface Receipt {
  id: string;
  receiptNumber: string;
  patient?: { id: string; firstName: string; lastName: string; dni?: string };
  serviceOrder?: { id: string; orderNumber: string; status: string } | null;
  cashSession?: { id: string; status: string } | null;
  concept: string;
  amount: number | string;
  receivedAmount?: number | string | null;
  changeAmount?: number | string | null;
  method: string;
  paymentDetails?: Array<{ method: string; amount: number | string }> | null;
  reference?: string | null;
  status: string;
  voidReason?: string | null;
  issuedAt: string;
  issuedBy?: { firstName: string; lastName: string };
}

const methodFilters = [
  { value: '', label: 'Todos los métodos' },
  { value: 'CASH', label: 'Efectivo' },
  { value: 'QR', label: 'QR Simple' },
  { value: 'CARD', label: 'Tarjeta' },
  { value: 'TRANSFER', label: 'Transferencia' },
  { value: 'INSURANCE', label: 'Seguro' },
  { value: 'MIXED', label: 'Mixto' },
];

export default function ReceiptsPage() {
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [method, setMethod] = useState('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 });
  const [error, setError] = useState('');

  const [detail, setDetail] = useState<Receipt | null>(null);
  const [voidReceipt, setVoidReceipt] = useState<Receipt | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.receipts.list({
        page,
        limit: 15,
        ...(search.trim() && { search: search.trim() }),
        ...(status && { status }),
        ...(method && { method }),
      });
      setReceipts((response.data ?? []) as Receipt[]);
      const pagination = (response as unknown as {
        meta?: { total?: number; totalPages?: number };
      }).meta;
      setMeta({
        total: pagination?.total ?? 0,
        totalPages: Math.max(1, pagination?.totalPages ?? 1),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los recibos');
      setReceipts([]);
    } finally {
      setLoading(false);
    }
  }, [page, search, status, method]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Recibos y Comprobantes</h1>
          <p className="text-sm text-slate-500">
            Emisión, impresión A4/80 mm y anulación con trazabilidad.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> Actualizar
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              void downloadAccountingReport(
                'receipts',
                'xlsx',
                status ? { status } : {},
              )
            }
          >
            <FileSpreadsheet className="h-4 w-4" /> Exportar Excel
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Nuevo recibo
          </Button>
        </div>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          void load();
        }}
        className="flex flex-col gap-2 lg:flex-row"
      >
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por número, paciente o concepto..."
            className="pl-9"
          />
        </div>
        <Select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          className="lg:w-44"
        >
          <option value="">Todos los estados</option>
          <option value="ISSUED">Emitidos</option>
          <option value="VOIDED">Anulados</option>
        </Select>
        <Select
          value={method}
          onChange={(event) => {
            setMethod(event.target.value);
            setPage(1);
          }}
          className="lg:w-48"
        >
          {methodFilters.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="secondary">
          Filtrar
        </Button>
      </form>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {loading ? (
        <div className="flex h-40 items-center justify-center text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />{' '}
          <span className="ml-2 text-sm">Cargando recibos...</span>
        </div>
      ) : receipts.length === 0 ? (
        <EmptyState
          title="Sin recibos"
          description="Cobra una orden de servicio o emite un recibo directo."
          action={
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Nuevo recibo
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Número</th>
                <th className="px-4 py-3">Paciente</th>
                <th className="px-4 py-3">Concepto</th>
                <th className="px-4 py-3">Método</th>
                <th className="px-4 py-3 text-right">Monto</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Emitido</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {receipts.map((receipt) => (
                <tr key={receipt.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-medium text-slate-900">
                    {receipt.receiptNumber}
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {receipt.patient
                      ? `${receipt.patient.firstName} ${receipt.patient.lastName}`
                      : '—'}
                  </td>
                  <td className="max-w-xs truncate px-4 py-3 text-slate-600">
                    {receipt.concept}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {PAYMENT_METHOD_LABELS[receipt.method] ?? receipt.method}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {formatCurrency(receipt.amount)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-xs font-medium',
                        statusColor(receipt.status),
                      )}
                    >
                      {statusLabel(receipt.status)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{formatDate(receipt.issuedAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => setDetail(receipt)}
                        className="rounded p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Ver detalle"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void downloadFile(
                            `/receipts/${receipt.id}/pdf?format=a4`,
                            `${receipt.receiptNumber}-a4.pdf`,
                          )
                        }
                        className="rounded p-1.5 text-primary-600 hover:bg-primary-50"
                        title="PDF A4"
                      >
                        <Printer className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void downloadFile(
                            `/receipts/${receipt.id}/pdf?format=ticket80`,
                            `${receipt.receiptNumber}-80mm.pdf`,
                          )
                        }
                        className="rounded p-1.5 text-primary-600 hover:bg-primary-50"
                        title="Ticket 80 mm"
                      >
                        <FileDown className="h-4 w-4" />
                      </button>
                      {receipt.status === 'ISSUED' ? (
                        <button
                          type="button"
                          onClick={() => setVoidReceipt(receipt)}
                          className="rounded p-1.5 text-red-600 hover:bg-red-50"
                          title="Anular recibo"
                        >
                          <Ban className="h-4 w-4" />
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
            <span>
              {meta.total} recibo(s) · página {page} de {meta.totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Anterior
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Siguiente
              </Button>
            </div>
          </div>
        </div>
      )}

      <ReceiptDetailModal receipt={detail} onClose={() => setDetail(null)} />

      <VoidReceiptModal
        receipt={voidReceipt}
        onClose={() => setVoidReceipt(null)}
        onVoided={() => {
          setVoidReceipt(null);
          void load();
        }}
      />

      <DirectReceiptModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          setCreateOpen(false);
          setPage(1);
          void load();
        }}
      />
    </div>
  );
}

function ReceiptDetailModal({
  receipt,
  onClose,
}: {
  receipt: Receipt | null;
  onClose: () => void;
}) {
  if (!receipt) return null;
  return (
    <Modal open onClose={onClose} title={`Recibo ${receipt.receiptNumber}`} size="lg">
      <div className="space-y-4 text-sm">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field
            label="Paciente"
            value={
              receipt.patient
                ? `${receipt.patient.firstName} ${receipt.patient.lastName}`
                : '—'
            }
          />
          <Field label="Fecha" value={formatDate(receipt.issuedAt, true)} />
          <Field
            label="Estado"
            value={
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-xs font-medium',
                  statusColor(receipt.status),
                )}
              >
                {statusLabel(receipt.status)}
              </span>
            }
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Concepto</p>
            <p className="font-medium text-slate-900">{receipt.concept}</p>
            {receipt.serviceOrder ? (
              <p className="mt-2 text-xs text-slate-500">
                Orden: <span className="font-mono">{receipt.serviceOrder.orderNumber}</span>
              </p>
            ) : null}
            {receipt.reference ? (
              <p className="mt-1 text-xs text-slate-500">Referencia: {receipt.reference}</p>
            ) : null}
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <Row
              label="Método"
              value={PAYMENT_METHOD_LABELS[receipt.method] ?? receipt.method}
            />
            <Row label="Monto" value={formatCurrency(receipt.amount)} bold />
            {receipt.receivedAmount !== null && receipt.receivedAmount !== undefined ? (
              <Row label="Recibido" value={formatCurrency(receipt.receivedAmount)} />
            ) : null}
            {receipt.changeAmount !== null && receipt.changeAmount !== undefined ? (
              <Row label="Cambio" value={formatCurrency(receipt.changeAmount)} />
            ) : null}
          </div>
        </div>

        {Array.isArray(receipt.paymentDetails) && receipt.paymentDetails.length > 0 ? (
          <div className="rounded-lg border border-slate-200 p-3">
            <p className="mb-1 text-xs font-semibold uppercase text-slate-500">Desglose</p>
            <ul className="space-y-1">
              {receipt.paymentDetails.map((detail, index) => (
                <li key={index} className="flex justify-between">
                  <span>{PAYMENT_METHOD_LABELS[detail.method] ?? detail.method}</span>
                  <span className="font-medium">{formatCurrency(detail.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {receipt.voidReason ? (
          <Alert tone="error">Anulado: {receipt.voidReason}</Alert>
        ) : null}

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
          <Button
            variant="secondary"
            onClick={() =>
              void downloadFile(
                `/receipts/${receipt.id}/pdf?format=a4`,
                `${receipt.receiptNumber}-a4.pdf`,
              )
            }
          >
            <Printer className="h-4 w-4" /> A4
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              void downloadFile(
                `/receipts/${receipt.id}/pdf?format=ticket80`,
                `${receipt.receiptNumber}-80mm.pdf`,
              )
            }
          >
            <FileDown className="h-4 w-4" /> 80 mm
          </Button>
          <Button onClick={onClose}>Cerrar</Button>
        </div>
      </div>
    </Modal>
  );
}

function VoidReceiptModal({
  receipt,
  onClose,
  onVoided,
}: {
  receipt: Receipt | null;
  onClose: () => void;
  onVoided: () => void;
}) {
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (receipt) {
      setReason('');
      setError('');
    }
  }, [receipt]);

  if (!receipt) return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!reason.trim()) {
      setError('Indica el motivo de anulación.');
      return;
    }
    setSaving(true);
    try {
      await api.receipts.voidReceipt(receipt!.id, reason.trim());
      onVoided();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo anular el recibo');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={`Anular ${receipt.receiptNumber}`}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-slate-600">
          El recibo quedará como anulado y el saldo de la orden se recalculará. Si la caja
          está cerrada se generará un vale de devolución en la caja abierta.
        </p>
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
            {saving ? 'Anulando…' : 'Confirmar anulación'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function DirectReceiptModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('CASH');
  const [received, setReceived] = useState('');
  const [reference, setReference] = useState('');
  const [concept, setConcept] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setPatient(null);
    setAmount('');
    setMethod('CASH');
    setReceived('');
    setReference('');
    setConcept('');
    setError('');
  }, [open]);

  const numericAmount = Number.parseFloat(amount) || 0;
  const change = Math.max(
    0,
    (Number.parseFloat(received) || 0) - (method === 'CASH' ? numericAmount : 0),
  );

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!patient) {
      setError('Selecciona un paciente.');
      return;
    }
    if (numericAmount <= 0) {
      setError('El monto debe ser mayor a cero.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.receipts.create({
        patientId: patient.id,
        amount: numericAmount,
        method,
        concept: concept || 'Cobro de servicios',
        ...(received !== '' && { receivedAmount: Number.parseFloat(received) }),
        ...(reference && { reference }),
      });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo emitir el recibo');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Nuevo recibo directo" size="lg">
      <form onSubmit={submit} className="space-y-4">
        <PatientPicker value={patient} onChange={setPatient} />
        <div className="grid gap-3 sm:grid-cols-2">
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
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Método</span>
            <Select value={method} onChange={(event) => setMethod(event.target.value)}>
              {Object.entries(PAYMENT_METHOD_LABELS)
                .filter(([key]) => key !== 'MIXED')
                .map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
            </Select>
          </label>
        </div>
        {method === 'CASH' ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">
                Efectivo recibido (opcional)
              </span>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={received}
                onChange={(event) => setReceived(event.target.value)}
              />
            </label>
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
              <p className="text-xs text-slate-500">Cambio</p>
              <p className="text-lg font-semibold text-slate-900">{formatCurrency(change)}</p>
            </div>
          </div>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Concepto</span>
            <Input
              value={concept}
              onChange={(event) => setConcept(event.target.value)}
              placeholder="Cobro de servicios"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Referencia</span>
            <Input
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              placeholder="Nro. operación (opcional)"
            />
          </label>
        </div>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Emitiendo…' : 'Emitir recibo'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="font-medium text-slate-900">{value}</p>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex justify-between py-0.5">
      <span className={cn('text-slate-600', bold && 'font-semibold text-slate-900')}>{label}</span>
      <span className={cn('text-slate-700', bold && 'font-bold text-slate-900')}>{value}</span>
    </div>
  );
}
