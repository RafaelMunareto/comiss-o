import { normalize } from './model.ts';

export const courseKey = (course: string) => normalize(course).replace(/\s+/g, ' ');

export function educationStats(students: { degrees: string[] }[]) {
  const courses = new Map<string, { name: string; count: number }>();
  let answered = 0;
  for (const { degrees } of students) {
    const seen = new Set<string>();
    for (const name of degrees) {
      const key = courseKey(name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const course = courses.get(key);
      if (course) course.count++;
      else courses.set(key, { name: name.trim(), count: 1 });
    }
    if (seen.size) answered++;
  }
  const total = students.length;
  const ranked = [...courses.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name, 'pt-BR'),
  );
  return { total, answered, pending: total - answered, ranked };
}
