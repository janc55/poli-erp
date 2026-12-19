import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CalendarCheck, Clock, ShieldCheck } from 'lucide-react';
import { BookingWizard } from '@/components/BookingWizard';
import { JsonLd } from '@/components/JsonLd';
import { Breadcrumbs, PageHero } from '@/components/PageHero';
import { siteConfig } from '@/content/site';

export const metadata: Metadata = {
  title: 'Agendar cita médica en línea',
  description:
    'Reserva tu cita médica en línea en el Policonsultorio UNIOR: elige especialidad, médico, fecha y horario disponible. Confirmación inmediata.',
  alternates: { canonical: '/citas' },
  openGraph: {
    title: `Agendar cita médica en línea | ${siteConfig.name}`,
    description:
      'Elige especialidad, médico, fecha y horario disponible. Reserva tu cita en línea.',
    url: `${siteConfig.url}/citas`,
  },
};

export default function BookingPage() {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: `Agendar cita | ${siteConfig.name}`,
          url: `${siteConfig.url}/citas`,
          description:
            'Reserva tu cita médica en línea en el Policonsultorio UNIOR.',
        }}
      />

      <PageHero
        eyebrow="Citas"
        title="Reserva tu cita médica en línea"
        description="Elige la especialidad, el profesional y el horario que mejor te acomode. Recibirás la confirmación por correo electrónico."
      >
        <Breadcrumbs items={[{ label: 'Citas' }]} />
        <div className="mt-6 flex flex-wrap gap-2.5">
          {[
            { icon: Clock, label: 'Menos de 2 minutos' },
            { icon: CalendarCheck, label: 'Disponibilidad real' },
            { icon: ShieldCheck, label: 'Confirmación por correo' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <span
                key={item.label}
                className="inline-flex items-center gap-1.5 rounded-full border border-ink-100 bg-white/80 px-3 py-1.5 text-xs font-medium text-ink-600"
              >
                <Icon className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
                {item.label}
              </span>
            );
          })}
        </div>
      </PageHero>

      <section className="py-10 sm:py-14">
        <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8">
          <Suspense
            fallback={
              <div
                className="rounded-3xl border border-ink-100 bg-white p-8 shadow-soft"
                aria-busy="true"
              >
                <div className="h-8 w-56 animate-pulse rounded-lg bg-ink-100" />
                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  <div className="h-24 animate-pulse rounded-2xl bg-ink-50" />
                  <div className="h-24 animate-pulse rounded-2xl bg-ink-50" />
                  <div className="h-24 animate-pulse rounded-2xl bg-ink-50" />
                  <div className="h-24 animate-pulse rounded-2xl bg-ink-50" />
                </div>
                <span className="sr-only">Cargando formulario de reserva…</span>
              </div>
            }
          >
            <BookingWizard />
          </Suspense>
        </div>
      </section>
    </>
  );
}
