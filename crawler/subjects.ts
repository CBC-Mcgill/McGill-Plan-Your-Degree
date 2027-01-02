import type { Course } from "../lib/catalogue/types.ts";

/** Maps "computer science" to ["COMP"] when one subject makes up nearly all of a department's courses, so "computer science courses" is safe to read as COMP. */
export function departmentSubjects(
  courses: Course[],
): (name: string) => string[] {
  const counts = new Map<string, Map<string, number>>();
  for (const course of courses) {
    const name = (course.offeredBy ?? "").toLowerCase();
    const subjects = counts.get(name) ?? new Map<string, number>();
    subjects.set(course.subject, (subjects.get(course.subject) ?? 0) + 1);
    counts.set(name, subjects);
  }
  return (name) => {
    const subjects = [...(counts.get(name) ?? [])];
    const total = subjects.reduce((sum, [, n]) => sum + n, 0);
    const top = subjects.sort((a, b) => b[1] - a[1])[0];
    return top && top[1] / total >= 0.8 ? [top[0]] : [];
  };
}

export function facultySubjects(
  courses: Course[],
): (faculty: string) => string[] {
  const offeredBy = new Map<string, string[]>();
  for (const course of courses) {
    const departments = offeredBy.get(course.subject) ?? [];
    departments.push(course.offeredBy ?? "");
    offeredBy.set(course.subject, departments);
  }
  return (faculty) =>
    [...offeredBy]
      .filter(([, departments]) => {
        const own = departments.filter((name) => name === faculty).length;
        return own > departments.length / 2;
      })
      .map(([subject]) => subject)
      .sort();
}
