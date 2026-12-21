'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { FileClock, Loader2, RefreshCw, Search } from 'lucide-react';
import { api } from '@/lib/api/client';
import { formatDate } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Alert } from '@/components/ui/alert';
import { Modal } from '@/components/ui/modal';

interface AuditUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
}

interface AuditEntry {
  id: string;
  userId: string;
  action: string;
  entity: string;
  entityId: string | null;
  oldData: unknown;
  newData: unknown;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  user: AuditUser;
}

interface AuditMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const ACTIONS = [
  'CREATE',
  'UPDATE',
  'DELETE',
  'DEACTIVATE',
  'LOGIN',
  'LOGOUT',
  'CANCEL',
  'SIGN',
  'DISPENSE',
  'OPEN',
  'CLOSE',
  'EXPORT',
  'QUEUE_CALL',
  'CHECK_IN',
  'OTHER',
];

const ACTION_LABELS: Record<string, string> = {
  CREATE: 'Creación',
  UPDATE: 'Actualización',
  DELETE: 'Eliminación',
  DEACTIVATE: 'Desactivación',
  LOGIN: 'Inicio de sesión',
  LOGOUT: 'Cierre de sesión',
  CANCEL: 'Cancelación',
  SIGN: 'Firma',
  DISPENSE: 'Dispensación',
  OPEN: 'Apertura',
  CLOSE: 'Cierre',
  EXPORT: 'Exportación',
  QUEUE_CALL: 'Llamado de cola',
  CHECK_IN: 'Check-in',
  OTHER: 'Otro',
};

const ENTITY_LABELS: Record<string, string> = {
  Patient: 'Paciente',
  User: 'Usuario',
  UserProfile: 'Perfil',
  Appointment: 'Cita',
  QueueEntry: 'Cola OPD',
  MedicalRecord: 'Historia clínica',
  Prescription: 'Receta',
  Document: 'Documento',
  LabOrder: 'Orden de laboratorio',
  LabExamType: 'Examen de laboratorio',
  ImagingOrder: 'Orden de imagenología',
  ImagingStudyType: 'Estudio de imagenología',
  ServiceOrder: 'Orden de servicio',
  ServiceCatalogItem: 'Servicio',
  PaymentReceipt: 'Recibo',
  CashVoucher: 'Vale de caja',
  CashSession: 'Sesión de caja',
  JournalEntry: 'Asiento contable',
  FiscalPeriod: 'Período fiscal',
  FiscalYear: 'Gestión fiscal',
  AccountsReceivable: 'Cuenta por cobrar',
  AccountsPayable: 'Cuenta por pagar',
  Product: 'Producto',
  ProductBatch: 'Lote',
  InventoryMovement: 'Movimiento de inventario',
  Inventory: 'Inventario',
  Supplier: 'Proveedor',
  Account: 'Cuenta contable',
  AccountingMapping: 'Mapeo contable',
  Specialty: 'Especialidad',
  ConsultationRoom: 'Consultorio',
  NewsArticle: 'Noticia',
  Promotion: 'Promoción',
  ContactMessage: 'Contacto del sitio',
  PurchaseOrder: 'Orden de compra',
  InventoryCount: 'Conteo de inventario',
};

const EMPTY_FILTERS = {
  search: '',
  action: '',
  entity: '',
  startDate: '',
  endDate: '',
};

function actionTone(
  action: string,
): 'slate' | 'blue' | 'green' | 'amber' | 'red' | 'purple' {
  if (action === 'CREATE') return 'green';
  if (action === 'UPDATE' || action === 'SIGN' || action === 'DISPENSE') return 'blue';
  if (['DELETE', 'DEACTIVATE', 'CANCEL', 'CLOSE'].includes(action)) return 'red';
  if (['EXPORT', 'OPEN', 'CHECK_IN', 'QUEUE_CALL'].includes(action)) return 'amber';
  if (['LOGIN', 'LOGOUT'].includes(action)) return 'purple';
  return 'slate';
}

