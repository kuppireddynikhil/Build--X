import { expect, test } from "@playwright/test";

const PROTECTED_ROUTES = [
  "/explore",
  "/projects/new",
  "/projects",
  "/teams",
  "/guidance",
  "/network",
  "/certificates",
  "/events",
  "/notifications",
  "/settings",
];

for (const route of PROTECTED_ROUTES) {
  test(`signed-out visitor on ${route} is redirected to login`, async ({ page }) => {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login/);
  });
}
