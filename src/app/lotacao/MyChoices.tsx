import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowDownUp,
  CheckCircle2,
  ClipboardList,
  ClipboardPenLine,
  IdCard,
  MapPin,
  PencilLine,
  ArrowRight,
} from 'lucide-react';
import type { Base } from './model';
import RegistrationPicker, { searchRegistrations } from './RegistrationPicker';
import DegreeFields, { type DegreeField } from './DegreeFields';
import './myChoices.css';

type Answer = {
  exists: boolean;
  area: number;
  first: number;
  second: number;
  version: string;
  degrees?: string[];
};
type Props = { base: Base; refresh: () => Promise<void>; creating: boolean };
const binary = ['Sim', 'Não'];
const questions = [
  ['Pretende participar do próximo CFP?', [...binary, 'Estou na dúvida']],
  ['Participa do concurso sub judice?', binary],
  ['Pediu para ir para o final da fila?', binary],
] as const;

export default function MyChoices({ base, refresh, creating }: Props) {
  const [registration, setRegistration] = useState('');
  const [name, setName] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [first, setFirst] = useState(-1);
  const [second, setSecond] = useState(-1);
  const [profile, setProfile] = useState(['', '', '']);
  const [fields, setFields] = useState<DegreeField[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const duplicate = first >= 0 && first === second;
  const education = answer?.degrees && answer.area === base.education?.area ? base.education : undefined;
  const degrees = fields.map((field) => field.name.trim().replace(/\s+/g, ' ')).filter(Boolean);
  const sameChoices = answer && answer.first === first && answer.second === second;
  const changedDegrees = !!education && JSON.stringify(degrees) !== JSON.stringify(answer?.degrees);
  const missingDegree = !!education && (!degrees.length || degrees.length !== fields.length);
  const onlyEducation = !!sameChoices && changedDegrees;
  const identified = !!answer;

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [identified, saved]);

  function reset() {
    setRegistration('');
    setName('');
    setFields([]);
    setAnswer(null);
    setProfile(['', '', '']);
    setFirst(-1);
    setSecond(-1);
    setError('');
    setSaved(false);
  }

  async function submitChoices(id = registration, fullName = name) {
    if (busy || !/^\d{8}$/.test(id)) return;
    setBusy(true);
    setError('');
    try {
      const body = answer
        ? {
            action: 'save',
            registration: id,
            version: answer.version,
            first,
            second,
            degrees: changedDegrees ? degrees : undefined,
            profile: answer.exists ? undefined : profile,
          }
        : { action: 'find', registration: id };
      // A inscrição digitada diretamente continua funcionando se a busca por nome falhar.
      const [result, directory] = await Promise.all([
        fetch('/api/lotacao', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
        !answer && !fullName ? searchRegistrations(id, AbortSignal.timeout(4000)).catch(() => null) : null,
      ]);
      if (result.status === 401) return await refresh();
      const data = await result.json();
      if (!result.ok) {
        setError(data.error || 'Não foi possível concluir a solicitação.');
        return;
      }
      if (directory) setName(directory.matches.find((m) => m.registration === id)?.name ?? '');
      setFirst(data.first);
      setSecond(data.second);
      setFields(
        (data.degrees ?? []).map((name: string) => ({
          name,
          other: !base.education?.courses.includes(name),
        })),
      );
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

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void submitChoices();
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
              {creating ? 'Identificação' : 'Consultar inscrição'}
            </h2>
            <p>
              {creating
                ? 'Selecione seu nome na lista de peritos ou digite os oito dígitos da inscrição para liberar o formulário.'
                : 'Busque seu nome ou sua inscrição para consultar, completar ou alterar suas lotações.'}
            </p>
            {base.education && (
              <p className="mc-area-note">Área 22 · Informe sua formação acadêmica para salvar.</p>
            )}
            <RegistrationPicker
              areas={base.areas}
              busy={busy}
              onChange={(value, fullName) => {
                setRegistration(value);
                setName(fullName ?? '');
                setError('');
                if (creating && fullName) void submitChoices(value, fullName);
              }}
            />
            {error && <p role="alert">{error}</p>}
            {(!creating || registration.length === 8) && (
              <button className="lt-btn primary" disabled={busy || registration.length !== 8}>
                <ArrowRight />
                {busy ? 'Consultando…' : creating ? 'Conferir inscrição' : 'Abrir minhas escolhas'}
              </button>
            )}
          </form>
        ) : (
          <div className="mc-identity" aria-live="polite">
            <div className="mc-heading">
              <h2>
                <IdCard />
                Inscrição {registration}
              </h2>
              <button type="button" onClick={reset} disabled={busy}>
                Nova consulta
              </button>
            </div>
            <dl>
              <div>
                <dt>Nome completo</dt>
                <dd>{name || 'Nome indisponível. Confira o número da inscrição.'}</dd>
              </div>
              <div>
                <dt>Área pericial</dt>
                <dd>{base.areas[answer.area]}</dd>
              </div>
            </dl>
            {creating && answer.exists && !saved && (
              <p role="status">Esta inscrição já tem uma resposta. Você pode atualizar seus dados aqui.</p>
            )}
          </div>
        )}
        {saved ? (
          <div className="mc-receipt">
            <h3 role="status">
              <CheckCircle2 size={18} />
              {education ? 'Dados salvos' : 'Escolhas salvas'}
              {base.local ? ' neste computador' : ' no painel'}
            </h3>
            {!!answer?.degrees?.length && (
              <div>
                <b>Formação acadêmica</b>
                <p>{answer.degrees.join(' · ')}</p>
              </div>
            )}
            {first >= 0 || second >= 0 ? (
              <ol>
                {first >= 0 && <li>{base.units[first]}</li>}
                {second >= 0 && <li>{base.units[second]}</li>}
              </ol>
            ) : (
              <p>Lotação ainda não informada.</p>
            )}
            <div className="mc-heading">
              <button type="button" className="lt-btn" onClick={() => setSaved(false)}>
                <PencilLine />
                {education ? 'Editar dados' : 'Editar escolhas'}
              </button>
              <a href="#preferencias">Ver preferências</a>
            </div>
          </div>
        ) : (
          (answer || creating) && (
            <form onSubmit={submit}>
              <fieldset key={answer ? registration : ''} disabled={!answer || busy}>
                {!answer?.exists && (
                  <div className="mc-profile">
                    <h3>
                      <ClipboardList size={18} />
                      Dados do concurso
                    </h3>
                    {questions.map(([question, values], index) => (
                      <label key={question}>
                        {question}
                        <select
                          required
                          value={profile[index]}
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
                {education && (
                  <DegreeFields
                    courses={education.courses}
                    fields={fields}
                    canSkipLocation={answer?.first === -1 && answer.second === -1}
                    onChange={(next) => {
                      setFields(next);
                      setError('');
                    }}
                  />
                )}
                <div className="mc-heading">
                  <h3>
                    <MapPin size={18} />
                    Preferências de lotação
                  </h3>
                  {first >= 0 && second >= 0 && !duplicate && (
                    <button
                      type="button"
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
                      required={!index && !onlyEducation}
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
                  <input type="checkbox" required />
                  Confirmo que esta inscrição é minha.
                </label>
                {answer && error && <p role="alert">{error}</p>}
                <button
                  className="lt-btn primary"
                  disabled={missingDegree || duplicate || (!onlyEducation && (first < 0 || !!sameChoices))}
                >
                  <CheckCircle2 />
                  {busy && answer
                    ? 'Salvando…'
                    : onlyEducation && answer?.exists
                      ? 'Salvar formação'
                      : education
                        ? 'Salvar dados'
                        : !answer?.exists
                          ? 'Incluir minhas escolhas'
                          : 'Salvar escolhas'}
                </button>
              </fieldset>
            </form>
          )
        )}
      </section>
      {!creating && !answer ? (
        <aside className="lt-card mc-aside mc-start">
          <h2>
            <ClipboardPenLine />
            Não respondeu ao Forms?
          </h2>
          <p>Informe seus dados e suas preferências de lotação diretamente pelo site.</p>
          <a href="#preencher" className="lt-btn primary">
            Preencher pelo site <ArrowRight />
          </a>
        </aside>
      ) : (
        <aside className="lt-card mc-aside">
          <h2>
            <MapPin />
            Como funciona
          </h2>
          {base.local && <strong>Visualização local. Suas alterações ficam só neste computador.</strong>}
          <p>Informe a unidade que mais deseja na 1ª opção. A 2ª é uma alternativa e pode ficar em branco.</p>
          <p>
            Cada inscrição conta uma vez. Se você respondeu “Não” à participação no CFP, suas escolhas ficam
            salvas e não entram nos cálculos de lotação.
          </p>
          <p>
            A pesquisa ajuda a DITEC a planejar a oferta de vagas. A indicação de uma unidade não garante a
            lotação.
          </p>
        </aside>
      )}
    </div>
  );
}
