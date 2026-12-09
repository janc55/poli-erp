'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  FileDown,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import {
  downloadAccountingReport,
  money,
  startOfYearISO,
  todayISO,
} from './shared';
import type {
  BalanceSheet,
  CostCenter,
  IncomeStatement,
  TrialBalance,
} from './types';

type View = 'trial' | 'income' | 'balance';

const VIEWS: Array<{ key: View; label: string }> = [
  { key: 'trial', label: 'Sumas y Saldos' },
  { key: 'income', label: 'Estado de Resultados' },
  { key: 'balance', label: 'Balance General' },
];

const EXPORT_TYPES: Record<
  View,
  'trial-balance' | 'income-statement' | 'balance-sheet'
> = {
  trial: 'trial-balance',
  income: 'income-statement',
  balance: 'balance-sheet',
};

export function StatementsTab() {
  const [view, setView] = useState<View>('trial');
  const [start, setStart] = useState(startOfYearISO());
  const [end, setEnd] = useState(todayISO());
  const [costCenterId, setCostCenterId] = useState('');
  const [costCenters, setCostCenters] = useState<CostCenter[]>([]);
  const [trial, setTrial] = useState<TrialBalance | null>(null);
  const [income, setIncome] = useState<IncomeStatement | null>(null);
  const [balance, setBalance] = useState<BalanceSheet | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.accounting
      .costCenters()
      .then((response) =>
        setCostCenters((response.data ?? []) as CostCenter[]),
      )
      .catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (view === 'trial') {
        const response = await api.accounting.reports.trialBalance({
          start,
          end,
          ...(costCenterId && { costCenterId }),
        });
        setTrial((response.data ?? null) as TrialBalance | null);
      } else if (view === 'income') {
        const response = await api.accounting.reports.incomeStatement({
          start,
          end,
          ...(costCenterId && { costCenterId }),
        });
        setIncome((response.data ?? null) as IncomeStatement | null);
      } else {
        const response = await api.accounting.reports.balanceSheet({ asOf: end });
        setBalance((response.data ?? null) as BalanceSheet | null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el reporte');
    } finally {
      setLoading(false);
    }
  }, [view, start, end, costCenterId]);

  useEffect(() => {
    void load();
  }, [load]);

  const exportParams =
    view === 'balance'
      ? { asOf: end }
      : {
          start,
          end,
          ...(costCenterId && { costCenterId }),
        };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Estados financieros
          </h2>
          <p className="text-sm text-slate-500">
            Reportes contables con verificación de ecuación y exportación PDF/Excel.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() =>
              void downloadAccountingReport(EXPORT_TYPES[view], 'pdf', exportParams)
            }
          >
            <FileDown className="h-4 w-4" /> PDF
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              void downloadAccountingReport(EXPORT_TYPES[view], 'xlsx', exportParams)
            }
          >
            <FileSpreadsheet className="h-4 w-4" /> Excel
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1">
        {VIEWS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setView(item.key)}
            className={cn(
              'rounded-lg px-4 py-2 text-sm font-medium transition-colors',
              view === item.key
                ? 'bg-primary-50 text-primary-700'
                : 'text-slate-600 hover:bg-slate-50',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <form
        className="grid gap-2 md:grid-cols-4"
        onSubmit={(event) => {
          event.preventDefault();
          void load();
        }}
      >
        {view !== 'balance' ? (
          <>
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
              <Input
                type="date"
                value={end}
                onChange={(event) => setEnd(event.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Centro de costo
              </label>
              <Select
                value={costCenterId}
                onChange={(event) => setCostCenterId(event.target.value)}
              >
                <option value="">Todos</option>
                {costCenters.map((center) => (
                  <option key={center.id} value={center.id}>
                    {center.code} — {center.name}
                  </option>
                ))}
              </Select>
            </div>
          </>
        ) : (
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Fecha de corte
            </label>
            <Input
              type="date"
              value={end}
              onChange={(event) => setEnd(event.target.value)}
            />
          </div>
        )}
        <div className="flex items-end">
          <Button variant="secondary" onClick={() => void load()} className="w-full">
            <RefreshCw className="h-4 w-4" /> Actualizar
          </Button>
        </div>
      </form>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Generando reporte...
        </div>
      ) : view === 'trial' ? (
        <TrialBalanceView data={trial} />
      ) : view === 'income' ? (
        <IncomeView data={income} />
      ) : (
        <BalanceView data={balance} />
      )}
    </div>
  );
}

