import { useState, type FormEvent } from 'react';
import { ArrowDownUp, CheckCircle2, ClipboardList, IdCard, MapPin, PencilLine, Search } from 'lucide-react';
import type { Base } from './model';
import './myChoices.css';

type Answer = { exists: boolean; area: number; first: number; second: number; version: string };
const binary = ['Sim', 'Não'];
const questions = [
  ['Pretende participar do próximo CFP?', [...binary, 'Estou na dúvida']],
  ['Participa do concurso sub judice?', binary],
  ['Pediu para ir para o final da fila?', binary],
] as const;

export default function MyChoices({ base, refresh }: { base: Base; refresh: () => Promise<void> }) {
  const [registration, setRegistration] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [first, setFirst] = useState(-1);
  const [second, setSecond] = useState(-1);
  const [profile, setProfile] = useState(['', '', '']);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const duplicate = first >= 0 && first === second;
  const unchanged = answer && answer.first === first && answer.second === second;
  function reset() {
    setRegistration('');
    setAnswer(null);
    setProfile(['', '', '']);
    setError('');
    setSaved(false);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const body = answer
        ? {
            action: 'save',
            registration,
            version: answer.version,
            first,
            second,
            profile: answer.exists ? undefined : profile,
          }
        : { action: 'find', registration };
      const result = await fetch('/api/lotacao', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (result.status === 401) return await refresh();
      const data = await result.json();
      if (!result.ok) {
        setError(data.error || 'Não foi possível concluir a solicitação.');
        return;
      }
      setFirst(data.first);
      setSecond(data.second);
      setAnswer(data);
      setProfile(['', '', '']);
      if (answer) {
        setSaved(true);
        await refresh();
      }
    } catch {
      setError('Confira a conexão e consulte sua inscrição novamente.');
    } finally {
      setBusy(false);
    }
  }

  if (!base.editable)
    return (
      <p role="alert">A consulta está indisponível. A comissão precisa verificar a base de inscrições.</p>
    );
  return (
    <div className="mc-layout">
      <section className="lt-card mc-form">
        {!answer ? (
          <form onSubmit={submit}>
            <h2>
              <IdCard />
              Consultar inscrição
            </h2>
            <p>
              Use o número de inscrição do concurso para conferir suas preferências ou preencher pela primeira
              vez.
            </p>
            <label>
              Número de inscrição
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                required
                pattern="[0-9]{8}"
                placeholder="8 dígitos"
                value={registration}
                disabled={busy}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '');
                  setRegistration(digits);
                  setError(digits.length > 8 ? 'A inscrição deve ter oito dígitos.' : '');
                }}
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="lt-btn primary" disabled={busy || registration.length !== 8}>
              <Search />
              {busy ? 'Buscando…' : 'Buscar inscrição'}
            </button>
          </form>
        ) : (
          <form onSubmit={submit}>
            <div className="mc-heading">
              <h2>
                <IdCard />
                Inscrição {registration}
              </h2>
              <button type="button" onClick={reset} disabled={busy}>
                Nova consulta
              </button>
            </div>
            <p>{base.areas[answer.area]}</p>
            {saved ? (
              <>
                <h3 role="status">
                  <CheckCircle2 size={18} />
                  Escolhas salvas{base.local ? ' neste computador' : ' no painel'}
                </h3>
                <ol>
                  <li>{base.units[first]}</li>
                  {second >= 0 && <li>{base.units[second]}</li>}
                </ol>
                <div className="mc-heading">
                  <button type="button" className="lt-btn" onClick={() => setSaved(false)}>
                    <PencilLine />
                    Editar escolhas
                  </button>
                  <a href="#preferencias">Ver preferências</a>
                </div>
              </>
            ) : (
              <>
                {!answer.exists && (
                  <div className="mc-profile">
                    <h3>
                      <ClipboardList size={18} />
                      Primeiro preenchimento
                    </h3>
                    <p>Não encontramos resposta anterior para esta inscrição. Complete os dados do grupo.</p>
                    {questions.map(([question, values], index) => (
                      <label key={question}>
                        {question}
                        <select
                          required
                          value={profile[index]}
                          disabled={busy}
                          onChange={(e) =>
                            setProfile(profile.map((v, i) => (i === index ? e.target.value : v)))
                          }
                        >
                          <option value="">Selecione</option>
                          {values.map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                          <option value="Não informado">Prefiro não informar</option>
                        </select>
                      </label>
                    ))}
                  </div>
                )}
                <div className="mc-heading">
                  <h3>
                    <MapPin size={18} />
                    {answer.first < 0 ? 'Indique suas preferências' : 'Suas preferências'}
                  </h3>
                  {first >= 0 && second >= 0 && !duplicate && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setFirst(second);
                        setSecond(first);
                      }}
                    >
                      <ArrowDownUp size={14} />
                      Inverter
                    </button>
                  )}
                </div>
                {[first, second].map((choice, index) => (
                  <label key={index}>
                    {index === 0 ? '1ª opção' : '2ª opção (opcional)'}
                    <select
                      required={!index}
                      disabled={busy}
                      value={choice === -1 ? '' : choice}
                      onChange={(e) => {
                        (index ? setSecond : setFirst)(e.target.value === '' ? -1 : Number(e.target.value));
                        setError('');
                      }}
                    >
                      <option value="">{index ? 'Sem segunda opção' : 'Selecione uma unidade'}</option>
                      {base.units.map((unit, i) => (
                        <option value={i} key={unit}>
                          {unit}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                {duplicate && (
                  <p role="alert">Escolha unidades diferentes ou deixe a segunda opção em branco.</p>
                )}
                <label className="mc-confirm">
                  <input type="checkbox" required disabled={busy} />
                  Confirmo que esta inscrição é minha.
                </label>
                {error && <p role="alert">{error}</p>}
                <button className="lt-btn primary" disabled={busy || first < 0 || duplicate || !!unchanged}>
                  <CheckCircle2 />
                  {busy ? 'Salvando…' : 'Salvar escolhas'}
                </button>
              </>
            )}
          </form>
        )}
      </section>
      <aside className="lt-card mc-aside">
        <h2>
          <MapPin />
          Como funciona
        </h2>
        {base.local && <strong>Visualização local. Suas alterações ficam só neste computador.</strong>}
        <p>Informe a unidade que mais deseja na 1ª opção. A 2ª é uma alternativa e pode ficar em branco.</p>
        <p>
          Ao salvar, suas escolhas substituem as anteriores no mapa, nos gráficos e na simulação. Cada
          inscrição conta uma vez.
        </p>
        <p>
          A pesquisa ajuda a DITEC a planejar a oferta de vagas. A indicação de uma unidade não garante a
          lotação.
        </p>
      </aside>
    </div>
  );
}
