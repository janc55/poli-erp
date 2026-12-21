'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  LockKeyhole,
  Save,
  ShieldCheck,
  UserCog,
} from 'lucide-react';
import { api } from '@/lib/api/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert } from '@/components/ui/alert';

const ROLES: Record<string, string> = {
  SUPER_ADMIN: 'Super Administrador',
  ADMIN: 'Administrador',
  DOCTOR: 'Médico',
  NURSE: 'Enfermera',
  RECEPTION: 'Recepción',
  ACCOUNTING: 'Contabilidad',
  PHARMACY: 'Farmacia',
  LAB: 'Laboratorio',
  IMAGING: 'Imagenología',
  PATIENT: 'Paciente',
};

export default function SettingsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Perfil y seguridad</h1>
        <p className="mt-1 text-sm text-slate-500">
          Datos de tu cuenta, contraseña y accesos administrativos.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="mb-4 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary-600" />
            <h2 className="text-lg font-semibold text-slate-900">Mi cuenta</h2>
          </div>
          <dl className="space-y-3 text-sm">
            <InfoRow
              label="Nombre completo"
              value={
                `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() || '—'
              }
            />
            <InfoRow label="Correo electrónico" value={user?.email ?? '—'} />
            <InfoRow
              label="Rol"
              value={ROLES[user?.role ?? ''] ?? user?.role ?? '—'}
            />
          </dl>
        </section>

        <ChangePasswordCard />
      </div>

      {isAdmin ? <ClinicSettingsCard /> : null}

      {isAdmin ? (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <UserCog className="h-5 w-5 text-primary-600" />
                <h2 className="text-lg font-semibold text-slate-900">
                  Administración de personal
                </h2>
              </div>
              <p className="mt-1 text-sm text-slate-500">
                La gestión de usuarios, roles, especialidades y horarios vive en
                la ruta dedicada de Usuarios.
              </p>
            </div>
            <Link
              href="/users"
              className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700"
            >
              Ir a Usuarios
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}

interface ClinicSettings {
  name: string;
  legalName?: string | null;
  nit?: string | null;
  address?: string | null;
  city?: string | null;
  phone?: string | null;
  currencySymbol: string;
  nonFiscalFooter: string;
  logoUrl?: string | null;
}

function ClinicSettingsCard() {
  const [form, setForm] = useState<ClinicSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  useEffect(() => {
    let active = true;
    api.clinic
      .settings()
      .then((response) => {
        if (active) {
          setForm((response.data ?? null) as ClinicSettings | null);
        }
      })
      .catch((error) => {
        if (active) {
          setMessage({
            type: 'err',
            text:
              error instanceof Error
                ? error.message
                : 'No se pudo cargar la configuración de la clínica.',
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function update<K extends keyof ClinicSettings>(key: K, value: ClinicSettings[K]) {
    setForm((current) => (current ? { ...current, [key]: value } : current));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setMessage(null);
    try {
      const response = await api.clinic.updateSettings({
        legalName: form.legalName || undefined,
        nit: form.nit || undefined,
        address: form.address || undefined,
        city: form.city || undefined,
        phone: form.phone || undefined,
        currencySymbol: form.currencySymbol,
        nonFiscalFooter: form.nonFiscalFooter,
        logoUrl: form.logoUrl || undefined,
      });
      setForm((response.data ?? form) as ClinicSettings);
      setMessage({ type: 'ok', text: 'Configuración guardada.' });
    } catch (error) {
      setMessage({
        type: 'err',
        text:
          error instanceof Error
            ? error.message
            : 'No se pudo guardar la configuración.',
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Cargando configuración de la clínica…
      </section>
    );
  }

  if (!form) return null;

  return (
    <form
      onSubmit={onSubmit}
      className="rounded-xl border border-slate-200 bg-white p-6"
    >
      <div className="mb-4 flex items-center gap-2">
        <Building2 className="h-5 w-5 text-primary-600" />
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Clínica y comprobantes
          </h2>
          <p className="text-sm text-slate-500">
            Datos que aparecen en recibos, órdenes y PDFs internos.
          </p>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Nombre legal">
          <Input
            value={form.legalName ?? ''}
            onChange={(event) => update('legalName', event.target.value)}
          />
        </Field>
        <Field label="NIT (opcional)">
          <Input
            value={form.nit ?? ''}
            onChange={(event) => update('nit', event.target.value)}
          />
        </Field>
        <Field label="Dirección">
          <Input
            value={form.address ?? ''}
            onChange={(event) => update('address', event.target.value)}
          />
        </Field>
        <Field label="Ciudad">
          <Input
            value={form.city ?? ''}
            onChange={(event) => update('city', event.target.value)}
          />
        </Field>
        <Field label="Teléfono">
          <Input
            value={form.phone ?? ''}
            onChange={(event) => update('phone', event.target.value)}
          />
        </Field>
        <Field label="Símbolo de moneda">
          <Input
            value={form.currencySymbol}
            onChange={(event) => update('currencySymbol', event.target.value)}
          />
        </Field>
      </div>

      <div className="mt-3">
        <Field label="Pie legal del comprobante">
          <textarea
            value={form.nonFiscalFooter}
            onChange={(event) => update('nonFiscalFooter', event.target.value)}
            rows={2}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
        </Field>
      </div>

      {message ? (
        <Alert tone={message.type === 'ok' ? 'success' : 'error'} className="mt-4">
          {message.text}
        </Alert>
      ) : null}

      <div className="mt-5 flex justify-end">
        <Button type="submit" disabled={saving}>
          <Save className="h-4 w-4" />
          {saving ? 'Guardando…' : 'Guardar configuración'}
        </Button>
      </div>
    </form>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <dt className="font-medium text-slate-500">{label}</dt>
      <dd className="text-slate-900">{value}</dd>
    </div>
  );
}

function ChangePasswordCard() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage(null);

    if (newPassword.length < 8) {
      setMessage({
        type: 'err',
        text: 'La nueva contraseña debe tener al menos 8 caracteres.',
      });
      return;
    }
    if (newPassword !== confirm) {
      setMessage({
        type: 'err',
        text: 'La confirmación no coincide con la nueva contraseña.',
      });
      return;
    }
    if (newPassword === currentPassword) {
      setMessage({
        type: 'err',
        text: 'La nueva contraseña debe ser diferente a la actual.',
      });
      return;
    }

    try {
      setSubmitting(true);
      await api.auth.changePassword(currentPassword, newPassword);
      setMessage({ type: 'ok', text: 'Contraseña actualizada correctamente.' });
      setCurrentPassword('');
      setNewPassword('');
      setConfirm('');
    } catch (error) {
      setMessage({
        type: 'err',
        text:
          error instanceof Error
            ? error.message
            : 'No fue posible cambiar la contraseña.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="rounded-xl border border-slate-200 bg-white p-6"
    >
      <div className="mb-4 flex items-center gap-2">
        <LockKeyhole className="h-5 w-5 text-primary-600" />
        <h2 className="text-lg font-semibold text-slate-900">Cambiar contraseña</h2>
      </div>

      <div className="space-y-3">
        <Field label="Contraseña actual">
          <Input
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
          />
        </Field>
        <Field label="Nueva contraseña (mínimo 8)">
          <Input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
          />
        </Field>
        <Field label="Confirmar nueva contraseña">
          <Input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </Field>
      </div>

      {message ? (
        <Alert tone={message.type === 'ok' ? 'success' : 'error'} className="mt-4">
          {message.text}
        </Alert>
      ) : null}

      <div className="mt-5 flex justify-end">
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Guardando…' : 'Actualizar contraseña'}
        </Button>
      </div>
    </form>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      {children}
    </label>
  );
}
