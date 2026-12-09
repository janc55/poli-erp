'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Loader2,
  Plus,
  RefreshCw,
  Save,
} from 'lucide-react';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Modal } from '@/components/ui/modal';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import {
  ACCOUNT_TYPE_LABELS,
  NORMAL_BALANCE_LABELS,
} from './shared';
import type { Account, CostCenter, Mapping } from './types';

const ACCOUNT_TYPES = [
  'ASSET',
  'LIABILITY',
  'EQUITY',
  'REVENUE',
  'COST',
  'EXPENSE',
] as const;

export function AccountsTab() {
  const [tree, setTree] = useState<Account[]>([]);
  const [flat, setFlat] = useState<Account[]>([]);
  const [costCenters, setCostCenters] = useState<CostCenter[]>([]);
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [mappingDraft, setMappingDraft] = useState<
    Record<string, { debitAccountId: string; creditAccountId: string }>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [createParent, setCreateParent] = useState<Account | null>(null);
  const [createRoot, setCreateRoot] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [treeResponse, flatResponse, centersResponse, mappingsResponse] =
        await Promise.all([
          api.accounting.accounts(),
          api.accounting.accounts({ flat: true }),
          api.accounting.costCenters(),
          api.accounting.mappings(),
        ]);
      setTree((treeResponse.data ?? []) as Account[]);
      setFlat((flatResponse.data ?? []) as Account[]);
      setCostCenters((centersResponse.data ?? []) as CostCenter[]);
      const mappingList = (mappingsResponse.data ?? []) as Mapping[];
      setMappings(mappingList);
      setMappingDraft(
        Object.fromEntries(
          mappingList.map((mapping) => [
            mapping.eventCode,
            {
              debitAccountId: mapping.debitAccountId,
              creditAccountId: mapping.creditAccountId,
            },
          ]),
        ),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo cargar el plan de cuentas',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const analyticalAccounts = useMemo(
    () => flat.filter((account) => account.allowMovements && account.isActive),
    [flat],
  );

  async function saveMapping(mapping: Mapping) {
    const draft = mappingDraft[mapping.eventCode];
    if (!draft) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await api.accounting.updateMapping(mapping.eventCode, {
        debitAccountId: draft.debitAccountId,
        creditAccountId: draft.creditAccountId,
      });
      setMessage(`Mapeo ${mapping.eventCode} actualizado.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el mapeo');
    } finally {
      setSaving(false);
    }
  }

  async function seedPlan() {
    setSaving(true);
    setError('');
    try {
      await api.accounting.seedAccounts();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo sembrar el plan');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Plan de cuentas y mapeo
          </h2>
          <p className="text-sm text-slate-500">
            Jerarquía de cuentas, centros de costo y cuentas automáticas por evento.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> Actualizar
          </Button>
          {flat.length === 0 ? (
            <Button onClick={() => void seedPlan()} disabled={saving}>
              Sembrar plan base
            </Button>
          ) : (
            <Button onClick={() => setCreateRoot(true)}>
              <Plus className="h-4 w-4" /> Cuenta raíz
            </Button>
          )}
        </div>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}

      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando plan de cuentas...
        </div>
      ) : tree.length === 0 ? (
        <EmptyState
          title="Sin plan de cuentas"
          description="Siembra el plan base boliviano o crea las cuentas raíz manualmente."
        />
      ) : (
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-5 py-4">
            <h3 className="font-semibold text-slate-900">Cuentas contables</h3>
          </div>
          <div className="divide-y divide-slate-100">
            {tree.map((account) => (
              <AccountNode
                key={account.id}
                account={account}
                level={0}
                onAddChild={(parent) => setCreateParent(parent)}
              />
            ))}
          </div>
        </section>
      )}

      <CostCentersSection
        centers={costCenters}
        onCreated={() => void load()}
        onError={setError}
      />

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="font-semibold text-slate-900">Mapeo contable automático</h3>
          <p className="text-xs text-slate-500">
            Cuentas Debe/Haber usadas por recibos, caja, inventario y CxC/CxP.
          </p>
        </div>
        {mappings.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500">
            Ejecuta el seed contable para cargar los mapeos base.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Evento</th>
                  <th className="px-5 py-3 font-semibold">Cuenta Debe</th>
                  <th className="px-5 py-3 font-semibold">Cuenta Haber</th>
                  <th className="px-5 py-3 text-right font-semibold">Acción</th>
                </tr>
              </thead>
              <tbody>
                {mappings.map((mapping) => {
                  const draft = mappingDraft[mapping.eventCode] ?? {
                    debitAccountId: mapping.debitAccountId,
                    creditAccountId: mapping.creditAccountId,
                  };
                  return (
                    <tr
                      key={mapping.eventCode}
                      className="border-t border-slate-100"
                    >
                      <td className="px-5 py-3">
                        <p className="font-mono text-xs font-semibold text-slate-900">
                          {mapping.eventCode}
                        </p>
                        <p className="text-xs text-slate-500">
                          {mapping.description}
                        </p>
                      </td>
                      <td className="px-5 py-3">
                        <Select
                          value={draft.debitAccountId}
                          onChange={(event) =>
                            setMappingDraft((current) => ({
                              ...current,
                              [mapping.eventCode]: {
                                ...draft,
                                debitAccountId: event.target.value,
                              },
                            }))
                          }
                        >
                          {analyticalAccounts.map((account) => (
                            <option key={account.id} value={account.id}>
                              {account.code} — {account.name}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="px-5 py-3">
                        <Select
                          value={draft.creditAccountId}
                          onChange={(event) =>
                            setMappingDraft((current) => ({
                              ...current,
                              [mapping.eventCode]: {
                                ...draft,
                                creditAccountId: event.target.value,
                              },
                            }))
                          }
                        >
                          {analyticalAccounts.map((account) => (
                            <option key={account.id} value={account.id}>
                              {account.code} — {account.name}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void saveMapping(mapping)}
                          disabled={saving}
                        >
                          <Save className="h-3.5 w-3.5" /> Guardar
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <CreateAccountModal
        open={createRoot || Boolean(createParent)}
        parent={createParent}
        onClose={() => {
          setCreateParent(null);
          setCreateRoot(false);
        }}
        onCreated={() => {
          setCreateParent(null);
          setCreateRoot(false);
          void load();
        }}
      />
    </div>
  );
}

function AccountNode({
  account,
  level,
  onAddChild,
}: {
  account: Account;
  level: number;
  onAddChild: (account: Account) => void;
}) {
  const [expanded, setExpanded] = useState(level < 1);
  const hasChildren = (account.children?.length ?? 0) > 0;

  return (
    <div>
      <div
        className="flex items-center gap-2 px-5 py-2.5 hover:bg-slate-50"
        style={{ paddingLeft: `${20 + level * 22}px` }}
      >
        <button
          type="button"
          className="rounded p-0.5 text-slate-500 hover:bg-slate-200 disabled:opacity-30"
          onClick={() => setExpanded((value) => !value)}
          disabled={!hasChildren}
          aria-label={expanded ? 'Contraer' : 'Expandir'}
        >
          {hasChildren ? (
            expanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )
          ) : (
            <span className="block h-4 w-4" />
          )}
        </button>
        <span className="font-mono text-xs text-slate-500">{account.code}</span>
        <span className="flex-1 truncate text-sm font-medium text-slate-900">
          {account.name}
        </span>
        <Badge tone="slate">{ACCOUNT_TYPE_LABELS[account.type] ?? account.type}</Badge>
        <Badge tone={account.allowMovements ? 'blue' : 'slate'}>
          {account.allowMovements ? 'Movimiento' : 'Agrupación'}
        </Badge>
        <span className="hidden text-xs text-slate-500 sm:block">
          {NORMAL_BALANCE_LABELS[account.normalBalance] ?? account.normalBalance}
        </span>
        {account.isActive ? null : <Badge tone="red">Inactiva</Badge>}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onAddChild(account)}
          title="Nueva subcuenta"
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>
      {expanded && hasChildren
        ? account.children?.map((child) => (
            <AccountNode
              key={child.id}
              account={child}
              level={level + 1}
              onAddChild={onAddChild}
            />
          ))
        : null}
    </div>
  );
}

function CostCentersSection({
  centers,
  onCreated,
  onError,
}: {
  centers: CostCenter[];
  onCreated: () => void;
  onError: (message: string) => void;
}) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  async function create() {
    setSaving(true);
    try {
      await api.accounting.createCostCenter({ code: code.trim(), name: name.trim() });
      setCode('');
      setName('');
      onCreated();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo crear el centro');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-5 py-4">
        <h3 className="font-semibold text-slate-900">Centros de costo</h3>
      </div>
      <div className="grid gap-3 p-5 md:grid-cols-4">
        {centers.map((center) => (
          <div
            key={center.id}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
          >
            <p className="font-mono text-xs font-semibold text-slate-700">
              {center.code}
            </p>
            <p className="text-sm text-slate-900">{center.name}</p>
          </div>
        ))}
      </div>
      <form
        className="grid gap-2 border-t border-slate-100 p-5 md:grid-cols-[160px_1fr_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          if (code.trim() && name.trim()) void create();
        }}
      >
        <Input
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="Código (CC-XXX)"
        />
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Nombre del centro de costo"
        />
        <Button type="submit" disabled={saving || !code.trim() || !name.trim()}>
          <Plus className="h-4 w-4" /> Agregar
        </Button>
      </form>
    </section>
  );
}

function CreateAccountModal({
  open,
  parent,
  onClose,
  onCreated,
}: {
  open: boolean;
  parent: Account | null;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<(typeof ACCOUNT_TYPES)[number]>('ASSET');
  const [allowMovements, setAllowMovements] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setCode(parent ? `${parent.code}.` : '');
    setName('');
    setType((parent?.type as (typeof ACCOUNT_TYPES)[number]) ?? 'ASSET');
    setAllowMovements(true);
    setError('');
  }, [open, parent]);

  async function save() {
    setSaving(true);
    setError('');
    try {
      await api.accounting.createAccount({
        parentId: parent?.id ?? undefined,
        code: code.trim(),
        name: name.trim(),
        type,
        allowMovements,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la cuenta');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={parent ? `Subcuenta de ${parent.code}` : 'Nueva cuenta raíz'}
    >
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Código
          </label>
          <Input
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="1.1.01.003"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Nombre
          </label>
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Nombre de la cuenta"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Tipo
          </label>
          <Select
            value={type}
            onChange={(event) =>
              setType(event.target.value as (typeof ACCOUNT_TYPES)[number])
            }
            disabled={Boolean(parent)}
          >
            {ACCOUNT_TYPES.map((option) => (
              <option key={option} value={option}>
                {ACCOUNT_TYPE_LABELS[option]}
              </option>
            ))}
          </Select>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={allowMovements}
            onChange={(event) => setAllowMovements(event.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          Permite movimientos directos
        </label>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            onClick={() => void save()}
            disabled={saving || !code.trim() || !name.trim()}
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Crear cuenta
          </Button>
        </div>
      </div>
    </Modal>
  );
}
