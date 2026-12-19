import { useEffect, useMemo, useState } from 'react';
import { MapPin, Users, Trophy, Percent, Building2, Lock } from 'lucide-react';

interface LotacaoRow {
  area: string;
  intencao: string;
  subJudice: string;
  finalFila: string;
  lot1: string | null;
  lot2: string | null;
}

interface LotacaoPayload {
  snapshot: string;
  areas: string[];
  // [áreaIdx, intenção, subJudice, finalFila, lot1Idx, lot2Idx]
  rows: [number, string, string, string, number, number][];
  units: string[];
}

const COORDS: Record<string, [number, number]> = {
  'Aracaju': [-10.95, -37.07], 'Araçatuba': [-21.21, -50.44], 'Belém': [-1.46, -48.49],
  'Belo Horizonte': [-19.92, -43.94], 'Boa Vista': [2.82, -60.67], 'Brasília': [-15.79, -47.88],
  'Campinas': [-22.91, -47.06], 'Campo Grande': [-20.47, -54.62], 'Cuiabá': [-15.6, -56.1],
  'Curitiba': [-25.43, -49.27], 'Dourados': [-22.22, -54.81], 'Florianópolis': [-27.6, -48.55],
  'Fortaleza': [-3.73, -38.52], 'Foz do Iguaçu': [-25.55, -54.59], 'Goiânia': [-16.69, -49.26],
  'Guaíra': [-24.08, -54.26], 'João Pessoa': [-7.12, -34.86], 'Juazeiro do Norte': [-7.21, -39.32],
  'Juazeiro': [-9.41, -40.5], 'Juiz de Fora': [-21.76, -43.35], 'Londrina': [-23.3, -51.17],
  'Macapá': [0.03, -51.07], 'Maceió': [-9.67, -35.74], 'Manaus': [-3.12, -60.02],
  'Marília': [-22.21, -49.95], 'Natal': [-5.79, -35.21], 'Palmas': [-10.25, -48.32],
  'Passo Fundo': [-28.26, -52.41], 'Pelotas': [-31.77, -52.34], 'Porto Alegre': [-30.03, -51.23],
  'Porto Velho': [-8.76, -63.9], 'Presidente Prudente': [-22.12, -51.39], 'Recife': [-8.05, -34.88],
  'Ribeirão Preto': [-21.18, -47.81], 'Rio Branco': [-9.97, -67.81], 'Rio de Janeiro': [-22.91, -43.17],
  'Salvador': [-12.97, -38.5], 'Santa Maria': [-29.68, -53.81], 'Santarém': [-2.44, -54.71],
  'Santos': [-23.96, -46.33], 'São José dos Campos': [-23.22, -45.89], 'São Luís': [-2.53, -44.3],
  'São Paulo': [-23.55, -46.63], 'Sinop': [-11.86, -55.51], 'Sorocaba': [-23.5, -47.53],
  'Teresina': [-5.09, -42.8], 'Uberlândia': [-18.91, -48.28], 'Vilhena': [-12.74, -60.15],
  'Vitória': [-20.32, -40.34],
};

// Contorno simplificado do Brasil (lon, lat)
const OUTLINE: [number, number][] = [
  [-51.5, 4.4], [-50, 1.8], [-44, -2.5], [-41, -2.9], [-38, -4.6], [-34.8, -7.1], [-34.9, -8.9],
  [-37, -11], [-39, -13], [-39.3, -17.5], [-40.5, -21.3], [-42, -22.9], [-45.4, -23.8], [-48.6, -26],
  [-48.7, -28.5], [-51.2, -30.5], [-52.2, -32.2], [-53.4, -33.7], [-55.8, -31], [-57.6, -30.2],
  [-57.5, -27.3], [-58.6, -26.5], [-57.9, -24], [-58.2, -22.6], [-57.7, -20], [-58.1, -17.8],
  [-60.2, -16.3], [-62, -17.5], [-65.3, -17.8], [-69.6, -11], [-70, -9.9], [-73.9, -7.3],
  [-73.9, -4.2], [-70, -4.2], [-69.9, -1.2], [-67, -1], [-66.9, 1.2], [-64, 1.8], [-63.4, 4.4],
  [-61.4, 5.2], [-59.8, 5.9], [-56.5, 4.5], [-53.9, 4.4], [-51.5, 4.4],
];

