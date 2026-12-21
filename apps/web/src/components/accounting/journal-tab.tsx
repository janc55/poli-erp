'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  FileDown,
  FileSpreadsheet,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { api, downloadFile } from '@/lib/api/client';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Modal } from '@/components/ui/modal';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import {
  ACCOUNTING_STATUS_LABELS,
  CATEGORY_LABELS,
  accountingStatusTone,
  downloadAccountingReport,
  money,
  todayISO,
} from './shared';
import type {
  Account,
  CostCenter,
  JournalEntry,
  JournalLine,
  JournalEntryMeta,
} from './types';

interface DraftLine {
  accountId: string;
  costCenterId: string;
  description: string;
  debit: string;
  credit: string;
}

const emptyLine = (): DraftLine => ({
  accountId: '',
  costCenterId: '',
  description: '',
  debit: '',
  credit: '',
});

export function JournalTab() {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [costCenters, setCostCenters] = useState<CostCenter[]>([]);
  const [meta, setMeta] = useState<JournalEntryMeta>({
    total: 0,
    page: 1,
    limit: 15,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const [detail, setDetail] = useState<JournalEntry | null>(null);
  const [reverseEntry, setReverseEntry] = useState<JournalEntry | null>(null);
  const [reason, setReason] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string | number> = { page, limit: 15 };
      if (search.trim()) params.search = search.trim();
      if (category) params.category = category;
      if (status) params.status = status;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      const response = await api.accounting.journalEntries.list(params);
      setEntries((response.data ?? []) as JournalEntry[]);
      const responseMeta = (
        response as unknown as { meta?: JournalEntryMeta }
      ).meta;
      setMeta(
        responseMeta ?? {
          total: 0,
          page,
          limit: 15,
          totalPages: 1,
        },
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron cargar los asientos',
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, category, status, startDate, endDate]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    Promise.all([
      api.accounting.accounts({ flat: true, allowMovements: true, isActive: true }),
      api.accounting.costCenters(),
    ])
      .then(([accountsResponse, centersResponse]) => {
        setAccounts((accountsResponse.data ?? []) as Account[]);
        setCostCenters((centersResponse.data ?? []) as CostCenter[]);
      })
      .catch(() => {
        // el listado de asientos sigue operativo
      });
  }, []);

  async function postEntry(entry: JournalEntry) {
    setError('');
    try {
      await api.accounting.journalEntries.post(entry.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo contabilizar');
    }
  }

  async function removeEntry(entry: JournalEntry) {
    if (!window.confirm(`¿Eliminar el borrador ${entry.entryNumber}?`)) return;
    setError('');
    try {
      await api.accounting.journalEntries.remove(entry.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar');
    }
  }

  async function confirmReverse() {
    if (!reverseEntry) return;
    setSaving(true);
    setError('');
    try {
      await api.accounting.journalEntries.reverse(reverseEntry.id, reason.trim());
      setReverseEntry(null);
      setReason('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo revertir');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Libro Diario</h2>
          <p className="text-sm text-slate-500">
            Comprobantes CI/CE/CT, contabilización y reversión auditada.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={() =>
              void downloadAccountingReport('journal-book', 'pdf', {
                start: startDate || undefined,
                end: endDate || undefined,
              })
            }
          >
            <FileDown className="h-4 w-4" /> PDF
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              void downloadAccountingReport('journal-book', 'xlsx', {
                start: startDate || undefined,
                end: endDate || undefined,
              })
            }
          >
            <FileSpreadsheet className="h-4 w-4" /> Excel
          </Button>
          <Button variant="secondary" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> Actualizar
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Nuevo asiento
          </Button>
        </div>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      <form
        className="grid gap-2 md:grid-cols-2 xl:grid-cols-6"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          void load();
        }}
      >
        <div className="relative md:col-span-2">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar número, descripción o referencia..."
            className="pl-9"
          />
        </div>
        <Select
          value={category}
          onChange={(event) => {
            setCategory(event.target.value);
            setPage(1);
          }}
        >
          <option value="">Todas las categorías</option>
          <option value="INCOME">CI — Ingreso</option>
          <option value="EXPENSE">CE — Egreso</option>
          <option value="TRANSFER">CT — Traspaso</option>
        </Select>
        <Select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
        >
          <option value="">Todos los estados</option>
          <option value="DRAFT">Borrador</option>
          <option value="POSTED">Contabilizado</option>
          <option value="REVERSED">Revertido</option>
        </Select>
        <Input
          type="date"
          value={startDate}
          onChange={(event) => {
            setStartDate(event.target.value);
            setPage(1);
          }}
        />
        <Input
          type="date"
          value={endDate}
          onChange={(event) => {
            setEndDate(event.target.value);
            setPage(1);
          }}
        />
      </form>

      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando asientos...
        </div>
      ) : entries.length === 0 ? (
        <EmptyState
          title="Sin asientos contables"
          description="Crea un asiento manual o emite un recibo para generar contabilidad automática."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Comprobante</th>
                <th className="px-4 py-3 font-semibold">Fecha</th>
                <th className="px-4 py-3 font-semibold">Descripción</th>
                <th className="px-4 py-3 font-semibold">Debe</th>
                <th className="px-4 py-3 font-semibold">Haber</th>
                <th className="px-4 py-3 font-semibold">Estado</th>
                <th className="px-4 py-3 text-right font-semibold">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr
                  key={entry.id}
                  className="border-t border-slate-100 hover:bg-slate-50"
                >
                  <td className="px-4 py-3">
                    <div className="flex flex-col">
                      <span className="font-mono text-xs font-semibold text-slate-900">
                        {entry.entryNumber}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {CATEGORY_LABELS[entry.category] ?? entry.category}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {formatDate(entry.entryDate)}
                  </td>
                  <td className="max-w-xs px-4 py-3">
                    <p className="truncate text-slate-900">{entry.description}</p>
                    {entry.reference ? (
                      <p className="truncate text-xs text-slate-500">
                        Ref. {entry.reference}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">
                    {money(entry.totalDebit)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">
                    {money(entry.totalCredit)}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={accountingStatusTone(entry.status)}>
                      {ACCOUNTING_STATUS_LABELS[entry.status] ?? entry.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDetail(entry)}
                      >
                        Ver
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          void downloadFile(
                            `/accounting/journal-entries/${entry.id}/pdf`,
                            `${entry.entryNumber}.pdf`,
                          )
                        }
                      >
                        <FileDown className="h-3.5 w-3.5" /> PDF
                      </Button>
                      {entry.status === 'DRAFT' ? (
                        <>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => void postEntry(entry)}
                          >
                            <CheckIcon /> Contabilizar
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void removeEntry(entry)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      ) : null}
                      {entry.status === 'POSTED' ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setReverseEntry(entry)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Revertir
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
            <span>
              {meta.total} asientos · página {meta.page} de {meta.totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >
                Anterior
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((value) => value + 1)}
              >
                Siguiente
              </Button>
            </div>
          </div>
        </div>
      )}

      <EntryDetailModal entry={detail} onClose={() => setDetail(null)} />

      <Modal
        open={Boolean(reverseEntry)}
        onClose={() => {
          setReverseEntry(null);
          setReason('');
        }}
        title={`Revertir ${reverseEntry?.entryNumber ?? ''}`}
      >
        <div className="space-y-4">
          <Alert tone="info">
            La reversión genera un contra-asiento CT y marca el original como
            revertido. No se puede deshacer.
          </Alert>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Motivo
            </label>
            <Input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Motivo de la reversión"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setReverseEntry(null)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              onClick={() => void confirmReverse()}
              disabled={saving || reason.trim().length < 3}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Revertir
            </Button>
          </div>
        </div>
      </Modal>

      <CreateEntryModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        accounts={accounts}
        costCenters={costCenters}
        onSaved={() => {
          setCreateOpen(false);
          void load();
        }}
      />
    </div>
  );
}

