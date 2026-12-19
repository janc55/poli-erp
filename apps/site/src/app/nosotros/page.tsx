import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  CalendarCheck,
  Check,
  HeartHandshake,
  Microscope,
  Scan,
  Stethoscope,
  Users,
} from 'lucide-react';
import { Breadcrumbs, PageHero } from '@/components/PageHero';
import { siteConfig, whatsappUrl } from '@/content/site';

export const metadata: Metadata = {
  title: 'Nosotros',
  description:
    'Conoce el Policonsultorio UNIOR: atención médica integral, laboratorio clínico, imagenología y un equipo comprometido con tu salud.',
  alternates: { canonical: '/nosotros' },
};

const values = [
  {
    icon: HeartHandshake,
    title: 'Trato humano',
    text: 'Escuchamos y orientamos a cada paciente con respeto, empatía y claridad.',
  },
  {
    icon: Stethoscope,
    title: 'Calidad clínica',
    text: 'Promovemos una atención profesional basada en evaluación, diagnóstico y seguimiento.',
  },
  {
    icon: Microscope,
    title: 'Tecnología diagnóstica',
    text: 'Integramos laboratorio clínico, ecografía, tomografía y rayos X para apoyar las decisiones médicas.',
  },
  {
    icon: Users,
    title: 'Trabajo en equipo',
    text: 'Recepción, médicos, laboratorio e imagenología coordinan cada etapa de tu atención.',
  },
];

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="Nosotros"
        title="Un policonsultorio pensado para acompañar tu salud"
        description="En el Policonsultorio UNIOR reunimos especialidades clínicas, laboratorio clínico e imagenología en un mismo lugar, con atención cercana y procesos organizados."
      >
        <Breadcrumbs items={[{ label: 'Nosotros' }]} />
      </PageHero>

      <section className="py-16 sm:py-20">
        <div className="mx-auto grid w-full max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
              Nuestra institución
            </p>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-900">
              Innovación en salud y servicio
            </h2>
            <div className="mt-5 space-y-4 text-[15px] leading-relaxed text-ink-600">
              <p>
                El Policonsultorio UNIOR nace con el objetivo de acercar servicios
                de salud integrales a la comunidad universitaria y a las familias
                de nuestro entorno. Nuestra propuesta combina atención clínica,
                apoyo diagnóstico y orientación preventiva.
              </p>
              <p>
                Contamos con especialidades médicas, laboratorio clínico y
                servicios de imagenología. Cada área trabaja de forma coordinada
                para que el paciente reciba una atención clara desde su llegada
                hasta la entrega de resultados.
              </p>
              <p>
                Creemos que la tecnología solo tiene sentido cuando se acompaña de
                un trato humano. Por eso procuramos que cada persona se sienta
                escuchada, orientada y respetada.
              </p>
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/citas"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-800 to-brand-500 px-5 py-3 text-sm font-semibold text-white shadow-card hover:from-brand-700 hover:to-brand-600"
              >
                <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                Agendar cita
              </Link>
              <a
                href={whatsappUrl('Hola, me gustaría conocer más sobre el Policonsultorio UNIOR.')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-5 py-3 text-sm font-semibold text-ink-800 hover:border-brand-200 hover:bg-brand-50"
              >
                Escribir por WhatsApp
              </a>
            </div>
          </div>

          <div className="relative">
            <div className="overflow-hidden rounded-[2rem] border border-ink-100 shadow-soft">
              <Image
                src="/images/tomografo.jpeg"
                alt="Equipo de diagnóstico por imagen del Policonsultorio UNIOR"
                width={1600}
                height={893}
                sizes="(min-width: 1024px) 560px, 100vw"
                className="h-[320px] w-full object-cover sm:h-[420px]"
              />
            </div>
            <div className="absolute -bottom-5 left-5 right-5 rounded-2xl border border-ink-100 bg-white/95 p-4 shadow-card backdrop-blur sm:left-8 sm:right-auto sm:w-72">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <Scan className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink-900">
                    Diagnóstico integrado
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-500">
                    Laboratorio, ecografía, tomografía y rayos X en un mismo lugar.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-ink-100 bg-white py-16 sm:py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
              Lo que nos guía
            </p>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-900">
              Nuestros valores
            </h2>
          </div>
          <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {values.map((value) => {
              const Icon = value.icon;
              return (
                <div
                  key={value.title}
                  className="rounded-2xl border border-ink-100 bg-cream p-6"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-brand-700 shadow-sm">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 font-display text-lg font-semibold text-ink-900">
                    {value.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-500">
                    {value.text}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="py-16 sm:py-20">
        <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div className="rounded-2xl border border-ink-100 bg-white p-7 shadow-sm">
            <h2 className="font-display text-2xl font-semibold text-ink-900">
              Nuestra misión
            </h2>
            <p className="mt-4 leading-relaxed text-ink-600">
              Brindar atención médica integral, accesible y de calidad, combinando
              profesionales comprometidos, procesos claros y servicios de apoyo
              diagnóstico para mejorar la salud y el bienestar de nuestros
              pacientes.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-ink-700">
              {[
                'Orientación clara desde la primera consulta',
                'Coordinación entre especialidades y diagnóstico',
                'Uso responsable de la tecnología médica',
                'Respeto por la privacidad y confidencialidad del paciente',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-brand-800 via-brand-700 to-brand-500 p-7 text-white shadow-soft sm:p-9">
            <h2 className="font-display text-2xl font-semibold">Nuestra visión</h2>
            <p className="mt-4 leading-relaxed text-white/85">
              Ser un referente de atención médica integral en nuestro entorno,
              reconocido por la calidad humana de su equipo, la organización de sus
              servicios y su compromiso con la prevención y el diagnóstico
              oportuno.
            </p>
            <div className="mt-8 rounded-2xl border border-white/15 bg-white/10 p-5">
              <p className="text-sm font-medium text-white/80">Visítanos</p>
              <p className="mt-2 text-lg font-semibold">{siteConfig.address}</p>
              <p className="mt-1 text-sm text-white/75">{siteConfig.hours}</p>
              <Link
                href="/contacto"
                className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-white underline decoration-white/30 underline-offset-4 hover:decoration-white"
              >
                Ver contacto y ubicación
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
