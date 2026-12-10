"use client";

import { ChevronLeft, Plus } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertDialog } from "radix-ui";
import {
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { CatalogueError } from "@/components/catalogue-error";
import { CourseCode } from "@/components/course-code";
import { ROW, ROW_LINK, ROW_TITLE } from "@/components/course-row";
import { CreditsLabel } from "@/components/credits-label";
import { NoProfile } from "@/components/no-profile";
import { CourseSearch, type PickState } from "@/components/plan/add-course";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ShowMore } from "@/components/ui/disclosure";
import { ViewTabs } from "@/components/ui/tabs";
import { useCatalogue } from "@/lib/catalogue/client";
import { indexCourses } from "@/lib/catalogue/search";
import { courseSlug } from "@/lib/catalogue/slug";
import type { CourseSummary } from "@/lib/catalogue/types";
import { COPY } from "@/lib/copy";
import { type ProgramEdit, placeKey, sameEdit } from "@/lib/engine/edits";
import { ruleTitle } from "@/lib/engine/next-view";
import type { Catalogue } from "@/lib/engine/snapshot";
import { sentence } from "@/lib/format";
import { useProfileStore } from "@/lib/profile/store";
import { useSnapshot } from "@/lib/profile/use-snapshot";
import { useCatalogueProgram, useEditedProgram } from "@/lib/programs/client";
import { pairOf } from "@/lib/programs/minor";
import type { Program } from "@/lib/programs/types";

const LIST_LIMIT = 12;

/** The visible control named `label`, else the page heading, since each action removes its own row. */
function focusControl(label: string) {
  const target = [
    ...document.querySelectorAll<HTMLElement>(
      `[aria-label="${CSS.escape(label)}"]`,
    ),
  ].find((element) => element.offsetParent !== null);
  (target ?? document.getElementById(HEADING_ID))?.focus();
}
const HEADING_ID = "edit-requirements-heading";
const deleteLabel = (edit: ProgramEdit) =>
  `Delete the ${edit.kind === "add" ? "addition" : "removal"} of ${edit.code}`;
const bone = "rounded-md bg-tint motion-safe:animate-pulse";

/** `/plan/edit`: the student changes the program's course lists to match the version they follow. */
export function EditRequirements() {
  const snapshot = useSnapshot();
  const catalogue = useCatalogue();
  const programId = useProfileStore((state) => state.programId);
  const minorId = useProfileStore((state) => state.minorId);
  const extraMinorId = useProfileStore((state) => state.extraMinorId);
  const main = useCatalogueProgram(programId);
  const second = useCatalogueProgram(minorId);
  const extra = useCatalogueProgram(extraMinorId);

  if (snapshot === null) {
    return (
      <NoProfile
        title={COPY.editRequirements}
        lede="Import your unofficial transcript and pick your program, then change its requirements to match the version you follow."
        sample="plan"
      />
    );
  }
  if (catalogue.status === "error") return <CatalogueError />;
  if (
    snapshot === undefined ||
    catalogue.status !== "ready" ||
    main === undefined ||
    second === undefined ||
    extra === undefined
  ) {
    return <EditSkeleton />;
  }
  if (!main) {
    return (
      <>
        <BackLink />
        <h1>{COPY.editRequirements}</h1>
        <p className="mt-3 text-fg-muted">
          Pick your program on your{" "}
          <Link href="/profile#program" className="font-semibold">
            profile
          </Link>{" "}
          first.
        </p>
      </>
    );
  }
  return (
    <Chosen
      choices={programChoices(main, second, extra)}
      main={main.id}
      catalogue={catalogue.catalogue}
    />
  );
}

function EditSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading your program</span>
      <div aria-hidden>
        <div className={`${bone} h-11 w-72 max-md:max-w-full`} />
        <div className={`${bone} mt-3 h-5 w-[520px] max-md:max-w-full`} />
        <div className={`${bone} mt-8 h-80`} />
      </div>
    </div>
  );
}

/** The program `?program=` names, else the main one. Split out so the search params are read only in the browser, past the loading states the page prerenders. */
function Chosen({
  choices,
  main,
  catalogue,
}: {
  choices: { id: string; label: string }[];
  main: string;
  catalogue: Catalogue;
}) {
  const asked = useSearchParams().get("program");
  const selected = choices.find((choice) => choice.id === asked)?.id ?? main;
  const original = useCatalogueProgram(selected);
  const edited = useEditedProgram(selected);
  const panelId = useId();
  if (!original || !edited) return <EditSkeleton />;
  return (
    <Editor
      key={original.id}
      original={original}
      program={edited.program}
      stale={edited.stale}
      catalogue={catalogue}
      switcher={
        choices.length > 1 && (
          <ViewTabs
            label="Program"
            tabs={choices}
            value={original.id}
            onChange={(id) =>
              window.history.replaceState(
                null,
                "",
                id === main ? window.location.pathname : `?program=${id}`,
              )
            }
            panelId={panelId}
          />
        )
      }
      panelId={panelId}
    />
  );
}

