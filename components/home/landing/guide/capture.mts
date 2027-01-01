import { join } from "node:path";
import {
  type Browser,
  chromium,
  type Locator,
  type Page,
} from "@playwright/test";

const url = process.argv[2] ?? "http://localhost:3000";
const today = new Date("2027-01-15T12:00:00");
const transcript = "lib/transcript/fixtures/landing-guide.pdf";

const plan = {
  "Fall 2027": ["ECSE 308", "ECSE 335", "ECSE 458", "PHIL 343"],
  "Winter 2028": ["ECSE 325", "ECSE 444", "FACC 400", "MGCR 331"],
};

interface Screen {
  name: "desktop" | "phone";
  width: number;
  margin: number;
  reviewHeight: number;
}

const screens: Screen[] = [
  { name: "desktop", width: 1024, margin: 8, reviewHeight: 697 },
  { name: "phone", width: 390, margin: 0, reviewHeight: 784 },
];

const TALL = 2400;
const PADDING = 24;
const CARD_TITLE_TO_EDGE = 28;

async function openApp(browser: Browser, screen: Screen): Promise<Page> {
  const context = await browser.newContext({
    baseURL: url,
    viewport: { width: screen.width, height: TALL },
    deviceScaleFactor: 2,
    hasTouch: screen.name === "phone",
    isMobile: screen.name === "phone",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(today);
  await blockOtherSites(page);
  await allowRatings(page);
  return page;
}

async function blockOtherSites(page: Page) {
  const { origin } = new URL(url);
  await page.route(
    (target) => target.protocol.startsWith("http") && target.origin !== origin,
    (route) => route.abort(),
  );
}

async function allowRatings(page: Page) {
  await page.route("https://mcgill.courses/api/**", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), "access-control-allow-origin": "*" },
    });
  });
}

async function topOf(locator: Locator): Promise<number> {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`Not on screen: ${locator}`);
  return box.y;
}

async function bottomOf(locator: Locator): Promise<number> {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`Not on screen: ${locator}`);
  return box.y + box.height;
}

async function capture(
  page: Page,
  screen: Screen,
  step: string,
  top: number,
  bottom: number,
) {
  const path = join(import.meta.dirname, `${step}-${screen.name}.webp`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path,
    type: "webp",
    quality: 90,
    animations: "disabled",
    clip: {
      x: screen.margin,
      y: Math.round(top),
      width: screen.width - 2 * screen.margin,
      height: Math.round(bottom - top),
    },
  });
  console.log(path);
}

async function captureUpload(page: Page, screen: Screen) {
  await page.goto("/profile");
  const title = page.getByRole("heading", { level: 1 });
  const privacy = page.getByText("never uploaded");
  await capture(
    page,
    screen,
    "upload",
    (await topOf(title)) - PADDING,
    (await bottomOf(privacy)) + PADDING,
  );
}

async function captureReview(page: Page, screen: Screen) {
  await page.locator('input[accept*="pdf"]').setInputFiles(transcript);
  const title = page.getByRole("heading", { name: "Check your transcript" });
  await title.waitFor();
  await page.getByText("Automated Program Analysis").waitFor();
  await page
    .getByRole("combobox", { name: "Expected graduation" })
    .selectOption({ label: "Winter 2028" });
  await page.setViewportSize({
    width: screen.width,
    height: screen.reviewHeight,
  });
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    window.scrollTo(0, 0);
  });
  await capture(
    page,
    screen,
    "review",
    (await topOf(title)) - PADDING,
    screen.reviewHeight,
  );
  await page.setViewportSize({ width: screen.width, height: TALL });
  await page.getByRole("button", { name: "Save to my profile" }).click();
  await page.waitForURL("**/plan");
}

async function captureNext(page: Page, screen: Screen) {
  await page.goto("/plan?req=required-computer-engineering-courses");
  const title = page.getByRole("heading", {
    name: "Required computer engineering courses",
  });
  const end =
    screen.name === "phone"
      ? page.getByRole("heading", { name: /^Not open in/ })
      : page.getByRole("listitem").filter({ hasText: "ECSE 210" });
  await capture(
    page,
    screen,
    "next",
    (await topOf(title)) - CARD_TITLE_TO_EDGE,
    await topOf(end),
  );
}

async function captureCourse(page: Page, screen: Screen) {
  await page.goto("/courses/ecse-335");
  await page.getByText("of 5").first().waitFor();
  const code = page.getByRole("main").getByText("ECSE 335").first();
  const end = page.getByRole("region", {
    name: screen.name === "phone" ? /^About$/ : /^Unlocks/,
  });
  await capture(
    page,
    screen,
    "course",
    (await topOf(code)) - PADDING,
    (await bottomOf(end)) + PADDING / 2,
  );
}

async function fillPlan(page: Page) {
  await page.goto("/plan?view=terms");
  for (const [term, codes] of Object.entries(plan)) {
    await page.getByRole("tab", { name: new RegExp(`^${term}`) }).click();
    for (const code of codes) {
      await page
        .getByRole("combobox", { name: `Add a course to ${term}` })
        .fill(code);
      await page.getByRole("option", { name: new RegExp(code) }).click();
      await page
        .getByRole("list", { name: "Planned courses" })
        .getByText(code.split(" ")[1] ?? code)
        .first()
        .waitFor();
    }
  }
}

async function capturePlan(page: Page, screen: Screen) {
  await fillPlan(page);
  await page.goto("/plan?view=terms");
  const path = page.getByRole("heading", { name: "Your path" });
  const planned = page.getByRole("list", { name: "Planned courses" });
  await planned.waitFor();
  const graduation = page.getByText("Expected Winter 2028");
  const end = screen.name === "phone" ? planned : graduation;
  await capture(
    page,
    screen,
    "plan",
    (await topOf(path)) - CARD_TITLE_TO_EDGE,
    (await bottomOf(end)) + (screen.name === "phone" ? 0 : PADDING),
  );
}

const browser = await chromium.launch();
for (const screen of screens) {
  const page = await openApp(browser, screen);
  await captureUpload(page, screen);
  await captureReview(page, screen);
  await captureNext(page, screen);
  await captureCourse(page, screen);
  await capturePlan(page, screen);
  await page.context().close();
}
await browser.close();
