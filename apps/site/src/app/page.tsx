import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  CalendarCheck,
  Clock,
  FlaskConical,
  HeartHandshake,
  MapPin,
  Phone,
  Scan,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { FaqAccordion } from '@/components/FaqAccordion';
import { JsonLd } from '@/components/JsonLd';
import { ServiceIcon } from '@/components/ServiceIcon';
import { siteConfig, whatsappUrl } from '@/content/site';
import { faqs, services } from '@/content/services';
import { fetchNews, fetchPromotions } from '@/lib/public-api';
import { formatDateShort } from '@/lib/utils';

export const revalidate = 300;

const featuredServices = services.filter((service) =>
  [
    'pediatria',
    'ginecologia-obstetricia',
    'medicina-interna',
    'traumatologia',
    'laboratorio-clinico',
    'ecografia',
    'tomografia',
    'rayos-x',
  ].includes(service.slug),
);

const steps = [
  {
    number: '01',
    title: 'Elige tu especialidad',
    description:
      'Selecciona el servicio y el médico que necesitas. Verás solo los profesionales disponibles.',
    icon: Stethoscope,
  },
  {
    number: '02',
    title: 'Reserva tu horario',
    description:
      'Consulta los horarios libres y confirma tu cita en línea en pocos pasos.',
    icon: CalendarCheck,
  },
  {
    number: '03',
    title: 'Recibe tu confirmación',
    description:
      'Te enviaremos la confirmación por correo. El día de tu cita acude con tu documento de identidad.',
    icon: HeartHandshake,
  },
];

