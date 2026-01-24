import { useState, useMemo } from 'react';
import type { Candidate, Cargo, Modalidade, StatusFase } from '@/app/data/candidates';
import { Search, Filter, CheckCircle2, XCircle, Clock, Minus } from 'lucide-react';

interface Props {
  candidates: Candidate[];
}

const StatusIcon = ({ status }: { status: StatusFase }) => {
  switch (status) {
    case 'Aprovado':
      return <CheckCircle2 className="w-4 h-4 text-green-500" />;
    case 'Reprovado':
      return <XCircle className="w-4 h-4 text-red-500" />;
    case 'Pendente':
      return <Clock className="w-4 h-4 text-yellow-400" />;
    default:
      return <Minus className="w-4 h-4 text-zinc-600" />;
  }
};

export function CandidateTable({ candidates }: Props) {
  const [searchTerm, setSearchTerm] = useState('');
  const [cargoFilter, setCargoFilter] = useState<Cargo | 'Todos'>('Todos');
  const [modalidadeFilter, setModalidadeFilter] = useState<Modalidade | 'Todos'>('Todos');
  const [situacaoFilter, setSituacaoFilter] = useState<'Todos' | 'Aprovado' | 'Eliminado' | 'Em Andamento'>('Todos');

  const filteredCandidates = useMemo(() => {
    return candidates.filter(candidate => {
      const matchesSearch = 
        candidate.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
        candidate.inscricao.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesCargo = cargoFilter === 'Todos' || candidate.cargo === cargoFilter;
      const matchesModalidade = modalidadeFilter === 'Todos' || candidate.modalidade === modalidadeFilter;
      const matchesSituacao = situacaoFilter === 'Todos' || candidate.situacaoFinal === situacaoFilter;
      
      return matchesSearch && matchesCargo && matchesModalidade && matchesSituacao;
    });
  }, [candidates, searchTerm, cargoFilter, modalidadeFilter, situacaoFilter]);

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="bg-zinc-950 border border-yellow-600 rounded-lg p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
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

          {/* Cargo Filter */}
          <div>
            <label className="block text-sm font-medium text-yellow-400 mb-2">
              Cargo
            </label>
            <select
              value={cargoFilter}
              onChange={(e) => setCargoFilter(e.target.value as Cargo | 'Todos')}
              className="w-full px-4 py-2 bg-black border border-yellow-600 rounded text-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-500"
            >
              <option value="Todos">Todos</option>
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
              <option value="Ampla Concorrência">Ampla Concorrência</option>
              <option value="Cotas Negros">Cotas Negros</option>
              <option value="Cotas Indígenas">Cotas Indígenas</option>
              <option value="PCD">PCD</option>
            </select>
          </div>

          {/* Situação Filter */}
          <div>
            <label className="block text-sm font-medium text-yellow-400 mb-2">
              Situação
            </label>
            <select
              value={situacaoFilter}
              onChange={(e) => setSituacaoFilter(e.target.value as 'Todos' | 'Aprovado' | 'Eliminado' | 'Em Andamento')}
              className="w-full px-4 py-2 bg-black border border-yellow-600 rounded text-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-500"
            >
              <option value="Todos">Todos</option>
              <option value="Aprovado">Aprovado</option>
              <option value="Em Andamento">Em Andamento</option>
              <option value="Eliminado">Eliminado</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 text-sm text-yellow-500">
          <Filter className="w-4 h-4" />
          <span>{filteredCandidates.length} candidato(s) encontrado(s)</span>
        </div>
      </div>

      {/* Table */}
      <div className="bg-zinc-950 border border-yellow-600 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-yellow-400 text-black">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Class. Geral</th>
                <th className="px-4 py-3 text-left font-semibold">Class. Mod.</th>
                <th className="px-4 py-3 text-left font-semibold">Nome</th>
                <th className="px-4 py-3 text-left font-semibold">Inscrição</th>
                <th className="px-4 py-3 text-left font-semibold">Cargo</th>
                <th className="px-4 py-3 text-left font-semibold">Modalidade</th>
                <th className="px-4 py-3 text-center font-semibold">Nota Total</th>
                <th className="px-4 py-3 text-center font-semibold">Objetiva</th>
                <th className="px-4 py-3 text-center font-semibold">Discursiva</th>
                <th className="px-4 py-3 text-center font-semibold">TAF</th>
                <th className="px-4 py-3 text-center font-semibold">Médico</th>
                <th className="px-4 py-3 text-center font-semibold">Biopsico</th>
                <th className="px-4 py-3 text-center font-semibold">Heteroident.</th>
                <th className="px-4 py-3 text-center font-semibold">Psicotéc.</th>
                <th className="px-4 py-3 text-center font-semibold">P. Títulos</th>
                <th className="px-4 py-3 text-center font-semibold">Formação</th>
                <th className="px-4 py-3 text-left font-semibold">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-yellow-600/30">
              {filteredCandidates.map((candidate) => (
                <tr 
                  key={candidate.id}
                  className="hover:bg-yellow-400/5 transition-colors"
                >
                  <td className="px-4 py-3 text-yellow-400 font-medium">{candidate.classificacaoGeral}º</td>
                  <td className="px-4 py-3 text-yellow-400 font-medium">{candidate.classificacaoModalidade}º</td>
                  <td className="px-4 py-3 text-yellow-400">{candidate.nome}</td>
                  <td className="px-4 py-3 text-yellow-500/80 text-sm">{candidate.inscricao}</td>
                  <td className="px-4 py-3 text-yellow-400">{candidate.cargo}</td>
                  <td className="px-4 py-3 text-yellow-500/80 text-sm">
                    {candidate.modalidade === 'Ampla Concorrência' ? 'AC' :
                     candidate.modalidade === 'Cotas Negros' ? 'CN' :
                     candidate.modalidade === 'Cotas Indígenas' ? 'CI' : 'PCD'}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className="text-yellow-400 font-semibold">{candidate.notaTotal.toFixed(2)}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-center gap-1">
                      <StatusIcon status={candidate.fases.objetiva.status} />
                      {candidate.fases.objetiva.nota && (
                        <span className="text-xs text-yellow-500/60">{candidate.fases.objetiva.nota.toFixed(1)}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-center gap-1">
                      <StatusIcon status={candidate.fases.discursiva.status} />
                      {candidate.fases.discursiva.nota && (
                        <span className="text-xs text-yellow-500/60">{candidate.fases.discursiva.nota.toFixed(1)}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-center">
                      <StatusIcon status={candidate.fases.taf.status} />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-center">
                      <StatusIcon status={candidate.fases.examesMedicos.status} />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-center">
                      <StatusIcon status={candidate.fases.biopsicossocial.status} />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-center">
                      <StatusIcon status={candidate.fases.heteroidentificacao.status} />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-center">
                      <StatusIcon status={candidate.fases.psicotecnico.status} />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-center gap-1">
                      <StatusIcon status={candidate.fases.provasTitulos.status} />
                      {candidate.fases.provasTitulos.pontos !== undefined && (
                        <span className="text-xs text-yellow-500/60">+{candidate.fases.provasTitulos.pontos}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-center">
                      <StatusIcon status={candidate.fases.cursoFormacao.status} />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex px-2 py-1 rounded text-xs font-medium ${
                      candidate.situacaoFinal === 'Aprovado' 
                        ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                        : candidate.situacaoFinal === 'Eliminado'
                        ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                        : 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30'
                    }`}>
                      {candidate.situacaoFinal}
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
