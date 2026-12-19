import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarClock, MessageCircle, Tag } from 'lucide-react';
import { Breadcrumbs, PageHero } from '@/components/PageHero';
import { siteConfig, whatsappUrl } from '@/content/site';
import { fetchPromotions } from '@/lib/public-api';
import { formatDateOnly } from '@/lib/utils';

export const revalidate = 300;

export const metadata: Metadata = {
  title: 'Promociones vigentes',
  description:
    'Promociones y beneficios vigentes en consultas, laboratorio y estudios del Policonsultorio UNIOR.',
  alternates: { canonical: '/promociones' },
};

export default async function PromotionsPage() {
  const promotions = await fetchPromotions();

  return (
    <>
      <PageHero
        eyebrow="Promociones"
        title="Beneficios vigentes para cuidar tu salud"
        description="Consulta las promociones activas del Policonsultorio UNIOR. Las condiciones y vigencia de cada beneficio se indican en cada tarjeta."
      >
        <Breadcrumbs items={[{ label: 'Promociones' }]} />
      </PageHero>

      <section className="py-14 sm:py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          {promotions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-ink-200 bg-white p-10 text-center">
              <Tag className="mx-auto h-8 w-8 text-brand-400" aria-hidden="true" />
              <h2 className="mt-4 font-display text-xl font-semibold text-ink-900">
                No hay promociones activas en este momento
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-ink-500">
                Puedes consultar nuestros servicios o escribirnos por WhatsApp
                para conocer las opciones disponibles.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <Link
                  href="/servicios"
                  className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  Ver servicios
                </Link>
                <a
                  href={whatsappUrl('Hola, quisiera consultar por promociones disponibles.')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl border border-ink-200 px-4 py-2.5 text-sm font-semibold text-ink-700 hover:bg-brand-50"
                >
                  Consultar por WhatsApp
                </a>
              </div>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {promotions.map((promo) => (
                <article
                  key={promo.id}
                  className="relative flex flex-col overflow-hidden rounded-2xl border border-brand-100 bg-white p-6 shadow-sm"
                >
                  {promo.discountPercentage !== null &&
                  promo.discountPercentage !== undefined ? (
                    <span className="absolute right-5 top-5 inline-flex items-center gap-1 rounded-full bg-brand-600 px-3 py-1 text-xs font-bold text-white">
                      <Tag className="h-3 w-3" aria-hidden="true" />-
                      {Number(promo.discountPercentage).toFixed(0)}%
                    </span>
                  ) : null}
                  {promo.imageUrl ? (
                    <img
                      src={promo.imageUrl}
                      alt=""
                      loading="lazy"
                      className="mb-5 h-44 w-full rounded-xl object-cover"
                    />
                  ) : null}
                  <h2 className="pr-16 font-display text-xl font-semibold text-ink-900">
                    {promo.title}
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-ink-600">
                    {promo.shortDescription}
                  </p>
                  {promo.fullDescription ? (
                    <p className="mt-3 flex-1 text-sm leading-relaxed text-ink-500">
                      {promo.fullDescription}
                    </p>
                  ) : (
                    <div className="flex-1" />
                  )}
                  {promo.validityNotes ? (
                    <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
                      {promo.validityNotes}
                    </p>
                  ) : null}
                  {promo.startDate || promo.endDate ? (
                    <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-ink-500">
                      <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                      {promo.startDate ? formatDateOnly(promo.startDate) : 'Desde hoy'}
                      {' — '}
                      {promo.endDate ? formatDateOnly(promo.endDate) : 'Hasta nuevo aviso'}
                    </p>
                  ) : null}
                  <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
                    <Link
                      href="/citas"
                      className="inline-flex flex-1 items-center justify-center rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
                    >
                      Agendar cita
                    </Link>
                    <a
                      href={whatsappUrl(`Hola, quiero información sobre la promoción "${promo.title}".`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-ink-200 px-4 py-2.5 text-sm font-semibold text-ink-700 hover:bg-brand-50"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden="true" />
                      Consultar
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}

          <p className="mt-10 text-center text-xs text-ink-400">
            Para más información comunícate al {siteConfig.phoneDisplay} o al WhatsApp{' '}
            {siteConfig.whatsappDisplay}.
          </p>
        </div>
      </section>
    </>
  );
}
