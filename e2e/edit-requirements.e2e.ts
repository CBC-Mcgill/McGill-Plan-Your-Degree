import { expect, test } from "@playwright/test";
import { seedNeuroscience } from "./neuroscience.ts";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-09T12:00:00"));
});

test("a student swaps a required course for their older version and resets it", async ({
  page,
}) => {
  await seedNeuroscience(page);
  await page.goto("/plan");
  await page.getByRole("link", { name: "Edit requirements" }).click();
  await expect(
    page.getByRole("heading", { name: "Edit requirements", level: 1 }),
  ).toBeVisible();

  const required = page.getByRole("region", { name: "Required courses" });
  await required.getByRole("button", { name: "Remove NSCI 300" }).click();
  const undo = page.getByRole("button", { name: "Undo removing NSCI 300" });
  await expect(undo).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    required.getByRole("button", { name: "Remove NSCI 300" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await required
    .getByRole("button", { name: "Add a course to Required courses" })
    .click();
  await page
    .getByRole("combobox", { name: "Add a course to Required courses" })
    .fill("NSCI 410");
  await page.keyboard.press("Enter");
  await expect(required).toContainText("Added by you");
  await expect(required).toContainText("Edited by you");
  await expect(
    page
      .getByRole("region", { name: "Removed by you" })
      .getByRole("button", { name: "Undo removing NSCI 300" }),
  ).toBeVisible();

  await page.reload();
  await expect(required.getByText("NSCI 410")).toBeVisible();
  await page.getByRole("link", { name: "Done" }).click();
  const pane = page.getByRole("tabpanel").getByRole("region", {
    name: "Required courses",
  });
  await expect(pane).toContainText("Edited by you");
  await expect(pane).toContainText("NSCI 410");
  await expect(pane).not.toContainText("NSCI 300");

  await page.getByRole("link", { name: "Edited by you" }).click();
  await page
    .getByRole("button", { name: "Reset to the catalogue version" })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Reset" })
    .click();
  await expect(
    required.getByRole("button", { name: "Remove NSCI 300" }),
  ).toBeVisible();
  await expect(required).not.toContainText("NSCI 410");
  await expect(
    page.getByRole("region", { name: "Removed by you" }),
  ).toHaveCount(0);
});

test("a student edits their minor from the program tabs", async ({ page }) => {
  await seedNeuroscience(page, "psychology-minor-bsc");
  await page.goto("/plan/edit");
  await page.getByRole("tab", { name: "Minor" }).click();
  await expect(page).toHaveURL(/program=psychology-minor-bsc/);
  await expect(page.getByRole("tabpanel")).toContainText("PSYC 211");
  const list =
    "Add a course to Complementary courses, 3 or 6 credits selected from the following";
  await page.getByRole("button", { name: list }).click();
  await page.getByRole("combobox", { name: list }).fill("NSCI 201");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("tabpanel")).toContainText("Added by you");

  await page.getByRole("link", { name: "Done" }).click();
  await page.getByRole("tab", { name: /Psychology minor/ }).click();
  await page.getByRole("link", { name: "Edited by you" }).click();
  await expect(page.getByRole("tab", { name: "Minor" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});
