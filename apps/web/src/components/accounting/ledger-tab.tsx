'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  FileDown,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { api } from '@/lib/api/client';
import { formatDate } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import {
  CATEGORY_LABELS,
  downloadAccountingReport,
  money,
  startOfYearISO,
  todayISO,
} from './shared';
import type { Account, GeneralLedger } from './types';

export function LedgerTab() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState('');
  const [start, setStart] = useState(startOfYearISO());
  const [end, setEnd] = useState(todayISO());
  const [ledger, setLedger] = useState<GeneralLedger | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.accounting
      .accounts({ flat: true, allowMovements: true, isActive: true })
      .then((response) => {
        const list = (response.data ?? []) as Account[];
        setAccounts(list);
        if (list.length > 0) setAccountId(list[0].id);
      })
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : 'No se pudo cargar el plan de cuentas',
        );
      });
  }, []);

  const load = useCallback(async () => {
    if (!accountId) return;
    setLoading(true);
    setError('');
    try {
      const response = await api.accounting.reports.generalLedger({
        accountId,
        start,
        end,
      });
      setLedger((response.data ?? null) as GeneralLedger | null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el mayor');
      setLedger(null);
    } finally {
      setLoading(false);
    }
  }, [accountId, start, end]);

  useEffect(() => {
    if (accountId) void load();
  }, [accountId, load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Libro Mayor</h2>
          <p className="text-sm text-slate-500">
            Movimientos cronológicos por cuenta, saldo anterior y acumulado.
          </p>
        </div>
        {ledger ? (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() =>
                void downloadAccountingReport('general-ledger', 'pdf', {
                  accountId,
                  start,
                  end,
                })
              }
            >
              <FileDown className="h-4 w-4" /> PDF
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                void downloadAccountingReport('general-ledger', 'xlsx', {
                  accountId,
                  start,
                  end,
                })
              }
            >
              <FileSpreadsheet className="h-4 w-4" /> Excel
            </Button>
          </div>
        ) : null}
      </div>

      <form
        className="grid gap-2 md:grid-cols-4"
        onSubmit={(event) => {
          event.preventDefault();
          void load();
        }}
      >
        <div className="md:col-span-2">
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Cuenta analítica
          </label>
          <Select
            value={accountId}
            onChange={(event) => setAccountId(event.target.value)}
          >
            <option value="">Selecciona una cuenta...</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.code} — {account.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Desde
          </label>
          <Input
            type="date"
            value={start}
            onChange={(event) => setStart(event.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Hasta
          </label>
          <div className="flex gap-2">
            <Input
              type="date"
              value={end}
              onChange={(event) => setEnd(event.target.value)}
            />
            <Button variant="secondary" onClick={() => void load()}>
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </form>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando mayor...
        </div>
      ) : ledger ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <SummaryCard
              label="Saldo anterior"
              value={money(ledger.openingBalance)}
            />
            <SummaryCard label="Debe del período" value={money(ledger.totalDebit)} />
            <SummaryCard
              label="Haber del período"
              value={money(ledger.totalCredit)}
            />
          </div>
          {ledger.rows.length === 0 ? (
            <EmptyState
              title="Sin movimientos"
              description="La cuenta no registra movimientos en el rango seleccionado."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Fecha</th>
                    <th className="px-4 py-3 font-semibold">Comprobante</th>
                    <th className="px-4 py-3 font-semibold">Descripción</th>
                    <th className="px-4 py-3 font-semibold">Centro costo</th>
                    <th className="px-4 py-3 text-right font-semibold">Debe</th>
                    <th className="px-4 py-3 text-right font-semibold">Haber</th>
                    <th className="px-4 py-3 text-right font-semibold">Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.rows.map((row) => (
                    <tr
                      key={row.id}
                      className="border-t border-slate-100 hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 text-slate-600">
                        {formatDate(row.date)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs font-semibold text-slate-900">
                          {row.entryNumber}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {CATEGORY_LABELS[row.category] ?? row.category}
                        </p>
                      </td>
                      <td className="max-w-xs px-4 py-3 text-slate-700">
                        {row.description ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {row.costCenter
                          ? `${row.costCenter.code} ${row.costCenter.name}`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs">
                        {Number(row.debit) ? money(row.debit) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs">
                        {Number(row.credit) ? money(row.credit) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900">
                        {money(row.balance)}
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t border-slate-300 bg-slate-50 font-semibold">
                    <td className="px-4 py-3" colSpan={4}>
                      Saldo final
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs">
                      {money(ledger.totalDebit)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs">
                      {money(ledger.totalCredit)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs">
                      {money(ledger.closingBalance)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-1 text-lg font-bold text-slate-900">{value}</p>
    </div>
  );
}
