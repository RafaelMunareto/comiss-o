import { useState } from 'react';
import { Calendar, ArrowRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Badge } from '@/app/components/ui/badge';

const news = [
  

  {
    category: 'Mobilização',
    title: 'Solicitação do decreto presidencial para convocação de excedentes',
    date: '22/01/2026',
    excerpt: `Campanha reforça a urgência de um decreto presidencial diante de 2.400 cargos vagos e promessa de mais 1.000 vagas.`,
    link: 'https://www.instagram.com/p/DT09SuSia7R/',
  },
  {
    category: 'Reunião',
    title: 'Reunião com SINPOFESC',
    date: '22/01/2026',
    excerpt: `Sinpofesc acolhe pautas da comissão e se compromete a encaminhar demandas; encontro contou com presença de Anderson e Maurício.`,
    link: 'https://www.instagram.com/p/DT1IXdnCdxf/',
  },
    {
    category: 'Reunião',
    title: 'Reunião Associação Nacional dos Peritos Criminais Federais (APCF)',
    date: '21/01/2026',
    excerpt: `Reunião produtiva com a APCF, reforçando apoio ao chamamento dos aprovados e a parceria com a comissão.`,
    link: 'https://www.instagram.com/p/DTxV_0HDubb/',
  },
  {
    category: 'Reunião',
    title: 'Reunião com Sindicato dos Policiais Federais do Mato Grosso do Sul (SINPEF/MS)',
    date: '20/01/2026',
    excerpt: `SINPEF/MS manifesta apoio formal à convocação de todos os aprovados, reforçando a mobilização por mais excedentes.`,
    link: 'https://www.instagram.com/p/DTvOHrEjcvu/',
  },
  {
    category: 'Notícia',
    title: 'PF formaliza pedido de excedentes',
    date: '19/01/2026',
    excerpt: `Pedido oficial para mais 1.000 excedentes protocolado pela PF; detalhes serão divulgados no blog do Direção.`,
    link: 'https://www.instagram.com/p/DTsmBNckXhw/',
  },
  {
    category: 'Reunião',
    title: 'Reunião com Sindicato dos Policiais Federais de Pernambuco (@sinpefpe_oficial)',
    date: '16/01/2026',
    excerpt: `Encontro alinhado: apoio à convocação de todos, ampliação de turmas e avanços no decreto presidencial.`,
    link: 'https://www.instagram.com/p/DTi5beFCRzs/',
  },
  {
    category: 'Encontro',
    title: 'Encontro com o Ministro da Justiça – Ricardo Lewandowski',
    date: '10/12/2025',
    excerpt: `Comissão reforça necessidade de 2.000 novos policiais; ministro demonstra apoio ao reforço do efetivo.`,
    link: 'https://www.instagram.com/p/DSGUYlSiW7Z/',
  },
  {
    category: 'Encontro',
    title: 'Encontro com Deputado Federal – PT, Reimont',
    date: '03/12/2025',
    excerpt: `Deputado reafirma apoio à quebra da cláusula de barreira e à convocação de todos os aprovados.`,
    link: 'https://www.instagram.com/p/DR0qUh2CQ7y/',
  },
  {
    category: 'Encontro',
    title: 'Encontro com Deputado Federal – Republicanos, Aluísio Men',
    date: '03/12/2025',
    excerpt: `Compromisso reforçado com a convocação de aprovados e excedentes; apoio político renovado.`,
    link: 'https://www.instagram.com/p/DR0GSirjxRS/',
  },
  {
    category: 'Encontro',
    title: 'Encontro com Diretor FENAPEF – Flávio Werneck',
    date: '25/11/2025',
    excerpt: `Reunião estratégica com a FENAPEF para abrir portas e fortalecer a pauta da comissão junto à PF.`,
    link: 'https://www.instagram.com/p/DRnPEA9idBm/',
  },
  {
    category: 'Reunião',
    title: 'Reunião com Senador Paulo Paim',
    date: '25/11/2025',
    excerpt: `Senador declara apoio, oferece ponte com demais parlamentares e aponta cenário favorável à convocação.`,
    link: 'https://www.instagram.com/p/DRk4GWZiTPT/',
  },
  {
    category: 'Encontro',
    title: 'Encontro com Deputado Federal – Romero Rodrigues',
    date: '25/11/2025',
    excerpt: `Relator da LOA em segurança confirma apoio: previsão de 3 turmas em 2026 e ~2 mil novos policiais.`,
    link: 'https://www.instagram.com/p/DRhzUGmiXWL/',
  },
  {
    category: 'Declaração',
    title: 'Declaração do Diretor-Geral da Polícia Federal, Andrei Rodrigues',
    date: '18/11/2025',
    excerpt: `DG reafirma chamada de 2.000 policiais e reconhece necessidade de cobrir vagas além do previsto.`,
    link: 'https://www.instagram.com/p/DRMzFyajWq3/',
  },
  {
    category: 'Encontro',
    title: 'Encontro com Delegados',
    date: '14/11/2025',
    excerpt: `Delegados Helena de Rezende e Anderson Pereira destacam modernização, ética e apoio à formação dos futuros policiais.`,
    link: 'https://www.instagram.com/p/DRDW6u7CaQ9/',
  },
  {
    category: 'Reunião',
    title: 'Reunião com Coordenação Geral da Diretoria Geral de Pessoal da PF',
    date: '11/11/2025',
    excerpt: `DGP sinaliza até 2.000 novos policiais até fim de 2026, com 3 turmas previstas e 630 agentes no primeiro CFP.`,
    link: 'https://www.instagram.com/p/DQ7lGByiWae/',
  },
];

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
  const visibleNews = showAll ? news : news.slice(0, 6);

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
