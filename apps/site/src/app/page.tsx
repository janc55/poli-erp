import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { Barcode } from '@/components/Barcode';
import { CircleSeal } from '@/components/CircleSeal';
import { FaqAccordion } from '@/components/FaqAccordion';
import { JsonLd } from '@/components/JsonLd';
import { ServiceExplorer } from '@/components/ServiceExplorer';
import { ServiceGlyph } from '@/components/ServiceGlyph';
import { ServiceTicker } from '@/components/ServiceTicker';
import { siteConfig, whatsappUrl } from '@/content/site';
import { faqs, services } from '@/content/services';
import { getServiceImage, getNewsImage, siteImages } from '@/content/images';
import { fetchNews, fetchPromotions } from '@/lib/public-api';
import { formatDateOnly, formatDateShort } from '@/lib/utils';

export const revalidate = 300;

const requestSteps = [
  {
    number: '01',
    title: 'Elige especialidad, médico y horario.',
    description:
      'Consulta la disponibilidad real de la agenda y selecciona el horario que mejor te acomode.',
  },
  {
    number: '02',
    title: 'Envía tu solicitud de cita.',
    description:
      'Completa tus datos. Te enviaremos un correo indicando que la solicitud fue recibida.',
  },
  {
    number: '03',
    title: 'Recepción confirma tu cita.',
    description:
      'Nuestro personal revisa la disponibilidad y te confirma por correo o WhatsApp. Solo entonces la cita queda confirmada.',
  },
];

const careValues = [
  {
    title: 'Escuchamos.',
    text: 'Cada consulta empieza por entender qué te pasa, con tiempo, respeto y preguntas claras.',
  },
  {
    title: 'Diagnosticamos.',
    text: 'Integramos especialidades clínicas, laboratorio clínico e imagenología para apoyar decisiones médicas oportunas.',
  },
  {
    title: 'Acompañamos.',
    text: 'Recepción, médicos y servicios de diagnóstico coordinan tu atención de principio a fin.',
  },
];

