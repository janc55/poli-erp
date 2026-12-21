'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Mail } from 'lucide-react';
import { api } from '@/lib/api/client';
import { AuthShell } from '@/components/auth/auth-shell';
import { Alert } from '@/components/ui/alert';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [debugToken, setDebugToken] = useState('');
  const [error, setError] = useState('');

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setMessage('');
    setDebugToken('');
    setSubmitting(true);
    try {
      const response = await api.auth.forgotPassword(email.trim());
      setMessage(response.message);
      if (response.debugToken) {
        setDebugToken(response.debugToken);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo procesar la solicitud',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell>
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary-600 dark:text-primary-400">
          Recuperar acceso
        </p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
          ¿Olvidaste tu contraseña?
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Escribe el correo de tu cuenta y te enviaremos un enlace para crear
          una contraseña nueva.
        </p>
      </div>

      {message ? (
        <Alert tone="success" className="mb-5">
          <p>{message}</p>
        </Alert>
      ) : null}

      {error ? (
        <Alert tone="error" className="mb-5">
          {error}
        </Alert>
      ) : null}

      {debugToken ? (
        <Alert tone="info" className="mb-5">
          <p>
            Modo desarrollo: no se envió un correo real.{' '}
            <Link
              href={`/reset-password?token=${encodeURIComponent(debugToken)}`}
              className="font-semibold underline"
            >
              Abrir enlace de restablecimiento
            </Link>
          </p>
        </Alert>
      ) : null}

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="forgot-email"
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Correo electrónico
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="forgot-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="usuario@unior.local"
              autoComplete="email"
              required
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100 dark:border-slate-700 dark:bg-[#26272B] dark:text-white dark:focus:border-primary-400 dark:focus:ring-primary-500/20"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-gradient-to-r from-[#911A1C] to-[#EE312E] py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:from-[#7F1618] hover:to-[#D92B28] focus:outline-none focus:ring-2 focus:ring-primary-300 focus:ring-offset-2 disabled:opacity-60 dark:focus:ring-offset-[#1F2023]"
        >
          {submitting ? 'Enviando...' : 'Enviar enlace de recuperación'}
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
