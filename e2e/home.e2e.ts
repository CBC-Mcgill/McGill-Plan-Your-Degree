import { expect, type Page, test } from "@playwright/test";

const expectNoHorizontalScroll = async (page: Page) => {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
};

const GUIDE = [
  "Upload your transcript",
  "Check what was read, then save",
  "See which courses you can take",
  "Open a course page",
  "View your plan, term by term to graduation",
];

test("landing renders its primary action", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", {
      level: 1,
      name: "Plan your whole McGill degree in one tab",
    }),
  ).toBeVisible();
  await expect(
    main.getByRole("link", { name: "Import your transcript" }).first(),
  ).toHaveAttribute("href", "/profile");
  await expectNoHorizontalScroll(page);

  await main
    .getByRole("button", { name: "Start without a transcript" })
    .click();
  await expect(page).toHaveURL(/\/profile#program$/);
});

test("the landing guide shows each step with its real screenshot", async ({
  page,
}) => {
  await page.goto("/");
  const guide = page.getByRole("region", {
    name: "Five steps from transcript to graduation",
  });
  await expect(guide.getByRole("heading", { level: 3 })).toHaveText(GUIDE);
  for (const name of GUIDE) {
    const step = guide.getByRole("listitem").filter({ hasText: name });
    const screenshot = step.getByRole("img");
    await screenshot.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        screenshot.evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBeGreaterThan(0);
    await expect(screenshot).toHaveAttribute("alt", /\w+ \w+/);
    const source = await screenshot.evaluate(
      (img: HTMLImageElement) => img.currentSrc,
    );
    expect(source).toContain("-desktop.");
    expect((await screenshot.boundingBox())?.width).toBeGreaterThan(700);
  }
});

test("nav links reach their pages", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link")).toHaveText([
    "Browse courses",
    "Plan",
    "Advisor Soon",
    "Profile",
  ]);
  for (const [name, path] of [
    ["Browse courses", "/courses"],
    ["Plan", "/plan"],
    ["Advisor", "/advisor"],
    ["Profile", "/profile"],
  ] as const) {
    await nav.getByRole("link", { name }).click();
    await expect(page).toHaveURL(path);
    await expect(nav.getByRole("link", { name })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expectNoHorizontalScroll(page);
  }
});

test("a returning student keeps the landing without the calls to start", async ({
  page,
}) => {
  await page.addInitScript(
    ([key]) =>
      localStorage.setItem(
        key as string,
        JSON.stringify({
          state: {
            records: [],
            programId: "computer-science-major-bsc",
            plan: [],
          },
          version: 4,
        }),
      ),
    ["plan-your-degree:profile"],
  );
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toContainText(
    "Plan your whole McGill degree",
  );
  await expect(
    main.getByRole("link", { name: "Import your transcript" }),
  ).toHaveCount(0);
  await expect(
    main.getByRole("button", { name: "Start without a transcript" }),
  ).toHaveCount(0);
});

test("the footer's bug report opens GitHub's form with the page filled in", async ({
  page,
}) => {
  await page.goto("/courses?q=comp");
  const link = page.getByRole("contentinfo").getByRole("link", {
    name: /Report a bug/,
  });
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("href", /browser=Mozilla/);
  const url = new URL((await link.getAttribute("href")) ?? "");
  expect(url.pathname).toBe("/CBC-Mcgill/McGill-Plan-Your-Degree/issues/new");
  expect(url.searchParams.get("template")).toBe("bug_report.yml");
  expect(url.searchParams.get("page")).toBe("/courses?q=comp");
});
