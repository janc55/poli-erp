import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';

export default function NotFound() {
  return (
    <section className="relative isolate flex min-h-[64vh] items-center overflow-hidden bg-mist py-16">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 top-1/2 -z-10 -translate-y-1/2 select-none font-display text-[30rem] font-semibold leading-none text-brand-600/[0.06]"
      >
        +
      </span>
      <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-10">
        <p className="font-display text-[clamp(7rem,18vw,15rem)] font-semibold leading-[0.72] tracking-[-0.06em] text-brand-600">
          404
        </p>
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_0.7fr] lg:items-end">
          <h1 className="max-w-3xl text-balance font-display text-[clamp(2.3rem,4.6vw,4.2rem)] font-semibold leading-[0.92] tracking-[-0.04em] text-ink">
            Esta página no está en la ruta.
          </h1>
          <div>
            <p className="max-w-md text-base leading-relaxed text-ink">
              Es posible que el enlace haya cambiado o que la página ya no esté
              disponible. Puedes volver al inicio o revisar nuestros servicios.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/"
                className="inline-flex items-center justify-center gap-2 rounded-[10px] border border-ink/15 bg-paper px-5 py-3 text-sm font-bold text-ink transition-colors hover:border-brand-600 hover:bg-brand-50 hover:text-brand-700"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Volver al inicio
              </Link>
              <Link
                href="/citas"
                className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-5 py-3 text-sm font-bold text-white transition-[filter] duration-200 hover:brightness-110"
              >
                Solicitar cita
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
