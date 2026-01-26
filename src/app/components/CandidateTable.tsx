import { useState, useMemo } from 'react';
import { Candidate, Cargo, Modalidade } from '../App';
import { Search, Filter, CheckCircle2, XCircle, Clock, Minus, Users, Award, TrendingUp } from 'lucide-react';

interface Props {
  candidates: Candidate[];
}

const StatusIcon = ({ status }: { status: boolean | null }) => {
  if (status === true) {
    return <CheckCircle2 className="w-4 h-4 text-green-500" />;
  } else if (status === null) {
    return <XCircle className="w-4 h-4 text-red-500" />;
  }
  return <Minus className="w-4 h-4 text-zinc-600" />;
};

export function CandidateTable({ candidates }: Props) {
  const [searchTerm, setSearchTerm] = useState('');
  const [cargoFilter, setCargoFilter] = useState<Cargo | 'Todos'>('Todos');
  const [modalidadeFilter, setModalidadeFilter] = useState<Modalidade | 'Todos'>('Todos');
  const [situacaoFilter, setSituacaoFilter] = useState<'Todos' | 'Aprovado' | 'Reprovado'>('Todos');
  const [areaFilter, setAreaFilter] = useState<number | 'Todas'>('Todas');

  const filteredCandidates = useMemo(() => {
    return candidates.filter(candidate => {
      const matchesSearch = 
        candidate.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
        candidate.inscricao.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesCargo = cargoFilter === 'Todos' || candidate.cargo === cargoFilter;
      const matchesModalidade = modalidadeFilter === 'Todos' || candidate.modalidade === modalidadeFilter;
      const matchesSituacao = situacaoFilter === 'Todos' || candidate.situacao === situacaoFilter;
      const matchesArea = areaFilter === 'Todas' || candidate.area === areaFilter;
      
      return matchesSearch && matchesCargo && matchesModalidade && matchesSituacao && matchesArea;
    });
  }, [candidates, searchTerm, cargoFilter, modalidadeFilter, situacaoFilter, areaFilter]);

  const areas = useMemo(() => {
    const uniqueAreas = new Set(candidates.map(c => c.area));
    return Array.from(uniqueAreas).sort((a, b) => a - b);
  }, [candidates]);

  // Calcular estatísticas
  const stats = useMemo(() => {
    const total = candidates.length;
    const aprovados = candidates.filter(c => c.situacao === 'Aprovado').length;
    const reprovados = candidates.filter(c => c.situacao === 'Reprovado').length;
    
    // Contar por modalidade
    const ampla = candidates.filter(c => c.modalidade === 'Ampla').length;
    const ppp = candidates.filter(c => c.modalidade === 'PPP').length;
    const pcd = candidates.filter(c => c.modalidade === 'PCD').length;
    const amplaPPP = candidates.filter(c => c.modalidade === 'Ampla+PPP').length;
    const amplaPCD = candidates.filter(c => c.modalidade === 'Ampla+PCD').length;
    const pcdPPP = candidates.filter(c => c.modalidade === 'PCD+PPP').length;
    const amplaPCDPPP = candidates.filter(c => c.modalidade === 'Ampla+PCD+PPP').length;
    
    // Contar candidatos em cada lista de classificação
    const temClassAmpla = candidates.filter(c => c.classificacaoAmpla !== null).length;
    const temClassPPP = candidates.filter(c => c.classificacaoPPP !== null).length;
    const temClassPCD = candidates.filter(c => c.classificacaoPCD !== null).length;
    
    return {
      total,
      aprovados,
      reprovados,
      modalidades: {
        ampla,
        ppp,
        pcd,
        amplaPPP,
        amplaPCD,
        pcdPPP,
        amplaPCDPPP
      },
      listas: {
        ampla: temClassAmpla,
        ppp: temClassPPP,
        pcd: temClassPCD
      }
    };
  }, [candidates]);

  return (
    <div className="space-y-6">
      {/* Statistics Panel */}
       {/* Filters */}
      <div className="bg-zinc-950 border border-yellow-600 rounded-lg p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
          {/* Search */}
          <div className="lg:col-span-2">
            <label className="block text-sm font-medium text-yellow-400 mb-2">
              Buscar
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-yellow-500" />
              <input
                type="text"
                placeholder="Nome ou inscrição..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-black border border-yellow-600 rounded text-yellow-400 placeholder-yellow-600/50 focus:outline-none focus:ring-2 focus:ring-yellow-500"
              />
            </div>
          </div>

          {/* Área Filter */}
          <div>
            <label className="block text-sm font-medium text-yellow-400 mb-2">
              Área
            </label>
            <select
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value === 'Todas' ? 'Todas' : parseInt(e.target.value))}
              className="w-full px-4 py-2 bg-black border border-yellow-600 rounded text-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-500"
            >
              <option value="Todas">Todas</option>
              {areas.map(area => (
                <option key={area} value={area}>Área {area}</option>
              ))}
            </select>
          </div>

          {/* Modalidade Filter */}
          <div>
            <label className="block text-sm font-medium text-yellow-400 mb-2">
              Modalidade
            </label>
            <select
              value={modalidadeFilter}
              onChange={(e) => setModalidadeFilter(e.target.value as Modalidade | 'Todos')}
              className="w-full px-4 py-2 bg-black border border-yellow-600 rounded text-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-500"
            >
              <option value="Todos">Todos</option>
              <option value="Ampla">Ampla</option>
              <option value="PPP">PPP</option>
              <option value="PCD">PCD</option>
              <option value="Ampla+PPP">Ampla+PPP</option>
              <option value="Ampla+PCD">Ampla+PCD</option>
              <option value="PCD+PPP">PCD+PPP</option>
              <option value="Ampla+PCD+PPP">Ampla+PCD+PPP</option>
            </select>
          </div>

          {/* Situação Filter */}
          <div>
            <label className="block text-sm font-medium text-yellow-400 mb-2">
              Situação
            </label>
            <select
              value={situacaoFilter}
              onChange={(e) => setSituacaoFilter(e.target.value as 'Todos' | 'Aprovado' | 'Reprovado')}
              className="w-full px-4 py-2 bg-black border border-yellow-600 rounded text-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-500"
            >
              <option value="Todos">Todos</option>
              <option value="Aprovado">Aprovado</option>
              <option value="Reprovado">Reprovado</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 text-sm text-yellow-500">
          <Filter className="w-4 h-4" />
          <span>{filteredCandidates.length} candidato(s) encontrado(s)</span>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Total Geral */}
        <div className="bg-zinc-950 border border-yellow-600 rounded-lg p-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-yellow-400/10 rounded-lg">
              <Users className="w-6 h-6 text-yellow-400" />
            </div>
            <div className="flex-1">
              <p className="text-sm text-yellow-500/80">Total de Candidatos</p>
              <p className="text-2xl font-bold text-yellow-400">{stats.total}</p>
              <div className="flex gap-3 mt-1 text-xs">
                <span className="text-green-400">✓ {stats.aprovados} aprovados</span>
                <span className="text-red-400">✗ {stats.reprovados} reprovados</span>
              </div>
            </div>
          </div>
        </div>

        {/* Modalidades Simples */}
        <div className="bg-zinc-950 border border-blue-600 rounded-lg p-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-400/10 rounded-lg">
              <Award className="w-6 h-6 text-blue-400" />
            </div>
            <div className="flex-1">
              <p className="text-sm text-yellow-500/80">Modalidades Simples</p>
              <div className="grid grid-cols-3 gap-2 mt-2">
                <div>
                  <p className="text-xs text-blue-400">Ampla</p>
                  <p className="text-lg font-bold text-blue-400">{stats.modalidades.ampla}</p>
                </div>
                <div>
                  <p className="text-xs text-purple-400">PPP</p>
                  <p className="text-lg font-bold text-purple-400">{stats.modalidades.ppp}</p>
                </div>
                <div>
                  <p className="text-xs text-green-400">PCD</p>
                  <p className="text-lg font-bold text-green-400">{stats.modalidades.pcd}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modalidades Combinadas */}
        <div className="bg-zinc-950 border border-orange-600 rounded-lg p-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-orange-400/10 rounded-lg">
              <TrendingUp className="w-6 h-6 text-orange-400" />
            </div>
            <div className="flex-1">
              <p className="text-sm text-yellow-500/80">Modalidades Combinadas</p>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <div>
                  <p className="text-xs text-orange-400">Ampla+PPP</p>
                  <p className="text-lg font-bold text-orange-400">{stats.modalidades.amplaPPP}</p>
                </div>
                <div>
                  <p className="text-xs text-orange-400">Ampla+PCD</p>
                  <p className="text-lg font-bold text-orange-400">{stats.modalidades.amplaPCD}</p>
                </div>
                <div>
                  <p className="text-xs text-orange-400">PCD+PPP</p>
                  <p className="text-lg font-bold text-orange-400">{stats.modalidades.pcdPPP}</p>
                </div>
                <div>
                  <p className="text-xs text-orange-400">Todas</p>
                  <p className="text-lg font-bold text-orange-400">{stats.modalidades.amplaPCDPPP}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Listas de Classificação */}
      <div className="bg-zinc-950 border border-yellow-600 rounded-lg p-4">
        <h3 className="text-sm font-semibold text-yellow-400 mb-3">Total por Lista de Classificação</h3>
        <div className="grid grid-cols-3 gap-4">
          <div className="flex items-center justify-between p-3 bg-blue-400/5 border border-blue-600/30 rounded">
            <span className="text-sm text-yellow-400">Lista Ampla</span>
            <span className="text-xl font-bold text-blue-400">{stats.listas.ampla}</span>
          </div>
          <div className="flex items-center justify-between p-3 bg-purple-400/5 border border-purple-600/30 rounded">
            <span className="text-sm text-yellow-400">Lista PPP</span>
            <span className="text-xl font-bold text-purple-400">{stats.listas.ppp}</span>
          </div>
          <div className="flex items-center justify-between p-3 bg-green-400/5 border border-green-600/30 rounded">
            <span className="text-sm text-yellow-400">Lista PCD</span>
            <span className="text-xl font-bold text-green-400">{stats.listas.pcd}</span>
          </div>
        </div>
        <p className="text-xs text-yellow-500/60 mt-2">
          * Candidatos podem aparecer em múltiplas listas de classificação
        </p>
      </div>

     

      {/* Table */}
      <div className="bg-zinc-950 border border-yellow-600 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-yellow-400 text-black">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Inscrição</th>
                <th className="px-4 py-3 text-left font-semibold">Nome</th>
                <th className="px-4 py-3 text-center font-semibold">Área</th>
                <th className="px-4 py-3 text-left font-semibold">Modalidade</th>
                <th className="px-4 py-3 text-center font-semibold">Class. Geral</th>
                <th className="px-4 py-3 text-center font-semibold">Class. Ampla</th>
                <th className="px-4 py-3 text-center font-semibold">Class. PPP</th>
                <th className="px-4 py-3 text-center font-semibold">Class. PCD</th>
                <th className="px-4 py-3 text-center font-semibold">Nota Total</th>
                <th className="px-4 py-3 text-center font-semibold">Objetiva</th>
                <th className="px-4 py-3 text-center font-semibold">Disc. Prov.</th>
                <th className="px-4 py-3 text-center font-semibold">Disc. Final</th>
                <th className="px-4 py-3 text-center font-semibold">TAF</th>
                <th className="px-4 py-3 text-center font-semibold">Exame Médico</th>
                <th className="px-4 py-3 text-center font-semibold">Psicotécnico</th>
                <th className="px-4 py-3 text-left font-semibold">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-yellow-600/30">
              {filteredCandidates.map((candidate) => (
                <tr 
                  key={candidate.id}
                  className="hover:bg-yellow-400/5 transition-colors"
                >
                  <td className="px-4 py-3 text-yellow-400 font-medium">{candidate.inscricao}</td>
                  <td className="px-4 py-3 text-yellow-400">{candidate.nome}</td>
                  <td className="px-4 py-3 text-center">
                    <span className="inline-flex px-2 py-1 rounded bg-yellow-400/10 text-yellow-400 text-xs font-medium">
                      {candidate.area}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex px-2 py-1 rounded text-xs font-medium ${
                      candidate.modalidade === 'Ampla' 
                        ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                        : candidate.modalidade === 'PPP'
                        ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
                        : candidate.modalidade === 'PCD'
                        ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                        : 'bg-orange-500/20 text-orange-400 border border-orange-500/30'
                    }`}>
                      {candidate.modalidade}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center text-yellow-400 font-semibold">{candidate.classificacaoGeral}º</td>
                  <td className="px-4 py-3 text-center text-yellow-400">
                    {candidate.classificacaoAmpla ? `${candidate.classificacaoAmpla}º` : '-'}
                  </td>
                  <td className="px-4 py-3 text-center text-yellow-400">
                    {candidate.classificacaoPPP ? `${candidate.classificacaoPPP}º` : '-'}
                  </td>
                  <td className="px-4 py-3 text-center text-yellow-400">
                    {candidate.classificacaoPCD ? `${candidate.classificacaoPCD}º` : '-'}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className="text-yellow-400 font-semibold">{candidate.notaTotal.toFixed(2)}</span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    {candidate.nota_objetiva !== null ? (
                      <span className="text-yellow-500/80 text-sm">{candidate.nota_objetiva.toFixed(2)}</span>
                    ) : (
                      <span className="text-red-500 text-sm">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center">
                    {candidate.nota_discursiva_provisoria !== null ? (
                      <span className="text-yellow-500/80 text-sm">{candidate.nota_discursiva_provisoria.toFixed(2)}</span>
                    ) : (
                      <span className="text-red-500 text-sm">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center">
                    {candidate.nota_discursiva_final !== null ? (
                      <span className="text-yellow-500/80 text-sm">{candidate.nota_discursiva_final.toFixed(2)}</span>
                    ) : (
                      <span className="text-red-500 text-sm">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-center">
                      <StatusIcon status={candidate.taf} />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-center">
                      <StatusIcon status={candidate.exame_medico} />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-center">
                      <StatusIcon status={candidate.psicotecnico} />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex px-2 py-1 rounded text-xs font-medium ${
                      candidate.situacao === 'Aprovado' 
                        ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                        : 'bg-red-500/20 text-red-400 border border-red-500/30'
                    }`}>
                      {candidate.situacao}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}