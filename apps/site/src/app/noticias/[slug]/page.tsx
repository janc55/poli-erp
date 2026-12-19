import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { JsonLd } from '@/components/JsonLd';
import { Markdown } from '@/components/Markdown';
import { Breadcrumbs, PageHero } from '@/components/PageHero';
import { siteConfig, whatsappUrl } from '@/content/site';
import { fetchNewsDetail } from '@/lib/public-api';
import { formatDateEs } from '@/lib/utils';

export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await fetchNewsDetail(slug);
  if (!article) return { title: 'Noticia no encontrada' };
  const rawTitle = (article.seoTitle || article.title).trim();
  const title = rawTitle.includes(siteConfig.name)
    ? rawTitle
    : `${rawTitle} | ${siteConfig.name}`;
  const description = article.seoDescription || article.excerpt || siteConfig.description;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `/noticias/${article.slug}` },
    openGraph: {
      type: 'article',
      title,
      description,
      url: `${siteConfig.url}/noticias/${article.slug}`,
      publishedTime: article.publishedAt ?? undefined,
      images: article.coverImageUrl ? [{ url: article.coverImageUrl }] : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: article.coverImageUrl ? [article.coverImageUrl] : undefined,
    },
  };
}

export default async function NewsDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await fetchNewsDetail(slug);
  if (!article) notFound();

  const publishedLabel = formatDateEs(article.publishedAt ?? article.createdAt);

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'NewsArticle',
          headline: article.title,
          description: article.excerpt ?? undefined,
          image: article.coverImageUrl ? [article.coverImageUrl] : undefined,
          datePublished: article.publishedAt ?? article.createdAt,
          dateModified:
            article.updatedAt ?? article.publishedAt ?? article.createdAt,
          mainEntityOfPage: `${siteConfig.url}/noticias/${article.slug}`,
          author: { '@type': 'Organization', name: siteConfig.name },
          publisher: {
            '@type': 'Organization',
            name: siteConfig.name,
            logo: {
              '@type': 'ImageObject',
              url: `${siteConfig.url}/brand/logo.webp`,
            },
          },
        }}
      />

      <PageHero
        title={article.title}
        description={article.excerpt ?? undefined}
        meta={
          <div className="flex flex-wrap items-center gap-3 text-sm font-semibold text-ink">
            <span className="rounded-md bg-brand-50 px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] text-brand-700">
              {article.category ?? 'Actualidad'}
            </span>
            <span>{publishedLabel}</span>
          </div>
        }
      >
        <Breadcrumbs
          items={[
            { label: 'Noticias', href: '/noticias' },
            { label: article.title },
          ]}
        />
      </PageHero>

      <article className="bg-paper py-12 sm:py-16">
        <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8">
          {article.coverImageUrl ? (
            <img
              src={article.coverImageUrl}
              alt=""
              width={1200}
              height={675}
              className="mb-10 aspect-[16/9] w-full rounded-2xl border border-ink/10 object-cover"
            />
          ) : null}

          <div className="reveal">
            <Markdown content={article.content} />
          </div>

          <div className="mt-14 flex flex-col gap-5 rounded-2xl border border-brand-100 bg-brand-50 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div>
              <h2 className="font-display text-xl font-semibold tracking-[-0.025em] text-ink">
                ¿Necesitas agendar una cita?
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink">
                Envía tu solicitud en línea. Recepción confirmará tu horario.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <Link
                href="/citas"
                className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-br from-brand-800 to-brand-600 px-5 py-3 text-sm font-bold text-white transition-[filter] duration-200 hover:brightness-110"
              >
                Solicitar cita
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href={whatsappUrl(`Hola, vi la noticia "${article.title}" y quisiera más información.`)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-[10px] border border-ink/15 bg-paper px-5 py-3 text-sm font-semibold text-ink transition-colors hover:border-brand-600 hover:text-brand-700"
              >
                WhatsApp
              </a>
            </div>
          </div>

          <div className="mt-10 border-t border-ink/10 pt-7">
            <Link
              href="/noticias"
              className="link-underline inline-flex items-center gap-2 text-sm font-bold text-ink hover:text-brand-700"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Volver a noticias
            </Link>
          </div>
        </div>
      </article>
    </>
  );
}
