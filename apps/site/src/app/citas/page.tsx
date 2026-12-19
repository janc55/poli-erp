import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BookingWizard } from '@/components/BookingWizard';
import { JsonLd } from '@/components/JsonLd';
import { Breadcrumbs, PageHero } from '@/components/PageHero';
import { siteConfig } from '@/content/site';

export const metadata: Metadata = {
  title: 'Solicitar cita médica en línea',
  description:
    'Envía tu solicitud de cita médica en línea en el Policonsultorio UNIOR: elige especialidad, médico, fecha y horario. Recepción revisa y confirma tu cita.',
  alternates: { canonical: '/citas' },
  openGraph: {
    title: `Solicitar cita médica en línea | ${siteConfig.name}`,
    description:
      'Elige especialidad, médico, fecha y horario. Recepción revisa y confirma tu solicitud.',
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
          name: `Solicitar cita | ${siteConfig.name}`,
          url: `${siteConfig.url}/citas`,
          description:
            'Envía una solicitud de cita médica en línea en el Policonsultorio UNIOR.',
        }}
      />

      <PageHero
        title={
          <>
            Solicita tu cita.{' '}
            <span className="text-brand-600">Recepción la confirma.</span>
          </>
        }
        description="Elige especialidad, profesional y horario disponible. Tu solicitud queda pendiente hasta que nuestro equipo de recepción valide la disponibilidad y te contacte."
        meta={
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-ink">
            <span>Lun a Vie · 08:00 a 19:00</span>
            <a
              href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`}
              className="text-brand-700 transition-colors hover:text-brand-800"
            >
              {siteConfig.phoneDisplay}
            </a>
            <span>Respuesta por recepción</span>
          </div>
        }
      >
        <Breadcrumbs items={[{ label: 'Citas' }]} />
      </PageHero>

      <section className="bg-mist py-10 sm:py-14">
        <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8">
          <Suspense
            fallback={
              <div className="overflow-hidden rounded-2xl border border-ink/10 bg-paper" aria-busy="true">
                <div className="h-20 animate-pulse border-b border-ink/10 bg-brand-50" />
                <div className="p-6 sm:p-8">
                  <div className="h-8 w-64 max-w-full animate-pulse rounded-lg bg-mist" />
                  <div className="mt-6 grid gap-2.5">
                    <div className="h-20 animate-pulse rounded-xl bg-mist" />
                    <div className="h-20 animate-pulse rounded-xl bg-mist" />
                    <div className="h-20 animate-pulse rounded-xl bg-mist" />
                  </div>
                </div>
                <span className="sr-only">Cargando formulario de solicitud…</span>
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