export default async function HomePage() {
  const [{ data: news }, promotions] = await Promise.all([
    fetchNews({ limit: 3 }),
    fetchPromotions(),
  ]);

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: faqs.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: faq.answer,
            },
          })),
        }}
      />

      {/* Hero */}
      <section className="relative overflow-hidden bg-cream">
        <div className="brand-grid pointer-events-none absolute inset-0 opacity-50" aria-hidden="true" />
        <div
          className="pointer-events-none absolute -right-24 -top-32 h-[26rem] w-[26rem] rounded-full bg-brand-100/70 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative mx-auto grid w-full max-w-7xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 sm:pb-24 sm:pt-16 lg:grid-cols-[1.02fr_0.98fr] lg:gap-14 lg:px-8 lg:pb-28 lg:pt-20">
          <div className="animate-fade-up">
            <p className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/80 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-brand-700 shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-500" aria-hidden="true" />
              Innovación en salud y servicio
            </p>
            <h1 className="text-balance mt-6 font-display text-4xl font-semibold leading-[1.06] tracking-tight text-ink-900 sm:text-5xl lg:text-[3.7rem]">
              Cuidamos tu salud con{' '}
              <span className="bg-gradient-to-r from-brand-800 to-brand-500 bg-clip-text text-transparent">
                tecnología y trato humano
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-ink-600 sm:text-lg">
              Atención médica integral en especialidades clínicas, laboratorio
              clínico e imagenología, con un equipo profesional comprometido con
              tu bienestar y el de tu familia.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/citas"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-800 to-brand-500 px-6 py-3.5 text-sm font-semibold text-white shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 motion-reduce:transform-none"
              >
                <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                Agendar cita en línea
              </Link>
              <Link
                href="/servicios"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-ink-200 bg-white px-6 py-3.5 text-sm font-semibold text-ink-800 shadow-sm transition-colors hover:border-brand-200 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                Ver servicios
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-9 grid gap-3 border-t border-ink-100 pt-6 text-sm text-ink-600 sm:grid-cols-2">
              <a
                href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`}
                className="inline-flex items-center gap-2.5 rounded-lg px-1 py-1.5 hover:text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                <Phone className="h-4 w-4 text-brand-600" aria-hidden="true" />
                {siteConfig.phoneDisplay}
              </a>
              <p className="inline-flex items-center gap-2.5 px-1 py-1.5">
                <Clock className="h-4 w-4 text-brand-600" aria-hidden="true" />
                {siteConfig.hoursShort}
              </p>
              <p className="inline-flex items-center gap-2.5 px-1 py-1.5 sm:col-span-2">
                <MapPin className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                {siteConfig.address}
              </p>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-xl lg:max-w-none">
            <div className="relative overflow-hidden rounded-[2rem] border border-white/60 bg-ink-900 shadow-soft">
              <Image
                src="/images/tomografo.jpeg"
                alt="Equipo de tomografía del Policonsultorio UNIOR"
                width={1600}
                height={893}
                priority
                sizes="(min-width: 1024px) 560px, (min-width: 640px) 640px, 100vw"
                className="h-[300px] w-full object-cover sm:h-[380px] lg:h-[480px]"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-ink-900/80 via-ink-900/10 to-transparent"
                aria-hidden="true"
              />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
                <div className="rounded-2xl border border-white/15 bg-white/10 p-4 text-white backdrop-blur-md sm:p-5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-white/80">
                    <Scan className="h-4 w-4" aria-hidden="true" />
                    Diagnóstico e imagenología
                  </div>
                  <p className="mt-2 font-display text-xl font-semibold sm:text-2xl">
                    Laboratorio, ecografía, tomografía y rayos X
                  </p>
                </div>
              </div>
            </div>

            <div className="absolute -left-3 top-5 hidden rounded-2xl border border-ink-100 bg-white/95 p-3.5 shadow-card backdrop-blur sm:block lg:-left-8">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <Stethoscope className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-medium text-ink-500">Atención integral</p>
                  <p className="text-sm font-semibold text-ink-900">
                    Especialidades médicas
                  </p>
                </div>
              </div>
            </div>

            <div className="absolute -bottom-5 -right-2 hidden rounded-2xl border border-ink-100 bg-white p-3.5 shadow-card sm:block lg:-right-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <CalendarCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-medium text-ink-500">Reserva en línea</p>
                  <p className="text-sm font-semibold text-ink-900">Cita en minutos</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Franja de confianza */}
      <section className="border-y border-ink-100 bg-white">
        <div className="mx-auto grid w-full max-w-7xl gap-5 px-4 py-8 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          {[
            {
              icon: CalendarCheck,
              title: 'Reserva en línea',
              text: 'Agenda tu cita eligiendo especialidad, médico y horario.',
            },
            {
              icon: Stethoscope,
              title: 'Especialidades médicas',
              text: 'Atención clínica para niños, adultos y salud de la mujer.',
            },
            {
              icon: FlaskConical,
              title: 'Laboratorio clínico',
              text: 'Procesos organizados y resultados oportunos.',
            },
            {
              icon: Scan,
              title: 'Imagenología',
              text: 'Ecografía, tomografía y radiología para apoyo diagnóstico.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="flex items-start gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-ink-900">{item.title}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-ink-500">{item.text}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Servicios */}
      <section className="py-20 sm:py-24" aria-labelledby="servicios-home">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="reveal flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
                Nuestros servicios
              </p>
              <h2
                id="servicios-home"
                className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl"
              >
                Atención médica y diagnóstico en un solo lugar
              </h2>
              <p className="mt-4 text-ink-600">
                Consultas con especialistas, estudios de laboratorio e
                imagenología con una atención cercana y organizada.
              </p>
            </div>
            <Link
              href="/servicios"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-800 shadow-sm transition-colors hover:border-brand-200 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              Ver todos los servicios
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="reveal mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {featuredServices.map((service) => (
              <Link
                key={service.slug}
                href={`/servicios/${service.slug}`}
                className="group flex flex-col rounded-2xl border border-ink-100 bg-white p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-brand-200 hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 motion-reduce:transform-none"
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
                  Conocer más
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Nosotros teaser */}
      <section className="bg-white py-20 sm:py-24" aria-labelledby="nosotros-home">
        <div className="mx-auto grid w-full max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div className="reveal relative">
            <div className="rounded-[2rem] bg-gradient-to-br from-brand-800 via-brand-600 to-brand-500 p-8 text-white shadow-soft sm:p-10">
              <Image
                src="/brand/logo-blanco.webp"
                alt=""
                width={260}
                height={110}
                className="h-12 w-auto opacity-95"
              />
              <p className="mt-8 font-display text-2xl font-semibold leading-snug sm:text-3xl">
                Tecnología para diagnosticar mejor. Personas para cuidar de verdad.
              </p>
              <p className="mt-4 text-sm leading-relaxed text-white/80">
                Integramos consulta médica, laboratorio clínico e imagenología
                para acompañar cada etapa de tu atención.
              </p>
              <div className="mt-8 flex flex-wrap gap-2">
                {['Pediatría', 'Ginecología', 'Medicina interna', 'Traumatología', 'Laboratorio', 'Imagenología'].map(
                  (item) => (
                    <span
                      key={item}
                      className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white"
                    >
                      {item}
                    </span>
                  ),
                )}
              </div>
            </div>
          </div>
          <div className="reveal">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
              Por qué elegirnos
            </p>
            <h2
              id="nosotros-home"
              className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl"
            >
              Una atención integral, clara y humana
            </h2>
            <p className="mt-4 text-ink-600">
              Sabemos que acudir a una consulta puede generar dudas. Por eso
              organizamos cada paso para que reserves fácil, llegues con
              indicaciones claras y recibas orientación durante tu atención.
            </p>
            <ul className="mt-8 space-y-4">
              {[
                {
                  icon: CalendarCheck,
                  title: 'Reserva en línea',
                  text: 'Disponibilidad real de horarios por especialidad y médico.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Procesos organizados',
                  text: 'Recepción, laboratorio e imagenología coordinan tu atención.',
                },
                {
                  icon: Sparkles,
                  title: 'Tecnología y trato cercano',
                  text: 'Equipos de diagnóstico con acompañamiento profesional.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.title} className="flex items-start gap-3.5">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="font-semibold text-ink-900">{item.title}</h3>
                      <p className="mt-1 text-sm text-ink-500">{item.text}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
            <Link
              href="/nosotros"
              className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:text-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              Conoce más sobre nosotros
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* Promociones */}
      {promotions.length > 0 ? (
        <section className="py-20 sm:py-24" aria-labelledby="promociones-home">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="reveal max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
                Promociones
              </p>
              <h2
                id="promociones-home"
                className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl"
              >
                Beneficios vigentes para tu salud
              </h2>
            </div>
            <div className="reveal mt-10 grid gap-5 md:grid-cols-2">
              {promotions.slice(0, 2).map((promo) => (
                <article
                  key={promo.id}
                  className="relative flex flex-col overflow-hidden rounded-2xl border border-brand-100 bg-white p-6 shadow-sm sm:p-7"
                >
                  {promo.discountPercentage !== null &&
                  promo.discountPercentage !== undefined ? (
                    <span className="absolute right-5 top-5 rounded-full bg-brand-600 px-3 py-1 text-xs font-bold text-white shadow-sm">
                      -{Number(promo.discountPercentage).toFixed(0)}%
                    </span>
                  ) : null}
                  <h3 className="pr-16 font-display text-xl font-semibold text-ink-900">
                    {promo.title}
                  </h3>
                  <p className="mt-2.5 flex-1 text-sm leading-relaxed text-ink-600">
                    {promo.shortDescription}
                  </p>
                  {promo.validityNotes ? (
                    <p className="mt-4 text-xs font-medium text-emerald-700">
                      {promo.validityNotes}
                    </p>
                  ) : null}
                  <div className="mt-6 flex flex-wrap gap-3">
                    <Link
                      href="/citas"
                      className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    >
                      Agendar cita
                    </Link>
                    <a
                      href={whatsappUrl(`Hola, quiero información sobre la promoción "${promo.title}".`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl border border-ink-200 px-4 py-2 text-sm font-semibold text-ink-700 transition-colors hover:border-brand-200 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    >
                      Consultar por WhatsApp
                    </a>
                  </div>
                </article>
              ))}
            </div>
            <div className="mt-8">
              <Link
                href="/promociones"
                className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:text-brand-800"
              >
                Ver todas las promociones
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      {/* Cómo agendar */}
      <section className="bg-ink-900 py-20 text-white sm:py-24" aria-labelledby="agendar-home">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="reveal grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-300">
                Reserva en línea
              </p>
              <h2
                id="agendar-home"
                className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl"
              >
                Agenda tu cita en tres pasos
              </h2>
              <p className="mt-4 max-w-lg text-ink-300">
                Elige tu especialidad, revisa los horarios disponibles y confirma
                tu cita. También puedes escribirnos por WhatsApp si tienes dudas.
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Link
                  href="/citas"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-brand-800 transition-colors hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                >
                  <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                  Reservar ahora
                </Link>
                <a
                  href={whatsappUrl('Hola, quisiera orientación para agendar una cita.')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                >
                  Escribir por WhatsApp
                </a>
              </div>
            </div>
            <ol className="grid gap-4 sm:grid-cols-3">
              {steps.map((step) => {
                const Icon = step.icon;
                return (
                  <li
                    key={step.number}
                    className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/20 text-brand-200">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="font-mono text-xs text-white/40">
                        {step.number}
                      </span>
                    </div>
                    <h3 className="mt-5 font-display text-base font-semibold">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-300">
                      {step.description}
                    </p>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>

      {/* Noticias */}
      {news.length > 0 ? (
        <section className="py-20 sm:py-24" aria-labelledby="noticias-home">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="reveal flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
                  Actualidad
                </p>
                <h2
                  id="noticias-home"
                  className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl"
                >
                  Últimas noticias
                </h2>
              </div>
              <Link
                href="/noticias"
                className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:text-brand-800"
              >
                Ver todas
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            <div className="reveal mt-10 grid gap-6 md:grid-cols-3">
              {news.map((article) => (
                <article
                  key={article.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-sm transition-all hover:-translate-y-1 hover:shadow-card motion-reduce:transform-none"
                >
                  <Link href={`/noticias/${article.slug}`} className="flex h-full flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
                    {article.coverImageUrl ? (
                      <img
                        src={article.coverImageUrl}
                        alt=""
                        loading="lazy"
                        className="h-48 w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-48 items-center justify-center bg-gradient-to-br from-brand-50 to-brand-100/70">
                        <Image
                          src="/brand/icon.webp"
                          alt=""
                          width={72}
                          height={72}
                          className="h-16 w-16 rounded-2xl opacity-80"
                        />
                      </div>
                    )}
                    <div className="flex flex-1 flex-col p-6">
                      <p className="text-xs font-medium text-brand-700">
                        {formatDateShort(article.publishedAt ?? article.createdAt)}
                        {article.category ? ` · ${article.category}` : ''}
                      </p>
                      <h3 className="mt-2.5 font-display text-lg font-semibold leading-snug text-ink-900 group-hover:text-brand-700">
                        {article.title}
                      </h3>
                      {article.excerpt ? (
                        <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-500">
                          {article.excerpt}
                        </p>
                      ) : null}
                      <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700">
                        Leer noticia
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" />
                      </span>
                    </div>
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Preguntas frecuentes + contacto */}
      <section className="border-t border-ink-100 bg-white py-20 sm:py-24" aria-labelledby="contacto-home">
        <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:px-8">
          <div className="reveal">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
              Preguntas frecuentes
            </p>
            <h2
              id="contacto-home"
              className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl"
            >
              ¿Tienes dudas antes de tu cita?
            </h2>
            <p className="mt-4 max-w-xl text-ink-600">
              Reunimos las consultas más comunes. Si necesitas más ayuda, nuestro
              equipo puede orientarte por teléfono o WhatsApp.
            </p>
            <div className="mt-8">
              <FaqAccordion />
            </div>
          </div>

          <aside className="reveal">
            <div className="rounded-2xl border border-ink-100 bg-cream p-6 shadow-sm sm:p-8">
              <h2 className="font-display text-2xl font-semibold text-ink-900">
                Estamos para ayudarte
              </h2>
              <p className="mt-2 text-sm text-ink-500">
                Escríbenos o llámanos en horario de atención.
              </p>
              <ul className="mt-6 space-y-4 text-sm">
                <li className="flex items-start gap-3">
                  <Phone className="mt-0.5 h-4 w-4 text-brand-600" aria-hidden="true" />
                  <div>
                    <p className="font-medium text-ink-900">Teléfono</p>
                    <a href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`} className="text-ink-600 hover:text-brand-700">
                      {siteConfig.phoneDisplay}
                    </a>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 text-brand-600" aria-hidden="true" />
                  <div>
                    <p className="font-medium text-ink-900">Dirección</p>
                    <p className="text-ink-600">{siteConfig.address}</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <Clock className="mt-0.5 h-4 w-4 text-brand-600" aria-hidden="true" />
                  <div>
                    <p className="font-medium text-ink-900">Horario</p>
                    <p className="text-ink-600">{siteConfig.hours}</p>
                  </div>
                </li>
              </ul>
              <div className="mt-7 flex flex-col gap-3">
                <Link
                  href="/citas"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-800 to-brand-500 px-5 py-3 text-sm font-semibold text-white shadow-card transition-colors hover:from-brand-700 hover:to-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                  Reservar cita en línea
                </Link>
                <a
                  href={whatsappUrl('Hola, me gustaría recibir información sobre los servicios del Policonsultorio UNIOR.')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-ink-200 bg-white px-5 py-3 text-sm font-semibold text-ink-800 transition-colors hover:border-brand-200 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  Escribir por WhatsApp
                </a>
                <Link
                  href="/contacto"
                  className="text-center text-sm font-medium text-brand-700 hover:text-brand-800"
                >
                  Ver página de contacto
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
