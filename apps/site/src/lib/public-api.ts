export interface PublicNewsItem {
  id: string;
  slug: string;
  title: string;
  excerpt?: string | null;
  coverImageUrl?: string | null;
  category?: string | null;
  featured?: boolean;
  publishedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface PublicNewsDetail extends PublicNewsItem {
  content: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  updatedAt?: string;
}

export interface PublicPromotion {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  fullDescription?: string | null;
  imageUrl?: string | null;
  discountPercentage?: string | number | null;
  validityNotes?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  isFeatured?: boolean;
}

export function serverApiBase() {
  return (
    process.env.API_INTERNAL_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    'http://localhost:3001'
  ).replace(/\/$/, '');
}

export function clientApiBase() {
  return (
    process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'
  ).replace(/\/$/, '');
}

export async function fetchNews(params?: {
  page?: number;
  limit?: number;
  category?: string;
}): Promise<{ data: PublicNewsItem[]; meta: { total: number; totalPages: number } }> {
  const search = new URLSearchParams();
  if (params?.page) search.set('page', String(params.page));
  if (params?.limit) search.set('limit', String(params.limit));
  if (params?.category) search.set('category', params.category);
  const qs = search.toString();
  try {
    const response = await fetch(
      `${serverApiBase()}/api/public/news${qs ? `?${qs}` : ''}`,
      { next: { revalidate: 300 } },
    );
    if (!response.ok) throw new Error('No se pudieron cargar las noticias');
    const json = (await response.json()) as {
      data?: PublicNewsItem[];
      meta?: { total?: number; totalPages?: number };
    };
    return {
      data: json.data ?? [],
      meta: {
        total: json.meta?.total ?? 0,
        totalPages: json.meta?.totalPages ?? 1,
      },
    };
  } catch {
    return { data: [], meta: { total: 0, totalPages: 1 } };
  }
}

export async function fetchNewsDetail(slug: string): Promise<PublicNewsDetail | null> {
  try {
    const response = await fetch(
      `${serverApiBase()}/api/public/news/${encodeURIComponent(slug)}`,
      { next: { revalidate: 300 } },
    );
    if (!response.ok) return null;
    const json = (await response.json()) as { data?: PublicNewsDetail };
    return json.data ?? null;
  } catch {
    return null;
  }
}

export async function fetchPromotions(): Promise<PublicPromotion[]> {
  try {
    const response = await fetch(`${serverApiBase()}/api/public/promotions`, {
      next: { revalidate: 300 },
    });
    if (!response.ok) return [];
    const json = (await response.json()) as { data?: PublicPromotion[] };
    return json.data ?? [];
  } catch {
    return [];
  }
}
