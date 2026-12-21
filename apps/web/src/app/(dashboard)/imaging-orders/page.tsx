'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Clock,
  Eye,
  Plus,
  Printer,
  RefreshCw,
  ScanLine,
  Search,
} from 'lucide-react';
import { api, downloadFile } from '@/lib/api/client';
import { useAuth } from '@/hooks/useAuth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  IMAGING_MODALITY_LABELS,
  IMAGING_MODALITY_OPTIONS,
  IMAGING_PRIORITY_LABELS,
  IMAGING_SOURCE_LABELS,
  IMAGING_STATUS_LABELS,
  ImagingOrder,
  imagingOrderPatientName,
  imagingPaymentInfo,
  imagingStatusColor,
} from '@/lib/imaging';
import {
  IMAGING_PROCESS_ROLES,
  IMAGING_REQUEST_ROLES,
  hasAnyRole,
} from '@/lib/roles';

const STATUS_TABS = [
  { value: '', label: 'Todas', countKey: 'all' },
  { value: 'REQUESTED', label: 'Pendientes de realizar', countKey: 'requested' },
  { value: 'IN_PROGRESS', label: 'En proceso', countKey: 'inProgress' },
  { value: 'COMPLETED', label: 'Completadas', countKey: 'completed' },
  { value: 'CANCELLED', label: 'Anuladas', countKey: 'cancelled' },
] as const;

