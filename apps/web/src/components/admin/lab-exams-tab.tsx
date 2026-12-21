'use client';

import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api/client';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { CatalogExcelImport } from '@/components/admin/catalog-excel-import';
import { LabExamType, LabValueType } from '@/lib/lab';

interface AnalyteForm {
  code: string;
  name: string;
  unit: string;
  valueType: LabValueType;
  options: string;
  referenceMin: string;
  referenceMax: string;
  referenceText: string;
  criticalMin: string;
  criticalMax: string;
}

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
  loincCode: string;
  category: string;
  sampleType: string;
  method: string;
  price: string;
  turnaroundHours: string;
  requiresMedicalOrder: boolean;
  analytes: AnalyteForm[];
  supplies: SupplyForm[];
}

const VALUE_TYPES: Array<{ value: LabValueType; label: string }> = [
  { value: 'NUMBER', label: 'Número' },
  { value: 'TEXT', label: 'Texto' },
  { value: 'SELECT', label: 'Selección' },
  { value: 'BOOLEAN', label: 'Sí / No' },
];

const EMPTY_ANALYTE: AnalyteForm = {
  code: '',
  name: '',
  unit: '',
  valueType: 'NUMBER',
  options: '',
  referenceMin: '',
  referenceMax: '',
  referenceText: '',
  criticalMin: '',
  criticalMax: '',
};

const EMPTY_FORM: FormState = {
  name: '',
  loincCode: '',
  category: '',
  sampleType: '',
  method: '',
  price: '',
  turnaroundHours: '',
  requiresMedicalOrder: true,
  analytes: [{ ...EMPTY_ANALYTE }],
  supplies: [],
};

