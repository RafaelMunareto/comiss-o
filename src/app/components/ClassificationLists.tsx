import { useMemo } from 'react';
import type { Candidate, Cargo, Modalidade } from '@/app/data/candidates';
import { List, Trophy } from 'lucide-react';

interface Props {
  candidates: Candidate[];
  cargo: Cargo;
}

export function ClassificationLists({ candidates, cargo }: Props) {
  const candidatesByCargo = useMemo(() => {
    return candidates.filter(c => c.cargo === cargo && c.situacaoFinal === 'Aprovado');
  }, [candidates, cargo]);

  const lists = useMemo(() => {
    const byModality: Record<Modalidade, Candidate[]> = {
      'Ampla Concorrência': [],
      'Cotas Negros': [],
      'Cotas Indígenas': [],
      'PCD': []
    };

    candidatesByCargo.forEach(candidate => {
      byModality[candidate.modalidade].push(candidate);
    });

    // Ordenar cada lista
    Object.keys(byModality).forEach(key => {
      const modalidade = key as Modalidade;
      byModality[modalidade].sort((a, b) => a.classificacaoModalidade - b.classificacaoModalidade);
    });

    return {
      geral: [...candidatesByCargo].sort((a, b) => a.classificacaoGeral - b.classificacaoGeral),
      ...byModality
    };
  }, [candidatesByCargo]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Lista Geral */}
      <ListCard 
        title="Classificação Geral"
        subtitle={`${cargo} - Todos os aprovados`}
        candidates={lists.geral}
        showClassGeral={true}
        color="yellow"
      />

      {/* Lista Ampla Concorrência */}
      <ListCard 
        title="Ampla Concorrência"
        subtitle={`${cargo} - Lista AC`}
        candidates={lists['Ampla Concorrência']}
        showClassGeral={false}
        color="blue"
      />

      {/* Lista Cotas Negros */}
      <ListCard 
        title="Cotas Negros"
        subtitle={`${cargo} - Lista CN`}
        candidates={lists['Cotas Negros']}
        showClassGeral={false}
        color="purple"
      />

      {/* Lista Cotas Indígenas */}
      <ListCard 
        title="Cotas Indígenas"
        subtitle={`${cargo} - Lista CI`}
        candidates={lists['Cotas Indígenas']}
        showClassGeral={false}
        color="orange"
      />

      {/* Lista PCD */}
      <ListCard 
        title="PCD"
        subtitle={`${cargo} - Lista PCD`}
        candidates={lists['PCD']}
        showClassGeral={false}
        color="green"
      />
    </div>
  );
}

interface ListCardProps {
  title: string;
  subtitle: string;
  candidates: Candidate[];
  showClassGeral: boolean;
  color: 'yellow' | 'blue' | 'purple' | 'orange' | 'green';
}

function ListCard({ title, subtitle, candidates, showClassGeral, color }: ListCardProps) {
  const colorClasses = {
    yellow: {
      border: 'border-yellow-600',
      bg: 'bg-yellow-400/5',
      text: 'text-yellow-400',
      badge: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30'
    },
    blue: {
      border: 'border-blue-600',
      bg: 'bg-blue-400/5',
      text: 'text-blue-400',
      badge: 'bg-blue-500/20 text-blue-400 border-blue-500/30'
    },
    purple: {
      border: 'border-purple-600',
      bg: 'bg-purple-400/5',
      text: 'text-purple-400',
      badge: 'bg-purple-500/20 text-purple-400 border-purple-500/30'
    },
    orange: {
      border: 'border-orange-600',
      bg: 'bg-orange-400/5',
      text: 'text-orange-400',
      badge: 'bg-orange-500/20 text-orange-400 border-orange-500/30'
    },
    green: {
      border: 'border-green-600',
      bg: 'bg-green-400/5',
      text: 'text-green-400',
      badge: 'bg-green-500/20 text-green-400 border-green-500/30'
    }
  };

  const colors = colorClasses[color];

  return (
    <div className={`bg-zinc-950 border ${colors.border} rounded-lg p-6`}>
      <div className="flex items-center gap-2 mb-4">
        <List className={`w-5 h-5 ${colors.text}`} />
        <div className="flex-1">
          <h3 className={`font-semibold ${colors.text}`}>{title}</h3>
          <p className="text-sm text-yellow-500/60">{subtitle}</p>
        </div>
        <div className={`px-3 py-1 rounded font-semibold ${colors.badge} border`}>
          {candidates.length}
        </div>
      </div>

      <div className="space-y-2 max-h-[500px] overflow-y-auto">
        {candidates.length === 0 ? (
          <div className="text-center py-8 text-yellow-500/60">
            Nenhum candidato aprovado
          </div>
        ) : (
          candidates.map((candidate, idx) => (
            <div 
              key={candidate.id}
              className={`p-3 ${colors.bg} border ${colors.border}/30 rounded`}
            >
              <div className="flex items-start gap-3">
                {idx < 3 && (
                  <Trophy className={`w-4 h-4 mt-0.5 flex-shrink-0 ${
                    idx === 0 ? 'text-yellow-400' :
                    idx === 1 ? 'text-gray-400' :
                    'text-orange-600'
                  }`} />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`font-semibold ${colors.text}`}>
                      {showClassGeral ? `${candidate.classificacaoGeral}º` : `${candidate.classificacaoModalidade}º`}
                    </span>
                    <span className="text-yellow-400 truncate">{candidate.nome}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-yellow-500/60">
                    <span>{candidate.inscricao}</span>
                    {showClassGeral && (
                      <span className={`px-2 py-0.5 rounded ${
                        candidate.modalidade === 'Ampla Concorrência' 
                          ? 'bg-blue-500/20 text-blue-400'
                          : candidate.modalidade === 'Cotas Negros'
                          ? 'bg-purple-500/20 text-purple-400'
                          : candidate.modalidade === 'Cotas Indígenas'
                          ? 'bg-orange-500/20 text-orange-400'
                          : 'bg-green-500/20 text-green-400'
                      }`}>
                        {candidate.modalidade === 'Ampla Concorrência' ? 'AC' :
                         candidate.modalidade === 'Cotas Negros' ? 'CN' :
                         candidate.modalidade === 'Cotas Indígenas' ? 'CI' : 'PCD'}
                      </span>
                    )}
                    {!showClassGeral && (
                      <span>Geral: {candidate.classificacaoGeral}º</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
