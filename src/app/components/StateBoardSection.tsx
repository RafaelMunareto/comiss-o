import { useState } from 'react';
import { Phone, MapPin } from 'lucide-react';
import { Card, CardContent } from '@/app/components/ui/card';
import { usePhoneAccess } from '@/app/hooks/usePhoneAccess';
import { PhoneAccessGate } from '@/app/components/PhoneAccessGate';

const stateBoardMembers = [
  { name: 'Vinícius', state: 'AC', phone: '(68) 99953-2261' },
  { name: 'Aldineia da Silva', state: 'AC', phone: '(68) 99954-4967' },

  { name: 'Kilderlan Henrique Lima da Silva', state: 'AL', phone: '(82) 98759-2645' },

  { name: 'Eva Freitas', state: 'AP', phone: '(96) 99141-5626' },

  { name: 'Hallyson Aragão', state: 'AM', phone: '(92) 99627-6051' },

  { name: 'Jutaguaraci Cruz', state: 'BA', phone: '(71) 99155-5224' },
  { name: 'Valdinei Dias', state: 'BA', phone: '(71) 99724-8114' },

  { name: 'Leonardo Felix', state: 'CE', phone: '(88) 99696-8287' },
  // Pedroso tem DDD 12 → SP
  { name: 'Pedroso', state: 'SP', phone: '(12) 98117-6092' },
  { name: 'Erisson Oliveira', state: 'CE', phone: '(85) 98693-8995' },

  { name: 'Pedro Queiroz', state: 'DF', phone: '(61) 98184-6114' },
  { name: 'Yuri Chalega', state: 'DF', phone: '(61) 99956-1265' },
  { name: 'Éttore Chase', state: 'DF', phone: '(61) 98151-1559' },

  { name: 'Diorge', state: 'ES', phone: '(27) 99918-7161' },
  { name: 'Everson Lima', state: 'ES', phone: '(27) 99503-8181' },
  { name: 'Vinícius Gracelli', state: 'ES', phone: '(27) 99857-9222' },
  { name: 'Vitor Matos', state: 'ES', phone: '(27) 99257-1688' },

  { name: 'Raquel Silva', state: 'GO', phone: '(62) 99831-0331' },
  { name: 'Bruno Henrique', state: 'GO', phone: '(62) 98112-8066' },
  { name: 'Gabriel Lima', state: 'GO', phone: '(62) 98449-4277' },
  { name: 'Jordan Camargo', state: 'GO', phone: '(62) 98158-5515' },

  { name: 'Clicia Lorena', state: 'MA', phone: '(98) 99119-4369' },
  { name: 'Elayne Araújo', state: 'MA', phone: '(94) 99117-8073' },
  { name: 'João Melo', state: 'MA', phone: '(98) 98458-0888' },
  { name: 'Erick Anderson Oliveira Bezerra', state: 'MA', phone: '(98) 98419-1453' },

  { name: 'Victor Hugo da Silva', state: 'MT', phone: '(65) 98162-6662' },
  // telefone DDD 31, mas mantido em MT conforme tabela original
  { name: 'Ana Maria Pereira de Souza', state: 'MT', phone: '(31) 97332-6918' },

  { name: 'Douglas Emanoel', state: 'MS', phone: '(67) 99251-2491' },

  { name: 'Raissa Soares', state: 'MG', phone: '(31) 97504-6021' },
  { name: 'Ana Beatriz', state: 'MG', phone: '(32) 99951-2024' },
  { name: 'Emanuel Fernandes', state: 'MG', phone: '(33) 99810-3915' },
  { name: 'Felipe Nogueira', state: 'MG', phone: '(35) 99893-0075' },

  { name: 'Ederson Lopes', state: 'PA', phone: '(91) 98174-2303' },

  { name: 'Matheus Silva', state: 'PB', phone: '(83) 99309-8849' },
  { name: 'Eduardo Alembert', state: 'PB', phone: '(83) 98729-5250' },
  { name: 'Arthur Cavalcanti', state: 'PB', phone: '(83) 99979-4393' },
  { name: 'Jhonatas Silva', state: 'PB', phone: '(83) 99674-5476' },

  // DDD 37 é MG, mas mantido como PR conforme tabela original
  { name: 'Gustavo Oliveira', state: 'PR', phone: '(37) 99944-3517' },
  { name: "Bruno Caloni D'Aloia", state: 'PR', phone: '(43) 99945-1207' },

  { name: 'Aldo de Albuquerque Ferreira Júnior', state: 'PE', phone: '(81) 99729-9253' },
  { name: 'Anthony Phillipe Nunes Silva', state: 'PE', phone: '(81) 98484-2336' },
  { name: 'Gilvan Marinho', state: 'PE', phone: '(81) 99924-6461' },
  // DDD 84 → RN
  { name: 'Cristiane', state: 'RN', phone: '(84) 99627-8742' },
  { name: 'Bruno Henrique Gomes Santos', state: 'PE', phone: '(81) 98145-6272' },

  { name: 'Jackson Richael da Silva', state: 'PI', phone: '(86) 98807-7543' },
  // DDD 98 → MA
  { name: 'Weslley José da Silva Carvalho', state: 'MA', phone: '(98) 98466-6319' },
  { name: 'Antonio Everardo Pereira Vieira', state: 'PI', phone: '(86) 98161-9945' },
  { name: 'Alberth Kaylan Barbosa Araújo', state: 'PI', phone: '(86) 99950-9221' },

  { name: 'Kelvyn Crespo', state: 'RJ', phone: '(22) 99275-3191' },
  { name: 'Estevão', state: 'RJ', phone: '(24) 98154-9894' },
  { name: 'Tony Rocha', state: 'RJ', phone: '(21) 97546-7882' },
  { name: 'Assis', state: 'RJ', phone: '(21) 99939-3186' },
  { name: 'Moyses', state: 'RJ', phone: '(21) 99938-6204' },

  { name: 'Hugo', state: 'RN', phone: '(84) 99963-2127' },
  { name: 'Silas Jonatan', state: 'RN', phone: '(84) 99612-3649' },
  { name: 'Isaias Rabelo', state: 'RN', phone: '(84) 99605-6739' },
  { name: 'Luiza', state: 'RN', phone: '(84) 99981-9465' },

  { name: 'Davi da Silva dos Santos', state: 'RS', phone: '(54) 98153-6654' },

  { name: 'Kelwylly Montenegro Ribeiro', state: 'RO', phone: '(69) 99331-7063' },
  { name: 'Hilquias Alexandre Silva dos Santos', state: 'RO', phone: '(69) 99343-0992' },

  { name: 'José Venicius de Oliveira', state: 'SC', phone: '(47) 99609-7347' },
  { name: 'Maurício Borges Silvano', state: 'SC', phone: '(48) 99999-0861' },
  { name: 'Anderson Pereira Bezerra', state: 'SC', phone: '(48) 98817-6626' },
  { name: 'Rafael Borges Machado', state: 'SC', phone: '(51) 99587-5106' },

  { name: 'Fernando H. Camargo Jardim', state: 'SP', phone: '(18) 98131-8559' },
  { name: 'Gabriel Coca', state: 'SP', phone: '(11) 96452-4289' },
  { name: 'Guilherme Cussolim', state: 'SP', phone: '(16) 99779-5970' },
  { name: 'Rodrigo Felipini', state: 'SP', phone: '(11) 99719-0559' },
  { name: 'Mauro Capel', state: 'SP', phone: '(11) 99983-3244' },

  { name: 'Josean Alves', state: 'TO', phone: '(63) 98452-9465' },
];


