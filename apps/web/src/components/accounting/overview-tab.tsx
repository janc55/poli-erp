'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Landmark,
  Loader2,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { api } from '@/lib/api/client';
import { formatDate } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Modal } from '@/components/ui/modal';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import {
  ACCOUNTING_STATUS_LABELS,
  accountingStatusTone,
  money,
} from './shared';
import type { AccountingSummary, FiscalPeriod, FiscalYear } from './types';

const CLOSE_ROLES = ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTING'];

export function OverviewTab() {
  const { user } = useAuth();
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [summary, setSummary] = useState<AccountingSummary | null>(null);
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [periodAction, setPeriodAction] = useState<{
    period: FiscalPeriod;
    action: 'close' | 'reopen';
  } | null>(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const canClose = user ? CLOSE_ROLES.includes(user.role) : false;

  const range = useMemo(
    () => ({
      start: `${year}-01-01`,
      end: `${year}-12-31`,
    }),
    [year],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [summaryResponse, yearsResponse] = await Promise.all([
        api.accounting.reports.summary(range),
        api.accounting.fiscalYears(),
      ]);
      setSummary((summaryResponse.data ?? null) as AccountingSummary | null);
      setFiscalYears((yearsResponse.data ?? []) as FiscalYear[]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo cargar el resumen contable',
      );
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedYear = fiscalYears.find((item) => item.year === year);
  const periods = selectedYear?.periods ?? summary?.fiscalYear?.periods ?? [];

  async function runPeriodAction() {
    if (!periodAction) return;
    setSaving(true);
    setError('');
    try {
      if (periodAction.action === 'close') {
        await api.accounting.closePeriod(periodAction.period.id, reason.trim());
      } else {
        await api.accounting.reopenPeriod(periodAction.period.id, reason.trim());
      }
      setPeriodAction(null);
      setReason('');
      await load();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el período fiscal',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Resumen contable y períodos
          </h2>
          <p className="text-sm text-slate-500">
            KPIs del ejercicio, situación de caja/bancos y cierre mensual.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={year}
            onChange={(event) => setYear(Number(event.target.value))}
            className="w-36"
          >
            {Array.from({ length: 5 }, (_, index) => currentYear - 2 + index).map(
              (option) => (
                <option key={option} value={option}>
                  Gestión {option}
                </option>
              ),
            )}
          </Select>
          <Button variant="secondary" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> Actualizar
          </Button>
        </div>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando información contable...
        </div>
      ) : summary ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Ingresos del ejercicio"
              value={money(summary.revenue)}
              icon={<ArrowUpRight className="h-4 w-4" />}
              tone="green"
            />
            <KpiCard
              label="Costos y gastos"
              value={money(Number(summary.cost) + Number(summary.expense))}
              icon={<ArrowDownRight className="h-4 w-4" />}
              tone="amber"
            />
            <KpiCard
              label="Resultado neto"
              value={money(summary.netIncome)}
              icon={<CheckCircle2 className="h-4 w-4" />}
              tone={Number(summary.netIncome) >= 0 ? 'blue' : 'red'}
            />
            <KpiCard
              label="Ecuación contable"
              value={summary.balanceSheetBalanced ? 'Cuadra' : 'No cuadra'}
              icon={<CalendarCheck className="h-4 w-4" />}
              tone={summary.balanceSheetBalanced ? 'green' : 'red'}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Saldo en caja"
              value={money(summary.cash)}
              icon={<Wallet className="h-4 w-4" />}
              tone="blue"
            />
            <KpiCard
              label="Saldo en bancos"
              value={money(summary.bank)}
              icon={<Landmark className="h-4 w-4" />}
              tone="blue"
            />
            <KpiCard
              label="CxC pendiente"
              value={money(summary.receivables.balance)}
              hint={`${summary.receivables.count} documentos · vencido ${money(
                summary.receivables.overdue,
              )}`}
              icon={<Banknote className="h-4 w-4" />}
              tone="amber"
            />
            <KpiCard
              label="CxP pendiente"
              value={money(summary.payables.balance)}
              hint={`${summary.payables.count} documentos · vencido ${money(
                summary.payables.overdue,
              )}`}
              icon={<Building2 className="h-4 w-4" />}
              tone="amber"
            />
          </div>

          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="font-semibold text-slate-900">
                  Períodos fiscales {year}
                </h3>
                <p className="text-xs text-slate-500">
                  Un período cerrado impide registrar o contabilizar asientos.
                </p>
              </div>
              {!selectedYear ? (
                <Badge tone="amber">Sin gestión fiscal</Badge>
              ) : null}
            </div>
            {periods.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500">
                No hay períodos fiscales para la gestión seleccionada.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Período</th>
                      <th className="px-5 py-3 font-semibold">Desde</th>
                      <th className="px-5 py-3 font-semibold">Hasta</th>
                      <th className="px-5 py-3 font-semibold">Estado</th>
                      <th className="px-5 py-3 text-right font-semibold">Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {periods.map((period) => (
                      <tr
                        key={period.id}
                        className="border-t border-slate-100 hover:bg-slate-50"
                      >
                        <td className="px-5 py-3 font-medium text-slate-900">
                          {period.name}
                        </td>
                        <td className="px-5 py-3 text-slate-600">
                          {formatDate(period.startDate)}
                        </td>
                        <td className="px-5 py-3 text-slate-600">
                          {formatDate(period.endDate)}
                        </td>
                        <td className="px-5 py-3">
                          <Badge tone={accountingStatusTone(period.status)}>
                            {ACCOUNTING_STATUS_LABELS[period.status] ?? period.status}
                          </Badge>
                        </td>
                        <td className="px-5 py-3 text-right">
                          {canClose ? (
                            <Button
                              size="sm"
                              variant={period.status === 'OPEN' ? 'secondary' : 'ghost'}
                              onClick={() =>
                                setPeriodAction({
                                  period,
                                  action:
                                    period.status === 'OPEN' ? 'close' : 'reopen',
                                })
                              }
                              disabled={period.status === 'LOCKED'}
                            >
                              {period.status === 'OPEN' ? 'Cerrar' : 'Reabrir'}
                            </Button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : (
        <Alert tone="info">
          No hay datos contables. Ejecuta el seed del plan de cuentas o registra
          asientos para ver el resumen.
        </Alert>
      )}

      <Modal
        open={Boolean(periodAction)}
        onClose={() => {
          setPeriodAction(null);
          setReason('');
        }}
        title={
          periodAction?.action === 'close'
            ? `Cerrar ${periodAction.period.name}`
            : `Reabrir ${periodAction?.period.name ?? ''}`
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            {periodAction?.action === 'close'
              ? 'El cierre impide nuevos asientos en el período. La acción queda auditada.'
              : 'La reapertura permite volver a registrar asientos. La acción queda auditada.'}
          </p>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Motivo
            </label>
            <Input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Detalle del cierre o reapertura"
            />
          </div>
          {error ? <Alert tone="error">{error}</Alert> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPeriodAction(null)}>
              Cancelar
            </Button>
            <Button
              variant={periodAction?.action === 'close' ? 'danger' : 'primary'}
              onClick={() => void runPeriodAction()}
              disabled={saving || reason.trim().length < 3}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Confirmar
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
  icon,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: React.ReactNode;
  tone: 'green' | 'amber' | 'blue' | 'red';
}) {
  const tones = {
    green: 'bg-green-50 text-green-700 border-green-100',
    amber: 'bg-amber-50 text-amber-700 border-amber-100',
    blue: 'bg-primary-50 text-primary-700 border-primary-100 dark:bg-primary-500/10 dark:text-primary-300 dark:border-primary-500/20',
    red: 'bg-red-50 text-red-700 border-red-100',
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            {label}
          </p>
          <p className="mt-2 text-xl font-bold text-slate-900">{value}</p>
          {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
        </div>
        <span className={`rounded-lg border p-2 ${tones[tone]}`}>{icon}</span>
      </div>
    </div>
  );
}