function BackLink() {
  return (
    <Link
      href="/plan"
      className="-ml-1 mb-2 inline-flex min-h-11 items-center gap-1 rounded-md pr-2 font-semibold"
    >
      <ChevronLeft aria-hidden className="size-4" />
      Plan
    </Link>
  );
}

/** The profile's programs, each named for its place in the pair, such as Program and Minor. */
function programChoices(
  main: Program | null | undefined,
  second: Program | null | undefined,
  extra: Program | null | undefined,
): { id: string; label: string }[] {
  const [first, other] = COPY.pair[pairOf(main ?? null, second ?? null)].nouns;
  return [
    main && { id: main.id, label: COPY.capital(first) },
    second && { id: second.id, label: COPY.capital(other) },
    extra && second && { id: extra.id, label: COPY.extraLabel(second) },
  ].filter((choice) => !!choice);
}

function Editor({
  original,
  program,
  stale,
  catalogue,
  switcher,
  panelId,
}: {
  original: Program;
  program: Program;
  stale: readonly ProgramEdit[];
  catalogue: Catalogue;
  /** Tabs for the profile's programs, when it has more than one. */
  switcher: ReactNode;
  panelId: string;
}) {
  const edits = useProfileStore((state) => state.edits);
  const setEdit = useProfileStore((state) => state.setEdit);
  // The control to focus once the edit renders.
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    if (focusNext.current === null) return;
    focusControl(focusNext.current);
    focusNext.current = null;
  });
  const focusLater = (label: string) => {
    focusNext.current = label;
  };
  const mine = edits.filter((edit) => edit.program === program.id);
  const removed = mine.filter(
    (edit) => edit.kind === "remove" && !stale.some((s) => sameEdit(s, edit)),
  );
  const added = (place: string, code: string) =>
    mine.find(
      (edit) =>
        edit.kind === "add" && edit.place === place && edit.code === code,
    );
  const course = (code: string) => catalogue.get(code) ?? stub(code);
  const addLabel = (list: string) => `${COPY.addCourse} to ${list}`;
  const remove = (code: string) => {
    focusLater(`${COPY.undo} removing ${code}`);
    setEdit(
      {
        kind: "remove",
        program: program.id,
        code,
        credits: course(code).credits ?? 0,
      },
      true,
    );
  };

  /** A course of a list: Undo for one the student added, Remove for one the catalogue lists. */
  const row = (place: string, code: string, list: string) => {
    const mineToo = added(place, code);
    return (
      <CourseRow
        key={code}
        course={course(code)}
        note={mineToo ? COPY.addedByYou : undefined}
        action={
          mineToo ? (
            <Button
              variant="secondary"
              aria-label={`${COPY.undo} adding ${code}`}
              onClick={() => {
                focusLater(addLabel(list));
                setEdit(mineToo, false);
              }}
              className="max-lg:h-11"
            >
              {COPY.undo}
            </Button>
          ) : (
            <Button
              variant="secondary"
              aria-label={`Remove ${code}`}
              onClick={() => remove(code)}
              className="max-lg:h-11"
            >
              Remove
            </Button>
          )
        }
      />
    );
  };

  const adder = (place: string, codes: readonly string[], list: string) => (
    <AddToList
      list={list}
      codes={codes}
      catalogue={catalogue}
      onPick={(picked) =>
        setEdit(
          {
            kind: "add",
            program: program.id,
            place,
            code: picked.code,
            credits: picked.credits ?? 0,
          },
          true,
        )
      }
    />
  );

  return (
    <>
      <BackLink />
      <h1 id={HEADING_ID} tabIndex={-1} className="rounded-md">
        {COPY.editRequirements}
      </h1>
      <p className="mt-3 max-w-[40rem] text-pretty text-fg-muted">
        Entered under an older version of {program.name}, or have a substitution
        your advisor approved? Remove and add courses here to match it, and your
        plan follows. Check your edits against your program's PDF or with your
        advisor.
      </p>

      {switcher && (
        // The plan's phone tabs: full width, 44px tall, and two-word labels wrap inside.
        <div className="mt-6 max-md:[&_[role=tab]]:flex-auto max-md:[&_[role=tab]]:leading-tight max-md:[&_[role=tablist]]:w-full max-lg:[&_[role=tab]]:h-10 max-lg:[&_[role=tablist]]:h-11">
          {switcher}
        </div>
      )}

      <div
        className={
          switcher ? "mt-6 flex flex-col gap-6" : "mt-8 flex flex-col gap-6"
        }
        {...(switcher && {
          role: "tabpanel",
          id: panelId,
          "aria-labelledby": `${panelId}-${original.id}`,
        })}
      >
        {removed.length > 0 && (
          <Card title="Removed by you" meta={courseCount(removed.length)}>
            <ul>
              {removed.map((edit) => (
                <CourseRow
                  key={edit.code}
                  course={course(edit.code)}
                  action={
                    <Button
                      variant="secondary"
                      aria-label={`${COPY.undo} removing ${edit.code}`}
                      onClick={() => {
                        focusLater(`Remove ${edit.code}`);
                        setEdit(edit, false);
                      }}
                      className="max-lg:h-11"
                    >
                      {COPY.undo}
                    </Button>
                  }
                />
              ))}
            </ul>
          </Card>
        )}

        {stale.length > 0 && (
          <Card
            title="Edits that no longer apply"
            meta={courseCount(stale.length)}
          >
            <p className="text-fg-muted">
              The catalogue changed, so these courses or the lists they went in
              are gone from {program.name}.
            </p>
            <ul className="mt-2">
              {stale.map((edit, i) => (
                <CourseRow
                  key={`${edit.kind}-${edit.code}-${edit.kind === "add" ? edit.place : ""}`}
                  course={course(edit.code)}
                  note={edit.kind === "add" ? "Added" : "Removed"}
                  action={
                    <Button
                      variant="secondary"
                      aria-label={deleteLabel(edit)}
                      onClick={() => {
                        const next = stale[i + 1] ?? stale[i - 1];
                        focusLater(next ? deleteLabel(next) : HEADING_ID);
                        setEdit(edit, false);
                      }}
                      className="max-lg:h-11"
                    >
                      Delete
                    </Button>
                  }
                />
              ))}
            </ul>
          </Card>
        )}

        {program.groups.map((group, i) => {
          const source = original.groups[i];
          if (!source) return null;
          const meta = (
            <>
              {group.edited && <span className="mr-4">{COPY.editedByYou}</span>}
              {COPY.credits(group.credits)}
            </>
          );
          if (group.kind === "required" && source.kind === "required") {
            const place = placeKey(original, source);
            const codes = group.courses.flatMap((item) =>
              typeof item === "string" ? [item] : item.oneOf,
            );
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: groups can share a title and never reorder
              <Card key={i} title={sentence(group.title)} meta={meta}>
                <Rows
                  rows={group.courses.map((item) =>
                    typeof item === "string" ? (
                      row(place, item, sentence(group.title))
                    ) : (
                      <li
                        key={item.oneOf.join()}
                        className="-mx-5 border-line border-t px-5 pt-3 first:border-t-0"
                      >
                        <p className="pb-1 text-fg-muted">Take one of these</p>
                        <ul>
                          {item.oneOf.map((code) =>
                            row(place, code, sentence(group.title)),
                          )}
                        </ul>
                      </li>
                    ),
                  )}
                />
                {adder(place, codes, sentence(group.title))}
              </Card>
            );
          }
          if (
            group.kind !== "complementary" ||
            source.kind !== "complementary"
          ) {
            return null;
          }
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: groups can share a title and never reorder
            <Card key={i} title={sentence(group.title)} meta={meta}>
              <div className="flex flex-col gap-6">
                {group.rules.map((rule, r) => {
                  const sourceRule = source.rules[r];
                  if (!sourceRule) return null;
                  // A rule that counts by subject or level, or one only a person can check, has no list to edit.
                  if (!sourceRule.courses || sourceRule.unparsed) {
                    return (
                      // biome-ignore lint/suspicious/noArrayIndexKey: rules can share a title and never reorder
                      <p key={r} className="text-fg-muted">
                        {ruleTitle(rule)}
                      </p>
                    );
                  }
                  const place = placeKey(original, source, sourceRule);
                  const codes = rule.courses ?? [];
                  const list = `${sentence(group.title)}, ${ruleTitle(rule)}`;
                  return (
                    // biome-ignore lint/suspicious/noArrayIndexKey: rules can share a title and never reorder
                    <div key={r}>
                      <h3 className="-mx-5 border-line border-b px-5 pb-2 font-semibold">
                        {ruleTitle(rule)}
                      </h3>
                      <Rows
                        rows={codes.map((code) => row(place, code, list))}
                      />
                      {adder(place, codes, list)}
                    </div>
                  );
                })}
              </div>
            </Card>
          );
        })}
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Button asChild>
          <Link href="/plan">Done</Link>
        </Button>
        {mine.length > 0 && <ResetEdits program={program} />}
      </div>
    </>
  );
}