export default async function HomePage() {
  const [{ data: news }, promotions] = await Promise.all([
    fetchNews({ limit: 3 }),
    fetchPromotions(),
  ]);

  const specialties = services.filter((service) => service.category === 'specialty');
  const diagnostics = services.filter((service) => service.category === 'diagnostic');
  const [leadArticle, ...secondaryArticles] = news;
  const featuredDiagnostic =
    diagnostics.find((service) => service.slug === 'tomografia') ?? diagnostics[0];
  const secondaryDiagnostics = diagnostics.filter(
    (service) => service.slug !== featuredDiagnostic?.slug,
  );
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: faqs.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: { '@type': 'Answer', text: faq.answer },
          })),
        }}
      />

      {/* ── Portada ─────────────────────────────────────────────── */}
      <section className="relative isolate overflow-hidden bg-paper">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 -z-10 h-[560px] bg-gradient-to-b from-mist via-mist/60 to-paper"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 top-6 -z-10 select-none font-display text-[30rem] font-semibold leading-none text-brand-600/[0.05]"
        >
          +
        </span>
        <div className="mx-auto grid w-full max-w-[1400px] gap-12 px-4 pb-16 pt-10 sm:px-6 sm:pb-20 sm:pt-14 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:gap-12 lg:px-10 lg:pb-24 lg:pt-16">
          <div>
            <h1 className="font-display text-[clamp(2.65rem,5.2vw,4.6rem)] font-semibold leading-[0.9] tracking-[-0.04em] text-ink">
              <span className="hero-line">
                <span>Cuidamos</span>
              </span>
              <span className="hero-line">
                <span style={{ '--delay': '90ms' } as React.CSSProperties}>
                  tu salud con
                </span>
              </span>
              <span className="hero-line">
                <span
                  style={{ '--delay': '180ms' } as React.CSSProperties}
                  className="text-brand-600"
                >
                  tecnología
                </span>
              </span>
              <span className="hero-line">
                <span style={{ '--delay': '270ms' } as React.CSSProperties}>
                  y trato humano.
                </span>
              </span>
            </h1>

            <p className="hero-rise mt-7 max-w-xl text-base leading-relaxed text-ink sm:text-lg">
              Especialidades clínicas, laboratorio clínico e imagenología en un
              mismo lugar. Solicita tu cita en línea: recepción revisa el
              horario y la confirma contigo.
            </p>

            <form
              action="/citas"
              method="get"
              className="hero-rise mt-8 flex max-w-xl flex-col gap-2.5 rounded-2xl border border-ink/10 bg-paper p-2.5 shadow-lift sm:flex-row sm:items-center"
            >
              <label htmlFor="hero-specialty" className="sr-only">
                Elige una especialidad
              </label>
              <select
                id="hero-specialty"
                name="especialidad"
                defaultValue=""
                className="min-h-12 w-full flex-1 rounded-xl border border-ink/15 bg-paper px-4 text-sm font-semibold text-ink focus:border-brand-600"
              >
                <option value="">Elige una especialidad</option>
                {specialties.map((service) => (
                  <option key={service.slug} value={service.specialtyCode}>
                    {service.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-brand-800 to-brand-600 px-6 text-sm font-bold text-white transition-[transform,filter] duration-200 hover:-translate-y-0.5 hover:brightness-110 motion-reduce:transform-none motion-reduce:transition-none"
              >
                Ver horarios
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>

            <div className="hero-rise mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink">
              <Link
                href="/servicios"
                className="link-underline inline-flex items-center gap-1.5 font-semibold text-brand-700"
              >
                Conoce nuestros servicios
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`}
                className="font-semibold text-ink transition-colors hover:text-brand-700"
              >
                {siteConfig.phoneDisplay}
              </a>
              <span>{siteConfig.hours}</span>
            </div>
          </div>

          <div className="hero-photo relative mx-auto w-full max-w-[600px]">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.55fr_0.85fr] sm:gap-4">
              <div className="relative col-span-2 h-[360px] overflow-hidden rounded-2xl border border-ink/10 bg-cloud shadow-lift sm:col-span-1 sm:row-span-2 sm:h-[500px] lg:h-[560px]">
                <Image
                  src={siteImages.hero.src}
                  alt={siteImages.hero.alt}
                  fill
                  priority
                  sizes="(min-width: 1024px) 360px, (min-width: 640px) 360px, 100vw"
                  className="object-cover object-center"
                />
                <div className="absolute inset-x-4 bottom-4 rounded-xl border border-ink/10 bg-paper/95 p-3.5 shadow-float sm:inset-x-4 sm:bottom-4 sm:p-4">
                  <div className="flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-700">
                        Pase de atención
                      </p>
                      <p className="mt-1 font-display text-[15px] font-semibold leading-[1.12] tracking-[-0.02em] text-ink sm:text-base lg:text-[17px]">
                        Laboratorio e imagenología
                      </p>
                    </div>
                    <Barcode className="hidden h-6 w-16 shrink-0 sm:block" />
                  </div>
                </div>
              </div>

              <div className="relative h-[190px] overflow-hidden rounded-2xl border border-ink/10 bg-cloud sm:h-[238px] lg:h-[270px]">
                <Image
                  src={siteImages.tomography.src}
                  alt={siteImages.tomography.alt}
                  fill
                  sizes="(min-width: 1024px) 220px, (min-width: 640px) 220px, 45vw"
                  className="object-cover object-center"
                />
                <span className="absolute left-3 top-3 rounded-md bg-paper px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-brand-700">
                  Tomografía
                </span>
              </div>

              <div className="relative flex h-[190px] flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-brand-800 to-brand-600 p-4 text-white sm:h-[242px] sm:p-5 lg:h-[274px]">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-3 -top-8 select-none font-display text-[9rem] font-semibold leading-none text-white/10"
                >
                  +
                </span>
                <p className="relative text-[10px] font-bold uppercase tracking-[0.14em] text-white">
                  Atención integral
                </p>
                <div className="relative">
                  <p className="text-balance font-display text-[clamp(1.15rem,1.55vw,1.45rem)] font-semibold leading-[1.08] tracking-[-0.03em]">
                    Consulta, laboratorio e imagenología.
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-white">
                    Un mismo lugar, un equipo coordinado.
                  </p>
                </div>
              </div>
            </div>

            <div className="hero-seal absolute -left-3 top-6 z-10 h-20 w-20 sm:-left-5 sm:h-24 sm:w-24 lg:h-28 lg:w-28">
              <CircleSeal id="hero-seal" className="h-full w-full" />
            </div>
          </div>
        </div>
      </section>

      <ServiceTicker />

      {/* ── Especialidades clínicas ─────────────────────────────── */}
      <section className="bg-paper py-20 sm:py-28" aria-labelledby="especialidades-title">
        <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-10">
          <div className="reveal grid gap-6 lg:grid-cols-[1fr_0.65fr] lg:items-end">
            <h2
              id="especialidades-title"
              className="max-w-4xl text-balance font-display text-[clamp(2.45rem,5vw,4.5rem)] font-semibold leading-[0.92] tracking-[-0.04em] text-ink"
            >
              Todo lo que tu salud necesita,{' '}
              <span className="text-brand-600">en un mismo lugar.</span>
            </h2>
            <div className="lg:pb-1.5">
              <p className="max-w-md text-base leading-relaxed text-ink">
                Consulta con especialistas y complementa tu atención con
                servicios de diagnóstico coordinados por nuestro equipo.
              </p>
              <Link
                href="/servicios"
                className="link-underline mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-ink hover:text-brand-700"
              >
                Ver todos los servicios
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="reveal mt-12">
            <ServiceExplorer items={specialties} />
          </div>
        </div>
      </section>

      {/* ── Diagnóstico ─────────────────────────────────────────── */}
      <section
        className="border-y border-ink/10 bg-mist py-20 sm:py-28"
        aria-labelledby="diagnostico-title"
      >
        <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-10">
          <div className="reveal grid gap-6 lg:grid-cols-[1fr_0.62fr] lg:items-end">
            <h2
              id="diagnostico-title"
              className="max-w-4xl text-balance font-display text-[clamp(2.45rem,4.8vw,4.35rem)] font-semibold leading-[0.92] tracking-[-0.04em] text-ink"
            >
              Diagnóstico que{' '}
              <span className="text-brand-600">aclara el camino.</span>
            </h2>
            <div className="lg:pb-1.5">
              <p className="max-w-md text-base leading-relaxed text-ink">
                Laboratorio clínico, ecografía, tomografía y rayos X con
                procesos organizados, desde la recepción de la muestra hasta la
                entrega de resultados.
              </p>
              <Link
                href="/servicios#diagnostico"
                className="link-underline mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-ink hover:text-brand-700"
              >
                Conocer diagnósticos
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {featuredDiagnostic ? (
            <div className="mt-12 grid gap-5 lg:grid-cols-[1.12fr_0.88fr]">
              <Link
                href={`/servicios/${featuredDiagnostic.slug}`}
                className="reveal group flex flex-col overflow-hidden rounded-2xl border border-ink/10 bg-paper transition-colors hover:border-brand-200"
              >
                <div className="relative h-64 overflow-hidden bg-cloud sm:h-80">
                  <Image
                    src={getServiceImage(featuredDiagnostic.slug).src}
                    alt={getServiceImage(featuredDiagnostic.slug).alt}
                    fill
                    sizes="(min-width: 1024px) 720px, 100vw"
                    className="object-cover object-center transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transform-none"
                  />
                  <span className="absolute left-5 top-5 rounded-md bg-paper px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-brand-700">
                    Imagenología
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-between p-6 sm:flex-row sm:items-end sm:gap-8 sm:p-8">
                  <div>
                    <div className="flex items-center gap-3">
                      <ServiceGlyph
                        icon={featuredDiagnostic.icon}
                        className="h-10 w-10 shrink-0 text-brand-600"
                      />
                      <h3 className="font-display text-3xl font-semibold leading-none tracking-[-0.03em] text-ink sm:text-[2.4rem]">
                        {featuredDiagnostic.name}
                      </h3>
                    </div>
                    <p className="mt-3 max-w-lg text-base leading-relaxed text-ink">
                      {featuredDiagnostic.summary}
                    </p>
                  </div>
                  <span className="mt-6 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ink/15 text-ink transition-colors group-hover:border-brand-600 group-hover:bg-brand-600 group-hover:text-white sm:mt-0">
                    <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
                  </span>
                </div>
              </Link>

              <div className="grid gap-5">
                {secondaryDiagnostics.map((service) => {
                  const image = getServiceImage(service.slug);
                  return (
                    <Link
                      key={service.slug}
                      href={`/servicios/${service.slug}`}
                      className="reveal group flex items-center gap-4 rounded-2xl border border-ink/10 bg-paper p-3.5 transition-colors hover:border-brand-200 sm:gap-5 sm:p-4"
                    >
                      <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-xl bg-cloud sm:h-32 sm:w-36">
                        <Image
                          src={image.src}
                          alt={image.alt}
                          fill
                          sizes="144px"
                          className="object-cover object-center transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none"
                        />
                      </div>
                      <div className="min-w-0 flex-1 py-1">
                        <h3 className="font-display text-2xl font-semibold leading-none tracking-[-0.03em] text-ink transition-colors group-hover:text-brand-700">
                          {service.name}
                        </h3>
                        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink">
                          {service.summary}
                        </p>
                        <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-brand-700">
                          Ver detalle
                          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* ── Solicitud y confirmación ────────────────────────────── */}
      <section className="bg-paper py-20 sm:py-28" aria-labelledby="solicitud-title">
        <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-10">
          <div className="reveal grid gap-6 lg:grid-cols-[1fr_0.6fr] lg:items-end">
            <h2
              id="solicitud-title"
              className="max-w-4xl text-balance font-display text-[clamp(2.45rem,5vw,4.5rem)] font-semibold leading-[0.92] tracking-[-0.04em] text-ink"
            >
              Tu cita se confirma{' '}
              <span className="text-brand-600">con personas.</span>
            </h2>
            <p className="max-w-md text-base leading-relaxed text-ink lg:pb-1.5">
              La reserva web es una solicitud responsable. Recepción valida la
              disponibilidad antes de confirmar, para cuidar tu tiempo y el de
              nuestros médicos.
            </p>
          </div>

          <div
            className="pass-notch reveal relative mt-12"
            style={{ '--notch-color': '#FFFFFF' } as React.CSSProperties}
          >
            <div className="overflow-hidden rounded-2xl border border-ink/10 bg-paper">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-brand-800 to-brand-600 px-5 py-4 text-white sm:px-8">
                <p className="font-display text-lg font-semibold tracking-[-0.02em]">
                  Pase de solicitud
                </p>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white">
                  UNIOR / Cita en línea
                </p>
                <Barcode light className="h-5 w-20" />
              </div>

              <ol className="grid lg:grid-cols-3">
                {requestSteps.map((step) => (
                  <li
                    key={step.number}
                    className="border-b border-dashed border-ink/15 p-6 last:border-b-0 sm:p-8 lg:border-b-0 lg:border-r lg:last:border-r-0"
                  >
                    <span className="font-display text-5xl font-semibold leading-none tracking-[-0.04em] text-brand-600">
                      {step.number}
                    </span>
                    <h3 className="mt-5 max-w-xs font-display text-xl font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-2xl">
                      {step.title}
                    </h3>
                    <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink">
                      {step.description}
                    </p>
                  </li>
                ))}
              </ol>

              <div className="flex flex-col items-start justify-between gap-4 border-t border-ink/10 bg-mist px-6 py-5 sm:flex-row sm:items-center sm:px-8">
                <p className="text-sm text-ink">
                  ¿Ya enviaste tu solicitud? Revisa tu correo o escríbenos para
                  conocer su estado.
                </p>
                <Link
                  href="/citas"
                  className="inline-flex shrink-0 items-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-5 py-3 text-sm font-bold text-white transition-[filter,transform] duration-200 hover:-translate-y-0.5 hover:brightness-110 motion-reduce:transform-none"
                >
                  Iniciar solicitud
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Nosotros ────────────────────────────────────────────── */}
      <section
        className="border-y border-ink/10 bg-mist py-20 sm:py-28"
        aria-labelledby="nosotros-title"
      >
        <div className="mx-auto grid w-full max-w-[1400px] gap-14 px-4 sm:px-6 lg:grid-cols-[0.95fr_1.05fr] lg:items-center lg:gap-16 lg:px-10">
          <div className="reveal relative mb-6 lg:mb-0">
            <div className="relative h-[420px] overflow-hidden rounded-2xl border border-ink/10 bg-cloud sm:h-[520px]">
              <Image
                src={siteImages.about.src}
                alt={siteImages.about.alt}
                fill
                sizes="(min-width: 1024px) 600px, 100vw"
                className="object-cover object-center"
              />
            </div>
            <div className="absolute -bottom-7 right-4 max-w-[260px] rounded-2xl bg-gradient-to-br from-brand-800 to-brand-600 p-5 text-white shadow-lift sm:right-6 sm:p-6">
              <p className="font-display text-xl font-semibold leading-[1.05] tracking-[-0.025em] sm:text-2xl">
                Atención coordinada de principio a fin.
              </p>
            </div>
          </div>

          <div>
            <h2
              id="nosotros-title"
              className="reveal max-w-xl text-balance font-display text-[clamp(2.45rem,4.6vw,4.25rem)] font-semibold leading-[0.92] tracking-[-0.04em] text-ink"
            >
              No es solo una cita.{' '}
              <span className="text-brand-600">Es alguien que te escucha.</span>
            </h2>
            <p className="reveal mt-6 max-w-lg text-base leading-relaxed text-ink">
              En el Policonsultorio UNIOR reunimos especialidades clínicas,
              laboratorio e imagenología con un equipo que coordina cada etapa
              de tu atención.
            </p>

            <div className="mt-8 border-t border-ink/10">
              {careValues.map((value) => (
                <div
                  key={value.title}
                  className="reveal grid gap-2 border-b border-ink/10 py-6 sm:grid-cols-[170px_1fr] sm:gap-8"
                >
                  <h3 className="font-display text-[1.65rem] font-semibold leading-none tracking-[-0.03em] text-brand-700 sm:text-[1.75rem]">
                    {value.title}
                  </h3>
                  <p className="max-w-lg text-base leading-relaxed text-ink">
                    {value.text}
                  </p>
                </div>
              ))}
            </div>

            <Link
              href="/nosotros"
              className="link-underline mt-7 inline-flex items-center gap-1.5 text-sm font-bold text-ink hover:text-brand-700"
            >
              Conoce el Policonsultorio
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* ── Promociones ─────────────────────────────────────────── */}
      {promotions.length > 0 ? (
        <section className="bg-paper py-20 sm:py-28" aria-labelledby="promociones-title">
          <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-10">
            <div className="reveal flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2
                  id="promociones-title"
                  className="max-w-3xl text-balance font-display text-[clamp(2.45rem,5vw,4.5rem)] font-semibold leading-[0.92] tracking-[-0.04em] text-ink"
                >
                  Beneficios que <span className="text-brand-600">se sienten.</span>
                </h2>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-ink">
                  Promociones vigentes del Policonsultorio UNIOR. Revisa las
                  condiciones y consulta disponibilidad antes de agendar.
                </p>
              </div>
              <Link
                href="/promociones"
                className="link-underline inline-flex shrink-0 items-center gap-1.5 text-sm font-bold text-ink hover:text-brand-700"
              >
                Ver todas las promociones
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-11 space-y-5">
              {promotions.slice(0, 2).map((promo) => (
                <article
                  key={promo.id}
                  className="pass-notch reveal relative"
                  style={{ '--notch-color': '#FFFFFF' } as React.CSSProperties}
                >
                  <div className="grid overflow-hidden rounded-2xl border border-ink/10 bg-paper lg:grid-cols-[230px_1fr]">
                    <div className="relative flex min-h-[150px] items-center justify-center overflow-hidden bg-gradient-to-br from-brand-800 to-brand-600 p-6 text-white">
                      {promo.imageUrl ? (
                        <>
                          <img
                            src={promo.imageUrl}
                            alt=""
                            width={600}
                            height={400}
                            loading="lazy"
                            className="absolute inset-0 h-full w-full object-cover"
                          />
                          <div
                            aria-hidden="true"
                            className="absolute inset-0 bg-gradient-to-t from-brand-800/85 via-brand-800/25 to-transparent"
                          />
                        </>
                      ) : (
                        <span
                          aria-hidden="true"
                          className="absolute -right-5 -top-8 select-none font-display text-[10rem] font-semibold leading-none text-white/10"
                        >
                          +
                        </span>
                      )}
                      <div className="relative text-center">
                        <span className="block font-display text-6xl font-semibold leading-none tracking-[-0.05em]">
                          {promo.discountPercentage !== null &&
                          promo.discountPercentage !== undefined
                            ? `-${Number(promo.discountPercentage).toFixed(0)}%`
                            : 'UNIOR'}
                        </span>
                        <span className="mt-2 block text-[11px] font-bold uppercase tracking-[0.16em] text-white">
                          Beneficio vigente
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col p-6 sm:p-8">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <h3 className="max-w-2xl font-display text-2xl font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-3xl">
                          {promo.title}
                        </h3>
                        {promo.startDate || promo.endDate ? (
                          <span className="rounded-md bg-mist px-3 py-1.5 text-xs font-semibold text-ink">
                            {promo.startDate ? formatDateOnly(promo.startDate) : 'Desde hoy'}
                            {' — '}
                            {promo.endDate ? formatDateOnly(promo.endDate) : 'Hasta nuevo aviso'}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink">
                        {promo.shortDescription}
                      </p>
                      {promo.validityNotes ? (
                        <p className="mt-3 text-sm font-semibold text-brand-700">
                          {promo.validityNotes}
                        </p>
                      ) : null}
                      <div className="mt-6 flex flex-wrap items-center gap-5 border-t border-dashed border-ink/15 pt-5">
                        <Link
                          href="/citas"
                          className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-5 py-2.5 text-sm font-bold text-white transition-[filter] duration-200 hover:brightness-110"
                        >
                          Agendar cita
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        <a
                          href={whatsappUrl(`Hola, quiero información sobre la promoción "${promo.title}".`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="link-underline text-sm font-semibold text-ink hover:text-brand-700"
                        >
                          Consultar condiciones
                        </a>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* ── Noticias ────────────────────────────────────────────── */}
      {leadArticle ? (
        <section
          className="border-y border-ink/10 bg-mist py-20 sm:py-28"
          aria-labelledby="noticias-title"
        >
          <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-10">
            <div className="reveal flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <h2
                id="noticias-title"
                className="max-w-3xl text-balance font-display text-[clamp(2.45rem,5vw,4.5rem)] font-semibold leading-[0.92] tracking-[-0.04em] text-ink"
              >
                Lo último, <span className="text-brand-600">sin rodeos.</span>
              </h2>
              <Link
                href="/noticias"
                className="link-underline inline-flex shrink-0 items-center gap-1.5 text-sm font-bold text-ink hover:text-brand-700"
              >
                Ver todas las noticias
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-11 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
              <article className="reveal">
                <Link
                  href={`/noticias/${leadArticle.slug}`}
                  className="group grid h-full overflow-hidden rounded-2xl border border-ink/10 bg-paper transition-colors hover:border-brand-200 sm:grid-cols-[0.9fr_1.1fr]"
                >
                  <div className="relative min-h-[230px] overflow-hidden bg-cloud sm:min-h-[360px]">
                    <img
                      src={getNewsImage(leadArticle, 0)}
                      alt=""
                      width={800}
                      height={600}
                      loading="lazy"
                      className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transform-none"
                    />
                    <span className="absolute left-5 top-5 rounded-md bg-paper px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-brand-700">
                      {leadArticle.category ?? 'Actualidad'}
                    </span>
                  </div>

                  <div className="flex flex-col justify-between p-6 sm:p-8">
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        {formatDateShort(
                          leadArticle.publishedAt ?? leadArticle.createdAt,
                        )}
                      </p>
                      <h3 className="mt-3 text-balance font-display text-[clamp(1.75rem,2.8vw,2.65rem)] font-semibold leading-[0.98] tracking-[-0.035em] text-ink transition-colors group-hover:text-brand-700">
                        {leadArticle.title}
                      </h3>
                      {leadArticle.excerpt ? (
                        <p className="mt-4 max-w-lg text-sm leading-relaxed text-ink sm:text-base">
                          {leadArticle.excerpt}
                        </p>
                      ) : null}
                    </div>
                    <span className="mt-8 inline-flex items-center gap-2 text-sm font-bold text-brand-700">
                      Leer noticia
                      <span
                        aria-hidden="true"
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-ink/15 text-ink transition-colors duration-200 group-hover:border-brand-600 group-hover:bg-brand-600 group-hover:text-white"
                      >
                        <ArrowRight className="h-4 w-4" />
                      </span>
                    </span>
                  </div>
                </Link>
              </article>

              {secondaryArticles.length > 0 ? (
                <div className="reveal flex flex-col border-t border-ink/10">
                  {secondaryArticles.slice(0, 2).map((article, index) => (
                    <article key={article.id} className="border-b border-ink/10">
                      <Link
                        href={`/noticias/${article.slug}`}
                        className="group flex h-full flex-col gap-4 py-5 sm:flex-row sm:items-start"
                      >
                        <span className="relative h-32 w-full shrink-0 overflow-hidden rounded-xl bg-cloud sm:h-28 sm:w-36">
                          <img
                            src={getNewsImage(article, index + 1)}
                            alt=""
                            width={400}
                            height={300}
                            loading="lazy"
                            className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none"
                          />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-bold uppercase tracking-[0.14em] text-brand-700">
                            {article.category ?? 'Actualidad'} ·{' '}
                            {formatDateShort(article.publishedAt ?? article.createdAt)}
                          </span>
                          <h3 className="mt-2 text-balance font-display text-xl font-semibold leading-[1.05] tracking-[-0.03em] text-ink transition-colors group-hover:text-brand-700 sm:text-2xl">
                            {article.title}
                          </h3>
                          {article.excerpt ? (
                            <span className="mt-2 line-clamp-2 block text-sm leading-relaxed text-ink">
                              {article.excerpt}
                            </span>
                          ) : null}
                          <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-ink">
                            Leer noticia
                            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                          </span>
                        </span>
                      </Link>
                    </article>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {/* ── Preguntas frecuentes ────────────────────────────────── */}
      <section className="bg-paper py-20 sm:py-28" aria-labelledby="faq-title">
        <div className="mx-auto grid w-full max-w-[1400px] gap-10 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16 lg:px-10">
          <div className="reveal self-start">
            <h2
              id="faq-title"
              className="max-w-xl text-balance font-display text-[clamp(2.45rem,4.6vw,4.25rem)] font-semibold leading-[0.92] tracking-[-0.04em] text-ink"
            >
              Preguntas que aparecen{' '}
              <span className="text-brand-600">antes de una cita.</span>
            </h2>
            <p className="mt-6 max-w-sm text-base leading-relaxed text-ink">
              Si tienes otra duda, recepción puede orientarte por teléfono o
              WhatsApp en horario de atención.
            </p>
            <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm font-bold text-ink">
              <a
                href={whatsappUrl('Hola, tengo una consulta antes de agendar una cita.')}
                target="_blank"
                rel="noopener noreferrer"
                className="link-underline hover:text-brand-700"
              >
                WhatsApp {siteConfig.whatsappDisplay}
              </a>
              <a
                href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`}
                className="link-underline hover:text-brand-700"
              >
                Teléfono {siteConfig.phoneDisplay}
              </a>
            </div>
          </div>
          <div className="reveal">
            <FaqAccordion />
          </div>
        </div>
      </section>
    </>
  );
}
