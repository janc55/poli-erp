'use client';

import { useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '@/lib/api/client';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { cn } from '@/lib/utils';

interface NewsItem {
  id: string;
  slug: string;
  title: string;
  excerpt?: string | null;
  content: string;
  coverImageUrl?: string | null;
  category?: string | null;
  published: boolean;
  publishedAt?: string | null;
  featured: boolean;
  seoTitle?: string | null;
  seoDescription?: string | null;
}

interface FormState {
  title: string;
  slug: string;
  category: string;
  coverImageUrl: string;
  excerpt: string;
  content: string;
  published: boolean;
  featured: boolean;
  publishedAt: string;
  seoTitle: string;
  seoDescription: string;
}

const EMPTY_FORM: FormState = {
  title: '',
  slug: '',
  category: '',
  coverImageUrl: '',
  excerpt: '',
  content: '',
  published: false,
  featured: false,
  publishedAt: '',
  seoTitle: '',
  seoDescription: '',
};

function toDateInput(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

export function NewsTab() {
  const [items, setItems] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<NewsItem | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const response = await api.siteContent.newsList({
        limit: 100,
        status: 'all',
      });
      setItems((response.data ?? []) as NewsItem[]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron cargar las noticias',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(term) ||
        item.slug.toLowerCase().includes(term) ||
        (item.category ?? '').toLowerCase().includes(term),
    );
  }, [items, search]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalError('');
    setOpen(true);
  }

  function openEdit(item: NewsItem) {
    setEditing(item);
    setForm({
      title: item.title,
      slug: item.slug,
      category: item.category ?? '',
      coverImageUrl: item.coverImageUrl ?? '',
      excerpt: item.excerpt ?? '',
      content: item.content,
      published: item.published,
      featured: item.featured,
      publishedAt: toDateInput(item.publishedAt),
      seoTitle: item.seoTitle ?? '',
      seoDescription: item.seoDescription ?? '',
    });
    setModalError('');
    setOpen(true);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setModalError('');
    if (!form.title.trim() || !form.content.trim()) {
      setModalError('Título y contenido son obligatorios.');
      return;
    }
    const payload = {
      title: form.title.trim(),
      slug: form.slug.trim() || undefined,
      category: form.category.trim() || null,
      coverImageUrl: form.coverImageUrl.trim() || null,
      excerpt: form.excerpt.trim() || null,
      content: form.content.trim(),
      published: form.published,
      featured: form.featured,
      publishedAt: form.publishedAt || null,
      seoTitle: form.seoTitle.trim() || null,
      seoDescription: form.seoDescription.trim() || null,
    };
    setSaving(true);
    try {
      if (editing) {
        await api.siteContent.updateNews(editing.id, payload);
      } else {
        await api.siteContent.createNews(payload);
      }
      setOpen(false);
      await load();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'No se pudo guardar la noticia',
      );
    } finally {
      setSaving(false);
    }
  }

  async function togglePublished(item: NewsItem) {
    try {
      await api.siteContent.updateNews(item.id, {
        published: !item.published,
      });
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo cambiar el estado',
      );
    }
  }

  async function remove(item: NewsItem) {
    if (!window.confirm(`¿Eliminar la noticia "${item.title}"?`)) return;
    try {
      await api.siteContent.deleteNews(item.id);
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo eliminar la noticia',
      );
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar noticias..."
          className="w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
        />
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" /> Nueva noticia
        </Button>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Título</th>
              <th className="px-4 py-3">Categoría</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3">Publicación</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  Cargando…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No hay noticias registradas.
                </td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{item.title}</p>
                    <p className="text-xs text-slate-500">/noticias/{item.slug}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {item.category ?? '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-xs font-medium',
                        item.published
                          ? 'bg-green-100 text-green-700'
                          : 'bg-slate-100 text-slate-600',
                      )}
                    >
                      {item.published ? 'Publicada' : 'Borrador'}
                    </span>
                    {item.featured ? (
                      <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                        Destacada
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {item.publishedAt
                      ? new Date(item.publishedAt).toLocaleDateString('es-BO')
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openEdit(item)}
                      >
                        Editar
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void togglePublished(item)}
                      >
                        {item.published ? 'Despublicar' : 'Publicar'}
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => void remove(item)}
                      >
                        Eliminar
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Editar noticia' : 'Nueva noticia'}
        size="xl"
      >
        <form onSubmit={submit} className="space-y-4">
          {modalError ? <Alert tone="error">{modalError}</Alert> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Título *
              </span>
              <Input
                required
                value={form.title}
                onChange={(event) =>
                  setForm({ ...form, title: event.target.value })
                }
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Slug
              </span>
              <Input
                value={form.slug}
                onChange={(event) =>
                  setForm({ ...form, slug: event.target.value })
                }
                placeholder="Se genera del título si está vacío"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Categoría
              </span>
              <Input
                value={form.category}
                onChange={(event) =>
                  setForm({ ...form, category: event.target.value })
                }
                placeholder="Salud, Servicios, Institucional..."
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                URL de imagen de portada
              </span>
              <Input
                value={form.coverImageUrl}
                onChange={(event) =>
                  setForm({ ...form, coverImageUrl: event.target.value })
                }
                placeholder="https://..."
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Resumen
              </span>
              <textarea
                rows={2}
                value={form.excerpt}
                onChange={(event) =>
                  setForm({ ...form, excerpt: event.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Contenido (Markdown) *
              </span>
              <textarea
                rows={10}
                required
                value={form.content}
                onChange={(event) =>
                  setForm({ ...form, content: event.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                Fecha de publicación
              </span>
              <Input
                type="date"
                value={form.publishedAt}
                onChange={(event) =>
                  setForm({ ...form, publishedAt: event.target.value })
                }
              />
            </label>
            <div className="flex items-end gap-4 pb-2">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.published}
                  onChange={(event) =>
                    setForm({ ...form, published: event.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                Publicada
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.featured}
                  onChange={(event) =>
                    setForm({ ...form, featured: event.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                Destacada
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                SEO título
              </span>
              <Input
                value={form.seoTitle}
                onChange={(event) =>
                  setForm({ ...form, seoTitle: event.target.value })
                }
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                SEO descripción
              </span>
              <Input
                value={form.seoDescription}
                onChange={(event) =>
                  setForm({ ...form, seoDescription: event.target.value })
                }
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
