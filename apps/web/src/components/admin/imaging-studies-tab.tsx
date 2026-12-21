'use client';

import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api/client';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { CatalogExcelImport } from '@/components/admin/catalog-excel-import';
import {
  IMAGING_MODALITY_LABELS,
  IMAGING_MODALITY_OPTIONS,
  ImagingModality,
  ImagingStudyType,
} from '@/lib/imaging';

interface SupplyForm {
  productId: string;
  quantity: string;
}

interface ProductOption {
  id: string;
  code: string;
  name: string;
  unit: string;
  stock: number;
}

interface FormState {
  name: string;
  modality: ImagingModality;
  category: string;
  bodyPart: string;
  description: string;
  preparationInstructions: string;
  price: string;
  durationMinutes: string;
  turnaroundHours: string;
  requiresMedicalOrder: boolean;
  requiresContrast: boolean;
  requiresPregnancyCheck: boolean;
  supplies: SupplyForm[];
}

const EMPTY_FORM: FormState = {
  name: '',
  modality: 'X_RAY',
  category: '',
  bodyPart: '',
  description: '',
  preparationInstructions: '',
  price: '',
  durationMinutes: '',
  turnaroundHours: '',
  requiresMedicalOrder: true,
  requiresContrast: false,
  requiresPregnancyCheck: false,
  supplies: [],
};

