import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  Check,
  ClipboardList,
  Phone,
} from 'lucide-react';
import { JsonLd } from '@/components/JsonLd';
import { Breadcrumbs } from '@/components/PageHero';
import { ServiceIcon } from '@/components/ServiceIcon';
import { siteConfig, whatsappUrl } from '@/content/site';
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
  return {
    title: `${service.name}: atención y cita en línea`,
    description: service.summary,
    alternates: { canonical: `/servicios/${service.slug}` },
    openGraph: {
      title: `${service.name} | ${siteConfig.name}`,
      description: service.summary,
      url: `${siteConfig.url}/servicios/${service.slug}`,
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
          provider: {
            '@type': 'MedicalClinic',
            name: siteConfig.name,
            url: siteConfig.url,
            telephone: `+591${siteConfig.phone}`,
          },
          areaServed: 'Bolivia',
        }}
      />

      <section className="relative overflow-hidden border-b border-ink-100 bg-cream">
        <div
          className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-brand-100/70 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative mx-auto w-full max-w-7xl px-4 pb-14 pt-8 sm:px-6 sm:pb-16 sm:pt-10 lg:px-8">
          <Breadcrumbs
            items={[
              { label: 'Servicios', href: '/servicios' },
              { label: service.name },
            ]}
          />
          <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
            <div className="max-w-3xl">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-brand-700 shadow-sm ring-1 ring-brand-100">
                <ServiceIcon icon={service.icon} className="h-7 w-7" />
              </span>
              <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight text-ink-900 sm:text-5xl">
                {service.name}
              </h1>
              <p className="mt-4 text-lg leading-relaxed text-ink-600">
                {service.summary}
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              {service.specialtyCode ? (
                <Link
                  href={bookingHref}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-800 to-brand-500 px-5 py-3 text-sm font-semibold text-white shadow-card hover:from-brand-700 hover:to-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                  Reservar cita en línea
                </Link>
              ) : null}
              <a
                href={whatsappUrl(`Hola, quisiera información sobre ${service.name}.`)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-ink-200 bg-white px-5 py-3 text-sm font-semibold text-ink-800 hover:border-brand-200 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                Consultar por WhatsApp
              </a>
              <a
                href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`}
                className="inline-flex items-center justify-center gap-2 text-sm font-medium text-ink-600 hover:text-brand-700"
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                Llamar al {siteConfig.phoneDisplay}
              </a>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_340px] lg:px-8 lg:py-20">
        <div className="space-y-10">
          <section>
            <h2 className="font-display text-2xl font-semibold text-ink-900">
              Sobre el servicio
            </h2>
            <p className="mt-4 leading-relaxed text-ink-600">{service.description}</p>
          </section>

          <section>
            <h2 className="font-display text-2xl font-semibold text-ink-900">
              Qué incluye
            </h2>
            <ul className="mt-5 grid gap-3 sm:grid-cols-2">
              {service.includes.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 rounded-xl border border-ink-100 bg-white p-4 text-sm text-ink-700"
                >
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </section>

          {service.studies?.length ? (
            <section>
              <h2 className="font-display text-2xl font-semibold text-ink-900">
                Estudios y áreas
              </h2>
              <div className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {service.studies.map((item) => (
                  <div
                    key={item}
                    className="rounded-xl bg-white px-4 py-3 text-sm text-ink-700 ring-1 ring-ink-100"
                  >
                    {item}
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {service.preparation?.length ? (
            <section>
              <div className="rounded-2xl border border-brand-100 bg-brand-50/60 p-6">
                <div className="flex items-center gap-2.5">
                  <ClipboardList className="h-5 w-5 text-brand-700" aria-hidden="true" />
                  <h2 className="font-display text-xl font-semibold text-ink-900">
                    Antes de tu cita o estudio
                  </h2>
                </div>
                <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-ink-700">
                  {service.preparation.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          ) : null}
        </div>

        <aside className="space-y-5">
          <div className="rounded-2xl border border-ink-100 bg-white p-6 shadow-sm">
            <h2 className="font-display text-lg font-semibold text-ink-900">
              {service.specialtyCode ? 'Agenda tu consulta' : 'Solicita tu estudio'}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-500">
              {service.specialtyCode
                ? 'Elige especialidad, médico y un horario disponible.'
                : 'Consúltanos por disponibilidad, indicaciones y preparación.'}
            </p>
            {service.specialtyCode ? (
              <Link
                href={bookingHref}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                Reservar en línea
              </Link>
            ) : null}
            <a
              href={whatsappUrl(`Hola, necesito información sobre ${service.name}.`)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-ink-200 px-4 py-2.5 text-sm font-semibold text-ink-700 hover:border-brand-200 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              Escribir por WhatsApp
            </a>
          </div>

          <div className="rounded-2xl bg-ink-900 p-6 text-white">
            <h2 className="font-display text-lg font-semibold">Ubicación y horario</h2>
            <p className="mt-3 text-sm text-ink-300">{siteConfig.address}</p>
            <p className="mt-1 text-sm text-ink-300">{siteConfig.hours}</p>
            <Link
              href="/contacto"
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-200 hover:text-white"
            >
              Ver cómo llegar
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </aside>
      </div>

      {related.length > 0 ? (
        <section className="border-t border-ink-100 bg-white py-14 sm:py-16">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-2xl font-semibold text-ink-900">
                También te puede interesar
              </h2>
              <Link
                href="/servicios"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-800"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Todos los servicios
              </Link>
            </div>
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {related.map((item) => (
                <Link
                  key={item.slug}
                  href={`/servicios/${item.slug}`}
                  className="group rounded-2xl border border-ink-100 p-5 transition-all hover:border-brand-200 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <ServiceIcon icon={item.icon} className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 font-semibold text-ink-900 group-hover:text-brand-700">
                    {item.name}
                  </h3>
                  <p className="mt-1.5 text-sm text-ink-500">{item.summary}</p>
                </Link>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}