function CheckIcon() {
  return (
    <svg
      className="h-3.5 w-3.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function EntryDetailModal({
  entry,
  onClose,
}: {
  entry: JournalEntry | null;
  onClose: () => void;
}) {
  return (
    <Modal
      open={Boolean(entry)}
      onClose={onClose}
      title={`Asiento ${entry?.entryNumber ?? ''}`}
      size="xl"
    >
      {entry ? (
        <div className="space-y-4">
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <Info label="Fecha" value={formatDate(entry.entryDate)} />
            <Info
              label="Categoría"
              value={CATEGORY_LABELS[entry.category] ?? entry.category}
            />
            <Info label="Estado" value={ACCOUNTING_STATUS_LABELS[entry.status]} />
            <Info label="Período" value={entry.fiscalPeriod?.name ?? '—'} />
            <Info label="Descripción" value={entry.description} />
            <Info label="Referencia" value={entry.reference ?? '—'} />
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-semibold">Cuenta</th>
                  <th className="px-3 py-2 font-semibold">Descripción</th>
                  <th className="px-3 py-2 text-right font-semibold">Debe</th>
                  <th className="px-3 py-2 text-right font-semibold">Haber</th>
                </tr>
              </thead>
              <tbody>
                {entry.lines.map((line) => (
                  <tr key={line.id ?? `${line.accountId}-${line.lineNumber}`}>
                    <td className="px-3 py-2">
                      {line.account
                        ? `${line.account.code} ${line.account.name}`
                        : line.accountId}
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {line.description ?? '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {Number(line.debit) ? money(line.debit) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {Number(line.credit) ? money(line.credit) : '—'}
                    </td>
                  </tr>
                ))}
                <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
                  <td className="px-3 py-2" colSpan={2}>
                    Totales
                  </td>
                  <td className="px-3 py-2 text-right font-mono">
                    {money(entry.totalDebit)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">
                    {money(entry.totalCredit)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          {entry.reversedEntry ? (
            <Alert tone="info">
              Contra-asiento: {entry.reversedEntry.entryNumber}
            </Alert>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="font-medium text-slate-900">{value}</p>
    </div>
  );
}

function CreateEntryModal({
  open,
  onClose,
  accounts,
  costCenters,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
  costCenters: CostCenter[];
  onSaved: () => void;
}) {
  const [category, setCategory] = useState('TRANSFER');
  const [entryDate, setEntryDate] = useState(todayISO());
  const [description, setDescription] = useState('');
  const [reference, setReference] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([emptyLine(), emptyLine()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const totals = useMemo(() => {
    const debit = lines.reduce((sum, line) => sum + Number(line.debit || 0), 0);
    const credit = lines.reduce((sum, line) => sum + Number(line.credit || 0), 0);
    return {
      debit: Math.round(debit * 100) / 100,
      credit: Math.round(credit * 100) / 100,
      balanced:
        Math.round(debit * 100) === Math.round(credit * 100) && debit > 0,
    };
  }, [lines]);

  useEffect(() => {
    if (open) {
      setCategory('TRANSFER');
      setEntryDate(todayISO());
      setDescription('');
      setReference('');
      setLines([emptyLine(), emptyLine()]);
      setError('');
    }
  }, [open]);

  function updateLine(index: number, patch: Partial<DraftLine>) {
    setLines((current) =>
      current.map((line, position) =>
        position === index ? { ...line, ...patch } : line,
      ),
    );
  }

  async function save(post: boolean) {
    setSaving(true);
    setError('');
    try {
      const payloadLines = lines
        .filter((line) => line.accountId)
        .map((line) => ({
          accountId: line.accountId,
          costCenterId: line.costCenterId || undefined,
          description: line.description || undefined,
          debit: Number(line.debit || 0),
          credit: Number(line.credit || 0),
        }));
      await api.accounting.journalEntries.create({
        category,
        entryDate,
        description: description.trim(),
        reference: reference.trim() || undefined,
        post,
        lines: payloadLines,
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el asiento');
    } finally {
      setSaving(false);
    }
  }

  const canSave =
    totals.balanced &&
    description.trim().length >= 3 &&
    lines.filter((line) => line.accountId).length >= 2;

  return (
    <Modal open={open} onClose={onClose} title="Nuevo asiento contable" size="xl">
      <div className="space-y-4">
        <div className="grid gap-3 md:grid-cols-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Categoría
            </label>
            <Select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="INCOME">CI — Ingreso</option>
              <option value="EXPENSE">CE — Egreso</option>
              <option value="TRANSFER">CT — Traspaso</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Fecha
            </label>
            <Input
              type="date"
              value={entryDate}
              onChange={(event) => setEntryDate(event.target.value)}
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Descripción
            </label>
            <Input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Concepto del asiento"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Referencia
            </label>
            <Input
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              placeholder="Documento o comprobante externo"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Líneas</h3>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setLines((current) => [...current, emptyLine()])}
            >
              <Plus className="h-3.5 w-3.5" /> Agregar línea
            </Button>
          </div>
          <div className="space-y-2">
            {lines.map((line, index) => (
              <div
                key={index}
                className="grid gap-2 rounded-lg border border-slate-200 p-3 md:grid-cols-12"
              >
                <div className="md:col-span-4">
                  <Select
                    value={line.accountId}
                    onChange={(event) =>
                      updateLine(index, { accountId: event.target.value })
                    }
                  >
                    <option value="">Cuenta contable...</option>
                    {accounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.code} — {account.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="md:col-span-3">
                  <Select
                    value={line.costCenterId}
                    onChange={(event) =>
                      updateLine(index, { costCenterId: event.target.value })
                    }
                  >
                    <option value="">Sin centro de costo</option>
                    {costCenters.map((center) => (
                      <option key={center.id} value={center.id}>
                        {center.code} — {center.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="md:col-span-3">
                  <Input
                    value={line.description}
                    onChange={(event) =>
                      updateLine(index, { description: event.target.value })
                    }
                    placeholder="Detalle"
                  />
                </div>
                <div className="md:col-span-1">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={line.debit}
                    onChange={(event) =>
                      updateLine(index, {
                        debit: event.target.value,
                        credit: '',
                      })
                    }
                    placeholder="Debe"
                  />
                </div>
                <div className="md:col-span-1">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={line.credit}
                    onChange={(event) =>
                      updateLine(index, {
                        credit: event.target.value,
                        debit: '',
                      })
                    }
                    placeholder="Haber"
                  />
                </div>
                <div className="flex justify-end md:col-span-12">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setLines((current) =>
                        current.length <= 2
                          ? current
                          : current.filter((_, position) => position !== index),
                      )
                    }
                    disabled={lines.length <= 2}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Quitar
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div
          className={cn(
            'flex flex-col gap-2 rounded-lg border p-4 text-sm sm:flex-row sm:items-center sm:justify-between',
            totals.balanced
              ? 'border-green-200 bg-green-50 text-green-800'
              : 'border-red-200 bg-red-50 text-red-800',
          )}
        >
          <div className="flex items-center gap-2 font-semibold">
            {totals.balanced ? <CheckIcon /> : <Ban className="h-4 w-4" />}
            {totals.balanced ? 'Asiento cuadrado' : 'Asiento descuadrado'}
          </div>
          <div className="flex gap-4 font-mono">
            <span>Debe {money(totals.debit)}</span>
            <span>Haber {money(totals.credit)}</span>
            <span>
              Diferencia {money(Math.abs(totals.debit - totals.credit))}
            </span>
          </div>
        </div>

        {error ? <Alert tone="error">{error}</Alert> : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="secondary"
            onClick={() => void save(false)}
            disabled={saving || !canSave}
          >
            Guardar borrador
          </Button>
          <Button onClick={() => void save(true)} disabled={saving || !canSave}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Contabilizar
          </Button>
        </div>
      </div>
    </Modal>
  );
}
