import type { ProgramEdit } from "../engine/edits.ts";

export type Season = "Fall" | "Winter" | "Summer";

/** Winter 2027 is year 2027. */
export interface Term {
  season: Season;
  year: number;
}

export const COURSE_STATUSES = [
  "completed",
  "in-progress",
  "failed",
  "withdrawn",
  "deferred",
  "transfer",
  "exemption",
  "waived",
] as const;

export type CourseStatus = (typeof COURSE_STATUSES)[number];

export interface CourseRecord {
  /** Logical catalogue code: ECSE 458D1 on a transcript becomes ECSE 458. */
  code: string;
  /** The multi-term part, such as "D1". Absent for single-term courses and for records that stand for the whole course. */
  part?: string;
  term: Term | null;
  credits: number | null;
  grade: string | null;
  status: CourseStatus;
  source: "transcript" | "manual";
}

export interface PlannedTerm {
  term: Term;
  courses: string[];
}

export type Plan = PlannedTerm[];

/** How the student started at McGill: a Quebec CEGEP diploma (DEC) in U1, or the U0 Foundation year. */
export type EntryRoute = "cegep" | "foundation";

/** True when the transcript's previous education line names a Quebec CEGEP, such as "Quebec CEGEP/IB". */
export const isCegep = (previousEducation: string | null) =>
  /cegep/i.test(previousEducation ?? "");

/** Everything a student keeps locally. */
export interface Profile {
  records: CourseRecord[];
  programId: string | null;
  /** A second program taken alongside the program: a minor, a second major, the other half of a joint honours, or a B.Sc. Liberal breadth component. Its credits sit inside the degree's total. The name stays so saved profiles load. */
  minorId: string | null;
  /** A minor beside the program and the second program. Set only with a second program. */
  extraMinorId: string | null;
  entry: EntryRoute | null;
  /** Lump-sum credits from the transcript's advanced standing, on top of the course records. 0 to 60. */
  advancedStanding: number;
  /** Total credits the degree needs, only when the student or the transcript states them. Null means the default for the program and entry. */
  creditsRequired: number | null;
  startTerm: Term | null;
  graduationTerm: Term | null;
  plan: Plan;
  /** Credits per term before the planner warns. */
  creditLimit: number;
  /** ISO time of the last transcript import. */
  importedAt: string | null;
  /** Rules the crawler could not read that the student marked as checked, as `checkKey` builds them. Keys of a program the profile no longer uses stay and do no harm. */
  checked: string[];
  /** Courses the student listed under a rule the crawler could not read, an adviser-approval rule or the replace group's rule, by `checkKey`, in the order added. Their status still comes from the records and the plan. */
  assigned: Record<string, string[]>;
  /** Changes the student made to their programs' requirements, in the order made. */
  edits: ProgramEdit[];
}

const SEASON_ORDER: Record<Season, number> = { Winter: 0, Summer: 1, Fall: 2 };
export const SEASONS: Season[] = ["Winter", "Summer", "Fall"];

/** Strips the multi-term suffix: ECSE 458D1, ECSE 458N2 and COMP 361D1 become ECSE 458, ECSE 458 and COMP 361. */
export function logicalCode(code: string): string {
  return code.replace(/^(.+ \d{3})[DJN]\d$/, "$1");
}

/** The multi-term suffix: ECSE 458D1 gives "D1", COMP 250 gives undefined. */
export function partOf(code: string): string | undefined {
  return /^.+ \d{3}([DJN]\d)$/.exec(code)?.[1];
}

/** What a record is called on screen: ECSE 458D1 for a part, the plain code otherwise. */
export const recordLabel = (record: Pick<CourseRecord, "code" | "part">) =>
  record.code + (record.part ?? "");

/** A number that sorts terms chronologically: Winter, Summer, Fall within a year. */
export function termKey(term: Term): number {
  return term.year * 3 + SEASON_ORDER[term.season];
}

export function compareTerms(a: Term, b: Term): number {
  return termKey(a) - termKey(b);
}

export function termFromKey(key: number): Term {
  return {
    season: SEASONS[key % 3] ?? "Winter",
    year: Math.floor(key / 3),
  };
}

/** How a done course counts, from the record that counts most. A waiver is one the student declared, so it never reads as a Minerva exemption. */
const DONE_ORDER = [
  "completed",
  "transfer",
  "exemption",
  "waived",
] as const satisfies readonly CourseStatus[];

/** Done means it counts for prerequisites: completed, transfer, exemption, or waived. */
export function isDone(status: CourseStatus): boolean {
  return (DONE_ORDER as readonly CourseStatus[]).includes(status);
}

/** The status word a done course shows: Completed, or transfer, exemption or waived when no record says completed. */
export function doneStatus(
  records: readonly CourseRecord[],
  code: string,
): CourseStatus | undefined {
  return DONE_ORDER.find((status) =>
    records.some((r) => r.code === code && r.status === status),
  );
}

export type MarkedStatus = "completed" | "in-progress";

/** A record "Mark as" writes: taken or taking by hand, with no credits stated. Earlier versions wrote taken ones with no term. */
export const isMarked = (
  r: CourseRecord,
): r is CourseRecord & { status: MarkedStatus } =>
  r.source === "manual" &&
  r.credits === null &&
  (r.status === "completed" || r.status === "in-progress");

/** An exemption or a waiver is done but gives no credit. */
export function earnsCredit(status: CourseStatus): boolean {
  return status === "completed" || status === "transfer";
}