export default function ImagingOrdersPage() {
  const { user } = useAuth();
  const canRequest = hasAnyRole(user?.role, IMAGING_REQUEST_ROLES);
  const canProcess = hasAnyRole(user?.role, IMAGING_PROCESS_ROLES);
  const [orders, setOrders] = useState<ImagingOrder[]>([]);
  const [summary, setSummary] = useState<Record<string, number>>({
    all: 0,
    requested: 0,
    inProgress: 0,
    completed: 0,
    cancelled: 0,
  });
  const [status, setStatus] = useState('');
  const [source, setSource] = useState('');
  const [priority, setPriority] = useState('');
  const [modality, setModality] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string | number> = { page, limit: 20 };
      if (status) params.status = status;
      if (source) params.source = source;
      if (priority) params.priority = priority;
      if (modality) params.modality = modality;
      if (search.trim()) params.search = search.trim();
      const response = await api.imaging.list(params);
      setOrders((response.data ?? []) as ImagingOrder[]);
      setTotalPages(response.meta?.totalPages ?? 1);
      if (response.summary) setSummary(response.summary);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron cargar las órdenes',
      );
    } finally {
      setLoading(false);
    }
  }, [modality, page, priority, search, source, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const cards = [
    {
      label: 'Pendientes de realizar',
      value: summary.requested ?? 0,
      tone: 'bg-amber-50 text-amber-700',
      icon: Clock,
    },
    {
      label: 'En proceso',
      value: summary.inProgress ?? 0,
      tone: 'bg-blue-50 text-blue-700',
      icon: ScanLine,
    },
    {
      label: 'Completadas',
      value: summary.completed ?? 0,
      tone: 'bg-green-50 text-green-700',
      icon: ScanLine,
    },
    {
      label: 'Anuladas',
      value: summary.cancelled ?? 0,
      tone: 'bg-red-50 text-red-700',
      icon: AlertTriangle,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Imagenología</h1>
          <p className="mt-1 text-sm text-slate-500">
            Tomografía, ecografía y rayos X · órdenes internas, externas y directas
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> Actualizar
          </Button>
          {canRequest ? (
            <Link href="/imaging-orders/new">
              <Button>
                <Plus className="h-4 w-4" /> Nueva orden
              </Button>
            </Link>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className={cn('inline-flex rounded-lg p-2', card.tone)}>
                <Icon className="h-4 w-4" />
              </div>
              <p className="mt-3 text-sm text-slate-500">{card.label}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {card.value}
              </p>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap gap-1 border-b border-slate-200 px-4">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setStatus(tab.value);
                setPage(1);
              }}
              className={cn(
                'border-b-2 px-3 py-3 text-sm font-medium transition-colors',
                status === tab.value
                  ? 'border-primary-600 text-primary-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800',
              )}
            >
              {tab.label}
              <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                {summary[tab.countKey] ?? 0}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 border-b border-slate-100 p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Buscar por paciente, CI, orden, estudio o procedencia..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
          </div>
          <select
            value={source}
            onChange={(event) => {
              setSource(event.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700"
          >
            <option value="">Todos los orígenes</option>
            <option value="INTERNAL">Orden interna</option>
            <option value="EXTERNAL">Orden externa</option>
            <option value="DIRECT">Solicitud directa</option>
          </select>
          <select
            value={modality}
            onChange={(event) => {
              setModality(event.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700"
          >
            <option value="">Todas las modalidades</option>
            {IMAGING_MODALITY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            value={priority}
            onChange={(event) => {
              setPriority(event.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700"
          >
            <option value="">Todas las prioridades</option>
            <option value="ROUTINE">Rutina</option>
            <option value="URGENT">Urgente</option>
          </select>
        </div>

        {error ? (
          <div className="p-4">
            <Alert tone="error">{error}</Alert>
          </div>
        ) : null}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1020px] text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Orden</th>
                <th className="px-4 py-3">Paciente</th>
                <th className="px-4 py-3">Origen</th>
                <th className="px-4 py-3">Estudios</th>
                <th className="px-4 py-3">Prioridad</th>
                <th className="px-4 py-3">Pago</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    Cargando órdenes...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    No hay órdenes de imagenología para mostrar.
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const payment = imagingPaymentInfo(order);
                  const modalities = Array.from(
                    new Set(order.items.map((item) => item.modality)),
                  );
                  return (
                    <tr key={order.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <Link
                          href={`/imaging-orders/${order.id}`}
                          className="font-mono text-sm font-medium text-primary-700 hover:underline"
                        >
                          {order.orderNumber}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {new Date(order.createdAt).toLocaleString('es-BO', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            timeZone: 'America/La_Paz',
                          })}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {imagingOrderPatientName(order)}
                        </p>
                        <p className="text-xs text-slate-500">
                          CI: {order.patient?.dni ?? '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {IMAGING_SOURCE_LABELS[order.source] ?? order.source}
                        {order.externalClinicName || order.externalDoctorName ? (
                          <p className="text-xs text-slate-400">
                            {[order.externalDoctorName, order.externalClinicName]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <p className="max-w-[240px] truncate">
                          {order.items.map((item) => item.studyName).join(', ')}
                        </p>
                        <p className="text-xs text-slate-500">
                          {order.items.length} estudio(s) ·{' '}
                          {modalities
                            .map(
                              (item) =>
                                IMAGING_MODALITY_LABELS[item] ?? item,
                            )
                            .join(', ')}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-xs font-medium',
                            order.priority === 'URGENT'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-slate-100 text-slate-600',
                          )}
                        >
                          {IMAGING_PRIORITY_LABELS[order.priority] ?? order.priority}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-xs font-medium',
                            payment.className,
                          )}
                        >
                          {payment.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-xs font-medium',
                            imagingStatusColor(order.status),
                          )}
                        >
                          {IMAGING_STATUS_LABELS[order.status] ?? order.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            href={`/imaging-orders/${order.id}`}
                            className="rounded p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Ver detalle"
                          >
                            <Eye className="h-4 w-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() =>
                              void downloadFile(
                                `/imaging-orders/${order.id}/pdf`,
                                `${order.orderNumber}.pdf`,
                              )
                            }
                            className="rounded p-1.5 text-primary-600 hover:bg-primary-50"
                            title="Descargar PDF"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-500">
          <span>Página {page} de {Math.max(1, totalPages)}</span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Anterior
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((current) => current + 1)}
            >
              Siguiente
            </Button>
          </div>
        </div>
      </div>
      {canProcess ? (
        <p className="text-xs text-slate-400">
          Imagenología puede realizar estudios, registrar informes, validar y
          adjuntar archivos desde el detalle de cada orden.
        </p>
      ) : null}
    </div>
  );
}