function numberOrUndefined(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function studyToForm(study: ImagingStudyType): FormState {
  return {
    name: study.name,
    modality: study.modality,
    category: study.category ?? '',
    bodyPart: study.bodyPart ?? '',
    description: study.description ?? '',
    preparationInstructions: study.preparationInstructions ?? '',
    price: String(study.price ?? ''),
    durationMinutes:
      study.durationMinutes !== null && study.durationMinutes !== undefined
        ? String(study.durationMinutes)
        : '',
    turnaroundHours:
      study.turnaroundHours !== null && study.turnaroundHours !== undefined
        ? String(study.turnaroundHours)
        : '',
    requiresMedicalOrder: study.requiresMedicalOrder,
    requiresContrast: study.requiresContrast,
    requiresPregnancyCheck: study.requiresPregnancyCheck,
    supplies: (study.supplies ?? []).map((supply) => ({
      productId: supply.productId,
      quantity: String(supply.quantity ?? 1),
    })),
  };
}

export function ImagingStudiesTab() {
  const [items, setItems] = useState<ImagingStudyType[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalityFilter, setModalityFilter] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ImagingStudyType | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);
  const [products, setProducts] = useState<ProductOption[]>([]);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const response = await api.imaging.studyTypes(true);
      setItems((response.data ?? []) as ImagingStudyType[]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron cargar los estudios',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    api.inventory
      .products({ limit: 100 })
      .then((response) =>
        setProducts((response.data ?? []) as unknown as ProductOption[]),
      )
      .catch(() => {});
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter((item) => {
      if (modalityFilter && item.modality !== modalityFilter) return false;
      if (!term) return true;
      return (
        item.name.toLowerCase().includes(term) ||
        item.code.toLowerCase().includes(term) ||
        (item.category ?? '').toLowerCase().includes(term) ||
        (item.bodyPart ?? '').toLowerCase().includes(term)
      );
    });
  }, [items, modalityFilter, search]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalError('');
    setOpen(true);
  }

  function openEdit(item: ImagingStudyType) {
    setEditing(item);
    setForm(studyToForm(item));
    setModalError('');
    setOpen(true);
  }

  function addSupply() {
    setForm((current) => ({
      ...current,
      supplies: [...current.supplies, { productId: '', quantity: '1' }],
    }));
  }

  function updateSupply(index: number, patch: Partial<SupplyForm>) {
    setForm((current) => ({
      ...current,
      supplies: current.supplies.map((supply, i) =>
        i === index ? { ...supply, ...patch } : supply,
      ),
    }));
  }

  function removeSupply(index: number) {
    setForm((current) => ({
      ...current,
      supplies: current.supplies.filter((_, i) => i !== index),
    }));
  }

  async function save() {
    setModalError('');
    if (!form.name.trim()) {
      setModalError('El nombre del estudio es obligatorio.');
      return;
    }
    const price = Number(form.price);
    if (!Number.isFinite(price) || price < 0) {
      setModalError('Ingrese un precio válido.');
      return;
    }
    const supplies = form.supplies
      .filter((supply) => supply.productId)
      .map((supply) => ({
        productId: supply.productId,
        quantity: Math.max(1, Number(supply.quantity) || 1),
      }));
    if (supplies.some((supply) => !Number.isInteger(supply.quantity))) {
      setModalError('La cantidad de insumos debe ser un entero mayor que cero.');
      return;
    }
    const payload = {
      name: form.name.trim(),
      modality: form.modality,
      category: form.category.trim() || undefined,
      bodyPart: form.bodyPart.trim() || undefined,
      description: form.description.trim() || undefined,
      preparationInstructions: form.preparationInstructions.trim() || undefined,
      price,
      durationMinutes: numberOrUndefined(form.durationMinutes),
      turnaroundHours: numberOrUndefined(form.turnaroundHours),
      requiresMedicalOrder: form.requiresMedicalOrder,
      requiresContrast: form.requiresContrast,
      requiresPregnancyCheck: form.requiresPregnancyCheck,
      supplies,
    };
    setSaving(true);
    try {
      if (editing) {
        await api.imaging.updateStudyType(editing.id, payload);
      } else {
        await api.imaging.createStudyType(payload);
      }
      setOpen(false);
      await load();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'No se pudo guardar el estudio',
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(item: ImagingStudyType) {
    setError('');
    try {
      if (item.isActive) {
        await api.imaging.deactivateStudyType(item.id);
      } else {
        await api.imaging.activateStudyType(item.id);
      }
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo actualizar el estado',
      );
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Catálogo de imagenología
          </h2>
          <p className="text-sm text-slate-500">
            Tomografía, ecografía y rayos X: precios, preparación, requisitos e
            insumos.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CatalogExcelImport
            title="Importar estudios de imagenología desde Excel"
            templatePath="/imaging-orders/study-types/import-template"
            templateFilename="plantilla-estudios-imagenologia.xlsx"
            columns={[
              'Nombre',
              'Modalidad',
              'Categoría',
              'Región / parte del cuerpo',
              'Precio (Bs)',
              'Duración (min)',
              'Tiempo de entrega (horas)',
              'Requiere orden médica',
              'Requiere contraste',
              'Control de embarazo',
              'Preparación',
              'Descripción',
            ]}
            notes={[
              'Obligatorias: Nombre y Precio (Bs).',
              'Modalidad acepta Rayos X, Ecografía, Tomografía, Resonancia magnética, Mamografía, Fluoroscopía u Otro; si se deja vacía se infiere por el nombre o categoría.',
              'Requiere orden médica acepta Sí o No (vacío = Sí); contraste y control de embarazo se asumen No si quedan vacíos.',
              'Si el estudio ya existe (mismo nombre), se actualizan sus datos básicos y se conservan los insumos configurados.',
            ]}
            importFile={(formData) => api.imaging.importStudyTypes(formData)}
            onImported={load}
          />
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Nuevo estudio
          </Button>
        </div>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar estudio, código o región..."
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
        />
        <select
          value={modalityFilter}
          onChange={(event) => setModalityFilter(event.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700"
        >
          <option value="">Todas las modalidades</option>
          {IMAGING_MODALITY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[920px] text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Estudio</th>
              <th className="px-4 py-3">Modalidad</th>
              <th className="px-4 py-3">Región</th>
              <th className="px-4 py-3 text-right">Precio</th>
              <th className="px-4 py-3">Requisitos</th>
              <th className="px-4 py-3">Insumos</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                  Cargando estudios...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                  No hay estudios para mostrar.
                </td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{item.name}</p>
                    <p className="text-xs text-slate-500">
                      {item.code}
                      {item.serviceCatalogItem
                        ? ` · Servicio ${item.serviceCatalogItem.code}`
                        : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {IMAGING_MODALITY_LABELS[item.modality] ?? item.modality}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {item.bodyPart ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-slate-900">
                    Bs {Number(item.price).toFixed(2)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {item.requiresMedicalOrder ? (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                          Orden médica
                        </span>
                      ) : (
                        <span className="rounded bg-green-100 px-1.5 py-0.5 text-[10px] font-medium text-green-700">
                          Directo
                        </span>
                      )}
                      {item.requiresContrast ? (
                        <span className="rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-medium text-purple-700">
                          Contraste
                        </span>
                      ) : null}
                      {item.requiresPregnancyCheck ? (
                        <span className="rounded bg-pink-100 px-1.5 py-0.5 text-[10px] font-medium text-pink-700">
                          Embarazo
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {item.supplies?.length
                      ? item.supplies
                          .map(
                            (supply) =>
                              `${supply.product?.name ?? 'Insumo'} ×${supply.quantity}`,
                          )
                          .join(', ')
                      : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        item.isActive
                          ? 'rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700'
                          : 'rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600'
                      }
                    >
                      {item.isActive ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="secondary" onClick={() => openEdit(item)}>
                        Editar
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => void toggleActive(item)}>
                        {item.isActive ? 'Desactivar' : 'Activar'}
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
        title={editing ? 'Editar estudio de imagenología' : 'Nuevo estudio de imagenología'}
        size="lg"
      >
        <div className="space-y-4">
          {modalError ? <Alert tone="error">{modalError}</Alert> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Nombre del estudio *
              </span>
              <Input
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder="Ej. Tomografía de tórax simple"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Modalidad
              </span>
              <select
                value={form.modality}
                onChange={(event) =>
                  setForm({ ...form, modality: event.target.value as ImagingModality })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {IMAGING_MODALITY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Precio (Bs) *
              </span>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.price}
                onChange={(event) => setForm({ ...form, price: event.target.value })}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Categoría
              </span>
              <Input
                value={form.category}
                onChange={(event) => setForm({ ...form, category: event.target.value })}
                placeholder="Tomografía, Ecografía, Rayos X..."
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Región / parte del cuerpo
              </span>
              <Input
                value={form.bodyPart}
                onChange={(event) => setForm({ ...form, bodyPart: event.target.value })}
                placeholder="Tórax, abdomen, rodilla..."
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Duración estimada (min)
              </span>
              <Input
                type="number"
                min="0"
                value={form.durationMinutes}
                onChange={(event) =>
                  setForm({ ...form, durationMinutes: event.target.value })
                }
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Tiempo de entrega (horas)
              </span>
              <Input
                type="number"
                min="0"
                value={form.turnaroundHours}
                onChange={(event) =>
                  setForm({ ...form, turnaroundHours: event.target.value })
                }
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Descripción
              </span>
              <textarea
                rows={2}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Indicaciones de preparación
              </span>
              <textarea
                rows={2}
                value={form.preparationInstructions}
                onChange={(event) =>
                  setForm({ ...form, preparationInstructions: event.target.value })
                }
                placeholder="Ayuno, vejiga llena, retirar objetos metálicos..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.requiresMedicalOrder}
                onChange={(event) =>
                  setForm({ ...form, requiresMedicalOrder: event.target.checked })
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300"
              />
              Requiere orden médica
            </label>
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.requiresContrast}
                onChange={(event) =>
                  setForm({ ...form, requiresContrast: event.target.checked })
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300"
              />
              Requiere contraste
            </label>
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.requiresPregnancyCheck}
                onChange={(event) =>
                  setForm({ ...form, requiresPregnancyCheck: event.target.checked })
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300"
              />
              Control de embarazo
            </label>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">
                Insumos a consumir al realizar el estudio
              </span>
              <Button size="sm" variant="secondary" onClick={addSupply}>
                <Plus className="h-3.5 w-3.5" /> Agregar
              </Button>
            </div>
            {form.supplies.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                Sin insumos configurados.
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {form.supplies.map((supply, index) => (
                  <div key={index} className="flex gap-2">
                    <select
                      value={supply.productId}
                      onChange={(event) =>
                        updateSupply(index, { productId: event.target.value })
                      }
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="">Seleccionar insumo...</option>
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.code} · {product.name} (stock {product.stock}{' '}
                          {product.unit})
                        </option>
                      ))}
                    </select>
                    <Input
                      type="number"
                      min="1"
                      value={supply.quantity}
                      onChange={(event) =>
                        updateSupply(index, { quantity: event.target.value })
                      }
                      className="w-20"
                    />
                    <button
                      type="button"
                      onClick={() => removeSupply(index)}
                      className="rounded p-2 text-red-600 hover:bg-red-50"
                      aria-label="Quitar insumo"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={() => void save()} disabled={saving}>
              {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Crear estudio'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
