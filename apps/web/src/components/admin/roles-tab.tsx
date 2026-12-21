'use client';

import { useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api/client';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

interface RoleEntry {
  role: string;
  userCount: number;
  permissions: string[];
}

interface PermissionEntry {
  id: string;
  code: string;
  module: string;
  action: string;
  description?: string | null;
}

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Administrador',
  DOCTOR: 'Médico',
  NURSE: 'Enfermera',
  RECEPTION: 'Recepción',
  ACCOUNTING: 'Contable',
  PHARMACY: 'Farmacia',
  LAB: 'Laboratorio',
  IMAGING: 'Imagenología',
  PATIENT: 'Paciente',
};

const MODULE_LABELS: Record<string, string> = {
  patients: 'Pacientes',
  appointments: 'Citas',
  'medical-records': 'Historias clínicas',
  documents: 'Documentos',
  queue: 'Cola OPD',
  specialties: 'Especialidades',
  rooms: 'Consultorios',
  holidays: 'Feriados',
  billing: 'Facturación',
  'cash-sessions': 'Caja y vales',
  'service-orders': 'Órdenes de servicio',
  receipts: 'Recibos',
  inventory: 'Inventario',
  reports: 'Reportes',
  users: 'Usuarios',
  clinic: 'Clínica',
  insurance: 'Aseguradoras',
  audit: 'Auditoría',
  accounting: 'Contabilidad',
  cie10: 'CIE-10',
  laboratory: 'Laboratorio',
  imaging: 'Imagenología',
};

const ACTION_LABELS: Record<string, string> = {
  read: 'Ver',
  write: 'Crear / editar',
  delete: 'Eliminar',
  export: 'Exportar',
  void: 'Anular',
  close: 'Cerrar',
};

export function RolesTab({ canEdit }: { canEdit: boolean }) {
  const [roles, setRoles] = useState<RoleEntry[]>([]);
  const [permissions, setPermissions] = useState<PermissionEntry[]>([]);
  const [selectedRole, setSelectedRole] = useState<string>('DOCTOR');
  const [draft, setDraft] = useState<Record<string, Set<string>>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [rolesResponse, permissionsResponse] = await Promise.all([
        api.roles.list(),
        api.roles.permissions(),
      ]);
      const roleList = (rolesResponse.data ?? []) as RoleEntry[];
      setRoles(roleList);
      setPermissions((permissionsResponse.data ?? []) as PermissionEntry[]);

      const nextDraft: Record<string, Set<string>> = {};
      for (const entry of roleList) {
        nextDraft[entry.role] = new Set(entry.permissions);
      }
      setDraft(nextDraft);
      setSelectedRole((current) =>
        roleList.some((entry) => entry.role === current)
          ? current
          : roleList.find((entry) => entry.role !== 'SUPER_ADMIN')?.role ??
            roleList[0]?.role ??
            'DOCTOR',
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron cargar roles y permisos',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const modules = useMemo(() => {
    const grouped = new Map<string, PermissionEntry[]>();
    for (const permission of permissions) {
      const list = grouped.get(permission.module) ?? [];
      list.push(permission);
      grouped.set(permission.module, list);
    }
    return [...grouped.entries()].sort((a, b) =>
      (MODULE_LABELS[a[0]] ?? a[0]).localeCompare(MODULE_LABELS[b[0]] ?? b[0]),
    );
  }, [permissions]);

  const isSuperAdminRole = selectedRole === 'SUPER_ADMIN';
  const editable = canEdit && !isSuperAdminRole;

  function toggle(code: string) {
    if (!editable) return;
    setDraft((current) => {
      const next = { ...current };
      const set = new Set(next[selectedRole] ?? []);
      if (set.has(code)) set.delete(code);
      else set.add(code);
      next[selectedRole] = set;
      return next;
    });
    setMessage('');
  }

  async function save() {
    if (!editable) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const codes = [...(draft[selectedRole] ?? [])];
      await api.roles.updatePermissions(selectedRole, codes);
      setRoles((current) =>
        current.map((entry) =>
          entry.role === selectedRole ? { ...entry, permissions: codes } : entry,
        ),
      );
      setMessage(`Permisos de ${ROLE_LABELS[selectedRole] ?? selectedRole} actualizados.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar los permisos');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Cargando roles y permisos…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}
      {!canEdit ? (
        <Alert tone="info">
          Solo el Super Admin puede modificar los permisos. Puedes consultar la
          configuración actual.
        </Alert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <aside className="space-y-1 rounded-xl border border-slate-200 bg-white p-3">
          {roles.map((entry) => (
            <button
              key={entry.role}
              type="button"
              onClick={() => {
                setSelectedRole(entry.role);
                setMessage('');
              }}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                selectedRole === entry.role
                  ? 'bg-primary-50 font-semibold text-primary-700'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>{ROLE_LABELS[entry.role] ?? entry.role}</span>
              <span className="text-xs text-slate-500">{entry.userCount}</span>
            </button>
          ))}
        </aside>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                {ROLE_LABELS[selectedRole] ?? selectedRole}
              </h2>
              <p className="text-sm text-slate-500">
                {draft[selectedRole]?.size ?? 0} permisos seleccionados
                {isSuperAdminRole ? ' · siempre tiene todos los permisos' : ''}
              </p>
            </div>
            <Button onClick={save} disabled={!editable || saving}>
              {saving ? 'Guardando…' : 'Guardar permisos'}
            </Button>
          </div>

          <div className="space-y-4">
            {modules.map(([module, list]) => (
              <div key={module} className="rounded-lg border border-slate-200 p-3">
                <h3 className="mb-2 text-sm font-semibold text-slate-800">
                  {MODULE_LABELS[module] ?? module}
                </h3>
                <div className="flex flex-wrap gap-3">
                  {list.map((permission) => {
                    const checked =
                      isSuperAdminRole || (draft[selectedRole]?.has(permission.code) ?? false);
                    const actionKey =
                      permission.code.split(':')[1]?.toLowerCase() ??
                      permission.action.toLowerCase();
                    return (
                      <label
                        key={permission.code}
                        className="flex items-center gap-2 text-sm text-slate-700"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!editable}
                          onChange={() => toggle(permission.code)}
                          className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-300 disabled:opacity-60"
                        />
                        <span>{ACTION_LABELS[actionKey] ?? permission.action}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
