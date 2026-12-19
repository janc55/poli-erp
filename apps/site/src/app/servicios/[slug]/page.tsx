import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import { Barcode } from '@/components/Barcode';
import { JsonLd } from '@/components/JsonLd';
import { Breadcrumbs, PageHero } from '@/components/PageHero';
import { ServiceGlyph } from '@/components/ServiceGlyph';
import { siteConfig, whatsappUrl } from '@/content/site';
import { getServiceImage } from '@/content/images';
import { getServiceBySlug, services } from '@/content/services';

export function generateStaticParams() {
  return services.map((service) => ({ slug: service.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const service = getServiceBySlug(slug);
  if (!service) return { title: 'Servicio no encontrado' };
  const image = getServiceImage(service.slug);
  return {
    title: `${service.name}: atención y cita en línea`,
    description: service.summary,
    alternates: { canonical: `/servicios/${service.slug}` },
    openGraph: {
      title: `${service.name} | ${siteConfig.name}`,
      description: service.summary,
      url: `${siteConfig.url}/servicios/${service.slug}`,
      images: [{ url: image.src, alt: image.alt }],
    },
  };
}

export default async function ServiceDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const service = getServiceBySlug(slug);
  if (!service) notFound();

  const image = getServiceImage(service.slug);
  const related = services
    .filter(
      (item) =>
        item.slug !== service.slug && item.category === service.category,
    )
    .slice(0, 3);

  const bookingHref = service.specialtyCode
    ? `/citas?especialidad=${encodeURIComponent(service.specialtyCode)}`
    : '/citas';

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Service',
          name: service.name,
          description: service.description,
          url: `${siteConfig.url}/servicios/${service.slug}`,
          image: `${siteConfig.url}${image.src}`,
          provider: {
            '@type': 'MedicalClinic',
            name: siteConfig.name,
            url: siteConfig.url,
            telephone: `+591${siteConfig.phone}`,
          },
          areaServed: 'Bolivia',
        }}
      />

      <PageHero
        title={
          <>
            {service.name}
            <span className="text-brand-600">.</span>
          </>
        }
        description={service.summary}
      >
        <Breadcrumbs
          items={[
            { label: 'Servicios', href: '/servicios' },
            { label: service.name },
          ]}
        />
      </PageHero>

      <div className="bg-paper">
        <div className="mx-auto grid w-full max-w-[1400px] gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_380px] lg:gap-14 lg:px-10 lg:py-20">
          <div className="min-w-0 space-y-14">
            <section className="reveal">
              <div className="relative h-64 overflow-hidden rounded-2xl border border-ink/10 bg-cloud sm:h-80 lg:h-[380px]">
                <Image
                  src={image.src}
                  alt={image.alt}
                  fill
                  priority
                  sizes="(min-width: 1024px) 860px, 100vw"
                  className="object-cover object-center"
                />
                <span className="absolute left-5 top-5 rounded-md bg-paper px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-brand-700">
                  {service.category === 'specialty'
                    ? 'Especialidad clínica'
                    : 'Apoyo diagnóstico'}
                </span>
              </div>

              <div className="mt-9 flex items-start gap-5 sm:gap-7">
                <span className="hidden h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-brand-100 bg-brand-50 text-brand-700 sm:flex">
                  <ServiceGlyph icon={service.icon} className="h-12 w-12" />
                </span>
                <div>
                  <h2 className="font-display text-[clamp(1.9rem,3.4vw,3rem)] font-semibold leading-[0.98] tracking-[-0.035em] text-ink">
                    Atención con sentido.
                  </h2>
                  <p className="mt-4 max-w-3xl text-lg leading-relaxed text-ink sm:text-xl">
                    {service.description}
                  </p>
                </div>
              </div>
            </section>

            <section className="reveal">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-ink/10 pb-4">
                <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">
                  Qué incluye
                </h2>
                <span className="inline-flex rounded-md bg-brand-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-brand-700">
                  {service.category === 'specialty' ? 'Consulta médica' : 'Apoyo diagnóstico'}
                </span>
              </div>
              <ul className="grid sm:grid-cols-2">
                {service.includes.map((item, index) => (
                  <li
                    key={item}
                    className="flex items-start gap-3 border-b border-ink/10 py-5 pr-4 text-[15px] text-ink sm:odd:border-r sm:odd:pr-8 sm:even:pl-8"
                  >
                    <span className="mt-1 w-5 shrink-0 text-xs font-bold tabular-nums text-brand-700">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </section>

            {service.studies?.length ? (
              <section className="reveal">
                <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">
                  Estudios y áreas
                </h2>
                <ul className="mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {service.studies.map((item) => (
                    <li
                      key={item}
                      className="rounded-lg border border-ink/10 bg-mist px-4 py-3 text-sm font-medium text-ink"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {service.preparation?.length ? (
              <section className="reveal rounded-2xl border border-brand-100 bg-brand-50 p-6 sm:p-8">
                <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-brand-800 sm:text-3xl">
                  Antes de tu cita o estudio
                </h2>
                <ul className="mt-5 space-y-3 text-[15px] leading-relaxed text-ink">
                  {service.preparation.map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <span
                        aria-hidden="true"
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600"
                      />
                      {item}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>

          <aside className="space-y-5 lg:sticky lg:top-28 lg:self-start">
            <div className="overflow-hidden rounded-2xl border border-ink/10 bg-paper shadow-float">
              <div className="relative overflow-hidden bg-gradient-to-br from-brand-800 to-brand-600 p-6 text-white sm:p-7">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-3 -top-10 select-none font-display text-[9rem] font-semibold leading-none text-white/10"
                >
                  +
                </span>
                <p className="relative text-[11px] font-bold uppercase tracking-[0.16em] text-white">
                  {service.specialtyCode ? 'Solicitud de cita' : 'Consulta de estudios'}
                </p>
                <h2 className="relative mt-3 font-display text-2xl font-semibold leading-tight tracking-[-0.03em]">
                  {service.specialtyCode
                    ? 'Agenda con recepción.'
                    : 'Te orientamos antes del estudio.'}
                </h2>
              </div>
              <div className="p-6 sm:p-7">
                <p className="text-sm leading-relaxed text-ink">
                  {service.specialtyCode
                    ? 'Elige médico, fecha y horario. Recepción revisará tu solicitud y confirmará la cita.'
                    : 'Escríbenos para consultar disponibilidad, indicaciones y preparación.'}
                </p>
                <div className="mt-6 flex flex-col gap-3">
                  {service.specialtyCode ? (
                    <Link
                      href={bookingHref}
                      className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-5 py-3 text-sm font-bold text-white transition-[filter] duration-200 hover:brightness-110"
                    >
                      Solicitar cita
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  ) : null}
                  <a
                    href={whatsappUrl(`Hola, necesito información sobre ${service.name}.`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={
                      service.specialtyCode
                        ? 'inline-flex items-center justify-center rounded-[10px] border border-ink/15 bg-paper px-5 py-3 text-sm font-semibold text-ink transition-colors hover:border-brand-600 hover:bg-brand-50 hover:text-brand-700'
                        : 'inline-flex items-center justify-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-5 py-3 text-sm font-bold text-white transition-[filter] duration-200 hover:brightness-110'
                    }
                  >
                    Escribir por WhatsApp
                  </a>
                  <a
                    href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`}
                    className="text-center text-sm font-semibold text-ink transition-colors hover:text-brand-700"
                  >
                    Llamar al {siteConfig.phoneDisplay}
                  </a>
                </div>
                <div className="mt-7 flex items-center justify-between gap-4 border-t border-ink/10 pt-5">
                  <div className="text-xs leading-relaxed text-ink">
                    <p className="font-semibold text-ink">{siteConfig.address}</p>
                    <p>{siteConfig.hours}</p>
                  </div>
                  <Barcode className="h-5 w-16 shrink-0" />
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-ink/10 bg-mist p-6">
              <h2 className="font-display text-xl font-semibold tracking-[-0.02em] text-ink">
                ¿Cómo llegar?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink">
                Estamos en {siteConfig.address}. Revisa la ubicación y nuestros
                canales de contacto.
              </p>
              <Link
                href="/contacto"
                className="link-underline mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-ink hover:text-brand-700"
              >
                Ver contacto y ubicación
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </aside>
        </div>
      </div>

      {related.length > 0 ? (
        <section className="border-t border-ink/10 bg-mist py-14 sm:py-16">
          <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-3xl">
                También te puede interesar
              </h2>
              <Link
                href="/servicios"
                className="link-underline inline-flex items-center gap-1.5 text-sm font-bold text-ink hover:text-brand-700"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Todos los servicios
              </Link>
            </div>
            <div className="mt-7 grid gap-4 md:grid-cols-3">
              {related.map((item) => {
                const relatedImage = getServiceImage(item.slug);
                return (
                  <Link
                    key={item.slug}
                    href={`/servicios/${item.slug}`}
                    className="group flex items-start gap-4 rounded-2xl border border-ink/10 bg-paper p-4 transition-colors hover:border-brand-200"
                  >
                    <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-cloud">
                      <Image
                        src={relatedImage.src}
                        alt={relatedImage.alt}
                        fill
                        sizes="80px"
                        className="object-cover object-center"
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-3">
                        <span className="font-display text-lg font-semibold leading-tight tracking-[-0.02em] text-ink group-hover:text-brand-700">
                          {item.name}
                        </span>
                        <ArrowUpRight
                          className="mt-0.5 h-4 w-4 shrink-0 text-brand-600"
                          aria-hidden="true"
                        />
                      </span>
                      <span className="mt-1.5 line-clamp-2 block text-sm leading-relaxed text-ink">
                        {item.summary}
                      </span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}
