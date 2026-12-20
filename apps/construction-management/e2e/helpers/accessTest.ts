import { expect, type Page } from "@playwright/test";

import { projectTest } from "./projectTest";

/**
 * Tests of what a Role shows (ADR CM-0059): buttons and links that add or
 * change something are hidden when the Role can't use them.
 */
export const accessTest = projectTest;

/** The first words of every control that adds, changes or removes something. */
const WRITES =
  /^(Actions for|Activate|Add|Assign|Cancel payment|Clear day|Copy yesterday|Deactivate|Delete|Disable|Edit|Enable|Import|Invite|Make default|Mark|Override|Pay|Remove|Rename|Replace|Save|Send|Set|Take|Transfer|Upload)\b/;

/**
 * Buttons and links on the page that change something, without Edit in a
 * Project's header: that one follows `projects.project`, not the page.
 */
export function writeControls(page: Page) {
  const main = page.getByRole("main");
  const projectEdit = 'header a[href^="/app/projects/"][href$="/edit"]';
  return main
    .getByRole("button", { name: WRITES })
    .or(main.getByRole("link", { name: WRITES }))
    .and(page.locator(`:not(${projectEdit})`));
}

/**
 * Opens `path` for a member who may only view it: `shows` is there, and
 * nothing on the page changes anything. `opens` runs first, for a page whose
 * records are behind a tab.
 */
export async function expectViewOnly(
  page: Page,
  path: string,
  shows: string | RegExp,
  opens?: () => Promise<void>,
) {
  await page.goto(path);
  await opens?.();
  await expect(
    page.getByRole("main").getByText(shows).first(),
    `${path} shows ${String(shows)}`,
  ).toBeVisible();
  await expect(writeControls(page), `${path} changes nothing`).toHaveCount(0);
}

/** Opens `path` by its address, for a member whose Role leaves it out. */
export async function expectNoAccess(page: Page, path: string, what: string) {
  await page.goto(path);
  await expect(
    page.getByText(`You don't have access to ${what}`),
  ).toBeVisible();
  await expect(writeControls(page)).toHaveCount(0);
}