function formatJson(value: unknown) {
  if (value === null || value === undefined) return '—';
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export default function AuditPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [meta, setMeta] = useState<AuditMeta>({
    total: 0,
    page: 1,
    limit: 25,
    totalPages: 1,
  });
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [applied, setApplied] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<AuditEntry | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string | number> = { page, limit: 25 };
      if (applied.search.trim()) params.search = applied.search.trim();
      if (applied.action) params.action = applied.action;
      if (applied.entity.trim()) params.entity = applied.entity.trim();
      if (applied.startDate) params.startDate = applied.startDate;
      if (applied.endDate) params.endDate = applied.endDate;
      const response = await api.audit.list(params);
      setEntries((response.data ?? []) as AuditEntry[]);
      const responseMeta = (
        response as unknown as { meta?: AuditMeta }
      ).meta;
      setMeta(
        responseMeta ?? {
          total: 0,
          page,
          limit: 25,
          totalPages: 1,
        },
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el registro de auditoría',
      );
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [page, applied]);

  useEffect(() => {
    void load();
  }, [load]);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setApplied({ ...filters });
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setPage(1);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <FileClock className="h-6 w-6 text-primary-600" />
            Auditoría
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Trazabilidad de acciones sensibles registradas en la clínica.
          </p>
        </div>
        <Button variant="secondary" onClick={() => void load()}>
          <RefreshCw className="h-4 w-4" /> Actualizar
        </Button>
      </div>

      <form
        onSubmit={onSubmit}
        className="grid gap-2 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-2 xl:grid-cols-6"
      >
        <div className="relative xl:col-span-2">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={filters.search}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                search: event.target.value,
              }))
            }
            placeholder="Buscar entidad, acción, ID, usuario o IP..."
            className="pl-9"
          />
        </div>
        <Select
          value={filters.action}
          onChange={(event) =>
            setFilters((current) => ({
              ...current,
              action: event.target.value,
            }))
          }
          aria-label="Filtrar por acción"
        >
          <option value="">Todas las acciones</option>
          {ACTIONS.map((action) => (
            <option key={action} value={action}>
              {ACTION_LABELS[action] ?? action}
            </option>
          ))}
        </Select>
        <Input
          value={filters.entity}
          onChange={(event) =>
            setFilters((current) => ({
              ...current,
              entity: event.target.value,
            }))
          }
          placeholder="Entidad (ej. Patient)"
          aria-label="Filtrar por entidad"
        />
        <Input
          type="date"
          value={filters.startDate}
          onChange={(event) =>
            setFilters((current) => ({
              ...current,
              startDate: event.target.value,
            }))
          }
          aria-label="Desde"
        />
        <Input
          type="date"
          value={filters.endDate}
          onChange={(event) =>
            setFilters((current) => ({
              ...current,
              endDate: event.target.value,
            }))
          }
          aria-label="Hasta"
        />
        <div className="flex gap-2 xl:col-span-6 xl:justify-end">
          <Button type="button" variant="secondary" onClick={clearFilters}>
            Limpiar
          </Button>
          <Button type="submit">
            <Search className="h-4 w-4" /> Buscar
          </Button>
        </div>
      </form>

      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3 font-semibold">Fecha</th>
              <th className="px-4 py-3 font-semibold">Usuario</th>
              <th className="px-4 py-3 font-semibold">Acción</th>
              <th className="px-4 py-3 font-semibold">Entidad</th>
              <th className="px-4 py-3 font-semibold">Registro</th>
              <th className="px-4 py-3 font-semibold">IP</th>
              <th className="px-4 py-3 text-right font-semibold"></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" /> Cargando...
                  </span>
                </td>
              </tr>
            ) : entries.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  No hay registros para los filtros seleccionados.
                </td>
              </tr>
            ) : (
              entries.map((entry) => (
                <tr
                  key={entry.id}
                  className="border-t border-slate-100 hover:bg-slate-50"
                >
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                    {formatDate(entry.createdAt, true)}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">
                      {entry.user
                        ? `${entry.user.firstName} ${entry.user.lastName}`.trim()
                        : entry.userId}
                    </p>
                    <p className="text-xs text-slate-500">
                      {entry.user?.email} · {entry.user?.role}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={actionTone(entry.action)}>
                      {ACTION_LABELS[entry.action] ?? entry.action}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {ENTITY_LABELS[entry.entity] ?? entry.entity}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    {entry.entityId ? entry.entityId.slice(0, 12) : '—'}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    {entry.ipAddress ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setDetail(entry)}
                    >
                      Ver detalle
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
        <span>
          {meta.total} registro(s) · Página {meta.page} de {Math.max(1, meta.totalPages)}
        </span>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={page <= 1 || loading}
          >
            Anterior
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setPage((current) => current + 1)}
            disabled={page >= meta.totalPages || loading}
          >
            Siguiente
          </Button>
        </div>
      </div>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title="Detalle de auditoría"
        size="lg"
      >
        {detail ? (
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
              <Info label="Fecha" value={formatDate(detail.createdAt, true)} />
              <Info
                label="Usuario"
                value={`${detail.user?.firstName ?? ''} ${detail.user?.lastName ?? ''}`.trim()}
              />
              <Info label="Email" value={detail.user?.email ?? detail.userId} />
              <Info label="Rol" value={detail.user?.role ?? '—'} />
              <Info
                label="Acción"
                value={ACTION_LABELS[detail.action] ?? detail.action}
              />
              <Info
                label="Entidad"
                value={ENTITY_LABELS[detail.entity] ?? detail.entity}
              />
              <Info label="ID" value={detail.entityId ?? '—'} />
              <Info label="IP" value={detail.ipAddress ?? '—'} />
            </div>
            {detail.userAgent ? (
              <p className="break-all text-xs text-slate-500">
                User-Agent: {detail.userAgent}
              </p>
            ) : null}
            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Datos anteriores
                </h3>
                <pre className="max-h-72 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-3 text-xs text-slate-100">
                  {formatJson(detail.oldData)}
                </pre>
              </div>
              <div>
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Datos nuevos
                </h3>
                <pre className="max-h-72 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-3 text-xs text-slate-100">
                  {formatJson(detail.newData)}
                </pre>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="break-all font-medium text-slate-900">{value || '—'}</p>
    </div>
  );
}
