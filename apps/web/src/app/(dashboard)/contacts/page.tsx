'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Eye,
  Inbox,
  Mail,
  MailOpen,
  Phone,
  RefreshCw,
  Save,
  Search,
} from 'lucide-react';
import { api } from '@/lib/api/client';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Alert } from '@/components/ui/alert';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';

interface ContactHandler {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

interface ContactMessage {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  service: string;
  message?: string | null;
  status: string;
  notes?: string | null;
  readAt?: string | null;
  attendedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  handledById?: string | null;
  handledBy?: ContactHandler | null;
}

interface ContactMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const STATUS_LABELS: Record<string, string> = {
  NEW: 'Nuevo',
  READ: 'Leído',
  ATTENDED: 'Atendido',
  ARCHIVED: 'Archivado',
};

const STATUS_TONES: Record<string, string> = {
  NEW: 'bg-blue-50 text-blue-700',
  READ: 'bg-amber-50 text-amber-700',
  ATTENDED: 'bg-green-50 text-green-700',
  ARCHIVED: 'bg-slate-100 text-slate-600',
};

function whatsAppUrl(phone: string, message: string) {
  const digits = phone.replace(/\D/g, '');
  const normalized =
    digits.length === 8 ? `591${digits}` : digits || phone.replace(/\D/g, '');
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export default function ContactsPage() {
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [meta, setMeta] = useState<ContactMeta>({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<ContactMessage | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string | number> = { page, limit: 20 };
      if (appliedSearch) params.search = appliedSearch;
      if (status) params.status = status;
      const response = await api.contacts.list(params);
      setMessages((response.data ?? []) as ContactMessage[]);
      const responseMeta = (response as unknown as { meta?: ContactMeta }).meta;
      setMeta(
        responseMeta ?? {
          total: 0,
          page,
          limit: 20,
          totalPages: 1,
        },
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el buzón de contactos',
      );
      setMessages([]);
    } finally {
      setLoading(false);
    }
  }, [page, appliedSearch, status]);

  useEffect(() => {
    void load();
  }, [load]);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setAppliedSearch(search.trim());
  }

  async function openDetail(id: string) {
    setDetailLoading(true);
    setDetailError('');
    try {
      const response = (await api.contacts.get(id)) as {
        data?: ContactMessage;
      };
      const found = response.data ?? null;
      setDetail(found);
      setNotes(found?.notes ?? '');
    } catch (err) {
      setDetailError(
        err instanceof Error ? err.message : 'No se pudo cargar el mensaje',
      );
    } finally {
      setDetailLoading(false);
    }
  }

  async function updateContact(
    payload: { status?: string; notes?: string },
  ) {
    if (!detail) return;
    setSaving(true);
    setDetailError('');
    try {
      const response = (await api.contacts.update(detail.id, payload)) as {
        data?: ContactMessage;
      };
      if (response.data) {
        setDetail(response.data);
        setNotes(response.data.notes ?? '');
      }
      await load();
    } catch (err) {
      setDetailError(
        err instanceof Error ? err.message : 'No se pudo actualizar el mensaje',
      );
    } finally {
      setSaving(false);
    }
  }

