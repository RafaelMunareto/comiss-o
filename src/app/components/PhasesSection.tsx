import { CheckCircle2, Circle, Clock } from 'lucide-react';
import { Card, CardContent } from '@/app/components/ui/card';

const phases = [
  {
    title: 'Homologação do Resultado Final',
    status: 'completed',
    date: '15/08/2025',
    description: 'Resultado final do concurso foi homologado e publicado no DOU.',
  },
  {
    title: 'Primeira Chamada',
    status: 'completed',
    date: '10/09/2025',
    description: 'Primeira convocação para os primeiros colocados de cada cargo.',
  },
  {
    title: 'Curso de Formação - Turma 1',
    status: 'completed',
    date: '01/10/2025',
    description: 'Início do curso de formação para os candidatos da primeira chamada.',
  },
  {
    title: 'Segunda Chamada',
    status: 'in-progress',
    date: 'Em andamento',
    description: 'Publicação da segunda chamada para nomeação e início do curso de formação.',
  },
  {
    title: 'Curso de Formação - Turma 2',
    status: 'pending',
    date: 'Previsto para 03/2026',
    description: 'Início previsto do curso de formação para a segunda turma de aprovados.',
  },
  {
    title: 'Terceira Chamada',
    status: 'pending',
    date: 'Previsto para 05/2026',
    description: 'Previsão de nova convocação conforme disponibilidade orçamentária.',
  },
  {
    title: 'Posse e Lotação',
    status: 'pending',
    date: 'Conforme cronograma',
    description: 'Posse dos aprovados nas unidades da Polícia Federal em todo o país.',
  },
];

export function PhasesSection() {
  return (
    <section id="fases" className="py-16 bg-black">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12">
          <div className="inline-block px-4 py-1 bg-yellow-500/10 border border-yellow-500/30 rounded-full mb-4">
            <span className="text-yellow-500 font-black text-sm uppercase tracking-widest">Cronograma</span>
          </div>
          <h2 className="text-3xl md:text-4xl font-black mb-4 text-white uppercase tracking-tight">
            Fases do Processo
          </h2>
          <p className="text-lg text-gray-400 max-w-2xl mx-auto">
            Acompanhe as etapas do processo de nomeação e posse dos candidatos aprovados
          </p>
        </div>

        <div className="max-w-4xl mx-auto">
          <div className="space-y-6">
            {phases.map((phase, index) => (
              <Card
                key={index}
                className={`relative ${
                  phase.status === 'in-progress'
                    ? 'bg-gradient-to-r from-yellow-900/40 to-neutral-900 border-2 border-yellow-500 shadow-lg shadow-yellow-500/20'
                    : phase.status === 'completed'
                    ? 'bg-neutral-900 border-2 border-green-700/50'
                    : 'bg-neutral-900 border-2 border-neutral-800'
                }`}
              >
                <CardContent className="p-6">
                  <div className="flex items-start gap-4">
                    {/* Icon */}
                    <div className="flex-shrink-0 mt-1">
                      {phase.status === 'completed' && (
                        <CheckCircle2 className="w-10 h-10 text-green-500" strokeWidth={2.5} />
                      )}
                      {phase.status === 'in-progress' && (
                        <Clock className="w-10 h-10 text-yellow-500" strokeWidth={2.5} />
                      )}
                      {phase.status === 'pending' && (
                        <Circle className="w-10 h-10 text-gray-600" strokeWidth={2.5} />
                      )}
                    </div>

                    {/* Content */}
                    <div className="flex-1">
                      <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-2">
                        <h3 className="text-xl font-black text-white uppercase tracking-wide">
                          {phase.title}
                        </h3>
                        <span
                          className={`text-sm font-black uppercase tracking-wide mt-1 md:mt-0 ${
                            phase.status === 'completed'
                              ? 'text-green-500'
                              : phase.status === 'in-progress'
                              ? 'text-yellow-500'
                              : 'text-gray-500'
                          }`}
                        >
                          {phase.date}
                        </span>
                      </div>
                      <p className="text-gray-400">{phase.description}</p>

                      {/* Status Badge */}
                      <div className="mt-3">
                        {phase.status === 'completed' && (
                          <span className="inline-block px-3 py-1 bg-green-900/50 border border-green-700 text-green-400 rounded text-xs font-black uppercase tracking-wider">
                            Concluída
                          </span>
                        )}
                        {phase.status === 'in-progress' && (
                          <span className="inline-block px-3 py-1 bg-yellow-900/50 border border-yellow-700 text-yellow-400 rounded text-xs font-black uppercase tracking-wider">
                            Em Andamento
                          </span>
                        )}
                        {phase.status === 'pending' && (
                          <span className="inline-block px-3 py-1 bg-neutral-800 border border-neutral-700 text-gray-400 rounded text-xs font-black uppercase tracking-wider">
                            Pendente
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}