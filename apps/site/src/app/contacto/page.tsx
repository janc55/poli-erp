import type { Metadata } from 'next';
import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import { ContactForm } from '@/components/ContactForm';
import { FaqAccordion } from '@/components/FaqAccordion';
import { JsonLd } from '@/components/JsonLd';
import { Breadcrumbs, PageHero } from '@/components/PageHero';
import { siteConfig, whatsappUrl } from '@/content/site';
import { siteImages } from '@/content/images';
import { faqs } from '@/content/services';

export const metadata: Metadata = {
  title: 'Contacto y ubicación',
  description:
    'Dirección, teléfono, WhatsApp, horario y formulario de contacto del Policonsultorio UNIOR.',
  alternates: { canonical: '/contacto' },
};

export default function ContactPage() {
  const mapQuery = encodeURIComponent(`${siteConfig.address}, ${siteConfig.city}`);

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'ContactPage',
          name: `Contacto | ${siteConfig.name}`,
          url: `${siteConfig.url}/contacto`,
        }}
      />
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

      <PageHero
        title={
          <>
            Hablemos.{' '}
            <span className="text-brand-600">Estamos para orientarte.</span>
          </>
        }
        description="Comunícate con nosotros para solicitar una cita, consultar por un estudio o resolver tus dudas sobre nuestros servicios."
      >
        <Breadcrumbs items={[{ label: 'Contacto' }]} />
      </PageHero>

      <section className="bg-mist py-14 sm:py-20">
        <div className="mx-auto grid w-full max-w-[1400px] gap-8 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-10 lg:px-10">
          <div className="reveal overflow-hidden rounded-2xl border border-ink/10 bg-paper shadow-float">
            <div className="relative h-44 overflow-hidden bg-cloud sm:h-52">
              <Image
                src={siteImages.contact.src}
                alt={siteImages.contact.alt}
                fill
                sizes="(min-width: 1024px) 580px, 100vw"
                className="object-cover object-center"
              />
              <span className="absolute left-5 top-5 rounded-md bg-paper px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-brand-700">
                Recepción y orientación
              </span>
            </div>

            <div className="p-6 sm:p-8">
              <h2 className="font-display text-[clamp(2rem,3.4vw,3rem)] font-semibold leading-none tracking-[-0.035em] text-ink">
                Contacto directo.
              </h2>
              <dl className="mt-7 border-t border-ink/10">
                <div className="grid gap-1 border-b border-ink/10 py-5 sm:grid-cols-[120px_1fr] sm:items-baseline sm:gap-4">
                  <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink">
                    Teléfono
                  </dt>
                  <dd>
                    <a
                      href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`}
                      className="font-display text-2xl font-semibold tracking-[-0.02em] text-brand-700 transition-colors hover:text-brand-800"
                    >
                      {siteConfig.phoneDisplay}
                    </a>
                  </dd>
                </div>
                <div className="grid gap-1 border-b border-ink/10 py-5 sm:grid-cols-[120px_1fr] sm:items-baseline sm:gap-4">
                  <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink">
                    WhatsApp
                  </dt>
                  <dd>
                    <a
                      href={whatsappUrl('Hola, me gustaría recibir información sobre el Policonsultorio UNIOR.')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 font-display text-2xl font-semibold tracking-[-0.02em] text-brand-700 transition-colors hover:text-brand-800"
                    >
                      {siteConfig.whatsappDisplay}
                      <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
                    </a>
                  </dd>
                </div>
                <div className="grid gap-1 border-b border-ink/10 py-5 sm:grid-cols-[120px_1fr] sm:items-baseline sm:gap-4">
                  <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink">
                    Correo
                  </dt>
                  <dd>
                    <a
                      href={`mailto:${siteConfig.email}`}
                      className="break-all text-base font-semibold text-ink transition-colors hover:text-brand-700"
                    >
                      {siteConfig.email}
                    </a>
                  </dd>
                </div>
                <div className="grid gap-1 border-b border-ink/10 py-5 sm:grid-cols-[120px_1fr] sm:items-baseline sm:gap-4">
                  <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink">
                    Dirección
                  </dt>
                  <dd>
                    <p className="text-base font-semibold text-ink">
                      {siteConfig.address}
                    </p>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link-underline mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-brand-700"
                    >
                      Abrir ubicación en Google Maps
                      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    </a>
                  </dd>
                </div>
                <div className="grid gap-1 py-5 sm:grid-cols-[120px_1fr] sm:items-baseline sm:gap-4">
                  <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink">
                    Horario
                  </dt>
                  <dd className="text-base font-semibold text-ink">
                    {siteConfig.hours}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-ink/10 pt-6 text-sm font-bold text-ink">
                <a
                  href={siteConfig.socials.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-colors hover:text-brand-700"
                >
                  Facebook
                </a>
                <a
                  href={siteConfig.socials.tiktok}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-colors hover:text-brand-700"
                >
                  TikTok
                </a>
                <a
                  href={siteConfig.socials.whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-colors hover:text-brand-700"
                >
                  WhatsApp
                </a>
              </div>
            </div>
          </div>

          <div className="reveal">
            <ContactForm />
          </div>
        </div>
      </section>

      <section className="border-t border-ink/10 bg-paper py-16 sm:py-20">
        <div className="mx-auto grid w-full max-w-[1400px] gap-10 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16 lg:px-10">
          <div className="reveal self-start">
            <h2 className="text-balance font-display text-[clamp(2.3rem,4.4vw,3.9rem)] font-semibold leading-[0.92] tracking-[-0.04em] text-ink">
              Antes de tu visita,{' '}
              <span className="text-brand-600">resolvemos tus dudas.</span>
            </h2>
          </div>
          <div className="reveal">
            <FaqAccordion />
          </div>
        </div>
      </section>
    </>
  );
}
