import Link from 'next/link';
import { ArrowLeft, CalendarCheck, SearchX } from 'lucide-react';

export default function NotFound() {
  return (
    <section className="flex min-h-[60vh] items-center py-16">
      <div className="mx-auto w-full max-w-2xl px-4 text-center sm:px-6">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
          <SearchX className="h-8 w-8" aria-hidden="true" />
        </span>
        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
          Error 404
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">
          No encontramos esta página
        </h1>
        <p className="mx-auto mt-4 max-w-md text-ink-600">
          Es posible que el enlace haya cambiado o que la página ya no esté
          disponible. Puedes volver al inicio o revisar nuestros servicios.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-ink-200 bg-white px-5 py-3 text-sm font-semibold text-ink-700 hover:bg-brand-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver al inicio
          </Link>
          <Link
            href="/citas"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-800 to-brand-500 px-5 py-3 text-sm font-semibold text-white shadow-card hover:from-brand-700 hover:to-brand-600"
          >
            <CalendarCheck className="h-4 w-4" aria-hidden="true" />
            Agendar cita
          </Link>
        </div>
      </div>
    </section>
  );
}
