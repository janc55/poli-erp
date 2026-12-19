import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { JsonLd } from '@/components/JsonLd';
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
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: `Promociones | ${siteConfig.name}`,
          url: `${siteConfig.url}/promociones`,
        }}
      />

      <PageHero
        title={
          <>
            Beneficios vigentes{' '}
            <span className="text-brand-600">para cuidar tu salud.</span>
          </>
        }
        description="Consulta las promociones activas del Policonsultorio UNIOR. Las condiciones y la vigencia de cada beneficio se indican en cada pase."
      >
        <Breadcrumbs items={[{ label: 'Promociones' }]} />
      </PageHero>

      <section className="bg-mist py-14 sm:py-20">
        <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-10">
          {promotions.length === 0 ? (
            <div className="border-y border-ink/10 py-16 text-center">
              <span
                aria-hidden="true"
                className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-paper font-display text-4xl text-brand-600"
              >
                +
              </span>
              <h2 className="mt-5 font-display text-3xl font-semibold tracking-[-0.03em] text-ink">
                No hay promociones activas en este momento.
              </h2>
              <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink">
                Puedes consultar nuestros servicios o escribirnos por WhatsApp
                para conocer las opciones disponibles.
              </p>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <Link
                  href="/servicios"
                  className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-5 py-3 text-sm font-bold text-white"
                >
                  Ver servicios
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <a
                  href={whatsappUrl('Hola, quisiera consultar por promociones disponibles.')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-[10px] border border-ink/15 bg-paper px-5 py-3 text-sm font-bold text-ink transition-colors hover:border-brand-600 hover:text-brand-700"
                >
                  Consultar por WhatsApp
                </a>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-6">
                {promotions.map((promo) => (
                  <article
                    key={promo.id}
                    className="pass-notch reveal relative"
                    style={{ '--notch-color': '#F5F5F5' } as React.CSSProperties}
                  >
                    <div className="grid overflow-hidden rounded-2xl border border-ink/10 bg-paper lg:grid-cols-[260px_1fr]">
                      <div className="relative flex min-h-[190px] flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-brand-800 to-brand-600 p-6 text-white">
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
                            className="absolute -right-5 -top-8 select-none font-display text-[12rem] font-semibold leading-none text-white/10"
                          >
                            +
                          </span>
                        )}
                        <div className="relative text-center">
                          <span className="block font-display text-[4.4rem] font-semibold leading-none tracking-[-0.05em]">
                            {promo.discountPercentage !== null &&
                            promo.discountPercentage !== undefined
                              ? `-${Number(promo.discountPercentage).toFixed(0)}%`
                              : 'UNIOR'}
                          </span>
                          <span className="mt-3 block text-[11px] font-bold uppercase tracking-[0.16em] text-white">
                            Beneficio vigente
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col p-6 sm:p-8">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <h2 className="max-w-2xl text-balance font-display text-[clamp(1.8rem,3vw,2.6rem)] font-semibold leading-[0.98] tracking-[-0.035em] text-ink">
                            {promo.title}
                          </h2>
                          {promo.startDate || promo.endDate ? (
                            <span className="rounded-md bg-mist px-3 py-1.5 text-xs font-semibold text-ink">
                              {formatDateOnly(promo.startDate) || 'Desde hoy'}
                              {' — '}
                              {formatDateOnly(promo.endDate) || 'Hasta nuevo aviso'}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink">
                          {promo.shortDescription}
                        </p>
                        {promo.fullDescription ? (
                          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink">
                            {promo.fullDescription}
                          </p>
                        ) : null}
                        {promo.validityNotes ? (
                          <p className="mt-4 inline-flex self-start rounded-md bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-800">
                            {promo.validityNotes}
                          </p>
                        ) : null}
                        <div className="mt-7 flex flex-wrap items-center gap-5 border-t border-dashed border-ink/15 pt-5">
                          <Link
                            href="/citas"
                            className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-5 py-3 text-sm font-bold text-white transition-[filter,transform] duration-200 hover:-translate-y-0.5 hover:brightness-110 motion-reduce:transform-none"
                          >
                            Agendar cita
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </Link>
                          <a
                            href={whatsappUrl(`Hola, quiero información sobre la promoción "${promo.title}".`)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="link-underline inline-flex items-center gap-1.5 text-sm font-bold text-ink hover:text-brand-700"
                          >
                            Consultar condiciones
                            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                          </a>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>

              <div className="mt-10 flex flex-col gap-2 border-t border-ink/10 pt-7 text-sm text-ink sm:flex-row sm:items-center sm:justify-between">
                <p>
                  Para más información comunícate al {siteConfig.phoneDisplay} o
                  al WhatsApp {siteConfig.whatsappDisplay}.
                </p>
                <Link href="/servicios" className="link-underline font-bold text-ink hover:text-brand-700">
                  Ver todos los servicios
                </Link>
              </div>
            </>
          )}
        </div>
      </section>
    </>
  );
}
