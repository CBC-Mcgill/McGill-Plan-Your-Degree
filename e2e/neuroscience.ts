import type { Page } from "@playwright/test";

/** A Neuroscience Major student in U2, with one required course done, and a minor when `minorId` names one. */
export async function seedNeuroscience(
  page: Page,
  minorId: string | null = null,
) {
  await page.addInitScript(
    ([key, state]) => {
      if (localStorage.getItem(key as string)) return;
      localStorage.setItem(
        key as string,
        JSON.stringify({ state, version: 1 }),
      );
    },
    [
      "plan-your-degree:profile",
      {
        records: [
          {
            code: "BIOL 200",
            term: { season: "Fall", year: 2025 },
            credits: 3,
            grade: "A",
            status: "completed",
            source: "transcript",
          },
        ],
        programId: "neuroscience-major-bsc",
        minorId,
        startTerm: { season: "Fall", year: 2025 },
        graduationTerm: { season: "Winter", year: 2028 },
        plan: [],
        creditLimit: 17,
        importedAt: null,
      },
    ],
  );
}
