'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Eye,
  FileDown,
  Loader2,
  Plus,
  RefreshCw,
  ReceiptText,
  Search,
  Trash2,
} from 'lucide-react';
import { api, downloadFile } from '@/lib/api/client';
import {
  formatCurrency,
  formatDate,
  PAYMENT_METHOD_LABELS,
  SERVICE_ORDER_SOURCE_LABELS,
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
  ChargeModal,
  type ChargeableOrder,
} from '@/components/billing/charge-modal';
import {
  PatientPicker,
  type PickedPatient,
} from '@/components/billing/patient-picker';

interface CatalogItem {
  id: string;
  name: string;
  code: string;
  price: number | string;
}
interface OrderItem {
  id?: string;
  description: string;
  quantity: number;
  unitPrice: number | string;
  discount?: number | string;
  total: number | string;
}
interface ReceiptRef {
  id: string;
  receiptNumber: string;
  amount: number | string;
  status: string;
  method: string;
}
interface ServiceOrder {
  id: string;
  orderNumber: string;
  patient?: { id: string; firstName: string; lastName: string; dni?: string };
  source: string;
  subtotal: number | string;
  discount: number | string;
  insuranceCovered: number | string;
  patientPayable: number | string;
  paidAmount: number | string;
  balance: number | string;
  status: string;
  notes?: string | null;
  createdAt: string;
  items?: OrderItem[];
  receipts?: ReceiptRef[];
  cancellationReason?: string | null;
  imagingOrder?: { id: string; orderNumber: string; status: string } | null;
}

const statusFilters = [
  { value: '', label: 'Todos los estados' },
  { value: 'PENDING_PAYMENT', label: 'Pendiente de pago' },
  { value: 'PARTIALLY_PAID', label: 'Pago parcial' },
  { value: 'PAID', label: 'Pagado' },
  { value: 'CANCELLED', label: 'Cancelada' },
];

