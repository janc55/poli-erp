'use client';

import Image from 'next/image';
import { Activity } from 'lucide-react';
import { ThemeToggle } from '@/components/ui/theme-toggle';

export function AuthShell({ children }: { children: React.ReactNode }) {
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
            Gestión clínica, administrativa y contable para el Policonsultorio
            UNIOR.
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
            {children}
          </div>

          <p className="mt-6 text-center text-xs text-slate-400 dark:text-slate-500">
            Policonsultorio UNIOR · Sistema de Gestión
          </p>
        </div>
      </main>
    </div>
  );
}
