'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, KeyRound, Lock } from 'lucide-react';
import { api } from '@/lib/api/client';
import { AuthShell } from '@/components/auth/auth-shell';
import { Alert } from '@/components/ui/alert';

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setSuccess('');

    if (!token) {
      setError('El enlace no contiene un token válido. Solicita uno nuevo.');
      return;
    }
    if (password.length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await api.auth.resetPassword(token, password);
      setSuccess(response.message);
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo restablecer la contraseña',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell>
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary-600 dark:text-primary-400">
          Seguridad de la cuenta
        </p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
          Crea una contraseña nueva
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          El enlace es de un solo uso y vence en 60 minutos.
        </p>
      </div>

      {success ? (
        <Alert tone="success" className="mb-5">
          <p>{success}</p>
          <Link
            href="/login"
            className="mt-1 inline-block font-semibold underline"
          >
            Ir al inicio de sesión
          </Link>
        </Alert>
      ) : null}

      {error ? (
        <Alert tone="error" className="mb-5">
          {error}
        </Alert>
      ) : null}

      {!token ? (
        <Alert tone="info" className="mb-5">
          Falta el token en el enlace.{' '}
          <Link href="/forgot-password" className="font-semibold underline">
            Solicitar un enlace nuevo
          </Link>
          .
        </Alert>
      ) : null}

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="new-password"
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Nueva contraseña
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="new-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Mínimo 8 caracteres"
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
            Confirmar contraseña
          </label>
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Repite la contraseña"
              autoComplete="new-password"
              required
              minLength={8}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100 dark:border-slate-700 dark:bg-[#26272B] dark:text-white dark:focus:border-primary-400 dark:focus:ring-primary-500/20"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting || !token}
          className="w-full rounded-lg bg-gradient-to-r from-[#911A1C] to-[#EE312E] py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:from-[#7F1618] hover:to-[#D92B28] focus:outline-none focus:ring-2 focus:ring-primary-300 focus:ring-offset-2 disabled:opacity-60 dark:focus:ring-offset-[#1F2023]"
        >
          {submitting ? 'Actualizando...' : 'Restablecer contraseña'}
        </button>
      </form>

      <div className="mt-6 border-t border-slate-200 pt-4 dark:border-slate-700">
        <Link
          href="/login"
          className="inline-flex items-center gap-2 text-sm font-medium text-primary-600 hover:text-primary-700 dark:text-primary-400"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al inicio de sesión
        </Link>
      </div>
    </AuthShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F5F5F5] text-sm text-slate-500">
          Cargando...
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
