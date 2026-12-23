'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api/client';
import { useAuth } from '@/hooks/useAuth';
import { Role } from '@poli-erp/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';

interface SpecialtyRef {
  id: string;
  name: string;
  code?: string;
}

interface ScheduleRow {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotMinutes: number;
}

interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  dni: string;
  phone: string | null;
  role: string;
  isActive: boolean;
  mustChangePassword?: boolean;
  lastLogin: string | null;
  profile?: { title?: string | null; licenseNumber?: string | null } | null;
  doctorSpecialties?: Array<{ specialty?: SpecialtyRef | null }>;
  doctorSchedules?: Array<{
    id: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    slotMinutes: number;
  }>;
}

interface UserForm {
  email: string;
  password: string;
  sendWelcomeEmail: boolean;
  firstName: string;
  lastName: string;
  dni: string;
  phone: string;
  role: Role;
  title: string;
  licenseNumber: string;
  specialtyIds: string[];
  schedules: ScheduleRow[];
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

const ROLE_COLOR: Record<string, string> = {
  SUPER_ADMIN: 'bg-red-100 text-red-700',
  ADMIN: 'bg-orange-100 text-orange-700',
  DOCTOR: 'bg-primary-100 text-primary-700',
  NURSE: 'bg-slate-100 text-slate-700',
  RECEPTION: 'bg-purple-100 text-purple-700',
  ACCOUNTING: 'bg-amber-100 text-amber-700',
  PHARMACY: 'bg-emerald-100 text-emerald-700',
  LAB: 'bg-pink-100 text-pink-700',
  IMAGING: 'bg-cyan-100 text-cyan-700',
};

const ROLE_OPTIONS = Object.values(Role).filter((role) => role !== Role.PATIENT);

function emptyForm(): UserForm {
  return {
    email: '',
    password: '',
    sendWelcomeEmail: true,
    firstName: '',
    lastName: '',
    dni: '',
    phone: '',
    role: Role.RECEPTION,
    title: '',
    licenseNumber: '',
    specialtyIds: [],
    schedules: [],
  };
}

const DAY_LABELS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

function scheduleSummary(schedules?: User['doctorSchedules']) {
  if (!schedules?.length) return null;
  return schedules
    .slice()
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
    .map(
      (s) =>
        `${DAY_LABELS[s.dayOfWeek]?.slice(0, 3) ?? s.dayOfWeek} ${s.startTime}-${s.endTime}`,
    )
    .join(' · ');
}

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [specialties, setSpecialties] = useState<SpecialtyRef[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState<UserForm>(emptyForm);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{
    tone: 'success' | 'info';
    text: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
  const canManage = isSuperAdmin || currentUser?.role === 'ADMIN';

  const availableRoles = useMemo(
    () =>
      ROLE_OPTIONS.filter(
        (role) => isSuperAdmin || role !== Role.SUPER_ADMIN,
      ),
    [isSuperAdmin],
  );

  async function load() {
    setLoading(true);
    try {
      const res = await api.users.list({ page: 1, limit: 100, search });
      setUsers((res.data ?? []) as unknown as User[]);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  useEffect(() => {
    api.specialties
      .list({ limit: 100 })
      .then((res) => setSpecialties((res.data ?? []) as SpecialtyRef[]))
      .catch(() => setSpecialties([]));
  }, []);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm());
    setError('');
    setNotice(null);
    setOpen(true);
  }

  function openEdit(target: User) {
    setEditing(target);
    setForm({
      email: target.email,
      password: '',
      sendWelcomeEmail: false,
      firstName: target.firstName,
      lastName: target.lastName,
      dni: target.dni,
      phone: target.phone ?? '',
      role: target.role as Role,
      title: target.profile?.title ?? '',
      licenseNumber: target.profile?.licenseNumber ?? '',
      specialtyIds:
        target.doctorSpecialties
          ?.map((entry) => entry.specialty?.id)
          .filter((id): id is string => Boolean(id)) ?? [],
      schedules:
        target.doctorSchedules?.map((schedule) => ({
          dayOfWeek: schedule.dayOfWeek,
          startTime: schedule.startTime,
          endTime: schedule.endTime,
          slotMinutes: schedule.slotMinutes,
        })) ?? [],
    });
    setError('');
    setNotice(null);
    setOpen(true);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice(null);

    if (
      !editing &&
      !form.sendWelcomeEmail &&
      form.password.length < 8
    ) {
      setError('La contraseña debe tener al menos 8 caracteres.');
      setSaving(false);
      return;
    }
    if (editing && form.password && form.password.length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres.');
      setSaving(false);
      return;
    }

    if (form.role === Role.DOCTOR) {
      for (const schedule of form.schedules) {
        if (!schedule.startTime || !schedule.endTime) {
          setError('Completa la hora de inicio y fin de cada horario.');
          setSaving(false);
          return;
        }
        if (schedule.startTime >= schedule.endTime) {
          setError('La hora de inicio debe ser menor que la hora de fin.');
          setSaving(false);
          return;
        }
      }
    }

    try {
      const payload: Record<string, unknown> = {
        email: form.email.trim(),
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        dni: form.dni.trim(),
        phone: form.phone.trim() || undefined,
        role: form.role,
        title: form.title.trim() || undefined,
        licenseNumber: form.licenseNumber.trim() || undefined,
        specialtyIds: form.role === Role.DOCTOR ? form.specialtyIds : [],
      };
      let userId = editing?.id;
      let createNotice: { tone: 'success' | 'info'; text: string } | null =
        null;
      if (editing) {
        if (form.password) payload.password = form.password;
        await api.users.update(editing.id, payload);
      } else {
        if (form.sendWelcomeEmail) {
          payload.sendWelcomeEmail = true;
        } else {
          payload.password = form.password;
        }
        const created = (await api.users.create(payload)) as {
          data?: { id?: string };
          message?: string;
          meta?: {
            welcomeEmailSent?: boolean;
            debugTemporaryPassword?: string;
          };
        };
        userId = created.data?.id;
        if (form.sendWelcomeEmail) {
          const sent = created.meta?.welcomeEmailSent !== false;
          const baseMessage =
            created.message ??
            (sent
              ? 'Usuario creado y correo de bienvenida enviado.'
              : 'Usuario creado, pero no se pudo enviar el correo de bienvenida.');
          const debugPassword = created.meta?.debugTemporaryPassword;
          createNotice = {
            tone: sent ? 'success' : 'info',
            text: debugPassword
              ? `${baseMessage} Contraseña temporal (solo pruebas): ${debugPassword}`
              : baseMessage,
          };
        } else {
          createNotice = {
            tone: 'success',
            text: created.message ?? 'Usuario creado correctamente.',
          };
        }
      }

      if (form.role === Role.DOCTOR && userId) {
        await api.users.setSchedules(
          userId,
          form.schedules.map((schedule) => ({
            dayOfWeek: schedule.dayOfWeek,
            startTime: schedule.startTime,
            endTime: schedule.endTime,
            slotMinutes: schedule.slotMinutes,
          })),
        );
      }

      setOpen(false);
      setEditing(null);
      setForm(emptyForm());
      if (createNotice) setNotice(createNotice);
      if (editing && form.password) {
        setNotice({
          tone: 'info',
          text: 'Usuario actualizado. La nueva contraseña deberá cambiarse al iniciar sesión.',
        });
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el usuario');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(target: User) {
    try {
      if (target.isActive) {
        await api.users.deactivate(target.id);
      } else {
        await api.users.activate(target.id);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar el estado');
    }
  }

  function canEditUser(target: User) {
    if (!canManage) return false;
    if (target.role === 'SUPER_ADMIN' && !isSuperAdmin) return false;
    return true;
  }

  function toggleSpecialty(id: string) {
    setForm((current) => {
      const exists = current.specialtyIds.includes(id);
      return {
        ...current,
        specialtyIds: exists
          ? current.specialtyIds.filter((item) => item !== id)
          : [...current.specialtyIds, id],
      };
    });
  }

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Usuarios</h1>
          <p className="text-sm text-slate-500">Personal con acceso al sistema</p>
        </div>
        {canManage && (
          <Button onClick={openCreate}>+ Nuevo usuario</Button>
        )}
      </div>

      {error && !open ? <Alert tone="error" className="mb-4">{error}</Alert> : null}
      {notice && !open ? (
        <Alert tone={notice.tone} className="mb-4">
          {notice.text}
        </Alert>
      ) : null}

      <div className="mb-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nombre, email o CI..."
          className="w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[760px]">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3 text-left">Email</th>
              <th className="px-4 py-3 text-left">Nombre</th>
              <th className="px-4 py-3 text-left">CI</th>
              <th className="px-4 py-3 text-left">Rol</th>
              <th className="px-4 py-3 text-left">Especialidades</th>
              <th className="px-4 py-3 text-left">Estado</th>
              {canManage && <th className="px-4 py-3 text-right">Acciones</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  Cargando…
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  No hay usuarios
                </td>
              </tr>
            ) : (
              users.map((u) => {
                const specialtyNames =
                  u.doctorSpecialties
                    ?.map((entry) => entry.specialty?.name)
                    .filter(Boolean) ?? [];
                return (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm text-slate-700">{u.email}</td>
                    <td className="px-4 py-3 text-sm font-medium text-slate-900">
                      {u.firstName} {u.lastName}
                      {u.profile?.title && (
                        <span className="ml-2 text-xs text-slate-500">· {u.profile.title}</span>
                      )}
                      {u.mustChangePassword ? (
                        <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700">
                          Cambio de contraseña pendiente
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-700">{u.dni}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-medium ${
                          ROLE_COLOR[u.role] ?? 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {ROLE_LABELS[u.role] ?? u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {u.role === 'DOCTOR' ? (
                        specialtyNames.length > 0 ? (
                          <span className="text-slate-700">{specialtyNames.join(', ')}</span>
                        ) : (
                          <span className="text-amber-600">Sin especialidad</span>
                        )
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                      {u.role === 'DOCTOR' ? (
                        <div className="mt-1 text-[11px] text-slate-500">
                          {scheduleSummary(u.doctorSchedules) ?? (
                            <span className="text-amber-600">Sin horario</span>
                          )}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      {u.isActive ? (
                        <span className="rounded-full bg-green-100 px-2 py-1 text-xs font-medium text-green-700">
                          Activo
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
                          Inactivo
                        </span>
                      )}
                    </td>
                    {canManage && (
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={!canEditUser(u)}
                            onClick={() => openEdit(u)}
                          >
                            Editar
                          </Button>
                          <Button
                            variant={u.isActive ? 'danger' : 'secondary'}
                            size="sm"
                            disabled={u.id === currentUser?.id || !canEditUser(u)}
                            onClick={() => toggleActive(u)}
                          >
                            {u.isActive ? 'Desactivar' : 'Activar'}
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 text-sm text-slate-500">
        ¿Necesitas cambiar tu contraseña?{' '}
        <Link href="/settings" className="text-primary-600 hover:underline">
          Ir a Configuración
        </Link>
      </div>

      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          setEditing(null);
        }}
        title={editing ? 'Editar usuario' : 'Nuevo usuario'}
        size="lg"
      >
        <form onSubmit={submit} className="space-y-3">
          {error ? <Alert tone="error">{error}</Alert> : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Email *</span>
              <Input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </label>
            {editing ? (
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700">
                  Nueva contraseña (opcional)
                </span>
                <Input
                  type="password"
                  minLength={8}
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Dejar en blanco para mantener"
                />
                <span className="mt-1 block text-xs text-slate-500">
                  Si la defines, el usuario deberá cambiarla al iniciar sesión.
                </span>
              </label>
            ) : null}
          </div>

          {!editing ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={form.sendWelcomeEmail}
                  onChange={(e) =>
                    setForm({ ...form, sendWelcomeEmail: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-300"
                />
                <span>
                  <span className="block font-medium text-slate-800">
                    Enviar correo de bienvenida con contraseña temporal
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    Se genera una contraseña temporal segura y se envía al correo indicado.
                    Al iniciar sesión por primera vez, el usuario deberá cambiarla.
                  </span>
                </span>
              </label>
              {!form.sendWelcomeEmail ? (
                <label className="mt-3 block">
                  <span className="mb-1 block text-sm font-medium text-slate-700">
                    Contraseña inicial *
                  </span>
                  <Input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(e) =>
                      setForm({ ...form, password: e.target.value })
                    }
                    placeholder="Mínimo 8 caracteres"
                  />
                </label>
              ) : null}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Nombres *</span>
              <Input
                required
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Apellidos *</span>
              <Input
                required
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                CI (Cédula de Identidad) *
              </span>
              <Input
                required
                value={form.dni}
                onChange={(e) => setForm({ ...form, dni: e.target.value })}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Teléfono</span>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Rol *</span>
              <Select
                value={form.role}
                disabled={editing?.id === currentUser?.id}
                onChange={(e) => {
                  const role = e.target.value as Role;
                  setForm({
                    ...form,
                    role,
                    ...(role === Role.DOCTOR && form.schedules.length === 0
                      ? {
                          schedules: [
                            {
                              dayOfWeek: 1,
                              startTime: '08:00',
                              endTime: '12:00',
                              slotMinutes: 30,
                            },
                          ],
                        }
                      : {}),
                  });
                }}
              >
                {availableRoles.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role] ?? role}
                  </option>
                ))}
              </Select>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                {form.role === Role.DOCTOR ? 'Título / especialidad principal' : 'Cargo'}
              </span>
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder={form.role === Role.DOCTOR ? 'Médico General' : 'Opcional'}
              />
            </label>
          </div>

          {form.role === Role.DOCTOR || form.role === Role.NURSE ? (
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Matrícula / licencia
              </span>
              <Input
                value={form.licenseNumber}
                onChange={(e) => setForm({ ...form, licenseNumber: e.target.value })}
                placeholder="Opcional"
              />
            </label>
          ) : null}

          {form.role === Role.DOCTOR ? (
            <div>
              <span className="mb-2 block text-sm font-medium text-slate-700">
                Especialidades
              </span>
              {specialties.length === 0 ? (
                <Alert tone="info">
                  No hay especialidades registradas. Créalas en Administración → Especialidades.
                </Alert>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {specialties.map((specialty) => (
                    <label
                      key={specialty.id}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={form.specialtyIds.includes(specialty.id)}
                        onChange={() => toggleSpecialty(specialty.id)}
                        className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-300"
                      />
                      <span>
                        {specialty.name}
                        {specialty.code ? (
                          <span className="ml-1 text-xs text-slate-400">({specialty.code})</span>
                        ) : null}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {form.role === Role.DOCTOR ? (
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-700">
                  Horarios de atención
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setForm({
                      ...form,
                      schedules: [
                        ...form.schedules,
                        {
                          dayOfWeek: 1,
                          startTime: '08:00',
                          endTime: '12:00',
                          slotMinutes: 30,
                        },
                      ],
                    })
                  }
                >
                  + Agregar horario
                </Button>
              </div>
              {form.schedules.length === 0 ? (
                <Alert tone="info">
                  Sin horario: las citas de este médico no se podrán agendar.
                </Alert>
              ) : (
                <div className="space-y-2">
                  {form.schedules.map((schedule, index) => (
                    <div
                      key={`${index}-${schedule.dayOfWeek}`}
                      className="grid gap-2 sm:grid-cols-[1.1fr_0.8fr_0.8fr_0.7fr_auto] sm:items-end"
                    >
                      <label className="block">
                        <span className="mb-1 block text-xs font-medium text-slate-500">Día</span>
                        <Select
                          value={schedule.dayOfWeek}
                          onChange={(event) => {
                            const next = [...form.schedules];
                            next[index] = {
                              ...next[index],
                              dayOfWeek: Number(event.target.value),
                            };
                            setForm({ ...form, schedules: next });
                          }}
                        >
                          {DAY_LABELS.map((label, day) => (
                            <option key={label} value={day}>
                              {label}
                            </option>
                          ))}
                        </Select>
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-xs font-medium text-slate-500">Inicio</span>
                        <Input
                          type="time"
                          value={schedule.startTime}
                          onChange={(event) => {
                            const next = [...form.schedules];
                            next[index] = { ...next[index], startTime: event.target.value };
                            setForm({ ...form, schedules: next });
                          }}
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-xs font-medium text-slate-500">Fin</span>
                        <Input
                          type="time"
                          value={schedule.endTime}
                          onChange={(event) => {
                            const next = [...form.schedules];
                            next[index] = { ...next[index], endTime: event.target.value };
                            setForm({ ...form, schedules: next });
                          }}
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-xs font-medium text-slate-500">Slot</span>
                        <Select
                          value={schedule.slotMinutes}
                          onChange={(event) => {
                            const next = [...form.schedules];
                            next[index] = {
                              ...next[index],
                              slotMinutes: Number(event.target.value),
                            };
                            setForm({ ...form, schedules: next });
                          }}
                        >
                          {[15, 20, 30, 45, 60].map((minutes) => (
                            <option key={minutes} value={minutes}>
                              {minutes} min
                            </option>
                          ))}
                        </Select>
                      </label>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() =>
                          setForm({
                            ...form,
                            schedules: form.schedules.filter((_, i) => i !== index),
                          })
                        }
                      >
                        Quitar
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => {
                setOpen(false);
                setEditing(null);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving
                ? 'Guardando…'
                : editing
                  ? 'Guardar cambios'
                  : form.sendWelcomeEmail
                    ? 'Crear y enviar correo'
                    : 'Crear usuario'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
