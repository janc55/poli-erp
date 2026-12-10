'use client';

import { useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api/client';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';

type ServiceArea =
  | 'LABORATORY'
  | 'IMAGING'
  | 'CONSULTATION'
  | 'PROCEDURE'
  | 'OTHER';

interface ServiceItem {
  id: string;
  code: string;
  area: ServiceArea;
  name: string;
  description?: string | null;
  price: string | number;
  isActive: boolean;
}

interface FormState {
  area: ServiceArea;
  name: string;
  description: string;
  price: string;
}

const AREA_OPTIONS: Array<{
  value: ServiceArea;
  label: string;
  prefix: string;
}> = [
  { value: 'LABORATORY', label: 'Laboratorio', prefix: 'LAB' },
  { value: 'IMAGING', label: 'Imagenología', prefix: 'IMG' },
  { value: 'CONSULTATION', label: 'Consulta', prefix: 'CON' },
  { value: 'PROCEDURE', label: 'Procedimientos', prefix: 'PRO' },
  { value: 'OTHER', label: 'Otros servicios', prefix: 'OTR' },
];

const AREA_LABELS: Record<ServiceArea, string> = Object.fromEntries(
  AREA_OPTIONS.map((option) => [option.value, option.label]),
) as Record<ServiceArea, string>;

const AREA_STYLES: Record<ServiceArea, string> = {
  LABORATORY: 'bg-blue-100 text-blue-700',
  IMAGING: 'bg-purple-100 text-purple-700',
  CONSULTATION: 'bg-green-100 text-green-700',
  PROCEDURE: 'bg-amber-100 text-amber-700',
  OTHER: 'bg-slate-100 text-slate-600',
};

const EMPTY_FORM: FormState = {
  area: 'CONSULTATION',
  name: '',
  description: '',
  price: '',
};

export function ServicesTab() {
  const [items, setItems] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceItem | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const response = await api.serviceCatalog.list({ limit: 100, status: 'all' });
      setItems((response.data ?? []) as ServiceItem[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los servicios');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter((item) => {
      if (areaFilter && item.area !== areaFilter) return false;
      if (!term) return true;
      return (
        item.name.toLowerCase().includes(term) ||
        item.code.toLowerCase().includes(term)
      );
    });
  }, [items, search, areaFilter]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setError('');
    setOpen(true);
  }

  function openEdit(item: ServiceItem) {
    setEditing(item);
    setForm({
      area: item.area,
      name: item.name,
      description: item.description ?? '',
      price: String(item.price),
    });
    setError('');
    setOpen(true);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    const price = Number(form.price);
    if (!Number.isFinite(price) || price <= 0) {
      setError('El precio debe ser un número mayor que cero.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await api.serviceCatalog.update(editing.id, {
          name: form.name.trim(),
          description: form.description.trim() || undefined,
          price,
        });
      } else {
        await api.serviceCatalog.create({
          area: form.area,
          name: form.name.trim(),
          description: form.description.trim() || undefined,
          price,
        });
      }
      setOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  }

  async function deactivate(item: ServiceItem) {
    if (!window.confirm(`¿Desactivar el servicio "${item.name}"?`)) return;
    try {
      await api.serviceCatalog.deactivate(item.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo desactivar');
    }
  }

  async function activate(item: ServiceItem) {
    try {
      await api.serviceCatalog.activate(item.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo activar');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por nombre o código..."
            className="w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
          <select
            value={areaFilter}
            onChange={(event) => setAreaFilter(event.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
          >
            <option value="">Todas las áreas</option>
            {AREA_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <Button onClick={openCreate}>+ Nuevo servicio</Button>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3 text-left">Código</th>
              <th className="px-4 py-3 text-left">Área</th>
              <th className="px-4 py-3 text-left">Nombre</th>
              <th className="px-4 py-3 text-right">Precio</th>
              <th className="px-4 py-3 text-left">Estado</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  Cargando…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No hay servicios registrados.
                </td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{item.code}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-medium ${
                        AREA_STYLES[item.area] ?? AREA_STYLES.OTHER
                      }`}
                    >
                      {AREA_LABELS[item.area] ?? item.area}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">{item.name}</td>
                  <td className="px-4 py-3 text-right text-slate-700">
                    {Number(item.price).toFixed(2)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-medium ${
                        item.isActive
                          ? 'bg-green-100 text-green-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {item.isActive ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      <Button variant="secondary" size="sm" onClick={() => openEdit(item)}>
                        Editar
                      </Button>
                      {item.isActive ? (
                        <Button variant="danger" size="sm" onClick={() => deactivate(item)}>
                          Desactivar
                        </Button>
                      ) : (
                        <Button variant="secondary" size="sm" onClick={() => activate(item)}>
                          Activar
                        </Button>
                      )}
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
        title={editing ? 'Editar servicio' : 'Nuevo servicio'}
      >
        <form onSubmit={submit} className="space-y-4">
          {error ? <Alert tone="error">{error}</Alert> : null}
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">Área *</span>
            <select
              required
              disabled={Boolean(editing)}
              value={form.area}
              onChange={(event) =>
                setForm({ ...form, area: event.target.value as ServiceArea })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-500"
            >
              {AREA_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label} ({option.prefix})
                </option>
              ))}
            </select>
            {editing ? (
              <span className="mt-1 block text-xs text-slate-500">
                El área y el código no se pueden cambiar.
              </span>
            ) : null}
          </label>

          {editing ? (
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Código
              </span>
              <Input value={editing.code} disabled />
            </label>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-600">
              El código se generará automáticamente con el prefijo del área, por
              ejemplo <span className="font-mono font-medium">LAB-7K2M9Q</span>.
            </div>
          )}

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">Nombre *</span>
            <Input
              required
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="Consulta Medicina General"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">Precio *</span>
            <Input
              required
              type="number"
              min="0.01"
              step="0.01"
              value={form.price}
              onChange={(event) => setForm({ ...form, price: event.target.value })}
              placeholder="1500.00"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">Descripción</span>
            <Input
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder="Opcional"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>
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
