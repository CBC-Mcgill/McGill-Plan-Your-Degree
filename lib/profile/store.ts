"use client";

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import {
  createJSONStorage,
  persist,
  type StateStorage,
} from "zustand/middleware";
import { type ProgramEdit, sameEdit } from "../engine/edits.ts";
import { forgetRecentCourses } from "../recent-courses.ts";
import type { Transcript, TranscriptCourse } from "../transcript/parse.ts";
import { migrateProfile, PROFILE_VERSION } from "./file.ts";
import { PROFILE_STORAGE_KEY } from "./first-paint.ts";
import {
  type CourseRecord,
  compareTerms,
  isCegep,
  isMarked,
  logicalCode,
  type MarkedStatus,
  type Plan,
  type Profile,
  partOf,
  type Term,
  termKey,
} from "./types.ts";

// An earlier version stored its own state under this key, so clear it once.
try {
  localStorage.removeItem("plan-your-degree:seen");
} catch {
  // Blocked storage, or running on the server.
}

/** True while the last save to the browser's storage failed, so the profile only lives in memory. */
export const useSaveStatus = create<{ failed: boolean }>(() => ({
  failed: false,
}));

/** localStorage that survives being blocked or full: the profile stays in memory and the failure shows in `useSaveStatus`. */
const storage: StateStorage = {
  getItem: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key, value) => {
    try {
      localStorage.setItem(key, value);
      useSaveStatus.setState({ failed: false });
    } catch {
      useSaveStatus.setState({ failed: true });
    }
  },
  removeItem: (key) => {
    try {
      localStorage.removeItem(key);
    } catch {
      // Nothing is stored, so there is nothing to remove.
    }
  },
};

export interface ProfileActions {
  /** Replaces the earlier transcript records, keeps manual ones, and starts the profile at the earliest term. A CEGEP transcript sets the entry, any other leaves it as it is. */
  applyTranscript: (transcript: Transcript, programId?: string) => void;
  /** Replaces the record with the same code, part and term, if any. */
  addCourse: (record: Omit<CourseRecord, "source">) => void;
  /** Removes every record of the course, or only the records of one part of a multi-term course. */
  removeCourse: (code: string, part?: string) => void;
  setProgram: (programId: string | null) => void;
  setSeconds: (seconds: Pick<Profile, "minorId" | "extraMinorId">) => void;
  setBackground: (
    background: Partial<
      Pick<Profile, "entry" | "advancedStanding" | "creditsRequired">
    >,
  ) => void;
  setTerms: (
    terms: Partial<Pick<Profile, "startTerm" | "graduationTerm">>,
  ) => void;
  setCreditLimit: (creditLimit: number) => void;
  /** Marks a rule from `checkKey` as checked by the student, or takes the mark back. */
  setChecked: (key: string, checked: boolean) => void;
  /** Marks a course as waived by the student, or takes the mark back. The course's other records stay. */
  setWaived: (code: string, waived: boolean) => void;
  /** Adds a record with no credits stated for a course the student says they took or are taking in the term, or removes only that record. */
  setMarked: (
    code: string,
    term: Term | null,
    status: MarkedStatus,
    marked: boolean,
  ) => void;
  /** Replaces the courses listed under a rule from `checkKey`. An empty list drops the key. */
  setAssigned: (key: string, codes: string[]) => void;
  /** Adds an edit to a program's requirements, or takes it back. */
  setEdit: (edit: ProgramEdit, on: boolean) => void;
  /** Takes back every edit to the program, so it follows the catalogue again. */
  resetEdits: (programId: string) => void;
  /** A course sits in one term at most, so adding it again moves it. */
  addToPlan: (term: Term, code: string) => void;
  removeFromPlan: (term: Term, code: string) => void;
  moveInPlan: (code: string, from: Term, to: Term) => void;
  /** Replaces everything, for an imported file that parseProfileFile accepted. */
  loadProfile: (profile: Profile) => void;
  /** Deletes all local data. */
  reset: () => void;
}

export type ProfileState = Profile & ProfileActions;

const initial: Profile = {
  records: [],
  programId: null,
  minorId: null,
  extraMinorId: null,
  entry: null,
  advancedStanding: 0,
  creditsRequired: null,
  startTerm: null,
  graduationTerm: null,
  plan: [],
  creditLimit: 17,
  importedAt: null,
  checked: [],
  assigned: {},
  edits: [],
};

/** The record a transcript line becomes. */
export const recordFromLine = (c: TranscriptCourse): CourseRecord => ({
  code: logicalCode(c.code),
  part: partOf(c.code),
  term: c.term,
  credits: c.credits,
  grade: c.grade,
  status: c.status,
  source: "transcript",
});

const sameTerm = (a: Term | null, b: Term | null) =>
  a === null || b === null ? a === b : termKey(a) === termKey(b);

/** Drops the course from one term, or from every term when none is given. */
function take(plan: Plan, code: string, from?: Term): Plan {
  return plan
    .map((entry) =>
      from && !sameTerm(entry.term, from)
        ? entry
        : { ...entry, courses: entry.courses.filter((c) => c !== code) },
    )
    .filter((entry) => entry.courses.length > 0);
}

