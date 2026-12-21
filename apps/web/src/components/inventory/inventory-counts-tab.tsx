'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  ClipboardList,
  Eye,
  Loader2,
  Plus,
  RefreshCw,
  Save,
} from 'lucide-react';
import { api } from '@/lib/api/client';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';

interface ProductOption {
  id: string;
  code: string;
  name: string;
  unit?: string;
  stock?: number;
}

interface CountListItem {
  id: string;
  status: string;
  notes?: string | null;
  createdAt: string;
  appliedAt?: string | null;
  createdBy?: { firstName: string; lastName: string };
  appliedBy?: { firstName: string; lastName: string } | null;
  _count?: { items: number };
  items?: unknown[];
}

interface CountItem {
  id: string;
  productId: string;
  expectedStock: number;
  countedStock: number | null;
  difference: number | null;
  notes?: string | null;
  product: ProductOption & { purchasePrice?: number | string };
}

interface CountDetail extends Omit<CountListItem, 'items'> {
  items: CountItem[];
}

const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Borrador',
  APPLIED: 'Aplicado',
  CANCELLED: 'Cancelado',
};

const STATUS_TONES: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-700',
  APPLIED: 'bg-green-50 text-green-700',
  CANCELLED: 'bg-red-50 text-red-700',
};

export function InventoryCountsTab() {
  const [counts, setCounts] = useState<CountListItem[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [countsRes, productsRes] = await Promise.all([
        api.inventory.counts({ limit: 50 }),
        api.inventory.products({ limit: 100 }),
      ]);
      setCounts((countsRes.data ?? []) as CountListItem[]);
      setProducts((productsRes.data ?? []) as ProductOption[]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron cargar los conteos',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Conteos físicos
          </h2>
          <p className="text-sm text-slate-500">
            Compara el stock del sistema con el conteo real y ajusta diferencias.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> Actualizar
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Nuevo conteo
          </Button>
        </div>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando conteos...
        </div>
      ) : counts.length === 0 ? (
        <EmptyState
          title="Sin conteos físicos"
          description="Inicia un conteo para verificar el stock real del inventario."
          action={
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Nuevo conteo
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[760px] divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Productos</th>
                <th className="px-4 py-3">Creado por</th>
                <th className="px-4 py-3">Aplicado por</th>
                <th className="px-4 py-3">Notas</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {counts.map((count) => (
                <tr key={count.id}>
                  <td className="px-4 py-3">
                    {formatDate(count.createdAt, true)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-xs font-medium',
                        STATUS_TONES[count.status] ?? 'bg-slate-100 text-slate-700',
                      )}
                    >
                      {STATUS_LABELS[count.status] ?? count.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {count._count?.items ?? count.items?.length ?? 0}
                  </td>
                  <td className="px-4 py-3">
                    {count.createdBy
                      ? `${count.createdBy.firstName} ${count.createdBy.lastName}`.trim()
                      : '—'}
                  </td>
                  <td className="px-4 py-3">
                    {count.appliedBy
                      ? `${count.appliedBy.firstName} ${count.appliedBy.lastName}`.trim()
                      : '—'}
                  </td>
                  <td className="max-w-[220px] truncate px-4 py-3 text-xs text-slate-500">
                    {count.notes || '—'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setDetailId(count.id)}
                      className="rounded p-1.5 text-slate-600 hover:bg-slate-100"
                      title="Ver conteo"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <CreateCountModal
        open={createOpen}
        products={products}
        onClose={() => setCreateOpen(false)}
        onCreated={(id) => {
          setCreateOpen(false);
          void load();
          setDetailId(id);
        }}
      />

      <CountDetailModal
        countId={detailId}
        onClose={() => setDetailId(null)}
        onChanged={() => void load()}
      />
    </div>
  );
}

function CreateCountModal({
  open,
  products,
  onClose,
  onCreated,
}: {
  open: boolean;
  products: ProductOption[];
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [notes, setNotes] = useState('');
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setNotes('');
    setError('');
    setSelected(
      Object.fromEntries(products.map((product) => [product.id, true])),
    );
  }, [open, products]);

  const selectedIds = useMemo(
    () => products.filter((product) => selected[product.id]).map((p) => p.id),
    [products, selected],
  );
  const allSelected =
    products.length > 0 && selectedIds.length === products.length;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (selectedIds.length === 0) {
      setError('Selecciona al menos un producto para contar.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const response = (await api.inventory.createCount({
        notes: notes || undefined,
        ...(allSelected ? {} : { productIds: selectedIds }),
      })) as { data?: { id?: string } };
      onCreated(response.data?.id ?? '');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo crear el conteo',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Nuevo conteo físico" size="lg">
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Notas</span>
          <Input
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Ej. Conteo mensual de farmacia"
          />
        </label>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium text-slate-700">
              Productos a contar ({selectedIds.length}/{products.length})
            </p>
            {products.length > 0 ? (
              <button
                type="button"
                onClick={() =>
                  setSelected(
                    Object.fromEntries(
                      products.map((product) => [
                        product.id,
                        !allSelected,
                      ]),
                    ),
                  )
                }
                className="text-xs font-medium text-primary-600 hover:underline"
              >
                {allSelected ? 'Quitar todos' : 'Seleccionar todos'}
              </button>
            ) : null}
          </div>
          {products.length === 0 ? (
            <Alert tone="info">
              No hay productos activos para contar.
            </Alert>
          ) : (
            <div className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
              {products.map((product) => (
                <label
                  key={product.id}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded px-2 py-1.5 text-sm hover:bg-slate-50"
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(selected[product.id])}
                      onChange={(event) =>
                        setSelected((current) => ({
                          ...current,
                          [product.id]: event.target.checked,
                        }))
                      }
                    />
                    <span>
                      <span className="font-mono text-xs text-slate-500">
                        {product.code}
                      </span>{' '}
                      {product.name}
                    </span>
                  </span>
                  <span className="text-xs text-slate-500">
                    Stock: {product.stock ?? 0}
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>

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
          <Button type="submit" disabled={saving || products.length === 0}>
            <ClipboardList className="h-4 w-4" />
            {saving ? 'Creando…' : 'Iniciar conteo'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function CountDetailModal({
  countId,
  onClose,
  onChanged,
}: {
  countId: string | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [count, setCount] = useState<CountDetail | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!countId) {
      setCount(null);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = (await api.inventory.count(countId)) as {
        data?: CountDetail;
      };
      setCount(response.data ?? null);
      setValues(
        Object.fromEntries(
          (response.data?.items ?? []).map((item) => [
            item.id,
            item.countedStock === null ? '' : String(item.countedStock),
          ]),
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el conteo');
    } finally {
      setLoading(false);
    }
  }, [countId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!countId) return null;

  const isDraft = count?.status === 'DRAFT';

  function buildItems() {
    if (!count) return [];
    return count.items
      .filter((item) => (values[item.id] ?? '').trim() !== '')
      .map((item) => ({
        itemId: item.id,
        countedStock: Number.parseInt(values[item.id] ?? '0', 10),
      }))
      .filter((item) => Number.isInteger(item.countedStock) && item.countedStock >= 0);
  }

  async function save() {
    if (!count) return;
    const items = buildItems();
    if (items.length === 0) {
      setError('Ingresa al menos una cantidad contada.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.inventory.updateCount(countId!, { items });
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el conteo');
    } finally {
      setSaving(false);
    }
  }

  async function apply() {
    if (!count) return;
    if (
      !window.confirm(
        'Al aplicar el conteo se ajustará el stock y se generarán movimientos y asientos por las diferencias. ¿Continuar?',
      )
    ) {
      return;
    }
    setSaving(true);
    setError('');
    try {
      const items = buildItems();
      if (items.length > 0) {
        await api.inventory.updateCount(countId!, { items });
      }
      await api.inventory.applyCount(countId!);
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo aplicar el conteo');
    } finally {
      setSaving(false);
    }
  }

  async function cancelCount() {
    if (!window.confirm('¿Cancelar este conteo sin aplicar ajustes?')) return;
    setSaving(true);
    setError('');
    try {
      await api.inventory.cancelCount(countId!);
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cancelar el conteo');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={Boolean(countId)}
      onClose={onClose}
      title="Conteo físico de inventario"
      size="xl"
    >
      {loading && !count ? (
        <div className="flex items-center gap-2 py-6 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando...
        </div>
      ) : !count ? (
        <Alert tone="error">{error || 'No se encontró el conteo.'}</Alert>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Estado</p>
              <p className="font-medium text-slate-900">
                {STATUS_LABELS[count.status] ?? count.status}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Fecha</p>
              <p className="font-medium text-slate-900">
                {formatDate(count.createdAt, true)}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Aplicado</p>
              <p className="font-medium text-slate-900">
                {count.appliedAt ? formatDate(count.appliedAt, true) : '—'}
              </p>
            </div>
          </div>

          {count.notes ? (
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
              {count.notes}
            </p>
          ) : null}

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[720px] divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2">Producto</th>
                  <th className="px-3 py-2 text-right">Stock sistema</th>
                  <th className="px-3 py-2 text-right">Contado</th>
                  <th className="px-3 py-2 text-right">Diferencia</th>
                  <th className="px-3 py-2 text-right">Stock final</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {count.items.map((item) => {
                  const raw = values[item.id] ?? '';
                  const counted =
                    raw.trim() === '' ? null : Number.parseInt(raw, 10);
                  const difference =
                    counted === null || Number.isNaN(counted)
                      ? null
                      : counted - item.expectedStock;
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
                      <td className="px-3 py-2 text-right">{item.expectedStock}</td>
                      <td className="px-3 py-2 text-right">
                        {isDraft ? (
                          <Input
                            type="number"
                            min="0"
                            step="1"
                            value={raw}
                            onChange={(event) =>
                              setValues((current) => ({
                                ...current,
                                [item.id]: event.target.value,
                              }))
                            }
                            className="ml-auto w-24 text-right"
                            aria-label={`Cantidad contada de ${item.product?.name}`}
                          />
                        ) : (
                          item.countedStock ?? '—'
                        )}
                      </td>
                      <td
                        className={cn(
                          'px-3 py-2 text-right font-medium',
                          difference === null
                            ? 'text-slate-400'
                            : difference < 0
                              ? 'text-red-600'
                              : difference > 0
                                ? 'text-green-600'
                                : 'text-slate-600',
                        )}
                      >
                        {difference === null
                          ? '—'
                          : difference > 0
                            ? `+${difference}`
                            : difference}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {count.status === 'APPLIED'
                          ? item.product?.stock ?? '—'
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {error ? <Alert tone="error">{error}</Alert> : null}

          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
            {isDraft ? (
              <>
                <Button
                  variant="secondary"
                  onClick={() => void cancelCount()}
                  disabled={saving}
                >
                  <Ban className="h-4 w-4" /> Cancelar
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => void save()}
                  disabled={saving}
                >
                  <Save className="h-4 w-4" /> Guardar avance
                </Button>
                <Button onClick={() => void apply()} disabled={saving}>
                  <CheckCircle2 className="h-4 w-4" />
                  {saving ? 'Procesando…' : 'Aplicar conteo'}
                </Button>
              </>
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
