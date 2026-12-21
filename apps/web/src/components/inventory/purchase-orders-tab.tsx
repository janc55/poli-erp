'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Eye,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  ShoppingCart,
  Trash2,
  Truck,
} from 'lucide-react';
import { api } from '@/lib/api/client';
import { formatCurrency, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Modal } from '@/components/ui/modal';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';

interface Supplier {
  id: string;
  code: string;
  name: string;
}

interface Product {
  id: string;
  code: string;
  name: string;
  unit?: string;
  stock?: number;
  purchasePrice?: number | string;
}

interface PurchaseOrderItem {
  id: string;
  productId: string;
  quantity: number;
  receivedQuantity: number;
  unitCost: number | string;
  subtotal: number | string;
  product: Product;
}

interface PurchaseOrder {
  id: string;
  orderNumber: string;
  status: string;
  expectedDate?: string | null;
  notes?: string | null;
  subtotal: number | string;
  total: number | string;
  orderedAt?: string | null;
  receivedAt?: string | null;
  createdAt?: string;
  supplier: Supplier;
  orderedBy?: { firstName: string; lastName: string };
  receivedBy?: { firstName: string; lastName: string } | null;
  items: PurchaseOrderItem[];
  payable?: {
    id: string;
    documentNumber: string;
    balance: number | string;
    status: string;
  } | null;
}

interface DraftLine {
  key: number;
  productId: string;
  quantity: string;
  unitCost: string;
}

const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Borrador',
  ORDERED: 'Emitida',
  PARTIAL: 'Parcial',
  RECEIVED: 'Recibida',
  CANCELLED: 'Cancelada',
};

const STATUS_TONES: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-700',
  ORDERED: 'bg-blue-50 text-blue-700',
  PARTIAL: 'bg-amber-50 text-amber-700',
  RECEIVED: 'bg-green-50 text-green-700',
  CANCELLED: 'bg-red-50 text-red-700',
};

