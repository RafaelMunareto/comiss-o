import { useMemo } from 'react';
import type { Candidate, Cargo } from '@/app/data/candidates';
import { List, Trophy } from 'lucide-react';

interface Props {
  candidates: Candidate[];
  cargo: Cargo;
}

export function ClassificationLists({ candidates, cargo }: Props) {
  const candidatesByCargo = useMemo(() => {
    return candidates.filter(c => c.cargo === cargo);
  }, [candidates, cargo]);

  const sortWithReprovadosAtEnd = (
    list: Candidate[],
    getRank: (c: Candidate) => number | null | undefined
  ) => {
    return [...list].sort((a, b) => {
      const ra = getRank(a);
      const rb = getRank(b);
      const aOk = ra !== null && ra !== undefined;
      const bOk = rb !== null && rb !== undefined;
      if (aOk && !bOk) return -1;
      if (!aOk && bOk) return 1;
      if (!aOk && !bOk) return a.nome.localeCompare(b.nome);
      return (ra as number) - (rb as number);
    });
  };

  const lists = useMemo(() => {
    return {
      // Geral inclui reprovados, mas vai jogar quem não tem rank para o final e ordenar por nome.
      geral: sortWithReprovadosAtEnd(candidatesByCargo, c => c.classificacaoGeral),
      // Listas específicas só com quem tem posição válida
      ampla: sortWithReprovadosAtEnd(
        candidatesByCargo.filter(c => c.classificacaoAmpla !== null),
        c => c.classificacaoAmpla
      ),
      ppp: sortWithReprovadosAtEnd(
        candidatesByCargo.filter(c => c.classificacaoPPP !== null),
        c => c.classificacaoPPP
      ),
      pcd: sortWithReprovadosAtEnd(
        candidatesByCargo.filter(c => c.classificacaoPCD !== null),
        c => c.classificacaoPCD
      )
    };
  }, [candidatesByCargo]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-4 gap-6">
      {/* Lista Geral */}
      <ListCard 
        title="Classificação Geral"
        subtitle="Todos os aprovados"
        candidates={lists.geral}
        classificationType="geral"
        color="yellow"
      />

      {/* Lista Ampla Concorrência */}
      <ListCard 
        title="Ampla Concorrência"
        subtitle="Lista Ampla"
        candidates={lists.ampla}
        classificationType="ampla"
        color="blue"
      />

      {/* Lista PPP */}
      <ListCard 
        title="PPP"
        subtitle="Pessoa Preta ou Parda"
        candidates={lists.ppp}
        classificationType="ppp"
        color="purple"
      />

      {/* Lista PCD */}
      <ListCard 
        title="PCD"
        subtitle="Pessoa com Deficiência"
        candidates={lists.pcd}
        classificationType="pcd"
        color="green"
      />
    </div>
  );
}

interface ListCardProps {
  title: string;
  subtitle: string;
  candidates: Candidate[];
  classificationType: 'geral' | 'ampla' | 'ppp' | 'pcd';
  color: 'yellow' | 'blue' | 'purple' | 'green';
}

function ListCard({ title, subtitle, candidates, classificationType, color }: ListCardProps) {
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
    green: {
      border: 'border-green-600',
      bg: 'bg-green-400/5',
      text: 'text-green-400',
      badge: 'bg-green-500/20 text-green-400 border-green-500/30'
    }
  };

  const colors = colorClasses[color];

  const getClassification = (candidate: Candidate): number => {
    switch (classificationType) {
      case 'geral':
        return candidate.classificacaoGeral;
      case 'ampla':
        return candidate.classificacaoAmpla || 0;
      case 'ppp':
        return candidate.classificacaoPPP || 0;
      case 'pcd':
        return candidate.classificacaoPCD || 0;
    }
  };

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
          candidates.map((candidate, idx) => {
            const classification = getClassification(candidate);
            return (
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
                        {classification}º
                      </span>
                      <span className="text-yellow-400 truncate">{candidate.nome}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-yellow-500/60">
                      <span>{candidate.inscricao}</span>
                      <span className={`px-2 py-0.5 rounded ${
                        candidate.modalidade === 'Ampla' 
                          ? 'bg-blue-500/20 text-blue-400'
                          : candidate.modalidade === 'PPP'
                          ? 'bg-purple-500/20 text-purple-400'
                          : candidate.modalidade === 'Indigena'
                          ? 'bg-amber-500/20 text-amber-400'
                          : candidate.modalidade === 'PCD'
                          ? 'bg-green-500/20 text-green-400'
                          : 'bg-orange-500/20 text-orange-400'
                      }`}>
                        {candidate.modalidade}
                      </span>
                      {classificationType !== 'geral' && (
                        <span>Geral: {candidate.classificacaoGeral}º</span>
                      )}
                      <span>Nota: {candidate.notaTotal.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
