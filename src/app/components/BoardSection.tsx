import { useState } from 'react';
import { Phone } from 'lucide-react';
import { Card, CardContent } from '@/app/components/ui/card';
import { usePhoneAccess } from '@/app/hooks/usePhoneAccess';
import { PhoneAccessGate } from '@/app/components/PhoneAccessGate';

const boardMembers = [
  {
    name: 'Estêvão Silva Monteiro Lobato',
    position: 'Presidente',
    examRole: 'Agente',
    phone: '24 98154-9894',
  },
  {
    name: 'Joab Pompeu',
    position: 'Vice-Presidente',
    examRole: 'Agente',
    phone: '85 9115-9915',
  },
  {
    name: 'Estevão Monteiro',
    position: 'Representante Geral Estadual',
    examRole: 'Agente',
    phone: '24 98154-9894',
  },
  {
    name: 'Renata Pereira',
    position: 'Tesouraria',
    examRole: 'Agente',
    phone: '61 99829-5957',
  },
  {
    name: 'Juliana',
    position: 'Jurídico',
    examRole: 'Agente',
    phone: '21 96784-0998',
  },
  {
    name: 'Felipe Viana',
    position: 'Marketing',
    examRole: 'Agente',
    phone: '34 9938-0003',
  },
  {
    name: 'Gustavo Ferrari',
    position: 'Marketing - Design',
    examRole: 'Agente',
    phone: '54 9245-1408',
  },
  {
    name: 'Luiz Henrique Gomes Monteiro',
    position: 'Núcleo Politico',
    examRole: 'Perito',
    phone: '61 99908-0815',
  },
  {
    name: 'Eva Freitas',
    position: 'Núcleo Politico',
    examRole: 'Perito',
    phone: '96 99141-5626',
  },
  {
    name: 'Aragão',
    position: 'Núcleo Politico',
    examRole: 'Escrivão',
    phone: '92 98118-9404',
  },
  {
    name: 'Lucas Novais',
    position: 'Núcleo Politico',
    examRole: 'Perito',
    phone: '83 98119-5372',
  },
  {
    name: 'Tonny Rocha',
    position: 'Núcleo Politico',
    examRole: 'Agente',
    phone: '21 95903-8604',
  },
  {
    name: 'Kilderlan Henrique Lima da Silva',
    position: 'Comunicação',
    examRole: 'Agente',
    phone: '82 98759-2544',
  },
];

export function BoardSection() {
  const { unlocked, password, setPassword, unlock, error } = usePhoneAccess();
  const [showAll, setShowAll] = useState(false);
  const visibleMembers = showAll ? boardMembers : boardMembers.slice(0, 6);
  const inputId = 'board-phone-unlock';

  return (
    <section id="diretoria" className="py-16 bg-black">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12">
          <div className="inline-block px-4 py-1 bg-yellow-500/10 border border-yellow-500/30 rounded-full mb-4">
            <span className="text-yellow-500 font-black text-sm uppercase tracking-widest">Liderança</span>
          </div>
          <h2 className="text-3xl md:text-4xl font-black mb-4 text-white uppercase tracking-tight">
            Diretoria da Comissão
          </h2>
          <p className="text-lg text-gray-400 max-w-2xl mx-auto">
            Conheça os membros da diretoria que trabalham incansavelmente em prol de todos os aprovados
          </p>
        </div>

        {!unlocked && (
          <div className="max-w-2xl mx-auto mb-8 bg-neutral-900 border border-neutral-800 rounded-xl p-5 shadow-lg shadow-yellow-500/5">
            <p className="text-sm text-gray-300 font-bold mb-3">Telefones protegidos — insira a senha da área administrativa para visualizar (não salvamos a senha; expira após alguns minutos).</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id={inputId}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="flex-1 px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white focus:border-yellow-500 focus:outline-none"
                placeholder="Digite a senha"
              />
              <button
                type="button"
                onClick={unlock}
                className="px-4 py-2 bg-gradient-to-r from-yellow-500 to-yellow-600 text-black rounded-lg font-black uppercase tracking-wide hover:from-yellow-600 hover:to-yellow-700 transition-all"
              >
                Liberar
              </button>
            </div>
            {error && <p className="text-red-400 text-xs font-bold mt-2">{error}</p>}
          </div>
        )}

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
          {visibleMembers.map((member, index) => (
            <Card key={index} className="bg-neutral-900 border-2 border-neutral-800 hover:border-yellow-500/50 transition-all hover:shadow-xl hover:shadow-yellow-500/10">
              <CardContent className="p-6">
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-16 h-16 bg-gradient-to-br from-yellow-500 to-yellow-600 rounded-lg flex items-center justify-center shadow-lg">
                    <span className="text-2xl text-black font-black">
                      {member.name.charAt(0)}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-black text-lg text-white">
                      {member.name}
                    </h3>
                    <p className="text-sm text-yellow-500 font-bold uppercase tracking-wide">
                      {member.position}
                    </p>
                  </div>
                </div>
                
                <p className="text-gray-400 text-sm mb-4">
                  Cargo no concurso: <span className="text-white font-bold">{member.examRole}</span>
                </p>

                {unlocked ? (
                  <div className="flex items-center gap-2 text-yellow-500 font-bold text-sm">
                    <Phone size={16} />
                    <a
                      href={`tel:${member.phone.replace(/\\D/g, '')}`}
                      className="hover:text-yellow-400"
                    >
                      {member.phone}
                    </a>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-gray-500 font-bold text-sm">
                    <Phone size={16} />
                    <button
                      type="button"
                      onClick={() => document.getElementById(inputId)?.focus()}
                      className="hover:text-yellow-400"
                    >
                      Mostrar telefone
                    </button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="text-center mt-10">
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="px-8 py-4 bg-gradient-to-r from-yellow-500 to-yellow-600 text-black rounded-lg hover:from-yellow-600 hover:to-yellow-700 transition-all font-black uppercase tracking-wide shadow-lg hover:shadow-xl hover:shadow-yellow-500/20"
          >
            {showAll ? 'Ocultar' : 'Ver Todos'}
          </button>
        </div>
      </div>
    </section>
  );
}
