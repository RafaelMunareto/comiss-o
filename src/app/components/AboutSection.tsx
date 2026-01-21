import { Target, Users, MessageSquare } from 'lucide-react';
import { Card, CardContent } from '@/app/components/ui/card';

export function AboutSection() {
  return (
    <section id="sobre" className="py-16 bg-neutral-900">
      <div className="container mx-auto px-4">
        <div className="text-center mb-4">
          <div className="inline-block px-4 py-1 bg-yellow-500/10 border border-yellow-500/30 rounded-full mb-4">
            <span className="text-yellow-500 font-black text-sm uppercase tracking-widest">Quem Somos</span>
          </div>
        </div>
        <h2 className="text-3xl md:text-4xl font-black text-center mb-12 text-white uppercase tracking-tight">
          Sobre a Comissão
        </h2>

        <div className="max-w-4xl mx-auto mb-12">
          <p className="text-lg text-gray-300 mb-4 leading-relaxed">
            A Comissão de Aprovados da Polícia Federal – Concurso 2025 foi criada para representar oficialmente os candidatos aprovados pelo CEBRASPE e atuar institucionalmente pela convocação integral dos aprovados. Suas ações se baseiam no interesse público, na legalidade e na necessidade urgente de recomposição do efetivo da Polícia Federal, reconhecida por autoridades do Governo Federal e do Ministério da Justiça. A comissão defende que o aproveitamento dos aprovados é uma solução estratégica e econômica para o Estado, pois reduz custos com novos concursos e fortalece o combate à criminalidade, à corrupção e ao tráfico de drogas e armas.
          </p>
          <p className="text-lg text-gray-300 leading-relaxed">
            Trabalhamos em constante diálogo com as autoridades competentes, buscando soluções para 
            viabilizar a convocação de todos os aprovados dentro do prazo de validade do concurso.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          <Card className="bg-neutral-800 border-2 border-neutral-700 hover:border-yellow-500/50 transition-colors">
            <CardContent className="pt-6">
              <div className="flex justify-center mb-4">
                <div className="w-20 h-20 bg-gradient-to-br from-yellow-500 to-yellow-600 rounded-lg flex items-center justify-center shadow-lg">
                  <Target className="w-10 h-10 text-black" strokeWidth={2.5} />
                </div>
              </div>
              <h3 className="text-xl font-black text-center mb-3 text-white uppercase tracking-wide">
                Nossa Missão
              </h3>
              <p className="text-gray-400 text-center">
                Assegurar a nomeação e posse de todos os candidatos aprovados no concurso público da PF.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-neutral-800 border-2 border-neutral-700 hover:border-yellow-500/50 transition-colors">
            <CardContent className="pt-6">
              <div className="flex justify-center mb-4">
                <div className="w-20 h-20 bg-gradient-to-br from-yellow-500 to-yellow-600 rounded-lg flex items-center justify-center shadow-lg">
                  <Users className="w-10 h-10 text-black" strokeWidth={2.5} />
                </div>
              </div>
              <h3 className="text-xl font-black text-center mb-3 text-white uppercase tracking-wide">
                Representatividade
              </h3>
              <p className="text-gray-400 text-center">
                Representamos todos os aprovados, nosso objetivo é garantir que cada um tenha sua nomeação conquistada.
              </p>
            </CardContent>
          </Card>

          <Card className="bg-neutral-800 border-2 border-neutral-700 hover:border-yellow-500/50 transition-colors">
            <CardContent className="pt-6">
              <div className="flex justify-center mb-4">
                <div className="w-20 h-20 bg-gradient-to-br from-yellow-500 to-yellow-600 rounded-lg flex items-center justify-center shadow-lg">
                  <MessageSquare className="w-10 h-10 text-black" strokeWidth={2.5} />
                </div>
              </div>
              <h3 className="text-xl font-black text-center mb-3 text-white uppercase tracking-wide">
                Transparência
              </h3>
              <p className="text-gray-400 text-center">
                Mantemos comunicação constante e transparente com todos os aprovados sobre as tratativas.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}