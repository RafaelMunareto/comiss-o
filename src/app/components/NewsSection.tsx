import { useEffect, useMemo, useState } from 'react';
import { Calendar, ArrowRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Badge } from '@/app/components/ui/badge';

type NewsItem = {
  id?: number;
  category: string;
  title: string;
  date: string;
  excerpt: string;
  link: string;
};

const newsFallback: NewsItem[] = [];

const categoryColors: Record<string, string> = {
  Reunião: 'bg-blue-900/50 text-blue-400 border-blue-700',
  Oficial: 'bg-green-900/50 text-green-400 border-green-700',
  Ação: 'bg-yellow-900/50 text-yellow-400 border-yellow-700',
  Mobilização: 'bg-purple-900/50 text-purple-400 border-purple-700',
  'Nota Oficial': 'bg-red-900/50 text-red-400 border-red-700',
  Encontro: 'bg-indigo-900/50 text-indigo-400 border-indigo-700',
  Declaração: 'bg-emerald-900/50 text-emerald-400 border-emerald-700',
  Notícia: 'bg-teal-900/50 text-teal-300 border-teal-700',
  'Vídeo Campanha': 'bg-orange-900/50 text-orange-300 border-orange-700',
};

export function NewsSection() {
  const [showAll, setShowAll] = useState(false);
  const [items, setItems] = useState(newsFallback);
  const visibleNews = useMemo(() => (showAll ? items : items.slice(0, 6)), [items, showAll]);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const base = import.meta.env.VITE_API_BASE || '';
        const res = await fetch(`${base}/api/news`, { signal: controller.signal });
        if (!res.ok) throw new Error(`Erro: ${res.status}`);
        const payload = await res.json();
        setItems(payload);
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setItems([]);
      }
    };
    load();
    return () => controller.abort();
  }, []);

  return (
    <section id="noticias" className="py-16 bg-neutral-900">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12">
          <div className="inline-block px-4 py-1 bg-yellow-500/10 border border-yellow-500/30 rounded-full mb-4">
            <span className="text-yellow-500 font-black text-sm uppercase tracking-widest">Atualizações</span>
          </div>
          <h2 className="text-3xl md:text-4xl font-black mb-4 text-white uppercase tracking-tight">
            Notícias e Comunicados
          </h2>
          <p className="text-lg text-gray-400 max-w-2xl mx-auto">
            Fique por dentro das últimas novidades e ações da comissão
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleNews.map((item, index) => (
            <Card key={index} className="bg-neutral-800 border-2 border-neutral-700 hover:border-yellow-500/50 hover:shadow-xl hover:shadow-yellow-500/10 transition-all flex flex-col">
              <CardHeader>
                <div className="flex items-start justify-between mb-2">
                  <Badge className={`${categoryColors[item.category] || 'bg-neutral-700 text-gray-400 border-neutral-600'} border font-black uppercase text-xs tracking-wider`}>
                    {item.category}
                  </Badge>
                </div>
                <CardTitle className="text-xl text-white line-clamp-2 font-black">
                  {item.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 flex flex-col">
                <div className="flex items-center gap-2 text-sm text-gray-400 mb-3 font-bold">
                  <Calendar size={16} />
                  <span>{item.date}</span>
                </div>
                <p className="text-gray-400 mb-4 flex-1">{item.excerpt}</p>
                <a
                  href={item.link}
                  className="text-yellow-500 hover:text-yellow-400 font-black flex items-center gap-2 text-sm uppercase tracking-wide"
                >
                  Ler mais
                  <ArrowRight size={16} />
                </a>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="text-center mt-8">
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="px-8 py-4 bg-gradient-to-r from-yellow-500 to-yellow-600 text-black rounded-lg hover:from-yellow-600 hover:to-yellow-700 transition-all font-black uppercase tracking-wide shadow-lg hover:shadow-xl hover:shadow-yellow-500/20"
          >
            {showAll ? 'Ocultar' : 'Ver Todas as Notícias'}
          </button>
        </div>
      </div>
    </section>
  );
}
