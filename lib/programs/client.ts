"use client";

import { useMemo, useSyncExternalStore } from "react";
import { applyEdits, type EditedProgram } from "../engine/edits.ts";
import { useProfileStore } from "../profile/store.ts";
import type { Program, ProgramSummary } from "./types.ts";

export type ProgramIndexState =
  | { status: "loading" | "error" }
  | { status: "ready"; programs: ProgramSummary[] };

const LOADING: ProgramIndexState = { status: "loading" };

/** Null is a program that does not exist or could not be fetched. */
const programs = new Map<string, Program | null>();
const requested = new Set<string>();
let index: ProgramIndexState = LOADING;
let indexRequested = false;
const listeners = new Set<() => void>();

function publish() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function loadProgram(id: string) {
  if (requested.has(id)) return;
  requested.add(id);
  fetch(`/programs/${id}`)
    .then((response) =>
      response.ok ? (response.json() as Promise<Program>) : null,
    )
    .catch(() => null)
    .then((program) => {
      programs.set(id, program);
      publish();
    });
}

function loadIndex() {
  if (indexRequested) return;
  indexRequested = true;
  fetch("/programs.json")
    .then((response) => {
      if (!response.ok)
        throw new Error(`Program list failed: ${response.status}`);
      return response.json() as Promise<ProgramSummary[]>;
    })
    .then((list): ProgramIndexState => ({ status: "ready", programs: list }))
    .catch((): ProgramIndexState => ({ status: "error" }))
    .then((next) => {
      index = next;
      publish();
    });
}

/** A program with the student's edits to it. It is undefined while loading and null when the id is empty or unknown. */
export function useProgram(
  programId: string | null,
): Program | null | undefined {
  const edited = useEditedProgram(programId);
  return edited ? edited.program : edited;
}

/** The program with the student's edits, and the edits that no longer apply to it. */
export function useEditedProgram(
  programId: string | null,
): EditedProgram | null | undefined {
  const program = useCatalogueProgram(programId);
  const edits = useProfileStore((state) => state.edits);
  return useMemo(
    () => (program ? applyEdits(program, edits) : program),
    [program, edits],
  );
}

/** A program with its requirements as the catalogue states them, fetched once per page load. It is undefined while loading and null when the id is empty or unknown. */
export function useCatalogueProgram(
  programId: string | null,
): Program | null | undefined {
  return useSyncExternalStore(
    (listener) => {
      const unsubscribe = subscribe(listener);
      if (programId) loadProgram(programId);
      return unsubscribe;
    },
    () => (programId ? programs.get(programId) : null),
    () => (programId ? undefined : null),
  );
}

/** The second program, then the extra minor. Undefined while either loads. */
export function useSeconds(): Program[] | undefined {
  const minor = useProgram(useProfileStore((state) => state.minorId));
  const extra = useProgram(useProfileStore((state) => state.extraMinorId));
  return useMemo(
    () =>
      minor === undefined || extra === undefined
        ? undefined
        : [minor, extra].filter((program) => program !== null),
    [minor, extra],
  );
}

/** Every program's name, degree and faculty, fetched when the first component asks for it. */
export function useProgramIndex(): ProgramIndexState {
  return useSyncExternalStore(
    (listener) => {
      const unsubscribe = subscribe(listener);
      loadIndex();
      return unsubscribe;
    },
    () => index,
    () => LOADING,
  );
}
