import { expect, test } from "vitest";
import type { CourseSummary } from "../catalogue/types.ts";
import type {
  ComplementaryGroup,
  Program,
  RequiredGroup,
} from "../programs/types.ts";
import { applyEdits, type ProgramEdit, placeKey } from "./edits.ts";
import { programStanding } from "./progress.ts";
import { buildSnapshot } from "./snapshot.ts";

const required: RequiredGroup = {
  title: "Required Courses",
  kind: "required",
  credits: 9,
  courses: ["NSCI 200", "BIOL 200", { oneOf: ["PSYC 211", "NSCI 201"] }],
};
const listA = { title: "3 credits from", minCredits: 3, courses: ["NSCI 300"] };
const listB = { title: "3 credits from", minCredits: 3, courses: ["NSCI 310"] };
const complementary: ComplementaryGroup = {
  title: "Complementary Courses",
  kind: "complementary",
  credits: 3,
  rules: [listA, listB],
};
const program: Program = {
  id: "neuro",
  name: "Neuroscience",
  degree: "B.Sc.",
  faculty: "Science",
  catalogueYear: "2026-2027",
  source: "https://example.com",
  credits: 12,
  groups: [required, complementary],
};
const at = { program: "neuro", credits: 3 };

test("applyEdits swaps a required course, trims a one-of and adds to a list", () => {
  const edits: ProgramEdit[] = [
    { kind: "remove", code: "NSCI 200", ...at },
    { kind: "remove", code: "NSCI 201", ...at },
    {
      kind: "add",
      code: "BIOL 306",
      place: placeKey(program, required),
      ...at,
    },
    {
      kind: "add",
      code: "NSCI 410",
      place: placeKey(program, complementary, listB),
      ...at,
    },
    { kind: "remove", code: "COMP 250", ...at },
    { kind: "add", code: "COMP 251", place: "gone", ...at },
    { kind: "add", code: "COMP 999", place: "x", ...at, program: "other" },
  ];
  const { program: edited, stale } = applyEdits(program, edits);
  expect(edited.credits).toBe(12);
  expect(edited.groups[0]).toMatchObject({
    credits: 9,
    courses: ["BIOL 200", "PSYC 211", "BIOL 306"],
    edited: true,
  });
  expect(edited.groups[1]).toMatchObject({
    credits: 3,
    rules: [{ courses: ["NSCI 300"] }, { courses: ["NSCI 310", "NSCI 410"] }],
    edited: true,
  });
  expect(stale.map((edit) => edit.code)).toEqual(["COMP 250", "COMP 251"]);
  expect(applyEdits(program, edits.slice(0, 1)).program.credits).toBe(9);
  expect(applyEdits(program, []).program).toBe(program);
});

test("a list the student emptied no longer holds its group back", () => {
  const twoLists: Program = {
    ...program,
    credits: 3,
    groups: [{ ...complementary, rules: [listA, { ...listB, minCredits: 0 }] }],
  };
  const taken = buildSnapshot([
    {
      code: "NSCI 310",
      term: null,
      credits: 3,
      grade: "A",
      status: "completed",
      source: "transcript",
    },
  ]);
  const catalogue = new Map([
    ["NSCI 310", { code: "NSCI 310", credits: 3 } as CourseSummary],
  ]);
  const { program: edited } = applyEdits(twoLists, [
    { kind: "remove", code: "NSCI 300", ...at },
  ]);
  const standing = programStanding(edited, taken, catalogue, null, "counting");
  expect(standing.groups[0]?.satisfied).toBe(true);
});

test("an addition whose group stopped being required no longer applies", () => {
  const edit: ProgramEdit = {
    kind: "add",
    ...at,
    place: placeKey(program, required),
    code: "NSCI 410",
  };
  const regenerated: Program = {
    ...program,
    groups: [{ ...complementary, title: required.title }, complementary],
  };
  const { program: edited, stale } = applyEdits(regenerated, [edit]);
  expect(stale).toEqual([edit]);
  expect(edited.groups[0]?.edited).toBeUndefined();
});
