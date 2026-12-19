import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CalendarCheck } from 'lucide-react';
import { JsonLd } from '@/components/JsonLd';
import { Breadcrumbs, PageHero } from '@/components/PageHero';
import { ServiceIcon } from '@/components/ServiceIcon';
import { siteConfig, whatsappUrl } from '@/content/site';
import { services } from '@/content/services';

export const metadata: Metadata = {
  title: 'Servicios médicos, laboratorio e imagenología',
  description:
    'Especialidades médicas, laboratorio clínico, ecografía, tomografía y rayos X en el Policonsultorio UNIOR.',
  alternates: { canonical: '/servicios' },
};

const medical = services.filter((service) => service.category === 'specialty');
const diagnostics = services.filter((service) => service.category === 'diagnostic');

export default function ServicesPage() {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          itemListElement: services.map((service, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: service.name,
            url: `${siteConfig.url}/servicios/${service.slug}`,
          })),
        }}
      />

      <PageHero
        eyebrow="Servicios"
        title="Atención médica y diagnóstico para toda la familia"
        description="Consulta nuestras especialidades clínicas y servicios de laboratorio, ecografía, tomografía y rayos X. Reserva tu cita médica en línea o consúltanos por WhatsApp para estudios."
      >
        <Breadcrumbs items={[{ label: 'Servicios' }]} />
      </PageHero>

      <section className="py-16 sm:py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
                Especialidades médicas
              </p>
              <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-ink-900">
                Consultas con profesionales por especialidad
              </h2>
            </div>
            <Link
              href="/citas"
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-800 to-brand-500 px-5 py-2.5 text-sm font-semibold text-white shadow-card hover:from-brand-700 hover:to-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <CalendarCheck className="h-4 w-4" aria-hidden="true" />
              Reservar cita
            </Link>
          </div>

          <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {medical.map((service) => (
              <Link
                key={service.slug}
                href={`/servicios/${service.slug}`}
                className="group flex flex-col rounded-2xl border border-ink-100 bg-white p-6 shadow-sm transition-all hover:-translate-y-1 hover:border-brand-200 hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 motion-reduce:transform-none"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-600 group-hover:text-white">
                  <ServiceIcon icon={service.icon} className="h-6 w-6" />
                </span>
                <h3 className="mt-5 font-display text-lg font-semibold text-ink-900">
                  {service.name}
                </h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-500">
                  {service.summary}
                </p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700">
                  Ver detalle
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-ink-100 bg-white py-16 sm:py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
              Diagnóstico
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-ink-900">
              Laboratorio clínico e imagenología
            </h2>
            <p className="mt-3 text-ink-600">
              Estudios de apoyo diagnóstico con procesos organizados y entrega de
              resultados. Consulta indicaciones y disponibilidad antes de tu
              estudio.
            </p>
          </div>

          <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {diagnostics.map((service) => (
              <Link
                key={service.slug}
                href={`/servicios/${service.slug}`}
                className="group flex flex-col rounded-2xl border border-ink-100 bg-cream p-5 transition-all hover:-translate-y-1 hover:border-brand-200 hover:bg-white hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 motion-reduce:transform-none"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-brand-700 shadow-sm">
                  <ServiceIcon icon={service.icon} className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-display text-base font-semibold text-ink-900">
                  {service.name}
                </h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-500">
                  {service.summary}
                </p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700">
                  Conocer más
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-2xl border border-brand-100 bg-brand-50/60 p-6 sm:flex-row sm:items-center">
            <p className="text-sm text-ink-700">
              ¿No sabes qué estudio necesitas o cómo prepararte? Te orientamos
              por WhatsApp.
            </p>
            <a
              href={whatsappUrl('Hola, necesito información sobre estudios de laboratorio o imagenología.')}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              Consultar por WhatsApp
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
