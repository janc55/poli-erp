'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api/client';
import { useAuth } from '@/hooks/useAuth';
import { AuthShell } from '@/components/auth/auth-shell';
import { Alert } from '@/components/ui/alert';

export default function ChangePasswordPage() {
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, router, user]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setError('');

    if (newPassword.length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('La confirmación no coincide con la nueva contraseña.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('La nueva contraseña debe ser diferente a la temporal.');
      return;
    }

    setSubmitting(true);
    try {
      await api.auth.changePassword(currentPassword, newPassword);
      await logout('/login?passwordChanged=1');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar la contraseña.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell>
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary-600 dark:text-primary-400">
          Primer inicio de sesión
        </p>
        <h1 className="mt-2 flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
          <ShieldCheck className="h-6 w-6 text-primary-600" />
          Cambia tu contraseña temporal
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {user?.email ? (
            <>
              Cuenta: <span className="font-medium">{user.email}</span>.{' '}
            </>
          ) : null}
          Por seguridad, debes crear una contraseña personal antes de usar el sistema.
        </p>
      </div>

      {error ? (
        <Alert tone="error" className="mb-5">
          {error}
        </Alert>
      ) : null}

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="current-password"
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Contraseña temporal actual
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="current-password"
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              required
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100 dark:border-slate-700 dark:bg-[#26272B] dark:text-white dark:focus:border-primary-400 dark:focus:ring-primary-500/20"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="new-password"
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Nueva contraseña (mínimo 8 caracteres)
          </label>
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="new-password"
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="Crea una contraseña segura"
              autoComplete="new-password"
              required
              minLength={8}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100 dark:border-slate-700 dark:bg-[#26272B] dark:text-white dark:focus:border-primary-400 dark:focus:ring-primary-500/20"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="confirm-password"
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Confirmar nueva contraseña
          </label>
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Repite la nueva contraseña"
              autoComplete="new-password"
              required
              minLength={8}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100 dark:border-slate-700 dark:bg-[#26272B] dark:text-white dark:focus:border-primary-400 dark:focus:ring-primary-500/20"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting || loading}
          className="w-full rounded-lg bg-gradient-to-r from-[#911A1C] to-[#EE312E] py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:from-[#7F1618] hover:to-[#D92B28] focus:outline-none focus:ring-2 focus:ring-primary-300 focus:ring-offset-2 disabled:opacity-60 dark:focus:ring-offset-[#1F2023]"
        >
          {submitting ? 'Actualizando...' : 'Guardar nueva contraseña'}
        </button>
      </form>

      <p className="mt-5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        Al guardar, se cerrarán tus sesiones y deberás iniciar sesión nuevamente con la
        contraseña nueva.
      </p>
    </AuthShell>
  );
}
