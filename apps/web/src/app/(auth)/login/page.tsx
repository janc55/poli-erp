'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Activity, Mail, Lock, AlertCircle, Info } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { ThemeToggle } from '@/components/ui/theme-toggle';

const TEST_CREDENTIALS = [
  { label: 'Administrador', email: 'admin@unior.local', password: 'Admin123!' },
  { label: 'Doctor', email: 'doctor@unior.local', password: 'Doctor123!' },
];

const showDemoCredentials = process.env.NEXT_PUBLIC_SHOW_DEMO_CREDENTIALS === 'true';

export default function LoginPage() {
  const router = useRouter();
  const { user, login, loading } = useAuth();
  const [email, setEmail] = useState(showDemoCredentials ? 'admin@unior.local' : '');
  const [password, setPassword] = useState(showDemoCredentials ? 'Admin123!' : '');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('passwordChanged') === '1') {
        setNotice('Contraseña actualizada. Inicia sesión con tu nueva contraseña.');
      }
    }
  }, []);

  useEffect(() => {
    if (user) {
      router.replace(user.mustChangePassword ? '/change-password' : '/dashboard');
    }
  }, [user, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;

    setError('');
    setSubmitting(true);
    try {
      const loggedUser = await login(email, password);
      window.location.assign(
        loggedUser.mustChangePassword ? '/change-password' : '/dashboard',
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo iniciar sesión';
      setError(
        message.includes('Too Many Requests')
          ? 'Demasiados intentos. Espera 1 minuto e inténtalo de nuevo.'
          : message,
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-[#F5F5F5] dark:bg-[#151518] md:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-[#911A1C] via-[#C82022] to-[#EE312E] p-12 text-white md:flex md:flex-col md:justify-between">
        <div
          className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full border border-white/10 bg-white/5"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-40 -right-24 h-[34rem] w-[34rem] rounded-full border border-white/10 bg-white/5"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute left-1/3 top-1/2 h-64 w-64 -translate-y-1/2 rounded-full bg-white/5 blur-3xl"
          aria-hidden
        />

        <div className="relative z-10 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.25em] text-white/70">
          <Activity className="h-4 w-4" />
          Sistema de Gestión
        </div>

        <div className="relative z-10 flex flex-1 items-center justify-center py-10">
          <Image
            src="/brand/logo-vertical-blanco.webp"
            alt="Policonsultorio UNIOR"
            width={472}
            height={708}
            priority
            className="h-auto w-64 drop-shadow-2xl xl:w-72"
          />
        </div>

        <div className="relative z-10 max-w-sm">
          <p className="text-sm leading-relaxed text-white/75">
            Gestión clínica, administrativa y contable para el Policonsultorio UNIOR.
          </p>
          <p className="mt-3 text-xs text-white/50">
            © {new Date().getFullYear()} Policonsultorio UNIOR
          </p>
        </div>
      </section>

      <main className="relative flex min-h-screen items-center justify-center p-6 sm:p-10">
        <ThemeToggle className="absolute right-5 top-5" />

        <div className="w-full max-w-md">
          <div className="mb-7 md:hidden">
            <div className="inline-flex rounded-2xl bg-[#FFFFFF] p-3 shadow-sm ring-1 ring-black/5">
              <Image
                src="/brand/logo.webp"
                alt="Policonsultorio UNIOR"
                width={600}
                height={300}
                priority
                className="h-14 w-auto"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#1F2023] sm:p-8">
            <div className="mb-7">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary-600 dark:text-primary-400">
                Acceso al sistema
              </p>
              <h1 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">Bienvenido</h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Ingresa tus credenciales para continuar.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="usuario@unior.local"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100 dark:border-slate-700 dark:bg-[#26272B] dark:text-white dark:focus:border-primary-400 dark:focus:ring-primary-500/20"
                    required
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100 dark:border-slate-700 dark:bg-[#26272B] dark:text-white dark:focus:border-primary-400 dark:focus:ring-primary-500/20"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Link
                  href="/forgot-password"
                  className="text-xs font-semibold text-primary-600 hover:text-primary-700 dark:text-primary-400"
                >
                  ¿Olvidaste tu contraseña?
                </Link>
              </div>

              {notice && (
                <div
                  role="status"
                  className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700 dark:border-green-500/30 dark:bg-green-500/10 dark:text-green-300"
                >
                  {notice}
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || submitting}
                className="w-full rounded-lg bg-gradient-to-r from-[#911A1C] to-[#EE312E] py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:from-[#7F1618] hover:to-[#D92B28] focus:outline-none focus:ring-2 focus:ring-primary-300 focus:ring-offset-2 disabled:opacity-60 dark:focus:ring-offset-[#1F2023]"
              >
                {submitting ? 'Ingresando...' : 'Iniciar sesión'}
              </button>
            </form>

            {showDemoCredentials && (
              <div className="mt-6 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/40">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <Info className="h-3.5 w-3.5" />
                  Credenciales de prueba
                </div>
                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                  {TEST_CREDENTIALS.map((c) => (
                    <li key={c.email} className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {c.label}:
                      </span>
                      <code className="font-mono text-[11px]">{c.email}</code>
                      <span className="text-slate-400">/</span>
                      <code className="font-mono text-[11px]">{c.password}</code>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <p className="mt-6 text-center text-xs text-slate-400 dark:text-slate-500">
            Policonsultorio UNIOR · Sistema de Gestión
          </p>
        </div>
      </main>
    </div>
  );
}
