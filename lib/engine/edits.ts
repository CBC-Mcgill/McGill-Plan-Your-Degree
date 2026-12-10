import type { Group, Program, RequiredItem, Rule } from "../programs/types.ts";
import { checkKey } from "./progress.ts";

/**
 * A change the student made to a program, for an older version of it or an advisor-approved substitution.
 * `credits` is the course's catalogue credits when the edit was made, so applying edits needs no catalogue.
 */
export type ProgramEdit =
  /** Drops the course from every required group and named list of the program. A rule that matches by subject or level still matches it. */
  | { kind: "remove"; program: string; code: string; credits: number }
  /** Adds the course to the required group or the rule that `place` names, as `placeKey` builds it. */
  | {
      kind: "add";
      program: string;
      place: string;
      code: string;
      credits: number;
    };

/** Where an added course goes: a required group by its title and how many groups of that title come before it, or a complementary rule by `checkKey` and how many rules of its option and title come before it, since lists such as "3 credits from" recur in one group. */
export function placeKey(program: Program, group: Group, rule?: Rule): string {
  if (group.kind === "complementary" && rule) {
    const twins = group.rules
      .slice(0, Math.max(0, group.rules.indexOf(rule)))
      .filter((r) => r.title === rule.title && r.option === rule.option).length;
    return `${checkKey(program, group, rule)}\u0000${twins}`;
  }
  const before = program.groups
    .slice(0, Math.max(0, program.groups.indexOf(group)))
    .filter((g) => g.title === group.title).length;
  return [program.id, group.title, before].join("\u0000");
}

export const sameEdit = (a: ProgramEdit, b: ProgramEdit) =>
  a.kind === b.kind &&
  a.program === b.program &&
  a.code === b.code &&
  (a.kind === "remove" || (b.kind === "add" && a.place === b.place));

export interface EditedProgram {
  program: Program;
  /** Edits whose course or place the program no longer has. */
  stale: ProgramEdit[];
}

/** Drops the course from a required group. Null when the group does not list it. A one-of item loses the option, and its credits go only with its last option. */
function removeRequired(
  items: readonly RequiredItem[],
  code: string,
): { items: RequiredItem[]; lost: boolean } | null {
  let found = false;
  let lost = false;
  const kept = items.flatMap((item): RequiredItem[] => {
    if (typeof item === "string") {
      if (item !== code) return [item];
      found = lost = true;
      return [];
    }
    const left = item.oneOf.filter((c) => c !== code);
    if (left.length === item.oneOf.length) return [item];
    found = true;
    if (left.length === 0) {
      lost = true;
      return [];
    }
    return [left.length === 1 ? (left[0] as string) : { oneOf: left }];
  });
  return found ? { items: kept, lost } : null;
}

/** The program with the student's removals, then additions. A group an edit changed is marked `edited`, and a required course moves the group's credits and the program total. */
export function applyEdits(
  program: Program,
  edits: readonly ProgramEdit[],
): EditedProgram {
  const mine = edits.filter((edit) => edit.program === program.id);
  if (mine.length === 0) return { program, stale: [] };
  const stale: ProgramEdit[] = [];
  const groups: Group[] = [...program.groups];
  let credits = program.credits;
  const removals = mine.filter((edit) => edit.kind === "remove");
  const additions = mine.filter((edit) => edit.kind === "add");

  for (const edit of removals) {
    let found = false;
    groups.forEach((group, i) => {
      if (group.kind === "required") {
        const removed = removeRequired(group.courses, edit.code);
        if (!removed) return;
        found = true;
        const lost = removed.lost ? Math.min(edit.credits, group.credits) : 0;
        credits -= lost;
        groups[i] = {
          ...group,
          courses: removed.items,
          credits: group.credits - lost,
          edited: true,
        };
        return;
      }
      if (!group.rules.some((rule) => rule.courses?.includes(edit.code))) {
        return;
      }
      found = true;
      groups[i] = {
        ...group,
        rules: group.rules.map((rule) =>
          rule.courses?.includes(edit.code)
            ? { ...rule, courses: rule.courses.filter((c) => c !== edit.code) }
            : rule,
        ),
        edited: true,
      };
    });
    if (!found) stale.push(edit);
  }

  for (const edit of additions) {
    // Places are keyed on the catalogue's groups, which removals have copied.
    const at = program.groups.findIndex(
      (group) =>
        placeKey(program, group) === edit.place ||
        (group.kind === "complementary" &&
          group.rules.some(
            (rule) => placeKey(program, group, rule) === edit.place,
          )),
    );
    const original = program.groups[at];
    const group = groups[at];
    if (!original || !group) {
      stale.push(edit);
      continue;
    }
    if (group.kind === "required") {
      credits += edit.credits;
      groups[at] = {
        ...group,
        courses: [...group.courses, edit.code],
        credits: group.credits + edit.credits,
        edited: true,
      };
      continue;
    }
    const rule =
      original.kind === "complementary"
        ? original.rules.findIndex(
            (r) => placeKey(program, original, r) === edit.place,
          )
        : -1;
    groups[at] = {
      ...group,
      rules: group.rules.map((r, i) =>
        i === rule ? { ...r, courses: [...(r.courses ?? []), edit.code] } : r,
      ),
      edited: true,
    };
  }

  // A list the student emptied asks for nothing, and the group's credits come from its other lists.
  groups.forEach((group, i) => {
    if (group.kind !== "complementary" || !group.edited) return;
    groups[i] = {
      ...group,
      rules: group.rules.map((rule) => {
        if (rule.courses?.length !== 0 || rule.match) return rule;
        const { minCredits: _, minCourses: __, ...rest } = rule;
        return rest;
      }),
    };
  });

  return { program: { ...program, groups, credits }, stale };
}
