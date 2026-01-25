import { Card, CardContent } from '@/app/components/ui/card';
import { CountdownSection } from '@/app/components/CountdownSection';

type PhaseStatus = 'pending' | 'in-progress' | 'completed';

function parseDateRange(dateStr: string): { start?: Date; end?: Date } {
  const matches = [...dateStr.matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)];
  if (!matches.length) return {};

  const toDate = (m: RegExpMatchArray) => new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  const start = toDate(matches[0]);
  const end = toDate(matches[matches.length - 1]);
  end.setHours(23, 59, 59, 999);

  return { start, end };
}

function getPhaseStatus(phase: { date: string; status?: PhaseStatus }): PhaseStatus {
  const { start, end } = parseDateRange(phase.date);
  const today = new Date();

  if (start && end) {
    if (today > end) return 'completed';
    if (today >= start && today <= end) return 'in-progress';
    return 'pending';
  }

  return phase.status || 'pending';
}

function getStepStatus(step: { date: string; status?: PhaseStatus }): PhaseStatus {
  const derived = getPhaseStatus(step);
  return derived;
}

const roleStatus = [
  // Em 21/01/2026: Delegado/Perito/Escrivão/Papilo estão entre convocação (16/01) e psicológica (25/01)
  { role: 'Delegado', status: 'Psicológica (1º momento) em 25/01/2026', type: 'in-progress' },
  { role: 'Perito', status: 'Psicológica (1º momento) em 25/01/2026', type: 'in-progress' },

  // Agente: já teve psic/hetero e saiu convocação para CFP em 13/01/2026; início do CFP não está no anexo
  { role: 'Agente', status: 'Convocado para CFP (13/01/2026)', type: 'in-progress' },

  // Escrivão/Papilo: ainda não chegaram em CFP; psic/hetero em 25/01 e 01/02
  { role: 'Escrivão', status: 'Psicológica (1º momento) em 25/01/2026', type: 'in-progress' },
  { role: 'Papiloscopista', status: 'Psicológica (1º momento) em 25/01/2026', type: 'in-progress' },
];

