import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/app/components/ui/card';

export type NewsItem = {
  id?: string;
  category: string;
  title: string;
  date: string;
  excerpt: string;
  link: string;
  sortDate?: string;
};

const allowedCategories = ['Reunião', 'Notícia', 'Encontro', 'Declaração', 'Vídeo Campanha'];

export function AdminNewsSection() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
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
        if (!res.ok) throw new Error();
        const payload = await res.json();
        setNews(payload);
      } catch {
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
      const da = toDate(a.date)?.getTime() || 0;
      const db = toDate(b.date)?.getTime() || 0;
      return db - da;
    });
  }, [news]);

  const handleFormChange = (field: keyof NewsItem, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const handleCreate = async () => {
    try {
      setSaving(true);
      setMessage(null);
      setError(null);

      const base = import.meta.env.VITE_API_BASE || '';
      const res = await fetch(`${base}/api/news`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });

      if (!res.ok) throw new Error();

      const created = await res.json();
      setNews(prev => [created, ...prev]);

      setForm({
        category: allowedCategories[0],
        title: '',
        date: '',
        excerpt: '',
        link: '',
      });

      setMessage('Notícia criada.');
    } catch {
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
      setError(null);

      const base = import.meta.env.VITE_API_BASE || '';
      const res = await fetch(`${base}/api/news?id=${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
      });

      if (!res.ok) throw new Error();

      const updated = await res.json();
      setNews(prev => prev.map(n => (n.id === updated.id ? updated : n)));

      setMessage('Notícia atualizada.');
    } catch {
      setError('Erro ao salvar. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id?: string) => {
    if (!id) return;

    try {
      setSaving(true);
      setMessage(null);
      setError(null);

      const base = import.meta.env.VITE_API_BASE || '';
      const res = await fetch(`${base}/api/news?id=${id}`, {
        method: 'DELETE',
      });

      if (!res.ok) throw new Error();

      setNews(prev => prev.filter(n => n.id !== id));
      setMessage('Notícia removida.');
    } catch {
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
    if (!editDraft) return;
    await handleUpdate(editDraft);
    cancelEdit();
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-black uppercase tracking-tight">Notícias</h2>
        <p className="text-gray-400 text-sm">
          Categorias: {allowedCategories.join(' • ')}
        </p>
      </div>

      {loading && <p className="text-yellow-400 font-bold">Carregando...</p>}
      {message && <p className="text-green-400 font-bold">{message}</p>}
      {error && <p className="text-red-400 font-bold">{error}</p>}

      <Card className="bg-neutral-900/80 border border-neutral-800">
        <CardHeader>
          <CardTitle className="text-white font-black uppercase text-sm">
            Criar Notícia
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid md:grid-cols-2 gap-3">
            <select
              value={form.category}
              onChange={e => handleFormChange('category', e.target.value)}
              className="px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white"
            >
              {allowedCategories.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>

            <input
              placeholder="DD/MM/AAAA"
              value={form.date}
              onChange={e => handleFormChange('date', e.target.value)}
              className="px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white"
            />
          </div>

          <input
            placeholder="Título"
            value={form.title}
            onChange={e => handleFormChange('title', e.target.value)}
            className="px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white w-full"
          />

          <textarea
            placeholder="Descrição"
            value={form.excerpt}
            onChange={e => handleFormChange('excerpt', e.target.value)}
            className="px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white w-full min-h-[80px]"
          />

          <input
            placeholder="Link"
            value={form.link}
            onChange={e => handleFormChange('link', e.target.value)}
            className="px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white w-full"
          />

          <div className="text-right">
            <button
              onClick={handleCreate}
              disabled={saving}
              className="px-5 py-2 bg-yellow-500 text-black font-black rounded disabled:opacity-60"
            >
              {saving ? 'Salvando...' : 'Criar'}
            </button>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-2">
        {sortedNews.map(item => {
          const isEditing = editingId === item.id && editDraft;
          const current = isEditing ? editDraft! : item;

          return (
            <Card key={item.id} className="bg-neutral-900/70 border border-neutral-800">
              <CardHeader className="flex flex-row justify-between items-center">
                <CardTitle className="text-sm text-white font-black">
                  #{item.id} {item.title}
                </CardTitle>
                <div className="flex gap-3">
                  {isEditing ? (
                    <>
                      <button onClick={commitEdit} className="text-yellow-400 text-xs">Salvar</button>
                      <button onClick={cancelEdit} className="text-gray-400 text-xs">Cancelar</button>
                    </>
                  ) : (
                    <button onClick={() => startEdit(item)} className="text-yellow-400 text-xs">Editar</button>
                  )}
                  <button onClick={() => handleDelete(item.id)} className="text-red-400 text-xs">Remover</button>
                </div>
              </CardHeader>

              <CardContent className="text-sm text-gray-300 space-y-1">
                <p className="text-yellow-400 font-bold">{current.category}</p>
                <p className="font-black text-white">{current.title}</p>
                <p className="text-xs text-gray-400">{current.date}</p>
                <p>{current.excerpt}</p>
              </CardContent>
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
