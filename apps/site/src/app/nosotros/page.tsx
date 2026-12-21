import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { JsonLd } from '@/components/JsonLd';
import { Breadcrumbs, PageHero } from '@/components/PageHero';
import { siteConfig, whatsappUrl } from '@/content/site';
import { siteImages } from '@/content/images';

export const metadata: Metadata = {
  title: 'Nosotros',
  description:
    'Conoce el Policonsultorio UNIOR: atención médica integral, laboratorio clínico, imagenología y un equipo comprometido con tu salud.',
  alternates: { canonical: '/nosotros' },
};

const values = [
  {
    title: 'Trato humano',
    text: 'Escuchamos y orientamos a cada paciente con respeto, empatía y claridad.',
  },
  {
    title: 'Calidad clínica',
    text: 'Promovemos una atención profesional basada en evaluación, diagnóstico y seguimiento.',
  },
  {
    title: 'Tecnología con propósito',
    text: 'Integramos laboratorio clínico, ecografía, tomografía y rayos X para apoyar decisiones médicas.',
  },
  {
    title: 'Trabajo en equipo',
    text: 'Recepción, médicos, laboratorio e imagenología coordinan cada etapa de tu atención.',
  },
];

export default function AboutPage() {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'AboutPage',
          name: `Nosotros | ${siteConfig.name}`,
          url: `${siteConfig.url}/nosotros`,
        }}
      />

      <PageHero
        title={
          <>
            Un policonsultorio pensado{' '}
            <span className="text-brand-600">para acompañarte.</span>
          </>
        }
        description="En el Policonsultorio UNIOR reunimos especialidades clínicas, laboratorio clínico e imagenología en un mismo lugar, con atención cercana y procesos organizados."
      >
        <Breadcrumbs items={[{ label: 'Nosotros' }]} />
      </PageHero>

      <section className="bg-paper py-16 sm:py-24">
        <div className="mx-auto grid w-full max-w-[1400px] gap-12 px-4 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16 lg:px-10">
          <div className="reveal">
            <h2 className="max-w-3xl text-balance font-display text-[clamp(2.4rem,4.8vw,4.4rem)] font-semibold leading-[0.92] tracking-[-0.04em] text-ink">
              Innovación en salud,{' '}
              <span className="text-brand-600">sin perder lo humano.</span>
            </h2>
            <div className="mt-8 max-w-2xl space-y-5 text-base leading-relaxed text-ink sm:text-lg">
              <p>
                El Policonsultorio UNIOR nace con el objetivo de acercar
                servicios de salud integrales a la comunidad universitaria y a
                las familias de nuestro entorno. Nuestra propuesta combina
                atención clínica, apoyo diagnóstico y orientación preventiva.
              </p>
              <p>
                Contamos con especialidades médicas, laboratorio clínico y
                servicios de imagenología. Cada área trabaja de forma coordinada
                para que el paciente reciba una atención clara desde su llegada
                hasta la entrega de resultados.
              </p>
              <p>
                Creemos que la tecnología solo tiene sentido cuando se acompaña
                de un trato humano. Por eso procuramos que cada persona se
                sienta escuchada, orientada y respetada.
              </p>
            </div>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link
                href="/citas"
                className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-5 py-3 text-sm font-bold text-white transition-[filter,transform] duration-200 hover:-translate-y-0.5 hover:brightness-110 motion-reduce:transform-none"
              >
                Solicitar cita
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href={whatsappUrl('Hola, me gustaría conocer más sobre el Policonsultorio UNIOR.')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-[10px] border border-ink/15 px-5 py-3 text-sm font-bold text-ink transition-colors hover:border-brand-600 hover:bg-brand-50 hover:text-brand-700"
              >
                Escribir por WhatsApp
              </a>
            </div>
          </div>

          <div className="reveal relative mb-6 lg:mb-0">
            <div className="relative h-[440px] overflow-hidden rounded-2xl border border-ink/10 bg-cloud sm:h-[540px]">
              <Image
                src={siteImages.about.src}
                alt={siteImages.about.alt}
                fill
                sizes="(min-width: 1024px) 600px, 100vw"
                className="object-cover object-center"
              />
            </div>
            <div className="absolute -bottom-7 left-4 max-w-[290px] rounded-2xl bg-gradient-to-br from-brand-800 to-brand-600 p-6 text-white shadow-lift sm:left-6 sm:p-7">
              <p className="font-display text-[clamp(1.4rem,2.4vw,1.9rem)] font-semibold leading-[1.05] tracking-[-0.03em]">
                “Tecnología para diagnosticar mejor. Personas para cuidar de
                verdad.”
              </p>
            </div>
          </div>
        </div>
      </section>

      <section
        className="border-y border-ink/10 bg-mist py-16 sm:py-24"
        aria-labelledby="valores-title"
      >
        <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-10">
          <div className="reveal max-w-3xl">
            <h2
              id="valores-title"
              className="text-balance font-display text-[clamp(2.4rem,4.8vw,4.4rem)] font-semibold leading-[0.92] tracking-[-0.04em] text-ink"
            >
              Lo que nos guía{' '}
              <span className="text-brand-600">en cada atención.</span>
            </h2>
          </div>
          <div className="mt-11 grid border-t border-ink/15 sm:grid-cols-2">
            {values.map((value, index) => (
              <div
                key={value.title}
                className="reveal border-b border-ink/15 py-7 sm:odd:border-r sm:odd:pr-8 sm:even:pl-8 lg:pr-12 lg:odd:pr-12"
              >
                <span className="text-xs font-bold tabular-nums text-brand-700">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-3 font-display text-2xl font-semibold tracking-[-0.025em] text-ink sm:text-3xl">
                  {value.title}
                </h3>
                <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ink">
                  {value.text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-paper py-16 sm:py-24">
        <div className="mx-auto grid w-full max-w-[1400px] gap-6 px-4 sm:px-6 lg:grid-cols-2 lg:gap-8 lg:px-10">
          <div className="reveal rounded-2xl border border-ink/10 bg-paper p-7 sm:p-9">
            <h2 className="font-display text-[clamp(2rem,3.2vw,2.9rem)] font-semibold leading-none tracking-[-0.03em] text-brand-700">
              Nuestra misión
            </h2>
            <p className="mt-5 text-base leading-relaxed text-ink">
              Brindar atención médica integral, accesible y de calidad,
              combinando profesionales comprometidos, procesos claros y
              servicios de apoyo diagnóstico para mejorar la salud y el
              bienestar de nuestros pacientes.
            </p>
            <ul className="mt-7 grid gap-3 border-t border-ink/10 pt-6 text-sm text-ink">
              {[
                'Orientación clara desde la primera consulta',
                'Coordinación entre especialidades y diagnóstico',
                'Uso responsable de la tecnología médica',
                'Respeto por la privacidad y confidencialidad del paciente',
              ].map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="reveal flex flex-col justify-between overflow-hidden rounded-2xl border border-brand-100 bg-brand-50 p-7 sm:p-9">
            <div>
              <h2 className="font-display text-[clamp(2rem,3.2vw,2.9rem)] font-semibold leading-none tracking-[-0.03em] text-brand-700">
                Nuestra visión
              </h2>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-ink">
                Ser un referente de atención médica integral en nuestro entorno,
                reconocido por la calidad humana de su equipo, la organización
                de sus servicios y su compromiso con la prevención y el
                diagnóstico oportuno.
              </p>
            </div>
            <div className="relative mt-8 h-44 overflow-hidden rounded-xl border border-brand-100 bg-cloud sm:h-48">
              <Image
                src={siteImages.tomography.src}
                alt={siteImages.tomography.alt}
                fill
                sizes="(min-width: 1024px) 560px, 100vw"
                className="object-cover object-center"
              />
            </div>
            <div className="mt-7 rounded-xl border border-brand-100 bg-paper p-5">
              <p className="font-display text-lg font-semibold tracking-[-0.02em] text-ink">
                {siteConfig.address}
              </p>
              <p className="mt-1 text-sm text-ink">{siteConfig.hours}</p>
              <Link
                href="/contacto"
                className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-brand-700 hover:text-brand-800"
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
