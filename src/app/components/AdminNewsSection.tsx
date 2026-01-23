import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/app/components/ui/card';

export type NewsItem = {
  id?: number;
  category: string;
  title: string;
  date: string;
  excerpt: string;
  link: string;
};

const allowedCategories = ['Reunião', 'Notícia', 'Encontro', 'Declaração', 'Vídeo Campanha'];

export function AdminNewsSection() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<NewsItem | null>(null);
  const [form, setForm] = useState<NewsItem>({
    category: allowedCategories[0],
    title: '',
    date: '',
    excerpt: '',
    link: '',
  });

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        setLoading(true);
        setError(null);
        const base = import.meta.env.VITE_API_BASE || '';
        const res = await fetch(`${base}/api/news`, { signal: controller.signal });
        if (!res.ok) throw new Error(`Erro: ${res.status}`);
        const payload = await res.json();
        setNews(payload);
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setError('Não foi possível carregar as notícias.');
      } finally {
      setLoading(false);
    }
  };
    load();
    return () => controller.abort();
  }, []);

  const sortedNews = useMemo(() => {
    return [...news].sort((a, b) => {
      const dateA = toDate(a.date)?.getTime() || 0;
      const dateB = toDate(b.date)?.getTime() || 0;
      return dateB - dateA;
    });
  }, [news]);

  const handleFormChange = (field: keyof NewsItem, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleCreate = async () => {
    try {
      setSaving(true);
      setMessage(null);
      const base = import.meta.env.VITE_API_BASE || '';
      const res = await fetch(`${base}/api/news`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error(`Erro ao salvar: ${res.status}`);
      const created = await res.json();
      setNews((prev) => [created, ...prev]);
      setForm({
        category: allowedCategories[0],
        title: '',
        date: '',
        excerpt: '',
        link: '',
      });
      setMessage('Notícia criada.');
    } catch (err) {
      setError('Erro ao salvar. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (item: NewsItem) => {
    if (!item.id) return;
    try {
      setSaving(true);
      setMessage(null);
      const base = import.meta.env.VITE_API_BASE || '';
      const res = await fetch(`${base}/api/news/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
      });
      if (!res.ok) throw new Error(`Erro ao salvar: ${res.status}`);
      const updated = await res.json();
      setNews((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      setMessage('Notícia atualizada.');
    } catch (err) {
      setError('Erro ao salvar. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id?: number) => {
    if (!id) return;
    try {
      setSaving(true);
      setMessage(null);
      const base = import.meta.env.VITE_API_BASE || '';
      const res = await fetch(`${base}/api/news/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(`Erro ao apagar: ${res.status}`);
      setNews((prev) => prev.filter((n) => n.id !== id));
      setMessage('Notícia removida.');
    } catch (err) {
      setError('Erro ao apagar.');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (item: NewsItem) => {
    if (!item.id) return;
    setEditingId(item.id);
    setEditDraft({ ...item });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditDraft(null);
  };

  const commitEdit = async () => {
    if (!editDraft || !editDraft.id) return;
    await handleUpdate(editDraft);
    setEditingId(null);
    setEditDraft(null);
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-black uppercase tracking-tight">Notícias</h2>
        <p className="text-gray-400 text-sm">Categorias: {allowedCategories.join(' • ')}</p>
      </div>

      {loading && <p className="text-yellow-400 font-bold">Carregando...</p>}
      {message && <p className="text-green-400 font-bold">{message}</p>}
      {error && <p className="text-red-400 font-bold">{error}</p>}

      <Card className="bg-neutral-900/80 border border-neutral-800 shadow-sm">
        <CardHeader>
          <CardTitle className="text-white font-black uppercase tracking-wide text-sm">Criar Notícia</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid md:grid-cols-2 gap-3">
            <label className="flex flex-col text-xs text-gray-300 font-bold">
              Categoria
              <select
                value={form.category}
                onChange={(e) => handleFormChange('category', e.target.value)}
                className="mt-1 px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white focus:border-yellow-500 focus:outline-none"
              >
                {allowedCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col text-xs text-gray-300 font-bold">
              Data
              <input
                type="text"
                placeholder="DD/MM/AAAA"
                value={form.date}
                onChange={(e) => handleFormChange('date', e.target.value)}
                className="mt-1 px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white focus:border-yellow-500 focus:outline-none"
              />
            </label>
          </div>
          <label className="flex flex-col text-xs text-gray-300 font-bold">
            Título
            <input
              type="text"
              value={form.title}
              onChange={(e) => handleFormChange('title', e.target.value)}
              className="mt-1 px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white focus:border-yellow-500 focus:outline-none"
            />
          </label>
          <label className="flex flex-col text-xs text-gray-300 font-bold">
            Descrição
            <textarea
              value={form.excerpt}
              onChange={(e) => handleFormChange('excerpt', e.target.value)}
              className="mt-1 px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white focus:border-yellow-500 focus:outline-none min-h-[80px]"
            />
          </label>
          <label className="flex flex-col text-xs text-gray-300 font-bold">
            Link
            <input
              type="text"
              value={form.link}
              onChange={(e) => handleFormChange('link', e.target.value)}
              className="mt-1 px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white focus:border-yellow-500 focus:outline-none"
            />
          </label>
          <div className="text-right">
            <button
              type="button"
              onClick={handleCreate}
              disabled={saving}
              className="px-5 py-2.5 bg-gradient-to-r from-yellow-500 to-yellow-600 text-black rounded-lg font-black uppercase tracking-wide shadow hover:from-yellow-600 hover:to-yellow-700 disabled:opacity-60"
            >
              {saving ? 'Salvando...' : 'Criar'}
            </button>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-2">
        {sortedNews.map((item) => {
          const isEditing = editingId === item.id && editDraft;
          const current = isEditing ? (editDraft as NewsItem) : item;
          return (
            <Card key={item.id || item.title} className="bg-neutral-900/70 border border-neutral-800 shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-white font-black uppercase tracking-wide text-sm">
                  #{item.id} {item.title}
                </CardTitle>
                <div className="flex gap-3">
                  {isEditing ? (
                    <>
                      <button
                        type="button"
                        onClick={commitEdit}
                        disabled={saving}
                        className="text-xs font-bold text-yellow-400 hover:text-yellow-300"
                      >
                        Salvar
                      </button>
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className="text-xs font-bold text-gray-400 hover:text-gray-300"
                      >
                        Cancelar
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="text-xs font-bold text-yellow-400 hover:text-yellow-300"
                    >
                      Editar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    className="text-xs font-bold text-red-400 hover:text-red-300"
                  >
                    Remover
                  </button>
                </div>
              </CardHeader>

              {isEditing ? (
                <CardContent className="grid md:grid-cols-2 gap-3">
                  <label className="flex flex-col text-xs text-gray-300 font-bold">
                    Categoria
                    <select
                      value={current.category}
                      onChange={(e) => setEditDraft({ ...current, category: e.target.value })}
                      className="mt-1 px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white focus:border-yellow-500 focus:outline-none"
                    >
                      {allowedCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col text-xs text-gray-300 font-bold">
                    Data
                    <input
                      type="text"
                      value={current.date}
                      onChange={(e) => setEditDraft({ ...current, date: e.target.value })}
                      className="mt-1 px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white focus:border-yellow-500 focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col text-xs text-gray-300 font-bold md:col-span-2">
                    Título
                    <input
                      type="text"
                      value={current.title}
                      onChange={(e) => setEditDraft({ ...current, title: e.target.value })}
                      className="mt-1 px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white focus:border-yellow-500 focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col text-xs text-gray-300 font-bold md:col-span-2">
                    Descrição
                    <textarea
                      value={current.excerpt}
                      onChange={(e) => setEditDraft({ ...current, excerpt: e.target.value })}
                      className="mt-1 px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white focus:border-yellow-500 focus:outline-none min-h-[70px]"
                    />
                  </label>
                  <label className="flex flex-col text-xs text-gray-300 font-bold md:col-span-2">
                    Link
                    <input
                      type="text"
                      value={current.link}
                      onChange={(e) => setEditDraft({ ...current, link: e.target.value })}
                      className="mt-1 px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white focus:border-yellow-500 focus:outline-none"
                    />
                  </label>
                </CardContent>
              ) : (
                <CardContent className="space-y-2 text-sm text-gray-300">
                  <p className="text-yellow-400 font-bold">{item.category}</p>
                  <p className="text-white font-black">{item.title}</p>
                  <p className="text-xs text-gray-400 font-bold">{item.date}</p>
                  <p>{item.excerpt}</p>
                  <a
                    href={item.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-yellow-400 font-bold hover:text-yellow-300 text-xs uppercase tracking-wide"
                  >
                    Ver link
                  </a>
                </CardContent>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
function toDate(value: string) {
  if (!value) return null;
  if (value.includes('/')) {
    const [d, m, y] = value.split('/').map(Number);
    if (d && m && y) return new Date(y, m - 1, d);
  }
  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? null : parsed;
}