function TrialBalanceView({ data }: { data: TrialBalance | null }) {
  if (!data) return <EmptyState title="Sin datos" />;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Badge tone={data.balanced ? 'green' : 'red'}>
          {data.balanced ? 'Balance cuadrado' : 'Balance descuadrado'}
        </Badge>
        <span className="text-xs text-slate-500">
          Σ Debe = {money(data.totals.debit)} · Σ Haber ={' '}
          {money(data.totals.credit)}
        </span>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[480px] text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3 font-semibold">Código</th>
              <th className="px-4 py-3 font-semibold">Cuenta</th>
              <th className="px-4 py-3 text-right font-semibold">Debe</th>
              <th className="px-4 py-3 text-right font-semibold">Haber</th>
              <th className="px-4 py-3 text-right font-semibold">Saldo deudor</th>
              <th className="px-4 py-3 text-right font-semibold">Saldo acreedor</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.accountId} className="border-t border-slate-100">
                <td className="px-4 py-2 font-mono text-xs text-slate-600">
                  {row.code}
                </td>
                <td className="px-4 py-2 text-slate-900">{row.name}</td>
                <td className="px-4 py-2 text-right font-mono text-xs">
                  {money(row.debit)}
                </td>
                <td className="px-4 py-2 text-right font-mono text-xs">
                  {money(row.credit)}
                </td>
                <td className="px-4 py-2 text-right font-mono text-xs">
                  {Number(row.balanceDebit) ? money(row.balanceDebit) : '—'}
                </td>
                <td className="px-4 py-2 text-right font-mono text-xs">
                  {Number(row.balanceCredit) ? money(row.balanceCredit) : '—'}
                </td>
              </tr>
            ))}
            <tr className="border-t border-slate-300 bg-slate-50 font-semibold">
              <td className="px-4 py-3" colSpan={2}>
                Totales
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs">
                {money(data.totals.debit)}
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs">
                {money(data.totals.credit)}
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs">
                {money(data.totals.balanceDebit)}
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs">
                {money(data.totals.balanceCredit)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function IncomeView({ data }: { data: IncomeStatement | null }) {
  if (!data) return <EmptyState title="Sin datos" />;
  return (
    <div className="space-y-4">
      {data.sections.map((section) => (
        <section
          key={section.key}
          className="overflow-x-auto rounded-xl border border-slate-200 bg-white"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h3 className="font-semibold text-slate-900">{section.label}</h3>
            <span className="font-mono text-sm font-semibold text-slate-900">
              {money(section.total)}
            </span>
          </div>
          {section.rows.length === 0 ? (
            <p className="px-4 py-3 text-sm text-slate-500">Sin movimientos.</p>
          ) : (
            <table className="w-full min-w-[420px] text-sm">
              <tbody>
                {section.rows.map((row) => (
                  <tr key={row.accountId} className="border-t border-slate-100">
                    <td className="w-24 px-4 py-2 font-mono text-xs text-slate-500">
                      {row.code}
                    </td>
                    <td className="px-4 py-2 text-slate-700">{row.name}</td>
                    <td className="px-4 py-2 text-right font-mono text-xs text-slate-900">
                      {money(row.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ))}
      <div className="grid gap-3 sm:grid-cols-3">
        <Summary label="Resultado bruto" value={money(data.totals.grossProfit)} />
        <Summary label="Resultado neto" value={money(data.totals.netIncome)} />
        <Summary
          label="Costos + gastos"
          value={money(Number(data.totals.cost) + Number(data.totals.expense))}
        />
      </div>
    </div>
  );
}

function BalanceView({ data }: { data: BalanceSheet | null }) {
  if (!data) return <EmptyState title="Sin datos" />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={data.balanced ? 'green' : 'red'}>
          {data.balanced ? 'Ecuación contable cuadra' : 'Ecuación no cuadra'}
        </Badge>
        <span className="text-xs text-slate-500">
          Activo {money(data.totals.assets)} = Pasivo + Patrimonio + Resultado{' '}
          {money(data.totals.liabilitiesAndEquity)}
        </span>
      </div>
      {data.sections.map((section) => (
        <section
          key={section.key}
          className="overflow-x-auto rounded-xl border border-slate-200 bg-white"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h3 className="font-semibold text-slate-900">{section.label}</h3>
            <span className="font-mono text-sm font-semibold text-slate-900">
              {money(section.total)}
            </span>
          </div>
          {section.rows.length === 0 ? (
            <p className="px-4 py-3 text-sm text-slate-500">Sin saldos.</p>
          ) : (
            <table className="w-full min-w-[420px] text-sm">
              <tbody>
                {section.rows.map((row) => (
                  <tr key={row.accountId} className="border-t border-slate-100">
                    <td className="w-24 px-4 py-2 font-mono text-xs text-slate-500">
                      {row.code}
                    </td>
                    <td className="px-4 py-2 text-slate-700">{row.name}</td>
                    <td className="px-4 py-2 text-right font-mono text-xs text-slate-900">
                      {money(row.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ))}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-slate-900">Resultado del período</h3>
          <span className="font-mono text-sm font-semibold text-slate-900">
            {money(data.currentResult)}
          </span>
        </div>
      </section>
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-1 text-lg font-bold text-slate-900">{value}</p>
    </div>
  );
}