const courseCount = (n: number) => `${n} ${n === 1 ? "course" : "courses"}`;

/** The first rows of a list, and the rest behind Show more. */
function Rows({ rows }: { rows: ReactNode[] }) {
  if (rows.length === 0) {
    return <p className="py-3 text-fg-muted">No courses</p>;
  }
  return (
    <>
      <ul>{rows.slice(0, LIST_LIMIT)}</ul>
      {rows.length > LIST_LIMIT && (
        <ShowMore count={rows.length - LIST_LIMIT}>
          <ul className="border-line border-t">{rows.slice(LIST_LIMIT)}</ul>
        </ShowMore>
      )}
    </>
  );
}

function CourseRow({
  course,
  note,
  action,
}: {
  course: CourseSummary;
  note?: string;
  action: ReactNode;
}) {
  return (
    <li className={`${ROW} items-center max-md:flex-wrap max-md:gap-y-1`}>
      <span className={ROW_TITLE}>
        <Link
          href={`/courses/${courseSlug(course.code)}`}
          prefetch={false}
          className={`${ROW_LINK} max-md:flex-col max-md:gap-0.5`}
        >
          <span className="w-24 shrink-0 font-semibold">
            <CourseCode code={course.code} />
          </span>
          <span
            className="min-w-0 truncate max-lg:whitespace-normal"
            title={course.title}
          >
            {course.title}
          </span>
        </Link>
      </span>
      {note && (
        <span className="shrink-0 text-fg-muted max-md:order-last max-md:basis-full">
          {note}
        </span>
      )}
      <span className="w-22 shrink-0 whitespace-nowrap text-right text-fg-muted tabular-nums max-md:w-auto">
        <CreditsLabel course={course} />
      </span>
      <span className="-my-2 flex shrink-0 justify-end max-md:my-0">
        {action}
      </span>
    </li>
  );
}