const REGIONS: Record<string, string> = {
  AC: 'Norte', AP: 'Norte', AM: 'Norte', PA: 'Norte', RO: 'Norte', RR: 'Norte', TO: 'Norte',
  AL: 'Nordeste', BA: 'Nordeste', CE: 'Nordeste', MA: 'Nordeste', PB: 'Nordeste', PE: 'Nordeste',
  PI: 'Nordeste', RN: 'Nordeste', SE: 'Nordeste', DF: 'Centro-Oeste', GO: 'Centro-Oeste',
  MT: 'Centro-Oeste', MS: 'Centro-Oeste', ES: 'Sudeste', MG: 'Sudeste', RJ: 'Sudeste', SP: 'Sudeste',
  PR: 'Sul', RS: 'Sul', SC: 'Sul',
};

type OptMode = '1' | '2' | 'pond' | 'ambas';

const parseUnit = (unit: string) => {
  const m = unit.match(/^(.+?)\/([A-Z]{2}) — (SETEC|NUTEC|INC)/);
  return m
    ? { city: m[1], uf: m[2], type: m[3], region: REGIONS[m[2]] || '—' }
    : { city: unit, uf: '', type: '', region: '—' };
};

const project = (lat: number, lon: number): [number, number] => [
  ((lon + 74) / 40) * 740 + 10,
  ((6 - lat) / 40) * 680 + 10,
];

const fmt = (n: number, d = 0) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });

const inputClasses =
  'mt-1 px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white focus:border-yellow-500 focus:outline-none';
const cardClasses = 'bg-zinc-950 border border-yellow-600 rounded-lg p-6';
const cardTitleClasses = 'text-lg font-black uppercase tracking-wide text-white mb-4';

