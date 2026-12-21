'use client';

import { useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '@/lib/api/client';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { cn } from '@/lib/utils';

interface PromotionItem {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  fullDescription?: string | null;
  imageUrl?: string | null;
  discountPercentage?: string | number | null;
  validityNotes?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  isActive: boolean;
  isFeatured: boolean;
}

interface FormState {
  title: string;
  slug: string;
  shortDescription: string;
  fullDescription: string;
  imageUrl: string;
  discountPercentage: string;
  validityNotes: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  isFeatured: boolean;
}

const EMPTY_FORM: FormState = {
  title: '',
  slug: '',
  shortDescription: '',
  fullDescription: '',
  imageUrl: '',
  discountPercentage: '',
  validityNotes: '',
  startDate: '',
  endDate: '',
  isActive: true,
  isFeatured: false,
};

function toDateInput(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

export function PromotionsTab() {
  const [items, setItems] = useState<PromotionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PromotionItem | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const response = await api.siteContent.promotionsList({
        limit: 100,
        status: 'all',
      });
      setItems((response.data ?? []) as PromotionItem[]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar las promociones',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(term) ||
        item.slug.toLowerCase().includes(term) ||
        item.shortDescription.toLowerCase().includes(term),
    );
  }, [items, search]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalError('');
    setOpen(true);
  }

  function openEdit(item: PromotionItem) {
    setEditing(item);
    setForm({
      title: item.title,
      slug: item.slug,
      shortDescription: item.shortDescription,
      fullDescription: item.fullDescription ?? '',
      imageUrl: item.imageUrl ?? '',
      discountPercentage:
        item.discountPercentage !== null &&
        item.discountPercentage !== undefined
          ? String(item.discountPercentage)
          : '',
      validityNotes: item.validityNotes ?? '',
      startDate: toDateInput(item.startDate),
      endDate: toDateInput(item.endDate),
      isActive: item.isActive,
      isFeatured: item.isFeatured,
    });
    setModalError('');
    setOpen(true);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setModalError('');
    if (!form.title.trim() || !form.shortDescription.trim()) {
      setModalError('Título y descripción corta son obligatorios.');
      return;
    }
    const discount =
      form.discountPercentage.trim() === ''
        ? undefined
        : Number(form.discountPercentage);
    if (
      discount !== undefined &&
      (!Number.isFinite(discount) || discount < 0 || discount > 100)
    ) {
      setModalError('El descuento debe estar entre 0 y 100.');
      return;
    }
    const payload = {
      title: form.title.trim(),
      slug: form.slug.trim() || undefined,
      shortDescription: form.shortDescription.trim(),
      fullDescription: form.fullDescription.trim() || null,
      imageUrl: form.imageUrl.trim() || null,
      discountPercentage: discount ?? null,
      validityNotes: form.validityNotes.trim() || null,
      startDate: form.startDate || null,
      endDate: form.endDate || null,
      isActive: form.isActive,
      isFeatured: form.isFeatured,
    };
    setSaving(true);
    try {
      if (editing) {
        await api.siteContent.updatePromotion(editing.id, payload);
      } else {
        await api.siteContent.createPromotion(payload);
      }
      setOpen(false);
      await load();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'No se pudo guardar la promoción',
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(item: PromotionItem) {
    try {
      await api.siteContent.updatePromotion(item.id, {
        isActive: !item.isActive,
      });
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo cambiar el estado',
      );
    }
  }

  async function remove(item: PromotionItem) {
    if (!window.confirm(`¿Eliminar la promoción "${item.title}"?`)) return;
    try {
      await api.siteContent.deletePromotion(item.id);
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo eliminar la promoción',
      );
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar promociones..."
          className="w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
        />
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" /> Nueva promoción
        </Button>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Promoción</th>
              <th className="px-4 py-3">Descuento</th>
              <th className="px-4 py-3">Vigencia</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  Cargando…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No hay promociones registradas.
                </td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{item.title}</p>
                    <p className="max-w-[360px] truncate text-xs text-slate-500">
                      {item.shortDescription}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {item.discountPercentage !== null &&
                    item.discountPercentage !== undefined
                      ? `${Number(item.discountPercentage).toFixed(0)}%`
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {item.startDate ? toDateInput(item.startDate) : '—'} →{' '}
                    {item.endDate ? toDateInput(item.endDate) : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-xs font-medium',
                        item.isActive
                          ? 'bg-green-100 text-green-700'
                          : 'bg-slate-100 text-slate-600',
                      )}
                    >
                      {item.isActive ? 'Activa' : 'Inactiva'}
                    </span>
                    {item.isFeatured ? (
                      <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                        Destacada
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openEdit(item)}
                      >
                        Editar
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void toggleActive(item)}
                      >
                        {item.isActive ? 'Desactivar' : 'Activar'}
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => void remove(item)}
                      >
                        Eliminar
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Editar promoción' : 'Nueva promoción'}
        size="xl"
      >
        <form onSubmit={submit} className="space-y-4">
          {modalError ? <Alert tone="error">{modalError}</Alert> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Título *
              </span>
              <Input
                required
                value={form.title}
                onChange={(event) =>
                  setForm({ ...form, title: event.target.value })
                }
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Slug
              </span>
              <Input
                value={form.slug}
                onChange={(event) =>
                  setForm({ ...form, slug: event.target.value })
                }
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Descuento (%)
              </span>
              <Input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={form.discountPercentage}
                onChange={(event) =>
                  setForm({ ...form, discountPercentage: event.target.value })
                }
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Descripción corta *
              </span>
              <Input
                required
                value={form.shortDescription}
                onChange={(event) =>
                  setForm({ ...form, shortDescription: event.target.value })
                }
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Descripción completa
              </span>
              <textarea
                rows={4}
                value={form.fullDescription}
                onChange={(event) =>
                  setForm({ ...form, fullDescription: event.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                URL de imagen
              </span>
              <Input
                value={form.imageUrl}
                onChange={(event) =>
                  setForm({ ...form, imageUrl: event.target.value })
                }
                placeholder="https://..."
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Notas de vigencia
              </span>
              <Input
                value={form.validityNotes}
                onChange={(event) =>
                  setForm({ ...form, validityNotes: event.target.value })
                }
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Inicio
              </span>
              <Input
                type="date"
                value={form.startDate}
                onChange={(event) =>
                  setForm({ ...form, startDate: event.target.value })
                }
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Fin
              </span>
              <Input
                type="date"
                value={form.endDate}
                onChange={(event) =>
                  setForm({ ...form, endDate: event.target.value })
                }
              />
            </label>
            <div className="flex items-center gap-4 sm:col-span-2">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(event) =>
                    setForm({ ...form, isActive: event.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                Activa
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.isFeatured}
                  onChange={(event) =>
                    setForm({ ...form, isFeatured: event.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                Destacada
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