export function StateBoardSection() {
  const { unlocked, password, setPassword, unlock, error } = usePhoneAccess();
  const [showAll, setShowAll] = useState(false);
  const visibleMembers = showAll ? stateBoardMembers : stateBoardMembers.slice(0, 6);
  const inputId = 'state-board-phone-unlock';

  return (
    <section id="diretoria-estadual" className="py-16 bg-neutral-950">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12">
          <div className="inline-block px-4 py-1 bg-yellow-500/10 border border-yellow-500/30 rounded-full mb-4">
            <span className="text-yellow-500 font-black text-sm uppercase tracking-widest">Representação Estadual</span>
          </div>
          <h2 className="text-3xl md:text-4xl font-black mb-4 text-white uppercase tracking-tight">
            Diretoria Estadual
          </h2>
          <p className="text-lg text-gray-400 max-w-2xl mx-auto">
            Contatos por estado para suporte rápido aos aprovados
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
            <Card
              key={index}
              className="bg-neutral-900 border-2 border-neutral-800 hover:border-yellow-500/50 transition-all hover:shadow-xl hover:shadow-yellow-500/10"
            >
              <CardContent className="p-6">
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-14 h-14 bg-gradient-to-br from-yellow-500 to-yellow-600 rounded-lg flex items-center justify-center shadow-lg">
                    <span className="text-xl text-black font-black">
                      {member.name.charAt(0)}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-black text-lg text-white">
                      {member.name}
                    </h3>
                    <div className="flex items-center gap-2 text-sm text-gray-300">
                      <MapPin size={14} className="text-yellow-500" />
                      <span className="font-bold uppercase tracking-wide">{member.state}</span>
                    </div>
                  </div>
                </div>

                {unlocked ? (
                  <div className="flex items-center gap-2 text-yellow-500 font-bold text-sm">
                    <Phone size={16} />
                    <a href={`tel:${member.phone.replace(/\\D/g, '')}`} className="hover:text-yellow-400">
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