function put(plan: Plan, term: Term, code: string): Plan {
  const rest = take(plan, code);
  const entry = rest.find((e) => sameTerm(e.term, term));
  const next = entry
    ? rest.map((e) =>
        e === entry ? { ...e, courses: [...e.courses, code] } : e,
      )
    : [...rest, { term, courses: [code] }];
  return next.sort((a, b) => compareTerms(a.term, b.term));
}

export const useProfileStore = create<ProfileState>()(
  persist(
    (set, get, api) => ({
      ...initial,
      applyTranscript: (transcript, programId) =>
        set((state) => {
          const terms = transcript.courses.flatMap((c) => c.term ?? []);
          const earliest = terms.sort(compareTerms)[0];
          return {
            records: [
              ...state.records.filter((r) => r.source === "manual"),
              ...transcript.courses.map(recordFromLine),
            ],
            programId: programId ?? state.programId,
            entry: isCegep(transcript.previousEducation)
              ? "cegep"
              : state.entry,
            advancedStanding: transcript.advancedStanding,
            creditsRequired:
              transcript.creditsRequired ?? state.creditsRequired,
            startTerm: earliest ?? state.startTerm,
            importedAt: new Date().toISOString(),
          };
        }),
      addCourse: (record) =>
        set((state) => ({
          records: [
            ...state.records.filter(
              (r) =>
                !(
                  r.code === record.code &&
                  r.part === record.part &&
                  sameTerm(r.term, record.term)
                ),
            ),
            { ...record, source: "manual" },
          ],
        })),
      removeCourse: (code, part) =>
        set((state) => ({
          records: state.records.filter(
            (r) => r.code !== code || (part !== undefined && r.part !== part),
          ),
        })),
      setProgram: (programId) => set({ programId }),
      setSeconds: (seconds) => set(seconds),
      setBackground: (background) => set(background),
      setTerms: (terms) => set(terms),
      setCreditLimit: (creditLimit) => set({ creditLimit }),
      setChecked: (key, checked) =>
        set((state) => ({
          checked: [
            ...state.checked.filter((k) => k !== key),
            ...(checked ? [key] : []),
          ],
        })),
      setWaived: (code, waived) =>
        set((state) => ({
          records: [
            ...state.records.filter(
              (r) => !(r.code === code && r.status === "waived"),
            ),
            ...(waived
              ? [
                  {
                    code,
                    term: null,
                    credits: null,
                    grade: null,
                    status: "waived" as const,
                    source: "manual" as const,
                  },
                ]
              : []),
          ],
        })),
      setMarked: (code, term, status, marked) =>
        set((state) => ({
          records: [
            ...state.records.filter(
              (r) =>
                !(
                  r.code === code &&
                  isMarked(r) &&
                  r.status === status &&
                  sameTerm(r.term, term)
                ),
            ),
            ...(marked
              ? [
                  {
                    code,
                    term,
                    credits: null,
                    grade: null,
                    status,
                    source: "manual" as const,
                  },
                ]
              : []),
          ],
        })),
      setAssigned: (key, codes) =>
        set((state) => ({
          assigned: Object.fromEntries([
            ...Object.entries(state.assigned).filter(([k]) => k !== key),
            ...(codes.length > 0 ? [[key, codes]] : []),
          ]),
        })),
      setEdit: (edit, on) =>
        set((state) => ({
          edits: [
            ...state.edits.filter((e) => !sameEdit(e, edit)),
            ...(on ? [edit] : []),
          ],
        })),
      resetEdits: (programId) =>
        set((state) => ({
          edits: state.edits.filter((e) => e.program !== programId),
        })),
      addToPlan: (term, code) =>
        set((state) => ({ plan: put(state.plan, term, code) })),
      removeFromPlan: (term, code) =>
        set((state) => ({ plan: take(state.plan, code, term) })),
      moveInPlan: (code, from, to) => {
        const planned = get().plan.some(
          (e) => sameTerm(e.term, from) && e.courses.includes(code),
        );
        if (planned) set((state) => ({ plan: put(state.plan, to, code) }));
      },
      loadProfile: (profile) => set(profile),
      reset: () => {
        set(initial);
        // Storage is missing when the browser blocks it, and then there is nothing to clear.
        api.persist?.clearStorage();
        forgetRecentCourses();
      },
    }),
    {
      name: PROFILE_STORAGE_KEY,
      version: PROFILE_VERSION,
      storage: createJSONStorage(() => storage),
      migrate: (persisted, version) =>
        migrateProfile(persisted, version) as ProfileState,
      merge: (persisted, current) => ({
        ...current,
        ...initial,
        ...(persisted as Partial<Profile> | undefined),
      }),
    },
  ),
);

// Each tab writes its whole profile, so take other tabs' edits and resets before this tab writes again.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === PROFILE_STORAGE_KEY || event.key === null) {
      void useProfileStore.persist.rehydrate();
    }
  });
}

/**
 * False on the server and during hydration, true after. Render nothing profile-specific until it is true.
 * The store reads localStorage as soon as this module loads, so reading it earlier would not match the server HTML.
 */
export function useProfileHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
