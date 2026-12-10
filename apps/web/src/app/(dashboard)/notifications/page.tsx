'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

interface NotificationRow {
  id: string;
  type: string;
  status: string;
  recipient: string;
  subject: string;
  scheduledAt: string;
  sentAt?: string | null;
  lastError?: string | null;
  provider?: string | null;
  attempts?: number;
  maxAttempts?: number;
  patient?: { id: string; firstName?: string; lastName?: string } | null;
  appointment?: { id: string; dateTime?: string; status?: string } | null;
}

const TYPE_LABELS: Record<string, string> = {
  CONFIRMATION: 'Confirmación',
  REMINDER: 'Recordatorio',
  RESCHEDULED: 'Reprogramación',
  CANCELLED: 'Cancelación',
  MANUAL: 'Manual',
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendiente',
  PROCESSING: 'Enviando',
  SENT: 'Enviado',
  FAILED: 'Fallido',
  CANCELLED: 'Cancelado',
  SKIPPED: 'Omitido',
};

const STATUS_OPTIONS = ['', 'PENDING', 'PROCESSING', 'SENT', 'FAILED', 'CANCELLED', 'SKIPPED'];

export default function NotificationsPage() {
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const response = await api.notifications.list({
        page,
        limit: 20,
        ...(status ? { status } : {}),
      });
      setRows((response.data ?? []) as NotificationRow[]);
      setTotalPages(response.meta?.totalPages ?? 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las notificaciones');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, status]);

  async function retry(row: NotificationRow) {
    setBusyId(row.id);
    try {
      await api.notifications.retry(row.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo reintentar');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Notificaciones</h1>
          <p className="mt-1 text-sm text-slate-500">
            Correos de confirmación y recordatorios de citas.
          </p>
        </div>
        <select
          value={status}
          onChange={(event) => {
            setPage(1);
            setStatus(event.target.value);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option ? STATUS_LABELS[option] : 'Todos los estados'}
            </option>
          ))}
        </select>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {rows.some((row) => row.provider === 'dry-run') ? (
        <Alert tone="info">
          Hay envíos simulados (dry-run): no llegaron al correo. Configura{' '}
          <code className="rounded bg-white/60 px-1">RESEND_API_KEY</code> y{' '}
          <code className="rounded bg-white/60 px-1">
            NOTIFICATIONS_DRY_RUN=false
          </code>
          , y reinicia el API para enviar correos reales.
        </Alert>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3 text-left">Programado</th>
              <th className="px-4 py-3 text-left">Paciente</th>
              <th className="px-4 py-3 text-left">Cita</th>
              <th className="px-4 py-3 text-left">Tipo</th>
              <th className="px-4 py-3 text-left">Destinatario</th>
              <th className="px-4 py-3 text-left">Estado</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  Cargando…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  No hay notificaciones registradas.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-slate-600">
                    {formatDate(row.sentAt ?? row.scheduledAt, true)}
                    {row.status === 'PENDING' && (row.attempts ?? 0) > 0 ? (
                      <p className="mt-1 text-[11px] text-amber-600">
                        Reintento programado
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {row.patient
                      ? `${row.patient.firstName ?? ''} ${row.patient.lastName ?? ''}`.trim()
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {row.appointment?.dateTime
                      ? formatDate(row.appointment.dateTime, true)
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {TYPE_LABELS[row.type] ?? row.type}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{row.recipient}</td>
                  <td className="px-4 py-3">
                    <span className={cn(
                      'rounded-full px-2 py-1 text-xs font-medium',
                      row.status === 'SENT' && row.provider !== 'dry-run' && 'bg-green-100 text-green-700',
                      row.status === 'SENT' && row.provider === 'dry-run' && 'bg-blue-100 text-blue-700',
                      row.status === 'FAILED' && 'bg-red-100 text-red-700',
                      row.status === 'PENDING' && 'bg-amber-100 text-amber-700',
                      row.status === 'PROCESSING' && 'bg-blue-100 text-blue-700',
                      ['CANCELLED', 'SKIPPED'].includes(row.status) && 'bg-slate-100 text-slate-600',
                    )}>
                      {row.status === 'SENT' && row.provider === 'dry-run'
                        ? 'Simulado'
                        : STATUS_LABELS[row.status] ?? row.status}
                    </span>
                    {row.status === 'SENT' && row.provider === 'dry-run' ? (
                      <p className="mt-1 max-w-[220px] text-[11px] text-blue-600">
                        Dry-run: no se envió realmente.
                      </p>
                    ) : null}
                    {row.lastError ? (
                      <p className="mt-1 max-w-[220px] truncate text-[11px] text-red-600">
                        {row.lastError}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {row.status === 'FAILED' || row.status === 'PENDING' ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busyId === row.id}
                        onClick={() => retry(row)}
                      >
                        {busyId === row.id ? 'Reintentando…' : 'Reintentar'}
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>Página {page} de {totalPages}</span>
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
  );
}
