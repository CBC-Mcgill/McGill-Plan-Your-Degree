import { expect, test } from "@playwright/test";

test("on a phone the header fits, search fills the screen and the menu reaches every page", async ({
  page,
}) => {
  await page.goto("/courses");
  const width = page.viewportSize()?.width ?? 0;
  const right = await page
    .locator("header")
    .first()
    .evaluate((el) =>
      Math.max(
        ...[el, ...el.querySelectorAll("*")].map(
          (node) => node.getBoundingClientRect().right,
        ),
      ),
    );
  expect(right).toBeLessThanOrEqual(width);

  await page.getByRole("button", { name: "Search courses" }).click();
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect
    .poll(async () => (await palette.boundingBox())?.width)
    .toBe(width);
  await palette.getByRole("button", { name: "Cancel" }).click();
  await expect(palette).toBeHidden();

  await page.getByRole("button", { name: "Menu" }).click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu.getByRole("link")).toHaveText([
    "Browse courses",
    "Plan",
    /Advisor/,
    "Profile",
  ]);
  await menu.getByRole("link", { name: "Plan" }).click();
  await expect(page).toHaveURL("/plan");
  await expect(menu).toBeHidden();
});

test("on a phone one tap opens a tooltip and the next closes it", async ({
  page,
}) => {
  await page.route("https://mcgill.courses/**", (route) => route.abort());
  await page.goto("/courses/comp-251");
  await expect(page.getByRole("link", { name: "See the site" })).toBeVisible();
  const info = page.getByRole("button", { name: /^About / }).first();
  await info.tap();
  await expect(page.getByRole("tooltip")).toBeVisible();
  await info.tap();
  await expect(page.getByRole("tooltip")).toBeHidden();
});