export function LotacaoDashboard() {
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [data, setData] = useState<LotacaoPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const [area, setArea] = useState('todas');
  const [intencao, setIntencao] = useState('todas');
  const [subJudice, setSubJudice] = useState('todos');
  const [finalFila, setFinalFila] = useState('todos');
  const [optMode, setOptMode] = useState<OptMode>('pond');
  const [sortKey, setSortKey] = useState<'score' | 'unit' | 'c1' | 'c2' | 'share'>('score');

  const loadData = async () => {
    const res = await fetch('/api/lotacao-data', { cache: 'no-store' });
    if (!res.ok) throw new Error('sem sessão');
    return (await res.json()) as LotacaoPayload;
  };

  useEffect(() => {
    loadData()
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  const handleLogin = async () => {
    setLoginError(null);
    try {
      const res = await fetch('/api/lotacao-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user, pass }),
      });
      if (!res.ok) {
        setLoginError('Usuário ou senha inválidos.');
        return;
      }
      setData(await loadData());
      setPass('');
    } catch {
      setLoginError('Não foi possível entrar. Tente novamente.');
    }
  };

  const areas = data?.areas ?? [];

  const rows: LotacaoRow[] = useMemo(() => {
    if (!data) return [];
    return data.rows.map(([a, intencao, subJudice, finalFila, l1, l2]) => ({
      area: data.areas[a] ?? '',
      intencao,
      subJudice,
      finalFila,
      lot1: l1 >= 0 ? data.units[l1] : null,
      lot2: l2 >= 0 ? data.units[l2] : null,
    }));
  }, [data]);

  const filtered = useMemo(() => {
    return rows.filter(
      (r) =>
        (area === 'todas' || r.area === area) &&
        (intencao === 'todas' || r.intencao === intencao) &&
        (subJudice === 'todos' || r.subJudice === subJudice) &&
        (finalFila === 'todos' || r.finalFila === finalFila)
    );
  }, [rows, area, intencao, subJudice, finalFila]);

  const stats = useMemo(() => {
    const units = data?.units ?? [];
    const counts = new Map<string, { c1: number; c2: number }>();
    units.forEach((u) => counts.set(u, { c1: 0, c2: 0 }));
    let withLotacao = 0;
    filtered.forEach((r) => {
      if (r.lot1 || r.lot2) withLotacao += 1;
      if (r.lot1 && counts.has(r.lot1)) counts.get(r.lot1)!.c1 += 1;
      if (r.lot2 && counts.has(r.lot2)) counts.get(r.lot2)!.c2 += 1;
    });
    const scoreOf = (c: { c1: number; c2: number }) =>
      optMode === '1' ? c.c1 : optMode === '2' ? c.c2 : optMode === 'ambas' ? c.c1 + c.c2 : c.c1 + c.c2 * 0.5;
    const totalScore = Array.from(counts.values()).reduce((acc, c) => acc + scoreOf(c), 0);
    const ranking = units
      .map((unit) => {
        const c = counts.get(unit)!;
        const score = scoreOf(c);
        return { unit, ...parseUnit(unit), c1: c.c1, c2: c.c2, score, share: totalScore ? (score / totalScore) * 100 : 0 };
      })
      .sort((a, b) => b.score - a.score || b.c1 - a.c1 || a.unit.localeCompare(b.unit));
    let cum = 0;
    const withCum = ranking.map((r) => ({ ...r, cum: (cum += r.share) }));
    const cited = ranking.filter((r) => r.c1 + r.c2 > 0).length;
    const top5Share = ranking.slice(0, 5).reduce((acc, r) => acc + r.share, 0);
    const hhi = ranking.reduce((acc, r) => acc + Math.pow(r.share / 100, 2), 0);
    const byRegion = new Map<string, number>();
    const byType = new Map<string, number>();
    ranking.forEach((r) => {
      byRegion.set(r.region, (byRegion.get(r.region) || 0) + r.score);
      byType.set(r.type, (byType.get(r.type) || 0) + r.score);
    });
    return { ranking: withCum, withLotacao, totalScore, cited, top5Share, hhi, byRegion, byType };
  }, [data, filtered, optMode]);

  if (loading) {
    return (
      <section className="py-16 bg-black">
        <div className="container mx-auto px-4 text-center text-gray-400 font-bold">Carregando…</div>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="py-16 bg-neutral-950">
        <div className="container mx-auto px-4 flex items-center justify-center">
          <div className="w-full max-w-sm bg-neutral-900 border border-neutral-800 rounded-xl p-6 shadow-lg">
            <div className="flex items-center justify-center gap-2 mb-1">
              <Lock className="text-yellow-500" size={20} />
              <h2 className="text-xl font-black uppercase tracking-wide text-white">Lotação</h2>
            </div>
            <p className="text-center text-gray-400 text-sm mb-4">
              Área restrita. Informe usuário e senha para ver o dashboard de preferências de lotação.
            </p>
            <label className="flex flex-col text-sm font-bold text-gray-300 mb-3">
              Usuário
              <input
                value={user}
                onChange={(e) => setUser(e.target.value)}
                className={inputClasses}
                autoComplete="username"
              />
            </label>
            <label className="flex flex-col text-sm font-bold text-gray-300 mb-3">
              Senha
              <input
                type="password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                className={inputClasses}
                autoComplete="current-password"
              />
            </label>
            {loginError && <p className="text-red-400 text-sm font-bold mb-3">{loginError}</p>}
            <button
              type="button"
              onClick={handleLogin}
              className="w-full px-4 py-2 bg-gradient-to-r from-yellow-500 to-yellow-600 text-black rounded-lg font-black uppercase tracking-wide shadow hover:from-yellow-600 hover:to-yellow-700"
            >
              Entrar
            </button>
          </div>
        </div>
      </section>
    );
  }

  const top = stats.ranking[0];
  const maxScore = Math.max(1, ...stats.ranking.map((r) => r.score));
  const outlinePoints = OUTLINE.map(([lon, lat]) => project(lat, lon).join(',')).join(' ');
  const sortedTable = [...stats.ranking].sort((a, b) =>
    sortKey === 'unit' ? a.unit.localeCompare(b.unit) : (b[sortKey] as number) - (a[sortKey] as number)
  );

  const kpis = [
    { icon: Users, label: 'Respondentes no recorte', value: fmt(filtered.length) },
    {
      icon: MapPin,
      label: 'Com lotação preenchida',
      value: `${fmt(stats.withLotacao)} (${filtered.length ? fmt((stats.withLotacao / filtered.length) * 100) : 0}%)`,
    },
    { icon: Trophy, label: 'Unidade mais disputada', value: top && top.score > 0 ? `${top.city}/${top.uf}` : '—' },
    { icon: Percent, label: 'Concentração top 5', value: `${fmt(stats.top5Share, 1)}%` },
    { icon: Building2, label: 'Unidades citadas', value: `${stats.cited} de ${data.units.length}` },
  ];

  const selectField = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    options: [string, string][]
  ) => (
    <label className="flex flex-col text-sm font-bold text-gray-300">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={inputClasses}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );

  const breakdown = (title: string, map: Map<string, number>) => {
    const entries = Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
    const max = Math.max(1, ...entries.map(([, v]) => v));
    return (
      <div className={cardClasses}>
        <h3 className={cardTitleClasses}>{title}</h3>
        <div className="space-y-3">
          {entries.map(([name, value]) => (
            <div key={name}>
              <div className="flex justify-between text-sm font-bold text-gray-300 mb-1">
                <span>{name}</span>
                <span className="text-yellow-500">
                  {fmt(value, value % 1 ? 1 : 0)} · {stats.totalScore ? fmt((value / stats.totalScore) * 100, 1) : 0}%
                </span>
              </div>
              <div className="h-2 bg-neutral-800 rounded-full">
                <div className="h-2 bg-yellow-500 rounded-full" style={{ width: `${(value / max) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <section className="py-16 bg-black">
      <div className="container mx-auto px-4 space-y-6">
        <div className="text-center">
          <div className="inline-block px-4 py-1 bg-yellow-500/10 border border-yellow-500/30 rounded-full mb-4">
            <span className="text-yellow-500 font-black text-sm uppercase tracking-widest">Lotação</span>
          </div>
          <h2 className="text-3xl md:text-4xl font-black mb-3 text-white uppercase tracking-tight">
            Preferências de lotação
          </h2>
          <p className="text-lg text-gray-400 max-w-3xl mx-auto">
            Levantamento informal entre os aprovados peritos: para onde cada um quer ir na primeira lotação.
            Dados anonimizados, snapshot de {data.snapshot}.
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
          {kpis.map(({ icon: Icon, label, value }) => (
            <div key={label} className="bg-zinc-950 border border-yellow-600 rounded-lg p-4 text-center">
              <Icon className="mx-auto text-yellow-500 mb-2" size={22} />
              <p className="text-[11px] text-yellow-500/90 font-bold uppercase tracking-tight">{label}</p>
              <p className="text-xl font-black text-white mt-1">{value}</p>
            </div>
          ))}
        </div>

        <div className={cardClasses}>
          <h3 className={cardTitleClasses}>Filtros</h3>
          <div className="flex flex-wrap gap-4">
            {selectField('Área', area, setArea, [['todas', 'Todas as áreas'], ...areas.map((a) => [a, a] as [string, string])])}
            {selectField('Intenção de participar do CFP', intencao, setIntencao, [
              ['todas', 'Todas'],
              ['Sim', 'Sim'],
              ['Estou na dúvida', 'Estou na dúvida'],
              ['Não', 'Não'],
            ])}
            {selectField('Sub judice', subJudice, setSubJudice, [
              ['todos', 'Todos'],
              ['Sim', 'Sim'],
              ['Não', 'Não'],
            ])}
            {selectField('Final de fila', finalFila, setFinalFila, [
              ['todos', 'Todos'],
              ['Sim', 'Sim'],
              ['Não', 'Não'],
            ])}
            {selectField('Opção de lotação', optMode, (v) => setOptMode(v as OptMode), [
              ['pond', 'Ponderado (1ª = 1, 2ª = 0,5)'],
              ['1', 'Somente 1ª opção'],
              ['2', 'Somente 2ª opção'],
              ['ambas', '1ª + 2ª opção'],
            ])}
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className={cardClasses}>
            <h3 className={cardTitleClasses}>Mapa de demanda por unidade</h3>
            <svg viewBox="0 0 760 700" className="w-full h-auto block" role="img" aria-label="Mapa do Brasil com demanda por unidade">
              <polygon points={outlinePoints} fill="#18181b" stroke="#ca8a04" strokeWidth="1.5" />
              {stats.ranking.map((r) => {
                const coord = COORDS[r.city];
                if (!coord || r.score <= 0) return null;
                const [x, y] = project(coord[0], coord[1]);
                const radius = 4 + Math.sqrt(r.score / maxScore) * 16;
                const fill = r.type === 'INC' ? '#22c55e' : r.type === 'NUTEC' ? '#38bdf8' : '#eab308';
                return (
                  <circle key={r.unit} cx={x} cy={y} r={radius} fill={fill} fillOpacity="0.75" stroke="#000" strokeWidth="0.5">
                    <title>{`${r.unit} — 1ª opção: ${r.c1}, 2ª opção: ${r.c2}, índice: ${fmt(r.score, 1)}`}</title>
                  </circle>
                );
              })}
            </svg>
            <div className="flex flex-wrap gap-4 text-sm font-bold text-gray-300 mt-2">
              <span><span className="inline-block w-3 h-3 rounded-full bg-yellow-500 mr-1" />SETEC (capital)</span>
              <span><span className="inline-block w-3 h-3 rounded-full bg-sky-400 mr-1" />NUTEC (interior)</span>
              <span><span className="inline-block w-3 h-3 rounded-full bg-green-500 mr-1" />INC Brasília</span>
            </div>
          </div>

          <div className={cardClasses}>
            <h3 className={cardTitleClasses}>Top 15 lotações</h3>
            <div className="space-y-2">
              {stats.ranking.slice(0, 15).map((r) => (
                <div key={r.unit} className="grid grid-cols-[150px_1fr_64px] md:grid-cols-[190px_1fr_74px] gap-2 items-center text-sm">
                  <span className="text-gray-300 font-bold truncate">
                    {r.city}/{r.uf} <span className="text-yellow-500/80 text-xs">{r.type}</span>
                  </span>
                  <div className="h-2.5 bg-neutral-800 rounded-full">
                    <div className="h-2.5 bg-gradient-to-r from-yellow-500 to-yellow-600 rounded-full" style={{ width: `${(r.score / maxScore) * 100}%` }} />
                  </div>
                  <span className="text-right text-gray-300 font-bold">
                    {fmt(r.score, r.score % 1 ? 1 : 0)} · {fmt(r.share, 1)}%
                  </span>
                </div>
              ))}
            </div>
            <p className="text-sm text-gray-400 mt-4">
              Concentração (HHI): <span className="text-yellow-500 font-bold">{fmt(stats.hhi, 3)}</span> — quanto maior,
              mais a demanda se concentra em poucas unidades. Probabilidade de uma escolha aleatória do recorte cair na
              unidade mais disputada: <span className="text-yellow-500 font-bold">{top ? fmt(top.share, 1) : 0}%</span>.
            </p>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          {breakdown('Por região', stats.byRegion)}
          {breakdown('SETEC × NUTEC × INC', stats.byType)}
        </div>

        <div className={cardClasses}>
          <h3 className={cardTitleClasses}>Ranking completo das unidades</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-yellow-500 uppercase text-xs tracking-wide border-b border-yellow-600/40">
                  <th className="py-2 pr-2 cursor-pointer" onClick={() => setSortKey('unit')}>Unidade</th>
                  <th className="py-2 pr-2">UF</th>
                  <th className="py-2 pr-2">Tipo</th>
                  <th className="py-2 pr-2">Região</th>
                  <th className="py-2 pr-2 text-right cursor-pointer" onClick={() => setSortKey('c1')}>1ª opção</th>
                  <th className="py-2 pr-2 text-right cursor-pointer" onClick={() => setSortKey('c2')}>2ª opção</th>
                  <th className="py-2 pr-2 text-right cursor-pointer" onClick={() => setSortKey('score')}>Índice</th>
                  <th className="py-2 pr-2 text-right cursor-pointer" onClick={() => setSortKey('share')}>% da demanda</th>
                  <th className="py-2 text-right">% acumulado</th>
                </tr>
              </thead>
              <tbody>
                {sortedTable.map((r) => (
                  <tr key={r.unit} className="border-b border-neutral-800 text-gray-300">
                    <td className="py-2 pr-2 font-bold text-white">{r.unit}</td>
                    <td className="py-2 pr-2">{r.uf}</td>
                    <td className="py-2 pr-2">{r.type}</td>
                    <td className="py-2 pr-2">{r.region}</td>
                    <td className="py-2 pr-2 text-right">{r.c1}</td>
                    <td className="py-2 pr-2 text-right">{r.c2}</td>
                    <td className="py-2 pr-2 text-right text-yellow-500 font-bold">{fmt(r.score, r.score % 1 ? 1 : 0)}</td>
                    <td className="py-2 pr-2 text-right">{fmt(r.share, 1)}%</td>
                    <td className="py-2 text-right">{fmt(r.cum, 1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-gray-400 mt-4">
            Índice de demanda conforme o filtro de opção selecionado. Percentuais sobre o total de escolhas no recorte.
            Levantamento informal do grupo de aprovados — não é convocação oficial nem garante vagas por unidade.
          </p>
        </div>
      </div>
    </section>
  );
}
