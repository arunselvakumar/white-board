import { expect } from "@playwright/test";

import { createProject } from "../api/projects";
import { unique } from "../api/session";
import { rolesPageTest } from "../helpers/rolesPageTest";
import { ProjectsPage } from "../pages/ProjectsPage";
import { RoleFormPage } from "../pages/RoleFormPage";
import { createRole } from "../api/organization";
import { RolesPage } from "../pages/RolesPage";

rolesPageTest.describe("Role Management", () => {
  rolesPageTest(
    "should show a view-only member just their Project, without Add buttons or admin menus, when their Role only grants Project View",
    { tag: ["@pr"] },
    async ({ owner, newMember }) => {
      const project = await createProject(owner.api);
      const hidden = await createProject(owner.api);
      const member = await newMember({
        grants: { "projects.project": ["read"] },
        projectIds: [project.id],
      });
      const page = await member.page();
      const projectsPage = new ProjectsPage(page);

      await projectsPage.goto();
      await expect(projectsPage.projectCard(project.name)).toBeVisible();
      await expect(projectsPage.projectCard(hidden.name)).toHaveCount(0);
      await expect(projectsPage.addProjectLink).toHaveCount(0);
      await expect(projectsPage.menuLink("Projects")).toBeVisible();
      await expect(projectsPage.menuLink("Dashboard")).toHaveCount(0);
      // Every other area needs its own View (ADR CM-0059).
      await expect(projectsPage.mainMenu.getByRole("link")).toHaveText([
        "Projects",
      ]);

      await page.goto("/app/departments/human-resources");
      await expect(
        page.getByText("You don't have access to Human Resources"),
      ).toBeVisible();
      // A list whose read is refused says so, not "Couldn't load this page".
      await page.goto("/app/masters/suppliers");
      await expect(
        page.getByText("You don't have access to this page"),
      ).toBeVisible();

      await page.goto("/app/staff/roles/new");
      await expect(
        page.getByText("You don't have access to adding Roles"),
      ).toBeVisible();
      await expect(new RoleFormPage(page).saveButton).toHaveCount(0);
    },
  );

  rolesPageTest(
    "should give a member new menus, when the Owner adds a grant to their Role",
    { tag: ["@pr"] },
    async ({ owner, newMember, page: ownerPage }) => {
      const project = await createProject(owner.api);
      const member = await newMember({
        grants: { "projects.project": ["read"] },
        projectIds: [project.id],
      });
      const memberPage = await member.page();
      const roleCard = memberPage
        .getByRole("main")
        .getByRole("link", { name: /^Role Management/ });
      await memberPage.goto("/app/departments/human-resources");
      await expect(
        memberPage.getByText("You don't have access to Human Resources"),
      ).toBeVisible();

      const roleForm = new RoleFormPage(ownerPage, member.roleId);
      await roleForm.goto();
      await roleForm.permission("View", "Role Management").check();
      await roleForm.saveButton.click();
      await expect(ownerPage).toHaveURL("/app/staff/roles");

      await memberPage.reload();
      await expect(roleCard).toBeVisible();
    },
  );

  rolesPageTest(
    "should say to ask the Owner, when a member's Role opens nothing",
    async ({ newMember }) => {
      const member = await newMember({ roleName: "Labour" });
      const page = await member.page();
      await page.goto("/app/projects");
      await expect(page).toHaveURL("/app/no-access");
      await expect(
        page.getByText("Your Role doesn't open anything yet"),
      ).toBeVisible();
      await expect(
        page.getByText("Your Role does not open any menu yet."),
      ).toBeVisible();
    },
  );

  rolesPageTest(
    "should bring a list and its menu entry to a member without a reload, when the Owner grants it after they were refused",
    async ({ newMember, page: ownerPage }) => {
      const member = await newMember({
        grants: { "masters.tags": ["read"] },
      });
      const page = await member.page();
      const shell = new ProjectsPage(page);
      await page.goto("/app/masters/suppliers");
      await expect(
        page.getByText("You don't have access to this page"),
      ).toBeVisible();
      await expect(shell.menuLink("Suppliers")).toHaveCount(0);

      const roleForm = new RoleFormPage(ownerPage, member.roleId);
      await roleForm.goto();
      await roleForm.permission("View", "Supplier").check();
      await roleForm.permission("View", "Tags").uncheck();
      await roleForm.saveButton.click();
      await expect(ownerPage).toHaveURL("/app/staff/roles");

      // Tags is refused now, which makes the menu read the Role again.
      await shell.menuLink("Tags").click();
      await expect(page).toHaveURL("/app/masters/tags");
      await expect(
        page.getByText("You don't have access to this page"),
      ).toBeVisible();
      await expect(shell.menuLink("Tags")).toHaveCount(0);
      await shell.menuLink("Suppliers").click();
      await expect(page.getByText("No Suppliers yet")).toBeVisible();
    },
  );

  rolesPageTest(
    "should show Materials with only their tabs, when a member may read just Purchase Orders",
    async ({ owner, newMember }) => {
      const project = await createProject(owner.api);
      const member = await newMember({
        grants: {
          "projects.project": ["read"],
          "procurement.purchase_orders": ["read"],
        },
        projectIds: [project.id],
      });
      const page = await member.page();
      await page.goto(`/app/projects/${project.id}/materials`);
      await expect(page).toHaveURL(/\/materials\/purchase-orders$/);
      const menu = page.getByRole("navigation", { name: "Project" });
      await expect(
        menu.getByRole("list", { name: "Materials" }).getByRole("link"),
      ).toHaveText(["Purchase Orders"]);
      await expect(menu.getByRole("link", { name: "Payments" })).toHaveCount(0);
    },
  );

  rolesPageTest(
    "should add a Role with the ticked permissions, when the Owner duplicates a seed Role and edits the copy",
    async ({ rolesPage, page }) => {
      await rolesPage.goto();
      await rolesPage.rowAction("Store Keeper", "Duplicate");
      await rolesPage
        .role("Store Keeper (copy)")
        .getByRole("link", { name: "Store Keeper (copy)" })
        .click();

      const roleForm = new RoleFormPage(page);
      const name = unique("Store Keeper North");
      await roleForm.roleNameField.fill(name);
      await roleForm.permission("Add", "Project").check();
      await roleForm.saveButton.click();
      await expect(page).toHaveURL(rolesPage.url);
      await expect(rolesPage.role(name)).toBeVisible();
      await rolesPage.role(name).getByRole("link", { name }).click();
      await expect(roleForm.permission("Add", "Project")).toBeChecked();
    },
  );

  rolesPageTest(
    "should remove an unused custom Role, when the Owner deletes it",
    async ({ owner, page }) => {
      const role = await createRole(
        owner.api,
        { "projects.project": ["read"] },
        unique("Temporary access"),
      );
      const roles = new RolesPage(page);
      await roles.goto();
      await roles.rowAction(role.name, "Delete");
      await roles.alertDialog.getByRole("button", { name: /Delete/ }).click();
      await expect(roles.role(role.name)).toHaveCount(0);
    },
  );
});
