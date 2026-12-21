import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { JsonLd } from '@/components/JsonLd';
import { Breadcrumbs, PageHero } from '@/components/PageHero';
import { ServiceGlyph } from '@/components/ServiceGlyph';
import { siteConfig, whatsappUrl } from '@/content/site';
import { services } from '@/content/services';
import { getServiceImage } from '@/content/images';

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
        title={
          <>
            Atención médica y diagnóstico{' '}
            <span className="text-brand-600">para toda la familia.</span>
          </>
        }
        description="Consulta nuestras especialidades clínicas y servicios de laboratorio, ecografía, tomografía y rayos X. Solicita tu cita en línea o consúltanos por WhatsApp."
      >
        <Breadcrumbs items={[{ label: 'Servicios' }]} />
      </PageHero>

      <section className="bg-paper py-16 sm:py-24" aria-labelledby="clinicas-title">
        <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-10">
          <div className="grid gap-6 lg:grid-cols-[1fr_0.62fr] lg:items-end">
            <h2
              id="clinicas-title"
              className="max-w-3xl text-balance font-display text-[clamp(2.35rem,4.6vw,4.2rem)] font-semibold leading-[0.92] tracking-[-0.04em] text-ink"
            >
              Especialidades clínicas{' '}
              <span className="text-brand-600">con mirada integral.</span>
            </h2>
            <p className="max-w-md text-base leading-relaxed text-ink lg:pb-1.5">
              Profesionales por especialidad para acompañar tu salud y la de tu
              familia en cada etapa.
            </p>
          </div>

          <div className="mt-11 border-t border-ink/10">
            {medical.map((service, index) => {
              const image = getServiceImage(service.slug);
              return (
                <Link
                  key={service.slug}
                  href={`/servicios/${service.slug}`}
                  className="group grid grid-cols-[28px_1fr_auto] items-center gap-4 border-b border-ink/10 px-2 py-5 transition-colors duration-200 hover:bg-mist sm:grid-cols-[36px_96px_1fr_auto] sm:gap-6 sm:px-4 sm:py-6"
                >
                  <span className="self-start pt-2 text-xs font-bold tabular-nums text-ink">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="relative hidden h-16 w-24 overflow-hidden rounded-xl bg-cloud sm:block">
                    <Image
                      src={image.src}
                      alt={image.alt}
                      fill
                      sizes="96px"
                      className="object-cover object-center transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:transform-none"
                    />
                  </span>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-3">
                      <ServiceGlyph
                        icon={service.icon}
                        className="h-8 w-8 shrink-0 text-brand-600 sm:h-10 sm:w-10"
                      />
                      <span className="font-display text-[clamp(1.6rem,3vw,2.45rem)] font-semibold leading-none tracking-[-0.035em] text-ink transition-colors group-hover:text-brand-700">
                        {service.name}
                      </span>
                    </span>
                    <span className="mt-2 block max-w-2xl text-sm leading-relaxed text-ink sm:text-[15px]">
                      {service.summary}
                    </span>
                  </span>
                  <span className="flex items-center gap-4">
                    <span className="hidden rounded-md border border-ink/10 bg-mist px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-ink lg:inline-flex">
                      Consulta médica
                    </span>
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-ink/15 text-ink transition-colors duration-200 group-hover:border-brand-600 group-hover:bg-brand-600 group-hover:text-white"
                    >
                      <ArrowUpRight className="h-5 w-5" />
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section
        id="diagnostico"
        className="border-y border-ink/10 bg-mist py-16 sm:py-24"
        aria-labelledby="diagnostico-title"
      >
        <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-10">
          <div className="grid gap-6 lg:grid-cols-[1fr_0.62fr] lg:items-end">
            <h2
              id="diagnostico-title"
              className="max-w-3xl text-balance font-display text-[clamp(2.35rem,4.6vw,4.2rem)] font-semibold leading-[0.92] tracking-[-0.04em] text-ink"
            >
              Laboratorio e imagenología{' '}
              <span className="text-brand-600">en el mismo lugar.</span>
            </h2>
            <div className="lg:pb-1.5">
              <p className="max-w-md text-base leading-relaxed text-ink">
                Estudios de apoyo diagnóstico con procesos organizados y
                orientación antes de tu estudio.
              </p>
              <a
                href={whatsappUrl('Hola, necesito información sobre estudios de laboratorio o imagenología.')}
                target="_blank"
                rel="noopener noreferrer"
                className="link-underline mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-brand-700"
              >
                Consultar por WhatsApp
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="mt-11 grid gap-5 sm:grid-cols-2">
            {diagnostics.map((service) => {
              const image = getServiceImage(service.slug);
              return (
                <Link
                  key={service.slug}
                  href={`/servicios/${service.slug}`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-ink/10 bg-paper transition-colors hover:border-brand-200"
                >
                  <div className="relative h-48 overflow-hidden bg-cloud sm:h-56">
                    <Image
                      src={image.src}
                      alt={image.alt}
                      fill
                      sizes="(min-width: 640px) 660px, 100vw"
                      className="object-cover object-center transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transform-none"
                    />
                    <span className="absolute left-5 top-5 rounded-md bg-paper px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-brand-700">
                      Apoyo diagnóstico
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-6 sm:p-7">
                    <div className="flex items-start justify-between gap-5">
                      <div className="flex items-center gap-3">
                        <ServiceGlyph
                          icon={service.icon}
                          className="h-10 w-10 shrink-0 text-brand-600"
                        />
                        <h3 className="font-display text-[1.9rem] font-semibold leading-none tracking-[-0.03em] text-ink transition-colors group-hover:text-brand-700 sm:text-[2.2rem]">
                          {service.name}
                        </h3>
                      </div>
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink/15 text-ink transition-colors group-hover:border-brand-600 group-hover:bg-brand-600 group-hover:text-white"
                      >
                        <ArrowUpRight className="h-5 w-5" />
                      </span>
                    </div>
                    <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink">
                      {service.summary}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="bg-paper py-14 sm:py-16">
        <div className="mx-auto flex w-full max-w-[1400px] flex-col items-start justify-between gap-6 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-10">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">
              ¿Ya sabes qué especialidad necesitas?
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink">
              Elige el horario y envía tu solicitud. Recepción confirmará tu cita.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/citas"
              className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-5 py-3 text-sm font-bold text-white transition-[filter,transform] duration-200 hover:-translate-y-0.5 hover:brightness-110 motion-reduce:transform-none"
            >
              Solicitar cita
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/contacto"
              className="inline-flex items-center gap-2 rounded-[10px] border border-ink/15 bg-paper px-5 py-3 text-sm font-bold text-ink transition-colors hover:border-brand-600 hover:bg-brand-50 hover:text-brand-700"
            >
              Contacto
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
