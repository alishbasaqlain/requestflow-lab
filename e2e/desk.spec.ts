import { test, expect } from "@playwright/test";
for (const width of [1366, 390]) {
  test("staff and client handoff at " + width, async ({ page, browser }) => {
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize({ width, height: 920 });
    await page.goto("/");
    await expect(
      page.getByText("Reminder queued", { exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: "test-results/desk-" + width + ".png",
      fullPage: true,
    });
    const fits = async () =>
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
    await fits();
    await button("Try client view").click();
    await expect(page.getByText("Fieldwork Studio")).toHaveCount(0);
    await button("Submit sample").click();
    await expect(page.getByText("In review", { exact: true })).toBeVisible();
    await fits();
    await button("Return to desk").click();
    await expect(page.getByText(/Reminder cancelled/)).toBeVisible();
    await button("Approve").click();
    await expect(page.getByText("All documents approved")).toBeVisible();
    await page.reload();
    await expect(page.getByText("All documents approved")).toBeVisible();
    await button("Activity").click();
    await expect(
      page.getByText("Bookkeeper approved Merchant statement."),
    ).toBeVisible();
    await fits();
    const other = await browser.newPage();
    await other.goto("http://127.0.0.1:3184");
    await expect(
      other.getByText("Reminder queued", { exact: true }),
    ).toBeVisible();
    await other.close();
    await button("Reset demo").click();
    await button("Restore samples").click();
    await button("Preview email").click();
    await expect(page.locator("pre")).toContainText("Merchant statement");
    await button("Simulate delivery now").click();
    await expect(
      page.getByText("Simulated delivery", { exact: true }),
    ).toBeVisible();
    await fits();
    expect(errors).toEqual([]);
  });
}
test("filter, search, return a sample and handle an empty result", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^In review/ }).click();
  await page.getByRole("button", { name: "Return Bank statement" }).click();
  await expect(
    page.getByText("No matching clients.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByRole("searchbox").fill("finch");
  await expect(page.locator(".customer")).toHaveCount(1);
  await expect(page.locator("#detail")).toContainText("Missing");
});
