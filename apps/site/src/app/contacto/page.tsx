import type { Metadata } from 'next';
import Link from 'next/link';
import {
  CalendarCheck,
  Clock,
  ExternalLink,
  Facebook,
  Mail,
  MapPin,
  Phone,
} from 'lucide-react';
import { ContactForm } from '@/components/ContactForm';
import { FaqAccordion } from '@/components/FaqAccordion';
import { JsonLd } from '@/components/JsonLd';
import { Breadcrumbs, PageHero } from '@/components/PageHero';
import { siteConfig, whatsappUrl } from '@/content/site';
import { faqs } from '@/content/services';

export const metadata: Metadata = {
  title: 'Contacto y ubicación',
  description:
    'Dirección, teléfono, WhatsApp, horario y formulario de contacto del Policonsultorio UNIOR.',
  alternates: { canonical: '/contacto' },
};

export default function ContactPage() {
  const mapQuery = encodeURIComponent(
    `${siteConfig.address}, ${siteConfig.city}`,
  );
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
        eyebrow="Contacto"
        title="Estamos para orientarte"
        description="Comunícate con nosotros para agendar una cita, consultar por un estudio o resolver tus dudas sobre nuestros servicios."
      >
        <Breadcrumbs items={[{ label: 'Contacto' }]} />
      </PageHero>

      <section className="py-14 sm:py-20">
        <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:px-8">
          <div className="space-y-5">
            <div className="rounded-2xl border border-ink-100 bg-white p-6 shadow-sm sm:p-7">
              <h2 className="font-display text-2xl font-semibold text-ink-900">
                Datos de contacto
              </h2>
              <ul className="mt-6 space-y-5 text-sm">
                <li className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <MapPin className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold text-ink-900">Dirección</p>
                    <p className="mt-1 text-ink-600">{siteConfig.address}</p>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:text-brand-800"
                    >
                      Abrir ubicación en Google Maps
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </li>
                <li className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <Phone className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold text-ink-900">Teléfono</p>
                    <a
                      href={`tel:+${siteConfig.whatsapp.slice(0, 3)}${siteConfig.phone}`}
                      className="mt-1 block text-ink-600 hover:text-brand-700"
                    >
                      {siteConfig.phoneDisplay}
                    </a>
                  </div>
                </li>
                <li className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <Mail className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold text-ink-900">Correo electrónico</p>
                    <a
                      href={`mailto:${siteConfig.email}`}
                      className="mt-1 block break-all text-ink-600 hover:text-brand-700"
                    >
                      {siteConfig.email}
                    </a>
                  </div>
                </li>
                <li className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <Clock className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold text-ink-900">Horario de atención</p>
                    <p className="mt-1 text-ink-600">{siteConfig.hours}</p>
                  </div>
                </li>
              </ul>

              <div className="mt-7 flex flex-wrap gap-2 border-t border-ink-100 pt-6">
                <a
                  href={whatsappUrl('Hola, me gustaría recibir información sobre el Policonsultorio UNIOR.')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  WhatsApp {siteConfig.whatsappDisplay}
                </a>
                <Link
                  href="/citas"
                  className="inline-flex items-center gap-2 rounded-xl border border-ink-200 px-4 py-2.5 text-sm font-semibold text-ink-800 hover:border-brand-200 hover:bg-brand-50"
                >
                  <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                  Reservar cita
                </Link>
              </div>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-brand-800 via-brand-700 to-brand-500 p-6 text-white shadow-soft sm:p-7">
              <h2 className="font-display text-xl font-semibold">
                Redes sociales
              </h2>
              <p className="mt-2 text-sm text-white/80">
                Síguenos para conocer novedades, servicios y recomendaciones de
                salud.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <a
                  href={siteConfig.socials.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-medium hover:bg-white/20"
                >
                  <Facebook className="h-4 w-4" aria-hidden="true" />
                  Facebook
                </a>
                <a
                  href={siteConfig.socials.tiktok}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-medium hover:bg-white/20"
                >
                  TikTok
                </a>
              </div>
            </div>
          </div>

          <ContactForm />
        </div>
      </section>

      <section className="border-t border-ink-100 bg-white py-16 sm:py-20">
        <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
              Preguntas frecuentes
            </p>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-900">
              Antes de tu visita
            </h2>
          </div>
          <div className="mt-8">
            <FaqAccordion />
          </div>
        </div>
      </section>
    </>
  );
}