export function PurchaseOrdersTab() {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ordersRes, suppliersRes, productsRes] = await Promise.all([
        api.inventory.purchaseOrders({
          limit: 50,
          ...(statusFilter && { status: statusFilter }),
        }),
        api.inventory.suppliers(),
        api.inventory.products({ limit: 100 }),
      ]);
      setOrders((ordersRes.data ?? []) as PurchaseOrder[]);
      setSuppliers((suppliersRes.data ?? []) as Supplier[]);
      setProducts((productsRes.data ?? []) as Product[]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron cargar las órdenes',
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function quickAction(
    id: string,
    action: 'order' | 'cancel',
  ) {
    if (action === 'cancel' && !window.confirm('¿Cancelar esta orden de compra?')) {
      return;
    }
    setError('');
    try {
      if (action === 'order') await api.inventory.placePurchaseOrder(id);
      else await api.inventory.cancelPurchaseOrder(id);
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo actualizar la orden',
      );
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Órdenes de compra
          </h2>
          <p className="text-sm text-slate-500">
            Solicita, recibe y genera cuentas por pagar a proveedores.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="w-44"
          >
            <option value="">Todos los estados</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <Button variant="secondary" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> Actualizar
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Nueva orden
          </Button>
        </div>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando órdenes...
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          title="Sin órdenes de compra"
          description="Crea una orden para abastecer el inventario y controlar su recepción."
          action={
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Nueva orden
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[820px] divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Número</th>
                <th className="px-4 py-3">Proveedor</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Esperada</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Avance</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {orders.map((order) => {
                const totalUnits = order.items.reduce(
                  (sum, item) => sum + item.quantity,
                  0,
                );
                const receivedUnits = order.items.reduce(
                  (sum, item) => sum + item.receivedQuantity,
                  0,
                );
                return (
                  <tr key={order.id}>
                    <td className="px-4 py-3 font-mono text-xs">
                      {order.orderNumber}
                    </td>
                    <td className="px-4 py-3">{order.supplier?.name ?? '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-xs font-medium',
                          STATUS_TONES[order.status] ?? 'bg-slate-100 text-slate-700',
                        )}
                      >
                        {STATUS_LABELS[order.status] ?? order.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {order.expectedDate ? formatDate(order.expectedDate) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      {formatCurrency(order.total)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {receivedUnits}/{totalUnits}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailId(order.id)}
                          className="rounded p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Ver detalle"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {order.status === 'DRAFT' ? (
                          <button
                            type="button"
                            onClick={() => void quickAction(order.id, 'order')}
                            className="rounded p-1.5 text-blue-600 hover:bg-blue-50"
                            title="Emitir orden"
                          >
                            <Send className="h-4 w-4" />
                          </button>
                        ) : null}
                        {order.status === 'ORDERED' || order.status === 'PARTIAL' ? (
                          <button
                            type="button"
                            onClick={() => setDetailId(order.id)}
                            className="rounded p-1.5 text-green-600 hover:bg-green-50"
                            title="Recibir mercadería"
                          >
                            <Truck className="h-4 w-4" />
                          </button>
                        ) : null}
                        {order.status === 'DRAFT' || order.status === 'ORDERED' ? (
                          <button
                            type="button"
                            onClick={() => void quickAction(order.id, 'cancel')}
                            className="rounded p-1.5 text-red-600 hover:bg-red-50"
                            title="Cancelar orden"
                          >
                            <Ban className="h-4 w-4" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <CreateOrderModal
        open={createOpen}
        suppliers={suppliers}
        products={products}
        onClose={() => setCreateOpen(false)}
        onCreated={(id) => {
          setCreateOpen(false);
          void load();
          setDetailId(id);
        }}
      />

      <OrderDetailModal
        orderId={detailId}
        onClose={() => setDetailId(null)}
        onChanged={() => void load()}
      />
    </div>
  );
}

function CreateOrderModal({
  open,
  suppliers,
  products,
  onClose,
  onCreated,
}: {
  open: boolean;
  suppliers: Supplier[];
  products: Product[];
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [supplierId, setSupplierId] = useState('');
  const [expectedDate, setExpectedDate] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([
    { key: 1, productId: '', quantity: '1', unitCost: '' },
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setSupplierId('');
    setExpectedDate('');
    setNotes('');
    setLines([{ key: Date.now(), productId: '', quantity: '1', unitCost: '' }]);
    setError('');
  }, [open]);

  const productMap = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );
  const estimatedTotal = lines.reduce((sum, line) => {
    const qty = Number.parseInt(line.quantity, 10) || 0;
    const cost = Number.parseFloat(line.unitCost) || 0;
    return sum + qty * cost;
  }, 0);

  function updateLine(key: number, patch: Partial<DraftLine>) {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!supplierId) {
      setError('Selecciona un proveedor.');
      return;
    }
    const items = lines
      .filter((line) => line.productId)
      .map((line) => ({
        productId: line.productId,
        quantity: Number.parseInt(line.quantity, 10) || 0,
        unitCost: Number.parseFloat(line.unitCost) || 0,
      }));
    if (items.length === 0) {
      setError('Agrega al menos un producto.');
      return;
    }
    if (items.some((item) => item.quantity <= 0)) {
      setError('Todas las cantidades deben ser mayores a cero.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const response = (await api.inventory.createPurchaseOrder({
        supplierId,
        expectedDate: expectedDate || undefined,
        notes: notes || undefined,
        items,
      })) as { data?: { id?: string } };
      onCreated(response.data?.id ?? '');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo crear la orden',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Nueva orden de compra" size="xl">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">
              Proveedor <span className="text-red-500">*</span>
            </span>
            <Select
              value={supplierId}
              onChange={(event) => setSupplierId(event.target.value)}
            >
              <option value="">Selecciona...</option>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.code} · {supplier.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">
              Fecha esperada de entrega
            </span>
            <Input
              type="date"
              value={expectedDate}
              onChange={(event) => setExpectedDate(event.target.value)}
            />
          </label>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-700">Productos</p>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() =>
                setLines((current) => [
                  ...current,
                  {
                    key: Date.now() + current.length,
                    productId: '',
                    quantity: '1',
                    unitCost: '',
                  },
                ])
              }
            >
              <Plus className="h-4 w-4" /> Agregar línea
            </Button>
          </div>
          <div className="space-y-2">
            {lines.map((line) => (
              <div
                key={line.key}
                className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-[1fr_110px_130px_40px]"
              >
                <Select
                  value={line.productId}
                  onChange={(event) => {
                    const productId = event.target.value;
                    const product = productMap.get(productId);
                    updateLine(line.key, {
                      productId,
                      unitCost: product
                        ? String(product.purchasePrice ?? '')
                        : line.unitCost,
                    });
                  }}
                >
                  <option value="">Selecciona producto...</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.code} · {product.name}
                    </option>
                  ))}
                </Select>
                <Input
                  type="number"
                  min="1"
                  step="1"
                  value={line.quantity}
                  onChange={(event) =>
                    updateLine(line.key, { quantity: event.target.value })
                  }
                  placeholder="Cantidad"
                  aria-label="Cantidad"
                />
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={line.unitCost}
                  onChange={(event) =>
                    updateLine(line.key, { unitCost: event.target.value })
                  }
                  placeholder="Costo unit."
                  aria-label="Costo unitario"
                />
                <button
                  type="button"
                  onClick={() =>
                    setLines((current) =>
                      current.length > 1
                        ? current.filter((item) => item.key !== line.key)
                        : current,
                    )
                  }
                  className="flex h-10 items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                  title="Quitar línea"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <p className="text-right text-sm font-medium text-slate-700">
            Total estimado: {formatCurrency(estimatedTotal)}
          </p>
        </div>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Notas</span>
          <Input
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Observaciones de la compra"
          />
        </label>

        {error ? <Alert tone="error">{error}</Alert> : null}

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={saving}
          >
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            <ShoppingCart className="h-4 w-4" />
            {saving ? 'Creando…' : 'Crear borrador'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function OrderDetailModal({
  orderId,
  onClose,
  onChanged,
}: {
  orderId: string | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [order, setOrder] = useState<PurchaseOrder | null>(null);
  const [receiveQty, setReceiveQty] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!orderId) {
      setOrder(null);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = (await api.inventory.purchaseOrder(orderId)) as {
        data?: PurchaseOrder;
      };
      setOrder(response.data ?? null);
      const next: Record<string, string> = {};
      for (const item of response.data?.items ?? []) {
        if (item.receivedQuantity < item.quantity) {
          next[item.id] = String(item.quantity - item.receivedQuantity);
        }
      }
      setReceiveQty(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la orden');
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!orderId) return null;

  const canModify = order?.status === 'ORDERED' || order?.status === 'PARTIAL';

  async function action(kind: 'order' | 'cancel') {
    if (kind === 'cancel' && !window.confirm('¿Cancelar esta orden de compra?')) {
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (kind === 'order') await api.inventory.placePurchaseOrder(orderId!);
      else await api.inventory.cancelPurchaseOrder(orderId!);
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la orden');
    } finally {
      setSaving(false);
    }
  }

  async function receive() {
    if (!order) return;
    const items = order.items
      .map((item) => ({
        itemId: item.id,
        quantity: Number.parseInt(receiveQty[item.id] ?? '0', 10) || 0,
      }))
      .filter(
        (line) =>
          line.quantity > 0 &&
          line.quantity <=
            (order.items.find((item) => item.id === line.itemId)?.quantity ?? 0) -
              (order.items.find((item) => item.id === line.itemId)
                ?.receivedQuantity ?? 0),
      );
    if (items.length === 0) {
      setError('Ingresa al menos una cantidad válida a recibir.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.inventory.receivePurchaseOrder(orderId!, { items });
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo recepcionar');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={Boolean(orderId)}
      onClose={onClose}
      title={order ? `Orden ${order.orderNumber}` : 'Orden de compra'}
      size="xl"
    >
      {loading && !order ? (
        <div className="flex items-center gap-2 py-6 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando...
        </div>
      ) : !order ? (
        <Alert tone="error">{error || 'No se encontró la orden.'}</Alert>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Proveedor</p>
              <p className="font-medium text-slate-900">{order.supplier?.name}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Estado</p>
              <p className="font-medium text-slate-900">
                {STATUS_LABELS[order.status] ?? order.status}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Creada</p>
              <p className="font-medium text-slate-900">
                {order.createdAt ? formatDate(order.createdAt, true) : '—'}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Total</p>
              <p className="font-semibold text-slate-900">
                {formatCurrency(order.total)}
              </p>
            </div>
          </div>

          {order.notes ? (
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
              {order.notes}
            </p>
          ) : null}

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[620px] divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2">Producto</th>
                  <th className="px-3 py-2 text-right">Pedido</th>
                  <th className="px-3 py-2 text-right">Recibido</th>
                  <th className="px-3 py-2 text-right">Costo unit.</th>
                  <th className="px-3 py-2 text-right">Subtotal</th>
                  {canModify ? <th className="px-3 py-2">Recibir ahora</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {order.items.map((item) => {
                  const remaining = item.quantity - item.receivedQuantity;
                  return (
                    <tr key={item.id}>
                      <td className="px-3 py-2">
                        <p className="font-medium text-slate-900">
                          {item.product?.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {item.product?.code}
                        </p>
                      </td>
                      <td className="px-3 py-2 text-right">{item.quantity}</td>
                      <td className="px-3 py-2 text-right">
                        {item.receivedQuantity}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {formatCurrency(item.unitCost)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {formatCurrency(item.subtotal)}
                      </td>
                      {canModify ? (
                        <td className="px-3 py-2">
                          {remaining > 0 ? (
                            <Input
                              type="number"
                              min="0"
                              max={remaining}
                              step="1"
                              value={receiveQty[item.id] ?? ''}
                              onChange={(event) =>
                                setReceiveQty((current) => ({
                                  ...current,
                                  [item.id]: event.target.value,
                                }))
                              }
                              className="w-24"
                              aria-label={`Cantidad a recibir de ${item.product?.name}`}
                            />
                          ) : (
                            <CheckCircle2 className="h-4 w-4 text-green-600" />
                          )}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {order.payable ? (
            <p className="text-xs text-slate-500">
              Cuenta por pagar generada:{' '}
              <span className="font-medium text-slate-700">
                {order.payable.documentNumber}
              </span>{' '}
              · saldo {formatCurrency(order.payable.balance)}
            </p>
          ) : null}

          {error ? <Alert tone="error">{error}</Alert> : null}

          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
            {order.status === 'DRAFT' ? (
              <Button
                variant="secondary"
                onClick={() => void action('order')}
                disabled={saving}
              >
                <Send className="h-4 w-4" /> Emitir orden
              </Button>
            ) : null}
            {order.status === 'DRAFT' || order.status === 'ORDERED' ? (
              <Button
                variant="danger"
                onClick={() => void action('cancel')}
                disabled={saving}
              >
                <Ban className="h-4 w-4" /> Cancelar
              </Button>
            ) : null}
            {canModify ? (
              <Button onClick={() => void receive()} disabled={saving}>
                <Truck className="h-4 w-4" />
                {saving ? 'Procesando…' : 'Recibir mercadería'}
              </Button>
            ) : null}
            <Button variant="secondary" onClick={onClose}>
              Cerrar
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