function numberOrUndefined(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function analyteToForm(analyte: LabExamType['analytes'][number]): AnalyteForm {
  return {
    code: analyte.code,
    name: analyte.name,
    unit: analyte.unit ?? '',
    valueType: analyte.valueType ?? 'NUMBER',
    options: Array.isArray(analyte.options) ? analyte.options.join(', ') : '',
    referenceMin:
      analyte.referenceMin !== null && analyte.referenceMin !== undefined
        ? String(analyte.referenceMin)
        : '',
    referenceMax:
      analyte.referenceMax !== null && analyte.referenceMax !== undefined
        ? String(analyte.referenceMax)
        : '',
    referenceText: analyte.referenceText ?? '',
    criticalMin:
      analyte.criticalMin !== null && analyte.criticalMin !== undefined
        ? String(analyte.criticalMin)
        : '',
    criticalMax:
      analyte.criticalMax !== null && analyte.criticalMax !== undefined
        ? String(analyte.criticalMax)
        : '',
  };
}

function formAnalyteToPayload(analyte: AnalyteForm) {
  return {
    code: analyte.code.trim(),
    name: analyte.name.trim(),
    unit: analyte.unit.trim() || undefined,
    valueType: analyte.valueType,
    ...(analyte.valueType === 'SELECT'
      ? {
          options: analyte.options
            .split(',')
            .map((option) => option.trim())
            .filter(Boolean),
        }
      : {}),
    referenceMin: numberOrUndefined(analyte.referenceMin),
    referenceMax: numberOrUndefined(analyte.referenceMax),
    referenceText: analyte.referenceText.trim() || undefined,
    criticalMin: numberOrUndefined(analyte.criticalMin),
    criticalMax: numberOrUndefined(analyte.criticalMax),
  };
}

export function LabExamsTab() {
  const [items, setItems] = useState<LabExamType[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<LabExamType | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);
  const [products, setProducts] = useState<ProductOption[]>([]);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const response = await api.lab.examTypes(true);
      setItems((response.data ?? []) as LabExamType[]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron cargar los exámenes',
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
    if (!term) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(term) ||
        item.code.toLowerCase().includes(term) ||
        (item.category ?? '').toLowerCase().includes(term),
    );
  }, [items, search]);

  function openCreate() {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      analytes: [{ ...EMPTY_ANALYTE }],
      supplies: [],
    });
    setModalError('');
    setOpen(true);
  }

  function openEdit(item: LabExamType) {
    setEditing(item);
    setForm({
      name: item.name,
      loincCode: item.loincCode ?? '',
      category: item.category ?? '',
      sampleType: item.sampleType ?? '',
      method: item.method ?? '',
      price: String(item.price),
      turnaroundHours: item.turnaroundHours ? String(item.turnaroundHours) : '',
      requiresMedicalOrder: item.requiresMedicalOrder,
      analytes: item.analytes.map(analyteToForm),
      supplies: (item.supplies ?? []).map((supply) => ({
        productId: supply.productId,
        quantity: String(supply.quantity),
      })),
    });
    setModalError('');
    setOpen(true);
  }

  function updateAnalyte(index: number, patch: Partial<AnalyteForm>) {
    setForm((current) => ({
      ...current,
      analytes: current.analytes.map((analyte, i) =>
        i === index ? { ...analyte, ...patch } : analyte,
      ),
    }));
  }

  function addAnalyte() {
    setForm((current) => ({
      ...current,
      analytes: [...current.analytes, { ...EMPTY_ANALYTE }],
    }));
  }

  function removeAnalyte(index: number) {
    setForm((current) => ({
      ...current,
      analytes: current.analytes.filter((_, i) => i !== index),
    }));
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

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setModalError('');
    const price = Number(form.price);
    if (!form.name.trim()) {
      setModalError('El nombre del examen es obligatorio.');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setModalError('El precio debe ser un número válido.');
      return;
    }
    if (form.analytes.length === 0) {
      setModalError('Agrega al menos un analito.');
      return;
    }
    const incomplete = form.analytes.find(
      (analyte) => !analyte.code.trim() || !analyte.name.trim(),
    );
    if (incomplete) {
      setModalError('Cada analito debe tener código y nombre.');
      return;
    }
    if (form.supplies.some((supply) => !supply.productId)) {
      setModalError('Selecciona el producto de cada insumo.');
      return;
    }
    const supplyQuantities = form.supplies.map((supply) =>
      Number(supply.quantity),
    );
    if (
      supplyQuantities.some(
        (quantity) => !Number.isInteger(quantity) || quantity < 1,
      )
    ) {
      setModalError('La cantidad de cada insumo debe ser un entero mayor que cero.');
      return;
    }

    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      loincCode: form.loincCode.trim() || undefined,
      category: form.category.trim() || undefined,
      sampleType: form.sampleType.trim() || undefined,
      method: form.method.trim() || undefined,
      price,
      turnaroundHours: numberOrUndefined(form.turnaroundHours),
      requiresMedicalOrder: form.requiresMedicalOrder,
    };
    const analytesChanged =
      !editing ||
      JSON.stringify(form.analytes) !==
        JSON.stringify(editing.analytes.map(analyteToForm));
    if (analytesChanged) {
      payload.analytes = form.analytes.map(formAnalyteToPayload);
    }
    const suppliesPayload = form.supplies.map((supply) => ({
      productId: supply.productId,
      quantity: Number(supply.quantity),
    }));
    const suppliesChanged =
      !editing ||
      JSON.stringify(form.supplies) !==
        JSON.stringify(
          (editing.supplies ?? []).map((supply) => ({
            productId: supply.productId,
            quantity: String(supply.quantity),
          })),
        );
    if (suppliesChanged) {
      payload.supplies = suppliesPayload;
    }

    setSaving(true);
    try {
      if (editing) {
        await api.lab.updateExamType(editing.id, payload);
      } else {
        await api.lab.createExamType(payload);
      }
      setOpen(false);
      await load();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'No se pudo guardar el examen',
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(item: LabExamType) {
    const action = item.isActive ? 'Desactivar' : 'Activar';
    if (!window.confirm(`${action} el examen "${item.name}"?`)) return;
    try {
      if (item.isActive) {
        await api.lab.deactivateExamType(item.id);
      } else {
        await api.lab.activateExamType(item.id);
      }
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo cambiar el estado',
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
          placeholder="Buscar por nombre, código o categoría..."
          className="w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
        />
        <div className="flex flex-wrap gap-2">
          <CatalogExcelImport
            title="Importar exámenes de laboratorio desde Excel"
            templatePath="/lab-orders/exam-types/import-template"
            templateFilename="plantilla-examenes-laboratorio.xlsx"
            columns={[
              'Nombre',
              'Categoría',
              'Tipo de muestra',
              'Método',
              'Precio (Bs)',
              'Tiempo de entrega (horas)',
              'Requiere orden médica',
              'Código LOINC',
            ]}
            notes={[
              'Obligatorias: Nombre y Precio (Bs).',
              'Requiere orden médica acepta Sí o No; si queda vacío se asume Sí.',
              'Si el examen ya existe (mismo nombre), se actualizan sus datos básicos y se conservan analitos e insumos.',
              'Los exámenes nuevos se crean con un analito genérico “Resultado” para usarse de inmediato; puedes editarlo antes de registrar órdenes.',
            ]}
            importFile={(formData) => api.lab.importExamTypes(formData)}
            onImported={load}
          />
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Nuevo examen
          </Button>
        </div>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3 text-left">Código</th>
              <th className="px-4 py-3 text-left">Examen</th>
              <th className="px-4 py-3 text-left">Categoría</th>
              <th className="px-4 py-3 text-left">Muestra</th>
              <th className="px-4 py-3 text-right">Precio</th>
              <th className="px-4 py-3 text-left">Orden médica</th>
              <th className="px-4 py-3 text-left">Estado</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                  Cargando…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                  No hay exámenes registrados.
                </td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">
                    {item.code}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{item.name}</p>
                    <p className="text-xs text-slate-500">
                      {item.analytes.length} analito(s)
                      {(item.supplies?.length ?? 0) > 0
                        ? ` · ${item.supplies?.length} insumo(s)`
                        : ''}
                      {item.serviceCatalogItem
                        ? ` · ${item.serviceCatalogItem.code}`
                        : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {item.category ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {item.sampleType ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-700">
                    {Number(item.price).toFixed(2)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        item.requiresMedicalOrder
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-green-100 text-green-700'
                      }`}
                    >
                      {item.requiresMedicalOrder ? 'Requerida' : 'No requerida'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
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
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openEdit(item)}
                      >
                        Editar
                      </Button>
                      <Button
                        variant={item.isActive ? 'danger' : 'secondary'}
                        size="sm"
                        onClick={() => void toggleActive(item)}
                      >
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
        title={editing ? 'Editar examen de laboratorio' : 'Nuevo examen de laboratorio'}
        size="xl"
      >
        <form onSubmit={submit} className="space-y-4">
          {modalError ? <Alert tone="error">{modalError}</Alert> : null}
          {editing ? (
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Código: <span className="font-mono">{editing.code}</span>
              {editing.serviceCatalogItem
                ? ` · Servicio: ${editing.serviceCatalogItem.code}`
                : ''}
              . El código y el ítem de facturación se generan automáticamente.
            </div>
          ) : (
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Al guardar se generan automáticamente el código del examen y el
              ítem de facturación del área de laboratorio.
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Nombre *
              </span>
              <Input
                required
                value={form.name}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
                placeholder="Hemograma completo"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Categoría
              </span>
              <Input
                value={form.category}
                onChange={(event) =>
                  setForm({ ...form, category: event.target.value })
                }
                placeholder="Hematología"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Tipo de muestra
              </span>
              <Input
                value={form.sampleType}
                onChange={(event) =>
                  setForm({ ...form, sampleType: event.target.value })
                }
                placeholder="SANGRE_ENTERA, SUERO, ORINA"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Método
              </span>
              <Input
                value={form.method}
                onChange={(event) =>
                  setForm({ ...form, method: event.target.value })
                }
                placeholder="Automatizado"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Código LOINC (opcional)
              </span>
              <Input
                value={form.loincCode}
                onChange={(event) =>
                  setForm({ ...form, loincCode: event.target.value })
                }
                placeholder="58410-2"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Precio *
              </span>
              <Input
                required
                type="number"
                min="0"
                step="0.01"
                value={form.price}
                onChange={(event) =>
                  setForm({ ...form, price: event.target.value })
                }
                placeholder="80.00"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Horas de entrega
              </span>
              <Input
                type="number"
                min="0"
                value={form.turnaroundHours}
                onChange={(event) =>
                  setForm({ ...form, turnaroundHours: event.target.value })
                }
                placeholder="4"
              />
            </label>
            <label className="flex items-center gap-2 sm:col-span-2">
              <input
                type="checkbox"
                checked={form.requiresMedicalOrder}
                onChange={(event) =>
                  setForm({
                    ...form,
                    requiresMedicalOrder: event.target.checked,
                  })
                }
                className="h-4 w-4 rounded border-slate-300"
              />
              <span className="text-sm text-slate-700">
                Requiere orden médica para poder solicitarse
              </span>
            </label>
          </div>

          <div className="space-y-3 border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold text-slate-900">Analitos</h4>
                <p className="text-xs text-slate-500">
                  Define los resultados, unidades y rangos de referencia.
                </p>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={addAnalyte}>
                <Plus className="h-3.5 w-3.5" /> Analito
              </Button>
            </div>

            {form.analytes.map((analyte, index) => (
              <div
                key={index}
                className="rounded-lg border border-slate-200 bg-slate-50/60 p-3"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">
                    Analito {index + 1}
                  </span>
                  {form.analytes.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => removeAnalyte(index)}
                      className="rounded p-1 text-red-500 hover:bg-red-50"
                      title="Quitar analito"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <Input
                    required
                    value={analyte.code}
                    onChange={(event) =>
                      updateAnalyte(index, { code: event.target.value })
                    }
                    placeholder="Código (GLU)"
                  />
                  <Input
                    required
                    value={analyte.name}
                    onChange={(event) =>
                      updateAnalyte(index, { name: event.target.value })
                    }
                    placeholder="Nombre (Glucosa)"
                  />
                  <Input
                    value={analyte.unit}
                    onChange={(event) =>
                      updateAnalyte(index, { unit: event.target.value })
                    }
                    placeholder="Unidad (mg/dL)"
                  />
                  <select
                    value={analyte.valueType}
                    onChange={(event) =>
                      updateAnalyte(index, {
                        valueType: event.target.value as LabValueType,
                      })
                    }
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {VALUE_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                  <Input
                    type="number"
                    step="any"
                    value={analyte.referenceMin}
                    onChange={(event) =>
                      updateAnalyte(index, { referenceMin: event.target.value })
                    }
                    placeholder="Ref. mín."
                  />
                  <Input
                    type="number"
                    step="any"
                    value={analyte.referenceMax}
                    onChange={(event) =>
                      updateAnalyte(index, { referenceMax: event.target.value })
                    }
                    placeholder="Ref. máx."
                  />
                  <Input
                    type="number"
                    step="any"
                    value={analyte.criticalMin}
                    onChange={(event) =>
                      updateAnalyte(index, { criticalMin: event.target.value })
                    }
                    placeholder="Crítico mín."
                  />
                  <Input
                    type="number"
                    step="any"
                    value={analyte.criticalMax}
                    onChange={(event) =>
                      updateAnalyte(index, { criticalMax: event.target.value })
                    }
                    placeholder="Crítico máx."
                  />
                  <Input
                    value={analyte.referenceText}
                    onChange={(event) =>
                      updateAnalyte(index, { referenceText: event.target.value })
                    }
                    placeholder="Referencia texto"
                  />
                  {analyte.valueType === 'SELECT' ? (
                    <div className="sm:col-span-3">
                      <Input
                        value={analyte.options}
                        onChange={(event) =>
                          updateAnalyte(index, { options: event.target.value })
                        }
                        placeholder="Opciones separadas por coma: Negativo, Trazas, Positivo"
                      />
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-3 border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold text-slate-900">
                  Insumos / reactivos
                </h4>
                <p className="text-xs text-slate-500">
                  Se descuentan del inventario al tomar la muestra.
                </p>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={addSupply}>
                <Plus className="h-3.5 w-3.5" /> Insumo
              </Button>
            </div>
            {form.supplies.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                Sin insumos asociados. El examen no descuenta inventario.
              </p>
            ) : (
              form.supplies.map((supply, index) => (
                <div
                  key={index}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-2"
                >
                  <select
                    value={supply.productId}
                    onChange={(event) =>
                      updateSupply(index, { productId: event.target.value })
                    }
                    className="min-w-[260px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Seleccionar insumo...</option>
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name} ({product.unit}) · Stock {product.stock}
                      </option>
                    ))}
                  </select>
                  <Input
                    type="number"
                    min="1"
                    step="1"
                    value={supply.quantity}
                    onChange={(event) =>
                      updateSupply(index, { quantity: event.target.value })
                    }
                    className="w-24"
                    title="Cantidad por examen"
                  />
                  <button
                    type="button"
                    onClick={() => removeSupply(index)}
                    className="rounded p-1.5 text-red-500 hover:bg-red-50"
                    title="Quitar insumo"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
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
