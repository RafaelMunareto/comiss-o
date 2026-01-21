import { Users, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/app/components/ui/card';

const approvedByCargo = [
  {
    cargo: 'Delegado de Polícia Federal',
    total_aprovados: 195,
    cargos_vagos: 350
  },
  {
    cargo: 'Agente de Polícia Federal',
    total_aprovados: 2350,
    cargos_vagos: 1486
  },
  {
    cargo: 'Escrivão de Polícia Federal',
    total_aprovados: 890,
    cargos_vagos: 466
  },
  {
    cargo: 'Perito Criminal Federal',
    total_aprovados: 361,
    cargos_vagos: 100
  },
  {
    cargo: 'Papiloscopista Policial Federal',
    total_aprovados: 72,
    cargos_vagos: 38
  },
];

export function ApprovedSection() {
  const totalAprovados = approvedByCargo.reduce((sum, item) => sum + item.total_aprovados, 0);
  const totalCargosVagos = approvedByCargo.reduce((sum, item) => sum + item.cargos_vagos, 0);
  const totalAguardando = totalAprovados - totalCargosVagos;

  return (
    <section id="aprovados" className="py-16 bg-neutral-900">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12">
          <div className="inline-block px-4 py-1 bg-yellow-500/10 border border-yellow-500/30 rounded-full mb-4">
            <span className="text-yellow-500 font-black text-sm uppercase tracking-widest">Estatísticas</span>
          </div>
          <h2 className="text-3xl md:text-4xl font-black mb-4 text-white uppercase tracking-tight">
            Aprovados por Cargo
          </h2>
          <p className="text-lg text-gray-400 max-w-2xl mx-auto">
            Acompanhe o número de candidatos aprovados e o status das nomeações para cada cargo
          </p>
         
         
        </div>
       

        <div className="text-center mt-2 mb-10">
          <a
            href="https://simulaconcursos.streamlit.app/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center px-8 py-4 bg-gradient-to-r from-yellow-500 to-yellow-600 text-black rounded-lg hover:from-yellow-600 hover:to-yellow-700 transition-all font-black uppercase tracking-wide shadow-lg hover:shadow-xl hover:shadow-yellow-500/20"
          >
            Abrir Simula Concursos
          </a>
        </div>
 <p className="text-xs text-gray-200 text-right pr-4 mb-2 italic">
          Atualizado em 21/01/2026
        </p>
        {/* Resumo Geral */}
        <div className="grid md:grid-cols-3 gap-6 mb-12">
          <Card className="bg-gradient-to-br from-neutral-800 to-neutral-900 border-2 border-neutral-700">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-400 mb-1 uppercase tracking-wide font-bold">Total de Aprovados</p>
                  <p className="text-4xl font-black text-white">{totalAprovados.toLocaleString('pt-BR')}</p>
                </div>
                <Users className="w-14 h-14 text-yellow-500" strokeWidth={2} />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-green-900/40 to-neutral-900 border-2 border-green-700/50">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-green-400 mb-1 uppercase tracking-wide font-bold">Cargos Vagos</p>
                  <p className="text-4xl font-black text-white">{totalCargosVagos.toLocaleString('pt-BR')}</p>
                </div>
                <TrendingUp className="w-14 h-14 text-green-500" strokeWidth={2} />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-yellow-900/40 to-neutral-900 border-2 border-yellow-700/50">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-yellow-400 mb-1 uppercase tracking-wide font-bold">Aguardando</p>
                  <p className="text-4xl font-black text-white">{totalAguardando.toLocaleString('pt-BR')}</p>
                </div>
                <Users className="w-14 h-14 text-yellow-500" strokeWidth={2} />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Detalhamento por Cargo */}
        <div className="grid md:grid-cols-2 gap-6">
          {approvedByCargo.map((item, index) => (
            <Card key={index} className="bg-neutral-800 border-2 border-neutral-700 hover:border-yellow-500/50 transition-colors">
              <CardHeader>
                <CardTitle className="text-white font-black uppercase tracking-wide">{item.cargo}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-400 font-bold uppercase text-sm tracking-wide">Total de Aprovados:</span>
                    <span className="font-black text-xl text-white">
                      {item.total_aprovados.toLocaleString('pt-BR')}
                    </span>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <span className="text-gray-400 font-bold uppercase text-sm tracking-wide">Cargos Vagos:</span>
                    <span className="font-black text-xl text-green-500">
                      {item.cargos_vagos.toLocaleString('pt-BR')}
                    </span>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <span className="text-gray-400 font-bold uppercase text-sm tracking-wide">Aguardando:</span>
                    <span className="font-black text-xl text-yellow-500">
                      {(item.total_aprovados - item.cargos_vagos).toLocaleString('pt-BR')}
                    </span>
                  </div>
            
                  {/* Barra de Progresso */}
                  <div className="mt-4">
                    <div className="w-full bg-neutral-700 rounded-full h-4 overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-green-600 to-green-500 h-4 transition-all shadow-lg"
                        style={{ width: `${(item.cargos_vagos / item.total_aprovados) * 100}%` }}
                      />
                    </div>
                    <p className="text-sm text-gray-400 mt-2 text-center font-bold">
                      {((item.cargos_vagos / item.total_aprovados) * 100).toFixed(1)}% Cargos Vagos X Aprovados
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