  function closeDetail() {
    setDetail(null);
    setDetailError('');
    setNotes('');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Inbox className="h-6 w-6 text-primary-600" />
            Buzón de contacto
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Consultas recibidas desde el formulario del sitio web.
          </p>
        </div>
        <Button variant="secondary" onClick={() => void load()}>
          <RefreshCw className="h-4 w-4" /> Actualizar
        </Button>
      </div>

      <form
        onSubmit={onSubmit}
        className="grid gap-2 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-[1fr_200px_auto]"
      >
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por nombre, teléfono, correo, servicio o mensaje..."
            className="pl-9"
            aria-label="Buscar contactos"
          />
        </div>
        <Select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          aria-label="Filtrar por estado"
        >
          <option value="">Todos los estados</option>
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="secondary">
          Buscar
        </Button>
      </form>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Cargando consultas...
        </div>
      ) : messages.length === 0 ? (
        <EmptyState
          title="Sin consultas en el buzón"
          description="Los mensajes enviados desde el formulario de contacto del sitio aparecerán aquí."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[880px] divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Recibido</th>
                <th className="px-4 py-3">Contacto</th>
                <th className="px-4 py-3">Servicio</th>
                <th className="px-4 py-3">Mensaje</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {messages.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-xs font-medium',
                        STATUS_TONES[item.status] ??
                          'bg-slate-100 text-slate-700',
                      )}
                    >
                      {STATUS_LABELS[item.status] ?? item.status}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                    {formatDate(item.createdAt, true)}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{item.name}</p>
                    <p className="text-xs text-slate-500">{item.phone}</p>
                    {item.email ? (
                      <p className="text-xs text-slate-500">{item.email}</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">{item.service}</td>
                  <td className="max-w-[260px] px-4 py-3">
                    <p className="line-clamp-2 text-xs text-slate-600">
                      {item.message || '—'}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => void openDetail(item.id)}
                        className="rounded p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Ver detalle"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <a
                        href={`tel:${item.phone.replace(/\s+/g, '')}`}
                        className="rounded p-1.5 text-primary-600 hover:bg-primary-50"
                        title="Llamar"
                      >
                        <Phone className="h-4 w-4" />
                      </a>
                      <a
                        href={whatsAppUrl(
                          item.phone,
                          `Hola ${item.name}, le escribimos desde Policonsultorio UNIOR por su consulta sobre ${item.service}.`,
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded p-1.5 text-green-600 hover:bg-green-50"
                        title="Responder por WhatsApp"
                      >
                        <Mail className="h-4 w-4" />
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {meta.totalPages > 1 ? (
        <div className="flex items-center justify-between text-sm text-slate-600">
          <span>
            Página {meta.page} de {meta.totalPages} · {meta.total} consulta
            {meta.total === 1 ? '' : 's'}
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Anterior
            </Button>
            <Button
              variant="secondary"
              disabled={page >= meta.totalPages}
              onClick={() =>
                setPage((current) => Math.min(meta.totalPages, current + 1))
              }
            >
              Siguiente
            </Button>
          </div>
        </div>
      ) : null}

      <Modal
        open={Boolean(detail) || detailLoading}
        onClose={closeDetail}
        title="Detalle de consulta"
        size="lg"
      >
        {detailLoading && !detail ? (
          <p className="py-6 text-center text-sm text-slate-500">Cargando...</p>
        ) : !detail ? (
          <Alert tone="error">{detailError || 'No se encontró el mensaje.'}</Alert>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Estado</p>
                <span
                  className={cn(
                    'mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium',
                    STATUS_TONES[detail.status] ?? 'bg-slate-100 text-slate-700',
                  )}
                >
                  {STATUS_LABELS[detail.status] ?? detail.status}
                </span>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Recibido</p>
                <p className="font-medium text-slate-900">
                  {formatDate(detail.createdAt, true)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Nombre</p>
                <p className="font-medium text-slate-900">{detail.name}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Servicio de interés</p>
                <p className="font-medium text-slate-900">{detail.service}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Teléfono / WhatsApp</p>
                <p className="font-medium text-slate-900">{detail.phone}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Correo</p>
                <p className="font-medium text-slate-900">
                  {detail.email || '—'}
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-3">
              <p className="mb-1 text-xs font-semibold uppercase text-slate-500">
                Mensaje
              </p>
              <p className="whitespace-pre-wrap text-sm text-slate-700">
                {detail.message || 'Sin mensaje adicional.'}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <a
                href={`tel:${detail.phone.replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Phone className="h-4 w-4" /> Llamar
              </a>
              <a
                href={whatsAppUrl(
                  detail.phone,
                  `Hola ${detail.name}, le escribimos desde Policonsultorio UNIOR por su consulta sobre ${detail.service}.`,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm font-medium text-green-700 hover:bg-green-100"
              >
                WhatsApp
              </a>
              {detail.email ? (
                <a
                  href={`mailto:${detail.email}?subject=${encodeURIComponent(
                    `Respuesta a su consulta · ${detail.service}`,
                  )}`}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Mail className="h-4 w-4" /> Responder por correo
                </a>
              ) : null}
            </div>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">
                Nota interna de seguimiento
              </span>
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={3}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                placeholder="Ej. Se respondió por WhatsApp y se agendó cita..."
              />
            </label>

            {detail.handledBy ? (
              <p className="text-xs text-slate-500">
                Atendido por {detail.handledBy.firstName}{' '}
                {detail.handledBy.lastName}
                {detail.attendedAt
                  ? ` · ${formatDate(detail.attendedAt, true)}`
                  : ''}
              </p>
            ) : null}

            {detailError ? <Alert tone="error">{detailError}</Alert> : null}

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
              {detail.status === 'NEW' ? (
                <Button
                  variant="secondary"
                  disabled={saving}
                  onClick={() =>
                    void updateContact({ status: 'READ', notes })
                  }
                >
                  <MailOpen className="h-4 w-4" /> Marcar leído
                </Button>
              ) : null}
              {detail.status !== 'ATTENDED' ? (
                <Button
                  disabled={saving}
                  onClick={() =>
                    void updateContact({ status: 'ATTENDED', notes })
                  }
                >
                  <CheckCircle2 className="h-4 w-4" /> Marcar atendido
                </Button>
              ) : null}
              {detail.status !== 'ARCHIVED' ? (
                <Button
                  variant="secondary"
                  disabled={saving}
                  onClick={() =>
                    void updateContact({ status: 'ARCHIVED', notes })
                  }
                >
                  <Archive className="h-4 w-4" /> Archivar
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  disabled={saving}
                  onClick={() => void updateContact({ status: 'READ', notes })}
                >
                  Reabrir
                </Button>
              )}
              <Button
                variant="secondary"
                disabled={saving}
                onClick={() => void updateContact({ notes })}
              >
                <Save className="h-4 w-4" /> Guardar nota
              </Button>
              <Button variant="secondary" onClick={closeDetail}>
                Cerrar
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
