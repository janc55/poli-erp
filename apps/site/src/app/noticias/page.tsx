import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CalendarDays } from 'lucide-react';
import { Breadcrumbs, PageHero } from '@/components/PageHero';
import { siteConfig } from '@/content/site';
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

  return (
    <>
      <PageHero
        eyebrow="Actualidad"
        title="Noticias y recomendaciones de salud"
        description="Información institucional, nuevos servicios y consejos prácticos para cuidar tu salud y la de tu familia."
      >
        <Breadcrumbs items={[{ label: 'Noticias' }]} />
      </PageHero>

      <section className="py-14 sm:py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          {articles.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-ink-200 bg-white p-10 text-center">
              <CalendarDays className="mx-auto h-8 w-8 text-brand-400" aria-hidden="true" />
              <h2 className="mt-4 font-display text-xl font-semibold text-ink-900">
                Pronto publicaremos novedades
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-ink-500">
                Mientras tanto puedes consultar nuestros servicios o reservar una
                cita en línea.
              </p>
              <Link
                href="/servicios"
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Ver servicios
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {articles.map((article) => (
                  <article
                    key={article.id}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-sm transition-all hover:-translate-y-1 hover:shadow-card motion-reduce:transform-none"
                  >
                    <Link
                      href={`/noticias/${article.slug}`}
                      className="flex h-full flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    >
                      {article.coverImageUrl ? (
                        <img
                          src={article.coverImageUrl}
                          alt=""
                          loading="lazy"
                          className="h-52 w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-52 items-center justify-center bg-gradient-to-br from-brand-50 to-brand-100/70">
                          <CalendarDays className="h-10 w-10 text-brand-400" aria-hidden="true" />
                        </div>
                      )}
                      <div className="flex flex-1 flex-col p-6">
                        <p className="text-xs font-medium text-brand-700">
                          {formatDateShort(article.publishedAt ?? article.createdAt)}
                          {article.category ? ` · ${article.category}` : ''}
                        </p>
                        <h2 className="mt-2.5 font-display text-xl font-semibold leading-snug text-ink-900 group-hover:text-brand-700">
                          {article.title}
                        </h2>
                        {article.excerpt ? (
                          <p className="mt-2.5 flex-1 text-sm leading-relaxed text-ink-500">
                            {article.excerpt}
                          </p>
                        ) : (
                          <div className="flex-1" />
                        )}
                        <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700">
                          Leer noticia
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </div>
                    </Link>
                  </article>
                ))}
              </div>

              {meta.totalPages > 1 ? (
                <nav
                  aria-label="Paginación de noticias"
                  className="mt-10 flex items-center justify-center gap-2"
                >
                  {page > 1 ? (
                    <Link
                      href={`/noticias?page=${page - 1}`}
                      className="rounded-xl border border-ink-200 bg-white px-4 py-2 text-sm font-medium text-ink-700 hover:bg-brand-50"
                    >
                      Anterior
                    </Link>
                  ) : null}
                  <span className="px-3 text-sm text-ink-500">
                    Página {page} de {meta.totalPages}
                  </span>
                  {page < meta.totalPages ? (
                    <Link
                      href={`/noticias?page=${page + 1}`}
                      className="rounded-xl border border-ink-200 bg-white px-4 py-2 text-sm font-medium text-ink-700 hover:bg-brand-50"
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
