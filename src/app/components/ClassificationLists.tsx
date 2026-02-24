import { useMemo } from 'react';
import { Candidate, Cargo, Modalidade } from '../App';
import { List, Trophy } from 'lucide-react';

interface Props {
  candidates: Candidate[];
  cargo: Cargo;
}

export function ClassificationLists({ candidates, cargo }: Props) {
  const candidatesByCargo = useMemo(() => {
    return candidates.filter(c => c.cargo === cargo && c.situacao === 'Aprovado');
  }, [candidates, cargo]);

  const lists = useMemo(() => {
    return {
      geral: [...candidatesByCargo].sort((a, b) => a.classificacaoGeral - b.classificacaoGeral),
      ampla: candidatesByCargo
        .filter(c => c.classificacaoAmpla !== null)
        .sort((a, b) => (a.classificacaoAmpla || 0) - (b.classificacaoAmpla || 0)),
      ppp: candidatesByCargo
        .filter(c => c.classificacaoPPP !== null)
        .sort((a, b) => (a.classificacaoPPP || 0) - (b.classificacaoPPP || 0)),
      pcd: candidatesByCargo
        .filter(c => c.classificacaoPCD !== null)
        .sort((a, b) => (a.classificacaoPCD || 0) - (b.classificacaoPCD || 0))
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

  const getModalidadeLabel = (candidate: Candidate): string => {
    const raw = ((candidate as any).modalidadeOriginal ?? candidate.modalidade ?? '').toString().trim();
    return raw || String(candidate.modalidade ?? '');
  };

  const getModalidadeChipClass = (candidate: Candidate): string => {
    const raw = getModalidadeLabel(candidate).toUpperCase();
    if (raw.includes('+')) return 'bg-orange-500/20 text-orange-400';
    if (raw.includes('AMPLA') || raw === 'AC') return 'bg-blue-500/20 text-blue-400';
    if (raw.includes('PPP') || raw.includes('NEGRO') || raw.includes('PRET') || raw.includes('PARD')) {
      return 'bg-purple-500/20 text-purple-400';
    }
    if (raw.includes('PCD') || raw.includes('DEFIC')) return 'bg-green-500/20 text-green-400';
    return 'bg-orange-500/20 text-orange-400';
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
            const modalidadeLabel = getModalidadeLabel(candidate);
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
                      <span className={`px-2 py-0.5 rounded ${getModalidadeChipClass(candidate)}`}>
                        {modalidadeLabel}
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
