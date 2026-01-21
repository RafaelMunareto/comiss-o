import { CheckCircle2, Circle, Clock } from 'lucide-react';
import { Card, CardContent } from '@/app/components/ui/card';

const roleStatus = [
  { role: 'Delegado', status: 'Avaliação Psicológica (1º momento)', type: 'in-progress' },
  { role: 'Perito', status: 'Avaliação Psicológica (1º momento)', type: 'in-progress' },
  { role: 'Agente', status: 'Curso de Formação', type: 'completed' },
  { role: 'Escrivão', status: 'Curso de Formação', type: 'completed' },
  { role: 'Papiloscopista', status: 'Curso de Formação', type: 'completed' },
];


const cargoTracks = [
  {
    cargo: 'Delegado',
    steps: [
      { label: 'Inscrição / Foto / Pagamento', date: 'Junho/2025', status: 'completed' },
      { label: 'Provas Objetiva/Discursiva', date: '27/07/2025', status: 'completed' },
      { label: 'Gabaritos / Resultados', date: 'Jul-Ago/2025', status: 'completed' },
      { label: 'EAF + FIC', date: '09/2025', status: 'completed' },
      { label: 'Médica/Biopsico', date: '10/2025', status: 'completed' },
      { label: 'Prova Oral', date: '13-14/12/2025', status: 'completed' },
      { label: 'Psicológica (1º mom.)', date: '25/01/2026', status: 'current' },
      { label: 'Heteroidentificação', date: '02/2026', status: 'pending' },
      { label: 'Títulos / Desempate', date: '03/2026', status: 'pending' },
      { label: 'CFP', date: 'Abr/2026', status: 'pending' },
      { label: 'Curso de Formação', date: 'Após CFP', status: 'pending' },
      { label: 'Posse', date: 'Após CF', status: 'pending' },
    ],
  },
  {
    cargo: 'Perito',
    steps: [
      { label: 'Inscrição / Foto / Pagamento', date: 'Junho/2025', status: 'completed' },
      { label: 'Provas Objetiva/Discursiva', date: '27/07/2025', status: 'completed' },
      { label: 'Gabaritos / Resultados', date: 'Jul-Ago/2025', status: 'completed' },
      { label: 'EAF + FIC', date: '09/2025', status: 'completed' },
      { label: 'Médica/Biopsico', date: '10/2025', status: 'completed' },
      { label: 'Psicológica (1º mom.)', date: '25/01/2026', status: 'current' },
      { label: 'Heteroidentificação', date: '02/2026', status: 'pending' },
      { label: 'Títulos / Desempate', date: '03/2026', status: 'pending' },
      { label: 'CFP', date: 'Abr/2026', status: 'pending' },
      { label: 'Curso de Formação', date: 'Após CFP', status: 'pending' },
      { label: 'Posse', date: 'Após CF', status: 'pending' },
    ],
  },
  {
    cargo: 'Agente',
    steps: [
      { label: 'Inscrição / Foto / Pagamento', date: 'Junho/2025', status: 'completed' },
      { label: 'Provas Objetiva/Discursiva', date: '27/07/2025', status: 'completed' },
      { label: 'Gabaritos / Resultados', date: 'Jul-Ago/2025', status: 'completed' },
      { label: 'EAF + FIC', date: '09/2025', status: 'completed' },
      { label: 'Médica/Biopsico', date: '10/2025', status: 'completed' },
      { label: 'Psicológica/Hetero', date: '12/2025', status: 'completed' },
      { label: 'Títulos / Desempate', date: '03/2026', status: 'completed' },
      { label: 'CFP', date: 'Abr/2026', status: 'completed' },
      { label: 'Curso de Formação', date: 'Atual', status: 'current' },
      { label: 'Posse', date: 'Após CF', status: 'pending' },
    ],
  },
  {
    cargo: 'Escrivão',
    steps: [
      { label: 'Inscrição / Foto / Pagamento', date: 'Junho/2025', status: 'completed' },
      { label: 'Provas Objetiva/Discursiva', date: '27/07/2025', status: 'completed' },
      { label: 'Gabaritos / Resultados', date: 'Jul-Ago/2025', status: 'completed' },
      { label: 'EAF + FIC', date: '09/2025', status: 'completed' },
      { label: 'Médica/Biopsico', date: '10/2025', status: 'completed' },
      { label: 'Psicológica/Hetero', date: '01/2026', status: 'completed' },
      { label: 'Títulos / Desempate', date: '03/2026', status: 'completed' },
      { label: 'CFP', date: 'Abr/2026', status: 'completed' },
      { label: 'Curso de Formação', date: 'Atual', status: 'current' },
      { label: 'Posse', date: 'Após CF', status: 'pending' },
    ],
  },
  {
    cargo: 'Papiloscopista',
    steps: [
      { label: 'Inscrição / Foto / Pagamento', date: 'Junho/2025', status: 'completed' },
      { label: 'Provas Objetiva/Discursiva', date: '27/07/2025', status: 'completed' },
      { label: 'Gabaritos / Resultados', date: 'Jul-Ago/2025', status: 'completed' },
      { label: 'EAF + FIC', date: '09/2025', status: 'completed' },
      { label: 'Médica/Biopsico', date: '10/2025', status: 'completed' },
      { label: 'Psicológica/Hetero', date: '01/2026', status: 'completed' },
      { label: 'Títulos / Desempate', date: '03/2026', status: 'completed' },
      { label: 'CFP', date: 'Abr/2026', status: 'completed' },
      { label: 'Curso de Formação', date: 'Atual', status: 'current' },
      { label: 'Posse', date: 'Após CF', status: 'pending' },
    ],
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

        <div className="grid md:grid-cols-2 lg:grid-cols-5 gap-4 mb-10">
          {roleStatus.map((item) => (
            <Card
              key={item.role}
              className={`border-2 ${
                item.type === 'completed'
                  ? 'bg-neutral-900 border-green-700/50'
                  : 'bg-neutral-900 border-yellow-700/60'
              }`}
            >
              <CardContent className="p-4">
                <p className="text-sm text-gray-400 font-bold uppercase tracking-wide">{item.role}</p>
                <p
                  className={`text-base font-black ${
                    item.type === 'completed' ? 'text-green-400' : 'text-yellow-400'
                  }`}
                >
                  {item.status}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6 mb-12">
          {cargoTracks.map((track) => (
            <Card key={track.cargo} className="bg-neutral-900 border-2 border-neutral-800">
              <CardContent className="p-6">
                <h3 className="text-xl font-black text-white uppercase tracking-wide mb-4">{track.cargo}</h3>
                <div className="relative">
                  <div className="absolute left-2 top-0 bottom-0 w-px bg-neutral-700" />
                  <div className="space-y-4">
                    {track.steps.map((step, idx) => {
                      const dotColor =
                        step.status === 'completed'
                          ? 'bg-green-500 border-green-400'
                          : step.status === 'current'
                          ? 'bg-yellow-500 border-yellow-400'
                          : 'bg-neutral-700 border-neutral-600';

                      const textColor =
                        step.status === 'completed'
                          ? 'text-green-300'
                          : step.status === 'current'
                          ? 'text-yellow-300'
                          : 'text-gray-400';

                      return (
                        <div key={idx} className="relative pl-8">
                          <span
                            className={`absolute left-0 top-1 w-3 h-3 rounded-full border ${dotColor}`}
                          />
                          <p className={`text-xs font-black uppercase tracking-wide ${textColor}`}>
                            {step.label}
                          </p>
                          <p className="text-xs text-gray-500 font-bold">{step.date}</p>
                        </div>
                      );
                    })}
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