/** "Add a course" under a list, which opens a catalogue search. A course already in the list cannot be picked again. */
function AddToList({
  list,
  codes,
  catalogue,
  onPick,
}: {
  /** The list's name, so each button and search says where the course goes. */
  list: string;
  codes: readonly string[];
  catalogue: Catalogue;
  onPick: (course: CourseSummary) => void;
}) {
  const [adding, setAdding] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const searchId = useId();
  const index = useMemo(
    () => (adding ? indexCourses(catalogue.values()) : []),
    [adding, catalogue],
  );
  useEffect(() => {
    if (adding) wrap.current?.querySelector("input")?.focus();
  }, [adding]);

  function close() {
    setAdding(false);
    toggle.current?.focus();
  }

  const stateOf = (course: CourseSummary): PickState => {
    const listed = codes.includes(course.code);
    return {
      status: "available",
      disabled: listed,
      reason: "is already in this list",
      note: listed ? "In this list" : "",
    };
  };

  return (
    <div className="mt-2">
      <Button
        ref={toggle}
        variant="ghost"
        aria-label={`${COPY.addCourse} to ${list}`}
        aria-expanded={adding}
        aria-controls={searchId}
        onClick={() => (adding ? close() : setAdding(true))}
        className="-ml-2 px-2 max-lg:h-11"
      >
        <Plus aria-hidden />
        {COPY.addCourse}
      </Button>
      <div
        ref={wrap}
        id={searchId}
        hidden={!adding}
        className="mt-2 max-w-md max-lg:max-w-none"
      >
        {adding && (
          <CourseSearch
            label={`${COPY.addCourse} to ${list}`}
            placeholder="Search all courses, like NSCI 200"
            index={index}
            stateOf={stateOf}
            onPick={onPick}
            onEscape={close}
          />
        )}
      </div>
    </div>
  );
}

/** Takes back every edit to the program once the student confirms. */
function ResetEdits({ program }: { program: Program }) {
  const resetEdits = useProfileStore((state) => state.resetEdits);
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>
        <Button variant="danger">Reset to the catalogue version</Button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-scrim transition-opacity duration-[120ms] starting:opacity-0 motion-reduce:transition-none" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[32rem] max-w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg bg-bg p-6 shadow-float transition-opacity duration-[120ms] starting:opacity-0 motion-reduce:transition-none">
          <AlertDialog.Title>Reset {program.name}?</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-fg-muted">
            Every course you removed or added goes back to how the 2026-2027
            catalogue lists it.
          </AlertDialog.Description>
          <div className="mt-6 flex justify-end gap-2 max-md:flex-col-reverse max-md:gap-3 max-md:[&>button]:h-11">
            <AlertDialog.Cancel asChild>
              <Button variant="secondary">Cancel</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button variant="danger" onClick={() => resetEdits(program.id)}>
                Reset
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

const stub = (code: string): CourseSummary => ({
  code,
  subject: code.split(" ")[0] ?? code,
  number: code.split(" ")[1] ?? "",
  title: code,
  credits: null,
  offeredBy: null,
  faculty: null,
  terms: [],
  prerequisites: null,
  corequisites: null,
  restrictions: null,
});