const cargoTracks = [
  {
    cargo: 'Delegado',
    steps: [
      // Ajuste da “isenção”: solicitação 26/5–2/6; consulta provisória 9–11/6 (mantido resumido)
      { label: 'Inscrição / Foto / Pagamento', date: '26/05 a 20/06/2025', status: 'completed' },
      { label: 'Provas Objetiva/Discursiva', date: '27/07/2025', status: 'completed' },
      { label: 'Gabaritos/Recursos/Resultado', date: '29/07 a 20/08/2025', status: 'completed' },
      { label: 'EAF + FIC', date: '13-14/09 e 08-15/09/2025', status: 'completed' },
      { label: 'Médica/Biopsico', date: '25-26/10/2025', status: 'completed' },

      { label: 'Prova Oral', date: '13-14/12/2025', status: 'completed' },
      { label: 'Resultado Provisório (Oral)', date: '30/12/2025', status: 'completed' },
      { label: 'Resultado Final (Oral) + Conv. Psic/Hetero', date: '16/01/2026', status: 'completed' },

      { label: 'Psicológica (1º mom.)', date: '25/01/2026', status: 'in-progress' },
      { label: 'Heteroidentificação', date: '01/02/2026', status: 'pending' },
      { label: 'Relação provisória (Psico/Hetero)', date: '11/02/2026', status: 'pending' },
      { label: 'Relação final + Conv. Títulos', date: '27/02/2026', status: 'pending' },
      { label: 'Upload Títulos', date: '02-03/03/2026', status: 'pending' },
      { label: 'Resultado provisório (Títulos)', date: '16/03/2026', status: 'pending' },
      { label: 'Resultado final (Títulos) + Conv. Desempate', date: '27/03/2026', status: 'pending' },
      { label: 'Resultado provisório (Desempate)', date: '01/04/2026', status: 'pending' },
      { label: 'Resultado final 1ª etapa + Conv. CFP', date: '09/04/2026', status: 'pending' },

      { label: 'Curso de Formação', date: 'Data a definir (edital futuro)', status: 'pending' },
      { label: 'Posse', date: 'Após CF', status: 'pending' },
    ],
  },

  {
    cargo: 'Perito',
    steps: [
      { label: 'Inscrição / Foto / Pagamento', date: '26/05 a 20/06/2025', status: 'completed' },
      { label: 'Provas Objetiva/Discursiva', date: '27/07/2025', status: 'completed' },
      { label: 'Gabaritos/Recursos/Resultado', date: '29/07 a 20/08/2025', status: 'completed' },
      { label: 'EAF + FIC', date: '13-14/09 e 08-15/09/2025', status: 'completed' },
      { label: 'Médica/Biopsico', date: '25-26/10/2025', status: 'completed' },

      { label: 'Edital (Final médica/biopsico) + Conv. Psic/Hetero', date: '16/01/2026', status: 'completed' },
      { label: 'Psicológica (1º mom.)', date: '25/01/2026', status: 'in-progress' },
      { label: 'Heteroidentificação', date: '01/02/2026', status: 'pending' },
      { label: 'Relação provisória (Psico/Hetero)', date: '11/02/2026', status: 'pending' },
      { label: 'Relação final + Conv. Títulos', date: '27/02/2026', status: 'pending' },
      { label: 'Upload Títulos', date: '02-03/03/2026', status: 'pending' },
      { label: 'Resultado provisório (Títulos)', date: '16/03/2026', status: 'pending' },
      { label: 'Resultado final (Títulos) + Conv. Desempate', date: '27/03/2026', status: 'pending' },
      { label: 'Resultado provisório (Desempate)', date: '01/04/2026', status: 'pending' },
      { label: 'Resultado final 1ª etapa + Conv. CFP', date: '09/04/2026', status: 'pending' },

      { label: 'Curso de Formação', date: 'Data a definir (edital futuro)', status: 'pending' },
      { label: 'Posse', date: 'Após CF', status: 'pending' },
    ],
  },

  {
    cargo: 'Agente',
    steps: [
      { label: 'Inscrição / Foto / Pagamento', date: '26/05 a 20/06/2025', status: 'completed' },
      { label: 'Provas Objetiva/Discursiva', date: '27/07/2025', status: 'completed' },
      { label: 'Gabaritos/Recursos/Resultado', date: '29/07 a 20/08/2025', status: 'completed' },
      { label: 'EAF + FIC', date: '13-14/09 e 08-15/09/2025', status: 'completed' },
      { label: 'Médica/Biopsico', date: '25-26/10/2025', status: 'completed' },

      { label: 'Psicológica (1º mom.)', date: '07/12/2025', status: 'completed' },
      { label: 'Heteroidentificação', date: '14/12/2025', status: 'completed' },
      { label: 'Relação provisória (Psico/Hetero)', date: '23/12/2025', status: 'completed' },
      { label: 'Relação final + Resultado provisório (Desempate)', date: '09/01/2026', status: 'completed' },

      { label: 'Resultado final 1ª etapa + Conv. CFP', date: '13/01/2026', status: 'completed' },

      // Não dá pra marcar “Curso de Formação” como em andamento: a data não está no anexo
      { label: 'Curso de Formação', date: 'Data a definir (edital futuro)', status: 'in-progress' },
      { label: 'Posse', date: 'Após CF', status: 'pending' },
    ],
  },

  {
    cargo: 'Escrivão',
    steps: [
      { label: 'Inscrição / Foto / Pagamento', date: '26/05 a 20/06/2025', status: 'completed' },
      { label: 'Provas Objetiva/Discursiva', date: '27/07/2025', status: 'completed' },
      { label: 'Gabaritos/Recursos/Resultado', date: '29/07 a 20/08/2025', status: 'completed' },
      { label: 'EAF + FIC', date: '13-14/09 e 08-15/09/2025', status: 'completed' },
      { label: 'Médica/Biopsico', date: '25-26/10/2025', status: 'completed' },

      { label: 'Edital de Conv. Psic/Hetero', date: '16/01/2026', status: 'completed' },
      { label: 'Psicológica (1º mom.)', date: '25/01/2026', status: 'in-progress' },
      { label: 'Heteroidentificação', date: '01/02/2026', status: 'pending' },
      { label: 'Relação provisória (Psico/Hetero)', date: '11/02/2026', status: 'pending' },
      { label: 'Relação final + Conv. Desempate', date: '27/02/2026', status: 'pending' },
      { label: 'Resultado provisório (Desempate)', date: '16/03/2026', status: 'pending' },
      { label: 'Resultado final 1ª etapa + Conv. CFP', date: '09/04/2026', status: 'pending' },

      { label: 'Curso de Formação', date: 'Data a definir (edital futuro)', status: 'pending' },
      { label: 'Posse', date: 'Após CF', status: 'pending' },
    ],
  },

  {
    cargo: 'Papiloscopista',
    steps: [
      { label: 'Inscrição / Foto / Pagamento', date: '26/05 a 20/06/2025', status: 'completed' },
      { label: 'Provas Objetiva/Discursiva', date: '27/07/2025', status: 'completed' },
      { label: 'Gabaritos/Recursos/Resultado', date: '29/07 a 20/08/2025', status: 'completed' },
      { label: 'EAF + FIC', date: '13-14/09 e 08-15/09/2025', status: 'completed' },
      { label: 'Médica/Biopsico', date: '25-26/10/2025', status: 'completed' },

      { label: 'Edital de Conv. Psic/Hetero', date: '16/01/2026', status: 'completed' },
      { label: 'Psicológica (1º mom.)', date: '25/01/2026', status: 'in-progress' },
      { label: 'Heteroidentificação', date: '01/02/2026', status: 'pending' },
      { label: 'Relação provisória (Psico/Hetero)', date: '11/02/2026', status: 'pending' },
      { label: 'Relação final + Conv. Desempate', date: '27/02/2026', status: 'pending' },
      { label: 'Resultado provisório (Desempate)', date: '16/03/2026', status: 'pending' },
      { label: 'Resultado final 1ª etapa + Conv. CFP', date: '09/04/2026', status: 'pending' },

      { label: 'Curso de Formação', date: 'Data a definir (edital futuro)', status: 'pending' },
      { label: 'Posse', date: 'Após CF', status: 'pending' },
    ],
  },
];

