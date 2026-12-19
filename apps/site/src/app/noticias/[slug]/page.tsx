import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CalendarDays, MessageCircle } from 'lucide-react';
import { JsonLd } from '@/components/JsonLd';
import { Markdown } from '@/components/Markdown';
import { Breadcrumbs } from '@/components/PageHero';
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
          dateModified: article.updatedAt ?? article.publishedAt ?? article.createdAt,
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

      <article className="py-10 sm:py-16">
        <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8">
          <Breadcrumbs
            items={[
              { label: 'Noticias', href: '/noticias' },
              { label: article.title },
            ]}
          />

          <header className="mt-8">
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-brand-700">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
                {formatDateEs(article.publishedAt ?? article.createdAt)}
              </span>
              {article.category ? (
                <span className="rounded-full bg-brand-50 px-2.5 py-1">
                  {article.category}
                </span>
              ) : null}
            </div>
            <h1 className="mt-4 text-balance font-display text-3xl font-semibold leading-tight tracking-tight text-ink-900 sm:text-4xl">
              {article.title}
            </h1>
            {article.excerpt ? (
              <p className="mt-4 text-lg leading-relaxed text-ink-600">
                {article.excerpt}
              </p>
            ) : null}
          </header>

          {article.coverImageUrl ? (
            <img
              src={article.coverImageUrl}
              alt=""
              className="mt-8 w-full rounded-2xl border border-ink-100 object-cover shadow-soft"
            />
          ) : null}

          <div className="mt-8">
            <Markdown content={article.content} />
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-ink-100 pt-7">
            <Link
              href="/noticias"
              className="inline-flex items-center gap-2 text-sm font-semibold text-ink-600 hover:text-brand-700"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Volver a noticias
            </Link>
            <a
              href={whatsappUrl(`Hola, vi la noticia "${article.title}" y quisiera más información.`)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              Consultar por WhatsApp
            </a>
          </div>
        </div>
      </article>
    </>
  );
}
