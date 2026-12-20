import { COORDS, position } from './coordinates.ts';
import { countsForAllocation, normalize, parsePlace, type Base, type Place } from './model.ts';

export type BrasiliaStudent = {
  name: string | null;
  area: number;
  first: number;
  second: number;
  cfp: string;
  judicial: string;
};
export const situations = {
  capital: 'Brasília',
  outside: 'Fora de Brasília',
  empty: 'Não preencheu',
  secondOnly: 'Só 2ª opção',
};
export type Situation = keyof typeof situations;
export type Option = 'first' | 'second';

function isBrasilia(unit: Place) {
  return unit.uf === 'DF' && normalize(unit.city) === 'brasilia' && ['INC', 'SETEC'].includes(unit.type);
}

export function districtAreas(areas: string[]) {
  return [12, 19, 20, 21].map((code) => {
    const id = areas.findIndex((s) => Number(s.match(/^Área\s+(\d+)\b/iu)?.[1]) === code);
    const name = areas[id]?.replace(/^Área\s+/iu, '').replace(/\s*[-–—]\s*/, ' – ') ?? String(code);
    return { code, id, name };
  });
}

export function districtStudents(base: Pick<Base, 'areas' | 'units'>, data: BrasiliaStudent[]) {
  const areas = districtAreas(base.areas);
  const units = base.units.map(parsePlace);
  const students = data.flatMap((s) => {
    const area = areas.find((a) => a.id === s.area && a.id >= 0);
    if (!area) return [];
    const first: Place | undefined = units[s.first];
    const second: Place | undefined = units[s.second];
    const situation: Situation = first
      ? isBrasilia(first)
        ? 'capital'
        : 'outside'
      : second
        ? 'secondOnly'
        : 'empty';
    return [{ ...s, area, first, second, situation, included: countsForAllocation(s.cfp) }];
  });
  return students.sort(
    (a, b) =>
      a.area.code - b.area.code ||
      Number(!a.name) - Number(!b.name) ||
      (a.name ?? '').localeCompare(b.name ?? '', 'pt-BR'),
  );
}
export type Student = ReturnType<typeof districtStudents>[number];

export function filterStudents(students: Student[], area: string, situation: string, search: string) {
  const terms = normalize(search).split(/\s+/);
  return students.filter((s) => {
    if ((area && String(s.area.code) !== area) || (situation && s.situation !== situation)) return false;
    const name = normalize(s.name ?? '');
    return terms.every((t) => name.includes(t));
  });
}

export function totals(students: Student[]) {
  const result = { total: 0, capital: 0, outside: 0, empty: 0, secondOnly: 0 };
  for (const student of students) {
    if (!student.included) continue;
    result.total++;
    result[student.situation]++;
  }
  return result;
}

export type City = { label: string; capital: boolean; students: Student[]; city: string };
export function groupCities(students: Student[], option: Option) {
  const cities = new Map<string, City>();
  for (const s of students) {
    const unit = s[option];
    if (!unit || !s.included) continue;
    const label = unit.city + '/' + unit.uf;
    let city = cities.get(label);
    if (!city) {
      city = { label, city: unit.city, capital: isBrasilia(unit), students: [] };
      cities.set(label, city);
    }
    city.students.push(s);
  }
  return [...cities.values()].sort(
    (a, b) => b.students.length - a.students.length || a.label.localeCompare(b.label, 'pt-BR'),
  );
}

// Place nearby counts on separate touch targets. A line connects a displaced marker
// to the actual municipal center, particularly for Brasília and Goiânia.
export function cityMarkers(cities: City[], width: number) {
  const markers: { city: City; x: number; y: number; cx: number; cy: number }[] = [];
  const spacing = (38 * 640) / width;
  for (const city of cities) {
    const coordinates = COORDS[city.city];
    if (!coordinates) continue;
    const [cx, cy] = position(coordinates);
    const fits = (x: number, y: number) =>
      x > -35 + spacing / 2 &&
      x < 605 - spacing / 2 &&
      y > -10 + spacing / 2 &&
      y < 570 - spacing / 2 &&
      markers.every((m) => Math.hypot(m.x - x, m.y - y) >= spacing);
    let x = cx,
      y = cy;
    if (!fits(cx, cy)) {
      const closest = markers.reduce<(typeof markers)[number] | undefined>(
        (best, m) =>
          !best || Math.hypot(m.x - cx, m.y - cy) < Math.hypot(best.x - cx, best.y - cy) ? m : best,
        undefined,
      );
      const direction = closest ? Math.atan2(cy - closest.y, cx - closest.x) : 0;
      search: for (let step = 1; step <= 16; step++) {
        for (let i = 0; i < 16; i++) {
          const angle = direction + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 8;
          const px = cx + ((step * spacing) / 4) * Math.cos(angle);
          const py = cy + ((step * spacing) / 4) * Math.sin(angle);
          if (fits(px, py)) {
            x = px;
            y = py;
            break search;
          }
        }
      }
    }
    markers.push({ city, x, y, cx, cy });
  }
  return markers;
}