function computeTrackSteps(steps: { label: string; date: string; status?: PhaseStatus }[]) {
  const computed = steps.map((step) => ({
    ...step,
    status: getStepStatus(step),
  }));

  const firstPending = computed.findIndex((s) => s.status !== 'completed');
  if (firstPending !== -1 && computed[firstPending].status === 'pending') {
    computed[firstPending] = { ...computed[firstPending], status: 'in-progress' };
  }

  return computed;
}

export function PhasesSection() {
  return (
    <section id="fases" className="py-16 bg-black">
      <div className="container mx-auto px-4 pb-12">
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
      <div className="mb-6">
        <CountdownSection />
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
                    {computeTrackSteps(track.steps).map((step, idx) => {
                      const computedStatus = step.status;

                      const dotColor =
                        computedStatus === 'completed'
                          ? 'bg-green-500 border-green-400'
                          : computedStatus === 'in-progress'
                          ? 'bg-yellow-500 border-yellow-400'
                          : 'bg-neutral-700 border-neutral-600';

                      const textColor =
                        computedStatus === 'completed'
                          ? 'text-green-300'
                          : computedStatus === 'in-progress'
                          ? 'text-yellow-300'
                          : 'text-gray-400';

                      return (
                        <div key={idx} className="relative pl-8">
                          <span className={`absolute left-0 top-1 w-3 h-3 rounded-full border ${dotColor}`} />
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