export default function ServiceOrdersPage() {
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 });
  const [error, setError] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [detail, setDetail] = useState<ServiceOrder | null>(null);
  const [charge, setCharge] = useState<ChargeableOrder | null>(null);
  const [cancel, setCancel] = useState<ServiceOrder | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.serviceOrders.list({
        page,
        limit: 15,
        ...(search.trim() && { search: search.trim() }),
        ...(status && { status }),
      });
      setOrders((response.data ?? []) as ServiceOrder[]);
      const pagination = (response as unknown as {
        meta?: { total?: number; totalPages?: number };
      }).meta;
      setMeta({
        total: pagination?.total ?? 0,
        totalPages: Math.max(1, pagination?.totalPages ?? 1),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las órdenes');
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openDetail(order: ServiceOrder) {
    setDetail(order);
    try {
      const response = await api.serviceOrders.get(order.id);
      setDetail(response.data as ServiceOrder);
    } catch {
      // conserva la fila
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Órdenes de Servicio</h1>
          <p className="text-sm text-slate-500">
            Cobros internos, cobertura de seguro y saldos de pacientes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> Actualizar
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Nueva orden
          </Button>
        </div>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          void load();
        }}
        className="flex flex-col gap-2 sm:flex-row"
      >
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por número, paciente o CI..."
            className="pl-9"
          />
        </div>
        <Select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          className="sm:w-56"
        >
          {statusFilters.map((item) => (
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
          <Loader2 className="h-5 w-5 animate-spin" /> <span className="ml-2 text-sm">Cargando órdenes...</span>
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          title="Sin órdenes de servicio"
          description="Crea una orden manual o genera una desde una cita, laboratorio o receta."
          action={
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Nueva orden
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
                <th className="px-4 py-3">Origen</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Pagado</th>
                <th className="px-4 py-3 text-right">Saldo</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-medium text-slate-900">
                    {order.orderNumber}
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {order.patient
                      ? `${order.patient.firstName} ${order.patient.lastName}`
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {SERVICE_ORDER_SOURCE_LABELS[order.source] ?? order.source}
                  </td>
                  <td className="px-4 py-3 text-right">{formatCurrency(order.patientPayable)}</td>
                  <td className="px-4 py-3 text-right">{formatCurrency(order.paidAmount)}</td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {formatCurrency(order.balance)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-xs font-medium',
                        statusColor(order.status),
                      )}
                    >
                      {statusLabel(order.status)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{formatDate(order.createdAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => void openDetail(order)}
                        className="rounded p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Ver detalle"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      {order.status !== 'PAID' && order.status !== 'CANCELLED' ? (
                        <button
                          type="button"
                          onClick={() => setCharge(order)}
                          className="rounded p-1.5 text-green-600 hover:bg-green-50"
                          title="Cobrar / emitir recibo"
                        >
                          <ReceiptText className="h-4 w-4" />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() =>
                          void downloadFile(
                            `/service-orders/${order.id}/pdf`,
                            `${order.orderNumber}.pdf`,
                          )
                        }
                        className="rounded p-1.5 text-primary-600 hover:bg-primary-50"
                        title="Descargar PDF"
                      >
                        <FileDown className="h-4 w-4" />
                      </button>
                      {order.status !== 'CANCELLED' && order.status !== 'PAID' && Number(order.paidAmount) === 0 ? (
                        <button
                          type="button"
                          onClick={() => setCancel(order)}
                          className="rounded p-1.5 text-red-600 hover:bg-red-50"
                          title="Cancelar orden"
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
              {meta.total} orden(es) · página {page} de {meta.totalPages}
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

      <CreateOrderModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          setCreateOpen(false);
          setPage(1);
          void load();
        }}
      />

      <OrderDetailModal order={detail} onClose={() => setDetail(null)} />

      <ChargeModal
        order={charge}
        onClose={() => setCharge(null)}
        onCharged={() => {
          void load();
        }}
      />

      <CancelOrderModal
        order={cancel}
        onClose={() => setCancel(null)}
        onCancelled={() => {
          setCancel(null);
          void load();
        }}
      />
    </div>
  );
}

function CreateOrderModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [items, setItems] = useState([
    { serviceCatalogItemId: '', quantity: 1, discount: '0' },
  ]);
  const [discount, setDiscount] = useState('0');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setPatient(null);
    setItems([{ serviceCatalogItemId: '', quantity: 1, discount: '0' }]);
    setDiscount('0');
    setNotes('');
    setError('');
    void api.serviceCatalog
      .list({ limit: 100 })
      .then((response) => setCatalog((response.data ?? []) as CatalogItem[]))
      .catch(() => setCatalog([]));
  }, [open]);

  const subtotal = useMemo(
    () =>
      items.reduce((sum, item) => {
        const found = catalog.find((entry) => entry.id === item.serviceCatalogItemId);
        const price = found ? Number(found.price) : 0;
        return sum + Math.max(0, price * (item.quantity || 1) - (Number(item.discount) || 0));
      }, 0),
    [items, catalog],
  );
  const payable = Math.max(0, subtotal - (Number(discount) || 0));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    if (!patient) {
      setError('Selecciona un paciente.');
      return;
    }
    const valid = items.filter((item) => item.serviceCatalogItemId);
    if (valid.length === 0) {
      setError('Agrega al menos un servicio.');
      return;
    }
    setSaving(true);
    try {
      await api.serviceOrders.create({
        patientId: patient.id,
        items: valid.map((item) => ({
          serviceCatalogItemId: item.serviceCatalogItemId,
          quantity: item.quantity || 1,
          discount: Number(item.discount) || 0,
        })),
        discount: Number(discount) || 0,
        notes: notes || undefined,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la orden');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Nueva orden de servicio" size="lg">
      <form onSubmit={submit} className="space-y-4">
        <PatientPicker value={patient} onChange={setPatient} />

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium text-slate-700">Servicios</p>
            <button
              type="button"
              onClick={() =>
                setItems((current) => [
                  ...current,
                  { serviceCatalogItemId: '', quantity: 1, discount: '0' },
                ])
              }
              className="text-xs font-medium text-primary-600 hover:underline"
            >
              + Agregar servicio
            </button>
          </div>
          <div className="space-y-3">
            {items.map((item, index) => {
              const catalogItem = catalog.find(
                (entry) => entry.id === item.serviceCatalogItemId,
              );
              const unitPrice = catalogItem ? Number(catalogItem.price) : 0;
              const quantity = item.quantity || 1;
              const itemDiscount = Number(item.discount) || 0;
              const lineTotal = Math.max(
                0,
                unitPrice * quantity - itemDiscount,
              );

              return (
                <div
                  key={index}
                  className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-white/[0.02]"
                >
                  <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
                    <div className="sm:col-span-5">
                      <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                        Servicio
                      </label>
                      <Select
                        value={item.serviceCatalogItemId}
                        onChange={(event) =>
                          setItems((current) =>
                            current.map((entry, idx) =>
                              idx === index
                                ? {
                                    ...entry,
                                    serviceCatalogItemId: event.target.value,
                                  }
                                : entry,
                            ),
                          )
                        }
                      >
                        <option value="">Selecciona un servicio...</option>
                        {catalog.map((entry) => (
                          <option key={entry.id} value={entry.id}>
                            {entry.name} · {formatCurrency(entry.price)}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                        Cantidad
                      </label>
                      <Input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={(event) =>
                          setItems((current) =>
                            current.map((entry, idx) =>
                              idx === index
                                ? {
                                    ...entry,
                                    quantity:
                                      Number(event.target.value) || 1,
                                  }
                                : entry,
                            ),
                          )
                        }
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                        Descuento (Bs.)
                      </label>
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        value={item.discount}
                        onChange={(event) =>
                          setItems((current) =>
                            current.map((entry, idx) =>
                              idx === index
                                ? { ...entry, discount: event.target.value }
                                : entry,
                            ),
                          )
                        }
                        placeholder="0,00"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <span className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                        Total línea
                      </span>
                      <div className="flex h-10 items-center justify-end rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-[#26272B] dark:text-white">
                        {formatCurrency(lineTotal)}
                      </div>
                    </div>

                    <div className="flex sm:col-span-1 sm:justify-end">
                      <Button
                        variant="ghost"
                        onClick={() =>
                          setItems((current) =>
                            current.filter((_, idx) => idx !== index),
                          )
                        }
                        disabled={items.length === 1}
                        aria-label="Quitar servicio"
                        className="h-10 w-10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
              Descuento global (Bs.)
            </span>
            <Input
              type="number"
              min={0}
              step="0.01"
              value={discount}
              onChange={(event) => setDiscount(event.target.value)}
              placeholder="0,00"
            />
            <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
              Se resta del subtotal de la orden.
            </span>
          </label>
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between font-semibold text-slate-900">
              <span>Total a pagar</span>
              <span>{formatCurrency(payable)}</span>
            </div>
          </div>
        </div>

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
            {saving ? 'Creando…' : 'Crear orden'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function OrderDetailModal({
  order,
  onClose,
}: {
  order: ServiceOrder | null;
  onClose: () => void;
}) {
  if (!order) return null;
  return (
    <Modal open onClose={onClose} title={`Orden ${order.orderNumber}`} size="lg">
      <div className="space-y-4 text-sm">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <p className="text-xs text-slate-500">Paciente</p>
            <p className="font-medium text-slate-900">
              {order.patient ? `${order.patient.firstName} ${order.patient.lastName}` : '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Origen</p>
            <p className="font-medium text-slate-900">
              {SERVICE_ORDER_SOURCE_LABELS[order.source] ?? order.source}
            </p>
            {order.imagingOrder ? (
              <p className="text-xs text-slate-500">
                Orden {order.imagingOrder.orderNumber}
              </p>
            ) : null}
          </div>
          <div>
            <p className="text-xs text-slate-500">Estado</p>
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-xs font-medium',
                statusColor(order.status),
              )}
            >
              {statusLabel(order.status)}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Descripción</th>
                <th className="px-3 py-2 text-right">Cant.</th>
                <th className="px-3 py-2 text-right">P. unit.</th>
                <th className="px-3 py-2 text-right">Desc.</th>
                <th className="px-3 py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {(order.items ?? []).map((item, index) => (
                <tr key={item.id ?? index} className="border-t border-slate-100">
                  <td className="px-3 py-2">{item.description}</td>
                  <td className="px-3 py-2 text-right">{item.quantity}</td>
                  <td className="px-3 py-2 text-right">{formatCurrency(item.unitPrice)}</td>
                  <td className="px-3 py-2 text-right">{formatCurrency(item.discount ?? 0)}</td>
                  <td className="px-3 py-2 text-right font-medium">
                    {formatCurrency(item.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="mb-2 text-xs font-semibold uppercase text-slate-500">Recibos</p>
            {(order.receipts ?? []).length === 0 ? (
              <p className="text-slate-500">Sin recibos emitidos.</p>
            ) : (
              <ul className="space-y-1">
                {order.receipts!.map((receipt) => (
                  <li key={receipt.id} className="flex justify-between">
                    <span>
                      {receipt.receiptNumber} · {PAYMENT_METHOD_LABELS[receipt.method] ?? receipt.method}
                    </span>
                    <span className="font-medium">{formatCurrency(receipt.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <Row label="Subtotal" value={formatCurrency(order.subtotal)} />
            <Row label="Descuento" value={formatCurrency(order.discount)} />
            <Row label="Seguro" value={formatCurrency(order.insuranceCovered)} />
            <Row label="Total paciente" value={formatCurrency(order.patientPayable)} bold />
            <Row label="Pagado" value={formatCurrency(order.paidAmount)} />
            <Row label="Saldo" value={formatCurrency(order.balance)} bold />
          </div>
        </div>

        {order.cancellationReason ? (
          <Alert tone="error">Cancelada: {order.cancellationReason}</Alert>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <Button
            variant="secondary"
            onClick={() =>
              void downloadFile(
                `/service-orders/${order.id}/pdf`,
                `${order.orderNumber}.pdf`,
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

function CancelOrderModal({
  order,
  onClose,
  onCancelled,
}: {
  order: ServiceOrder | null;
  onClose: () => void;
  onCancelled: () => void;
}) {
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (order) {
      setReason('');
      setError('');
    }
  }, [order]);

  if (!order) return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!reason.trim()) {
      setError('Indica el motivo de cancelación.');
      return;
    }
    setSaving(true);
    try {
      await api.serviceOrders.cancel(order!.id, reason.trim());
      onCancelled();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cancelar la orden');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={`Cancelar ${order.orderNumber}`}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-slate-600">
          La orden conservará su historial y no podrá cobrarse después de cancelarla.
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
            {saving ? 'Cancelando…' : 'Confirmar cancelación'}
          </Button>
        </div>
      </form>
    </Modal>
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
