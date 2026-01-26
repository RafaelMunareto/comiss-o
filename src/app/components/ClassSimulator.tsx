import { useState, useMemo, useEffect } from 'react';
import type { Candidate, Cargo } from '@/app/data/candidates';
import { vagasPorCargo } from '@/app/data/candidates';
import { Users, Settings, ListOrdered, AlertCircle } from 'lucide-react';
import { ClassificationLists } from './ClassificationLists';

interface Props {
  candidates: Candidate[];
}

interface VagasConfig {
  total: number;
  ampla: number;
  ppp: number;
  pcd: number;
}

interface ClassFormation {
  geral: Candidate[];
  ampla: Candidate[];
  ppp: Candidate[];
  pcd: Candidate[];
  total: Candidate[];
}

export function ClassSimulator({ candidates }: Props) {
  const [cargo, setCargo] = useState<Cargo>('Agente de Polícia Federal');
  const [showLists, setShowLists] = useState(false);
  
  // Calcular vagas baseado no cargo selecionado
  const vagasConfig = useMemo((): VagasConfig => {
    const vagasCargo = vagasPorCargo[cargo];
    const total = vagasCargo.ampla + vagasCargo.cotas + vagasCargo.pcd;
    
    return {
      total,
      ampla: vagasCargo.ampla,
      ppp: vagasCargo.cotas,
      pcd: vagasCargo.pcd
    };
  }, [cargo]);
  
  const [vagas, setVagas] = useState<VagasConfig>(vagasConfig);

  // Atualizar vagas quando o cargo mudar
  useEffect(() => {
    setVagas(vagasConfig);
  }, [vagasConfig]);

  // Filtrar candidatos aprovados por cargo
  const candidatesByCargo = useMemo(() => {
    return candidates.filter(c => 
      c.cargo === cargo && (c.situacaoFinal === 'Aprovado' || c.situacao === 'Aprovado')
    );
  }, [candidates, cargo]);

  // Calcular estatísticas do cargo selecionado
  const cargoStats = useMemo(() => {
    const total = candidatesByCargo.length;
    
    // Contar por modalidade
    const ampla = candidatesByCargo.filter(c => c.classificacaoAmpla !== null).length;
    const ppp = candidatesByCargo.filter(c => c.classificacaoPPP !== null).length;
    const pcd = candidatesByCargo.filter(c => c.classificacaoPCD !== null).length;
    
    // Contar candidatos em cada lista de classificação
    const listaAmpla = candidatesByCargo.filter(c => c.classificacaoAmpla !== null).length;
    const listaPPP = candidatesByCargo.filter(c => c.classificacaoPPP !== null).length;
    const listaPCD = candidatesByCargo.filter(c => c.classificacaoPCD !== null).length;
    
    return {
      total,
      modalidades: { ampla, ppp, pcd },
      listas: {
        ampla: listaAmpla,
        ppp: listaPPP,
        pcd: listaPCD
      }
    };
  }, [candidatesByCargo]);

  // Separar por modalidade - candidatos podem estar em múltiplas listas
  const candidatesByModality = useMemo(() => {
    return {
      ampla: candidatesByCargo
        .filter(c => c.classificacaoAmpla !== null)
        .sort((a, b) => (a.classificacaoAmpla || 0) - (b.classificacaoAmpla || 0)),
      ppp: candidatesByCargo
        .filter(c => c.classificacaoPPP !== null)
        .sort((a, b) => (a.classificacaoPPP || 0) - (b.classificacaoPPP || 0)),
      pcd: candidatesByCargo
        .filter(c => c.classificacaoPCD !== null)
        .sort((a, b) => (a.classificacaoPCD || 0) - (b.classificacaoPCD || 0)),
    };
  }, [candidatesByCargo]);

  // Simular formação da turma
  const classFormation = useMemo((): ClassFormation => {
    const selected: Candidate[] = [];
    const selectedIds = new Set<number>();

    // 1. Selecionar PCDs pela ordem de classificação PCD
    const pcdSelected = candidatesByModality.pcd.slice(0, vagas.pcd);
    pcdSelected.forEach(c => {
      selected.push(c);
      selectedIds.add(c.id);
    });

    // 2. Selecionar PPP pela ordem de classificação PPP
    const pppSelected = candidatesByModality.ppp
      .filter(c => !selectedIds.has(c.id))
      .slice(0, vagas.ppp);
    pppSelected.forEach(c => {
      selected.push(c);
      selectedIds.add(c.id);
    });

    // 3. Calcular vagas restantes para ampla concorrência
    const vagasPreenchidas = pcdSelected.length + pppSelected.length;
    const vagasRestantes = Math.min(vagas.total - vagasPreenchidas, vagas.ampla);

    // 4. Selecionar Ampla Concorrência pelas melhores classificações ampla não selecionadas
    const amplaSelected = candidatesByModality.ampla
      .filter(c => !selectedIds.has(c.id))
      .slice(0, vagasRestantes);
    
    amplaSelected.forEach(c => {
      selected.push(c);
      selectedIds.add(c.id);
    });

    // Ordenar todos por classificação geral
    const allSelected = selected.sort((a, b) => a.classificacaoGeral - b.classificacaoGeral);

    return {
      geral: candidatesByCargo.sort((a, b) => a.classificacaoGeral - b.classificacaoGeral),
      ampla: amplaSelected,
      ppp: pppSelected,
      pcd: pcdSelected,
      total: allSelected
    };
  }, [candidatesByCargo, candidatesByModality, vagas]);

  const handleVagaChange = (field: keyof VagasConfig, value: number) => {
    setVagas(prev => ({
      ...prev,
      [field]: Math.max(0, value)
    }));
  };

  return (
    <div className="space-y-6">
      {/* Configuration Panel - primeiro passo */}
      <div className="bg-zinc-950 border border-yellow-600 rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-yellow-400" />
            <div>
              <h2 className="text-xl font-semibold text-yellow-400">Escolha o cargo para simular</h2>
              <p className="text-sm text-yellow-500/80">As vagas e estatísticas abaixo atualizam automaticamente.</p>
            </div>
          </div>
          <button
            onClick={() => setShowLists(!showLists)}
            className="px-4 py-2 bg-yellow-400 text-black rounded font-medium hover:bg-yellow-500 transition-colors"
          >
            {showLists ? 'Ocultar Listas' : 'Ver Listas de Classificação'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Cargo */}
          <div className="lg:col-span-3">
            <label className="block text-sm font-medium text-yellow-400 mb-2">
              Cargo / Área
            </label>
            <select
              value={cargo}
              onChange={(e) => setCargo(e.target.value as Cargo)}
              className="w-full px-4 py-2 bg-black border border-yellow-600 rounded text-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-500 text-sm"
            >
              <option value="Agente de Polícia Federal">Agente de Polícia Federal</option>
              <option value="Escrivão de Polícia Federal">Escrivão de Polícia Federal</option>
              <option value="Papiloscopista Policial Federal">Papiloscopista Policial Federal</option>
              <option value="Delegado de Polícia Federal">Delegado de Polícia Federal</option>
              <option value="Perito Criminal Federal – Área 1: Contábil-Financeira">PCF – Área 1: Contábil-Financeira</option>
              <option value="Perito Criminal Federal – Área 2: Engenharia Elétrica/Eletrônica">PCF – Área 2: Eng. Elétrica/Eletrônica</option>
              <option value="Perito Criminal Federal – Área 3: Informática Forense">PCF – Área 3: Informática Forense</option>
              <option value="Perito Criminal Federal – Área 5: Geologia Forense">PCF – Área 5: Geologia Forense</option>
              <option value="Perito Criminal Federal – Área 7: Engenharia Civil">PCF – Área 7: Engenharia Civil</option>
              <option value="Perito Criminal Federal – Área 11: Engenharia Cartográfica">PCF – Área 11: Eng. Cartográfica</option>
              <option value="Perito Criminal Federal – Área 12: Medicina Legal">PCF – Área 12: Medicina Legal</option>
              <option value="Perito Criminal Federal – Área 16: Física Forense">PCF – Área 16: Física Forense</option>
              <option value="Perito Criminal Federal – Área 17: Engenharia de Minas">PCF – Área 17: Eng. de Minas</option>
              <option value="Perito Criminal Federal – Área 19: Genética Forense">PCF – Área 19: Genética Forense</option>
              <option value="Perito Criminal Federal – Área 20: Engenharia Ambiental">PCF – Área 20: Eng. Ambiental</option>
              <option value="Perito Criminal Federal – Área 21: Antropologia Forense">PCF – Área 21: Antropologia Forense</option>
              <option value="Perito Criminal Federal – Área 22: Meio Ambiente">PCF – Área 22: Meio Ambiente</option>
            </select>
          </div>

          {/* Total de Vagas */}
          <div>
            <label className="block text-sm font-medium text-yellow-400 mb-2">
              Total de Vagas
            </label>
            <input
              type="number"
              value={vagas.total}
              onChange={(e) => handleVagaChange('total', parseInt(e.target.value))}
              className="w-full px-4 py-2 bg-black border border-yellow-600 rounded text-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-500"
            />
          </div>

          {/* Ampla Concorrência */}
          <div>
            <label className="block text-sm font-medium text-yellow-400 mb-2">
              Ampla Conc.
            </label>
            <input
              type="number"
              value={vagas.ampla}
              onChange={(e) => handleVagaChange('ampla', parseInt(e.target.value))}
              className="w-full px-4 py-2 bg-black border border-yellow-600 rounded text-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-500"
            />
          </div>

          {/* PPP */}
          <div>
            <label className="block text-sm font-medium text-yellow-400 mb-2">
              PPP
            </label>
            <input
              type="number"
              value={vagas.ppp}
              onChange={(e) => handleVagaChange('ppp', parseInt(e.target.value))}
              className="w-full px-4 py-2 bg-black border border-yellow-600 rounded text-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-500"
            />
          </div>

          {/* PCD */}
          <div>
            <label className="block text-sm font-medium text-yellow-400 mb-2">
              PCD
            </label>
            <input
              type="number"
              value={vagas.pcd}
              onChange={(e) => handleVagaChange('pcd', parseInt(e.target.value))}
              className="w-full px-4 py-2 bg-black border border-yellow-600 rounded text-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-500"
            />
          </div>
        </div>

        {/* Summary */}
        <div className="mt-4 p-4 bg-yellow-400/5 border border-yellow-600/30 rounded">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <span className="text-yellow-500/80">Turma Formada:</span>
              <p className="text-yellow-400 font-semibold text-lg">{classFormation.total.length}</p>
            </div>
            <div>
              <span className="text-yellow-500/80">Ampla:</span>
              <p className="text-yellow-400 font-semibold text-lg">{classFormation.ampla.length}</p>
            </div>
            <div>
              <span className="text-yellow-500/80">PPP:</span>
              <p className="text-yellow-400 font-semibold text-lg">{classFormation.ppp.length}</p>
            </div>
            <div>
              <span className="text-yellow-500/80">PCD:</span>
              <p className="text-yellow-400 font-semibold text-lg">{classFormation.pcd.length}</p>
            </div>
          </div>
        </div>

        {/* Warnings */}
        {classFormation.total.length < vagas.total && (
          <div className="mt-4 p-3 bg-red-500/10 border border-red-500/30 rounded flex items-start gap-2">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-red-400">
              <strong>Atenção:</strong> Não há candidatos aprovados suficientes para preencher todas as vagas. 
              Apenas {classFormation.total.length} de {vagas.total} vagas serão preenchidas.
            </div>
          </div>
        )}
      </div>

      {/* Statistics for Selected Cargo */}
      <div className="bg-zinc-950 border border-yellow-600 rounded-lg p-4">
        <h3 className="text-sm font-semibold text-yellow-400 mb-3">Estatísticas - {cargo}</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3">
          <div className="p-3 bg-yellow-400/5 border border-yellow-600/30 rounded text-center">
            <p className="text-xs text-yellow-500/80">Total Aprovados</p>
            <p className="text-xl font-bold text-yellow-400">{cargoStats.total}</p>
          </div>
          <div className="p-3 bg-blue-400/5 border border-blue-600/30 rounded text-center">
            <p className="text-xs text-blue-400">Lista Ampla</p>
            <p className="text-xl font-bold text-blue-400">{cargoStats.listas.ampla}</p>
          </div>
          <div className="p-3 bg-purple-400/5 border border-purple-600/30 rounded text-center">
            <p className="text-xs text-purple-400">Lista PPP</p>
            <p className="text-xl font-bold text-purple-400">{cargoStats.listas.ppp}</p>
          </div>
          <div className="p-3 bg-green-400/5 border border-green-600/30 rounded text-center">
            <p className="text-xs text-green-400">Lista PCD</p>
            <p className="text-xl font-bold text-green-400">{cargoStats.listas.pcd}</p>
          </div>
          <div className="p-3 bg-yellow-400/5 border border-yellow-600/30 rounded text-center">
            <p className="text-xs text-yellow-500/80">Total Selecionados</p>
            <p className="text-xl font-bold text-yellow-400">{classFormation.total.length}</p>
          </div>
        </div>
      </div>

      {/* Classification Lists */}
      {showLists && (
        <div className="bg-zinc-950 border border-yellow-600 rounded-lg p-6">
          <h2 className="text-xl font-semibold text-yellow-400 mb-6">Listas de Classificação por Modalidade</h2>
          <ClassificationLists candidates={candidates} cargo={cargo} />
        </div>
      )}

      {/* Results */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Turma Formada */}
        <div className="bg-zinc-950 border border-yellow-600 rounded-lg p-6">
          <div className="flex items-center gap-2 mb-4">
            <Users className="w-5 h-5 text-yellow-400" />
            <h3 className="text-lg font-semibold text-yellow-400">
              Turma Formada ({classFormation.total.length})
            </h3>
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {classFormation.total.map((candidate, idx) => (
              <div 
                key={candidate.id}
                className="p-3 bg-yellow-400/5 border border-yellow-600/30 rounded hover:bg-yellow-400/10 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-yellow-400 font-semibold">#{idx + 1}</span>
                      <span className="text-yellow-400">{candidate.nome}</span>
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-sm text-yellow-500/80">
                      <span>Class. Geral: {candidate.classificacaoGeral}º</span>
                      <span className={`px-2 py-0.5 rounded text-xs ${
                        candidate.modalidade === 'Ampla' 
                          ? 'bg-blue-500/20 text-blue-400'
                          : candidate.modalidade === 'PPP'
                          ? 'bg-purple-500/20 text-purple-400'
                          : candidate.modalidade === 'PCD'
                          ? 'bg-green-500/20 text-green-400'
                          : 'bg-orange-500/20 text-orange-400'
                      }`}>
                        {candidate.modalidade}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Classificação Geral */}
        <div className="bg-zinc-950 border border-yellow-600 rounded-lg p-6">
          <div className="flex items-center gap-2 mb-4">
            <ListOrdered className="w-5 h-5 text-yellow-400" />
            <h3 className="text-lg font-semibold text-yellow-400">
              Classificação Geral
            </h3>
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {classFormation.geral.slice(0, 50).map((candidate) => {
              const isSelected = classFormation.total.some(c => c.id === candidate.id);
              return (
                <div 
                  key={candidate.id}
                  className={`p-3 rounded border transition-colors ${
                    isSelected 
                      ? 'bg-green-500/10 border-green-500/30'
                      : 'bg-yellow-400/5 border-yellow-600/30'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-yellow-400 font-semibold">
                          {candidate.classificacaoGeral}º
                        </span>
                        <span className="text-yellow-400">{candidate.nome}</span>
                        {isSelected && (
                          <span className="text-xs text-green-400 font-medium">✓ Convocado</span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-sm text-yellow-500/80">
                        <span className={`px-2 py-0.5 rounded text-xs ${
                          candidate.modalidade === 'Ampla' 
                            ? 'bg-blue-500/20 text-blue-400'
                            : candidate.modalidade === 'PPP'
                            ? 'bg-purple-500/20 text-purple-400'
                            : candidate.modalidade === 'PCD'
                            ? 'bg-green-500/20 text-green-400'
                            : 'bg-orange-500/20 text-orange-400'
                        }`}>
                          {candidate.modalidade}
                        </span>
                        <span>Nota: {candidate.notaTotal.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
