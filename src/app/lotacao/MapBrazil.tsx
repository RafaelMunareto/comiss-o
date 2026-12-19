import { useMemo, useState } from 'react';
import { Compass, MapPin, Minus, Plus, Scan, X } from 'lucide-react';
import { COORDS } from './coordinates';
import paths from './states.json';
import type { Entry, Summary } from './model';
import { percent } from './model';

// IBGE, Malhas v3, países/BR, intrarregião UF, qualidade mínima.
// Both paths and municipal centers use the same equirectangular projection.
const centers: Record<string, [number, number]> = {
  AC: [69, 205],
  AM: [154, 137],
  RO: [164, 240],
  RR: [181, 41],
  PA: [310, 136],
  AP: [311, 62],
  TO: [353, 247],
  MA: [407, 158],
  PI: [444, 202],
  CE: [482, 160],
  RN: [573, 164],
  PB: [580, 186],
  PE: [493, 207],
  AL: [566, 225],
  SE: [553, 246],
  BA: [464, 259],
  MT: [250, 264],
  MS: [252, 373],
  GO: [323, 306],
  MG: [419, 342],
  ES: [498, 356],
  RJ: [462, 411],
  SP: [350, 394],
  PR: [311, 426],
  SC: [323, 470],
  RS: [284, 484],
};
const position = ([lat, lon]: number[]) => [(lon + 74.4) * 14, (5.9 - lat) * 14];
type Hover = { name: string; count: number; units: Entry[]; uf?: string };
type Props = { stats: Summary; uf: string; onState: (state: string) => void; onUnit: (unit: Entry) => void };
export function MapBrazil({ stats, uf, onState, onUnit }: Props) {
  const [zoom, setZoom] = useState(1);
  const [focus, setFocus] = useState([285, 280]);
  const [hover, setHover] = useState<Hover | null>(null);
  const [pinned, setPinned] = useState<Hover | null>(null);
  const [layer, setLayer] = useState<'cities' | 'states'>('cities');
  const [drag, setDrag] = useState<{ x: number; y: number; origin: number[] } | null>(null);
  const cities = useMemo(
    () =>
      stats.cities.map((city) => ({
        ...city,
        units: stats.ranked.filter((u) => u.city === city.name),
      })),
    [stats],
  );
  const counts = new Map(stats.states.map((g) => [g.name, g.count]));
  const max = stats.states[0]?.count || 1;
  const active = pinned || hover;
  const halfX = 320 / zoom,
    halfY = 290 / zoom;
  const clamp = (n: number, half: number, full: number) => Math.max(half - 45, Math.min(full + 45 - half, n));
  const x = zoom === 1 ? 285 : clamp(focus[0], halfX, 570);
  const y = zoom === 1 ? 280 : clamp(focus[1], halfY, 560);
  const missing = cities.filter((c) => !COORDS[c.name]).reduce((n, c) => n + c.count, 0);
  function changeZoom(step: number) {
    const next = Math.max(1, Math.min(4, zoom + step));
    if (next === 1) setFocus([285, 280]);
    setZoom(next);
  }
  function changeLayer() {
    setLayer(layer === 'cities' ? 'states' : 'cities');
    setPinned(null);
    setHover(null);
  }
  return (
    <section className="lt-card lt-map">
      <div className="lt-card-head">
        <h2>
          <MapPin />
          Mapa de preferências
        </h2>
        <div className="lt-segment small">
          <button aria-pressed={layer === 'cities'} onClick={() => layer !== 'cities' && changeLayer()}>
            Cidades
          </button>
          <button aria-pressed={layer === 'states'} onClick={() => layer !== 'states' && changeLayer()}>
            UFs
          </button>
        </div>
      </div>
      <div className="lt-atlas" onMouseLeave={() => setHover(null)}>
        <span className="lt-compass">
          <Compass size={21} /> N
        </span>
        <div className="lt-zoom">
          <button aria-label="Ampliar mapa" disabled={zoom >= 4} onClick={() => changeZoom(0.75)}>
            <Plus />
          </button>
          <button aria-label="Reduzir mapa" disabled={zoom <= 1} onClick={() => changeZoom(-0.75)}>
            <Minus />
          </button>
          <button
            aria-label="Centralizar mapa"
            onClick={() => {
              changeZoom(-4);
              setPinned(null);
            }}
          >
            <Scan />
          </button>
        </div>
        {uf && (
          <button className="lt-active-uf" onClick={() => onState('')}>
            {uf} <X size={13} />
          </button>
        )}
        <svg
          className="lt-country"
          viewBox={[x - halfX, y - halfY, halfX * 2, halfY * 2].join(' ')}
          aria-label="Mapa de lotações do Brasil"
          role="group"
          style={{ touchAction: zoom > 1 ? 'none' : 'pan-y', cursor: zoom > 1 ? 'grab' : 'default' }}
          onPointerDown={(e) => {
            if (zoom > 1) setDrag({ x: e.clientX, y: e.clientY, origin: [x, y] });
          }}
          onPointerMove={(e) => {
            if (!drag) return;
            const factor = 580 / (e.currentTarget.clientHeight * zoom);
            if (Math.hypot(drag.x - e.clientX, drag.y - e.clientY) < 5) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setFocus([
              drag.origin[0] + (drag.x - e.clientX) * factor,
              drag.origin[1] + (drag.y - e.clientY) * factor,
            ]);
          }}
          onPointerUp={() => setDrag(null)}
          onPointerCancel={() => setDrag(null)}
          onPointerLeave={() => {
            setDrag(null);
            setHover(null);
          }}
        >
          {Object.entries(paths).map(([state, d]) => {
            const count = counts.get(state) || 0;
            const item = { name: state, count, units: [], uf: state };
            const select = () => {
              setPinned(null);
              onState(uf === state ? '' : state);
            };
            const multiplier = Math.sqrt(count / max);
            const fill =
              count === 0
                ? '#222f3a'
                : 'rgb(' + [32 + multiplier * 19, 69 + multiplier * 109, 81 + multiplier * 81].join(' ') + ')';
            return (
              <path
                key={state}
                d={d}
                fillRule="evenodd"
                className="lt-state"
                fill={fill}
                stroke={uf === state ? '#ffce61' : '#101b25'}
                strokeWidth={uf === state ? 2 : 1}
                vectorEffect="non-scaling-stroke"
                role="button"
                tabIndex={0}
                aria-pressed={uf === state}
                aria-label={state + ' • ' + count + ' indicações'}
                onPointerEnter={() => setHover(item)}
                onFocus={() => setHover(item)}
                onBlur={() => setHover(null)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    select();
                  }
                }}
                onClick={select}
              />
            );
          })}
          {Object.entries(centers).map(([name, [cx, cy]]) => (
            <text x={cx} y={cy} key={name} className="lt-uf" textAnchor="middle" fontSize={16 / Math.sqrt(zoom)}>
              {name}
              {layer === 'states' && counts.has(name) && (
                <tspan x={cx} dy={17 / Math.sqrt(zoom)} fill="#fff">
                  {counts.get(name)}
                </tspan>
              )}
            </text>
          ))}
          {layer === 'states' && (
            <text x="384" y="296" className="lt-uf" fontSize="15">
              DF {counts.get('DF') ?? ''}
            </text>
          )}
          {layer === 'cities' &&
            cities.map((city) => {
              if (!COORDS[city.name]) return null;
              const [cx, cy] = position(COORDS[city.name]);
              const radius = (4.5 + 12 * Math.sqrt(city.count / (cities[0]?.count || 1))) / Math.pow(zoom, 0.65);
              function selectCity() {
                if (city.units.length === 1) {
                  setPinned(null);
                  onUnit(city.units[0]);
                } else setPinned(city);
              }
              return (
                <g
                  key={city.name}
                  className="lt-bubble"
                  role="button"
                  tabIndex={0}
                  aria-label={city.name + ' • ' + city.count + ' indicações'}
                  transform={'translate(' + cx + ' ' + cy + ')'}
                  onClick={selectCity}
                  onFocus={() => setHover(city)}
                  onBlur={() => setHover(null)}
                  onPointerEnter={() => setHover(city)}
                  onPointerLeave={() => setHover(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      selectCity();
                    }
                  }}
                >
                  <circle r={radius * 1.6} fill="#ffbe3d" opacity=".19" />
                  <circle
                    r={radius}
                    fill={active?.name === city.name ? '#fff' : '#ffd064'}
                    stroke="#332b19"
                    strokeWidth={1.5 / zoom}
                  />
                  {city.count >= 5 && (
                    <text
                      textAnchor="middle"
                      dy=".36em"
                      fontWeight="800"
                      fontSize={Math.min(radius * 1.3, 15 / Math.pow(zoom, 0.65))}
                    >
                      {city.count}
                    </text>
                  )}
                </g>
              );
            })}
        </svg>
        {active && (
          <div className={'lt-tip' + (pinned ? ' pinned' : '')}>
            <div>
              <strong>{active.name}</strong>
              <span>
                {active.count} · {percent(active.count, stats.count)}
              </span>
              {pinned && (
                <button
                  aria-label="Fechar detalhes"
                  onClick={() => {
                    setPinned(null);
                    setHover(null);
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>
            {active.units.map((u) => (
              <button key={u.id} onClick={() => onUnit(u)}>
                {u.type} · {u.uf} <b>{u.count}</b>
              </button>
            ))}
            {active.uf && <small>Clique para filtrar a UF</small>}
          </div>
        )}
      </div>
      <div className="lt-map-legend">
        <span>
          <i className="lt-scale" />
          Menor a maior procura por UF
        </span>
        {layer === 'cities' && (
          <span>
            <i className="lt-dot" />
            Indicações por cidade
          </span>
        )}
        <small>IBGE</small>
      </div>
      {missing > 0 && <p>{missing} indicações sem coordenadas aparecem apenas no ranking.</p>}
    </section>
  );
}
