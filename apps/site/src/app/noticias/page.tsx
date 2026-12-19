import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { JsonLd } from '@/components/JsonLd';
import { Breadcrumbs, PageHero } from '@/components/PageHero';
import { siteConfig } from '@/content/site';
import { getNewsImage } from '@/content/images';
import { fetchNews } from '@/lib/public-api';
import { formatDateShort } from '@/lib/utils';

export const revalidate = 300;

export const metadata: Metadata = {
  title: 'Noticias y novedades',
  description:
    'Novedades, servicios, recomendaciones de salud y noticias del Policonsultorio UNIOR.',
  alternates: { canonical: '/noticias' },
};

export default async function NewsListPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const params = await searchParams;
  const page = Math.max(1, Number.parseInt(params.page ?? '1', 10) || 1);
  const { data: articles, meta } = await fetchNews({ page, limit: 6 });
  const [lead, ...rest] = articles;

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: `Noticias | ${siteConfig.name}`,
          url: `${siteConfig.url}/noticias`,
        }}
      />

      <PageHero
        title={
          <>
            Noticias para cuidarte{' '}
            <span className="text-brand-600">mejor.</span>
          </>
        }
        description="Información institucional, nuevos servicios y recomendaciones prácticas para cuidar tu salud y la de tu familia."
      >
        <Breadcrumbs items={[{ label: 'Noticias' }]} />
      </PageHero>

      <section className="bg-paper py-14 sm:py-20">
        <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-10">
          {!lead ? (
            <div className="border-y border-ink/10 py-16 text-center">
              <span
                aria-hidden="true"
                className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-50 font-display text-4xl text-brand-600"
              >
                +
              </span>
              <h2 className="mt-5 font-display text-3xl font-semibold tracking-[-0.03em] text-ink">
                Pronto publicaremos novedades.
              </h2>
              <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink">
                Mientras tanto puedes consultar nuestros servicios o solicitar
                una cita en línea.
              </p>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <Link
                  href="/servicios"
                  className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-5 py-3 text-sm font-bold text-white"
                >
                  Ver servicios
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/citas"
                  className="inline-flex items-center rounded-[10px] border border-ink/15 px-5 py-3 text-sm font-bold text-ink transition-colors hover:border-brand-600 hover:bg-brand-50 hover:text-brand-700"
                >
                  Solicitar cita
                </Link>
              </div>
            </div>
          ) : (
            <>
              <article className="reveal">
                <Link
                  href={`/noticias/${lead.slug}`}
                  className="group grid overflow-hidden rounded-2xl border border-ink/10 bg-paper transition-colors hover:border-brand-200 lg:grid-cols-[1.15fr_0.85fr]"
                >
                  <div className="relative min-h-[250px] overflow-hidden bg-cloud sm:min-h-[320px] lg:min-h-[400px]">
                    <img
                      src={getNewsImage(lead, 0)}
                      alt=""
                      width={1000}
                      height={700}
                      loading="eager"
                      className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transform-none"
                    />
                    <span className="absolute left-5 top-5 rounded-md bg-paper px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-brand-700">
                      {lead.category ?? 'Actualidad'}
                    </span>
                  </div>
                  <div className="flex flex-col justify-between p-6 sm:p-8 lg:p-10">
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        {formatDateShort(lead.publishedAt ?? lead.createdAt)}
                      </p>
                      <h2 className="mt-3 max-w-2xl text-balance font-display text-[clamp(1.9rem,3.3vw,3rem)] font-semibold leading-[0.98] tracking-[-0.035em] text-ink transition-colors group-hover:text-brand-700">
                        {lead.title}
                      </h2>
                      {lead.excerpt ? (
                        <p className="mt-4 max-w-xl text-base leading-relaxed text-ink">
                          {lead.excerpt}
                        </p>
                      ) : null}
                    </div>
                    <span className="mt-8 inline-flex items-center gap-2 text-sm font-bold text-brand-700">
                      Leer noticia
                      <span
                        aria-hidden="true"
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-ink/15 text-ink transition-colors group-hover:border-brand-600 group-hover:bg-brand-600 group-hover:text-white"
                      >
                        <ArrowRight className="h-4 w-4" />
                      </span>
                    </span>
                  </div>
                </Link>
              </article>

              {rest.length > 0 ? (
                <div
                  className={`mt-6 grid gap-5 ${
                    rest.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'
                  }`}
                >
                  {rest.map((article, index) => (
                    <article key={article.id} className="reveal">
                      <Link
                        href={`/noticias/${article.slug}`}
                        className="group flex h-full flex-col overflow-hidden rounded-2xl border border-ink/10 bg-paper transition-colors hover:border-brand-200"
                      >
                        <div className="relative h-44 overflow-hidden bg-cloud sm:h-48">
                          <img
                            src={getNewsImage(article, index + 1)}
                            alt=""
                            width={600}
                            height={400}
                            loading="lazy"
                            className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none"
                          />
                          <span className="absolute left-4 top-4 rounded-md bg-paper px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-brand-700">
                            {article.category ?? 'Actualidad'}
                          </span>
                        </div>
                        <div className="flex flex-1 flex-col p-5 sm:p-6">
                          <p className="text-xs font-semibold text-ink">
                            {formatDateShort(article.publishedAt ?? article.createdAt)}
                          </p>
                          <h2 className="mt-2 text-balance font-display text-xl font-semibold leading-[1.05] tracking-[-0.03em] text-ink transition-colors group-hover:text-brand-700 sm:text-2xl">
                            {article.title}
                          </h2>
                          {article.excerpt ? (
                            <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-ink">
                              {article.excerpt}
                            </p>
                          ) : null}
                          <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-brand-700">
                            Leer noticia
                            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                          </span>
                        </div>
                      </Link>
                    </article>
                  ))}
                </div>
              ) : null}

              {meta.totalPages > 1 ? (
                <nav
                  aria-label="Paginación de noticias"
                  className="mt-12 flex flex-wrap items-center justify-center gap-3 border-t border-ink/10 pt-8"
                >
                  {page > 1 ? (
                    <Link
                      href={`/noticias?page=${page - 1}`}
                      className="rounded-[10px] border border-ink/15 bg-paper px-4 py-2.5 text-sm font-bold text-ink transition-colors hover:border-brand-600 hover:bg-brand-50 hover:text-brand-700"
                    >
                      Anterior
                    </Link>
                  ) : null}
                  <span className="px-2 text-sm font-semibold tabular-nums text-ink">
                    Página {page} de {meta.totalPages}
                  </span>
                  {page < meta.totalPages ? (
                    <Link
                      href={`/noticias?page=${page + 1}`}
                      className="rounded-[10px] border border-ink/15 bg-paper px-4 py-2.5 text-sm font-bold text-ink transition-colors hover:border-brand-600 hover:bg-brand-50 hover:text-brand-700"
                    >
                      Siguiente
                    </Link>
                  ) : null}
                </nav>
              ) : null}
            </>
          )}
        </div>
      </section>
    </>
  );
}
