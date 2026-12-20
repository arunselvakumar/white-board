import { expect } from "@playwright/test";

import { createProject } from "../api/projects";
import { unique } from "../api/session";
import { rolesPageTest } from "../helpers/rolesPageTest";
import { ProjectActivityPage } from "../pages/ProjectActivityPage";
import { ProjectFormPage } from "../pages/ProjectFormPage";
import { ProjectsPage } from "../pages/ProjectsPage";
import { RoleFormPage } from "../pages/RoleFormPage";
import { createRole } from "../api/organization";
import { RolesPage } from "../pages/RolesPage";

rolesPageTest.describe("Role Management", () => {
  rolesPageTest(
    "should show a view-only member just their Project, without Add or Edit buttons or admin menus, when their Role only grants Project View",
    { tag: ["@pr"] },
    async ({ owner, newMember, page: ownerPage }) => {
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
      await projectsPage.optionsButton(project.name).click();
      await expect(projectsPage.optionItems).toHaveText(["Pin to top"]);
      await page.keyboard.press("Escape");
      await expect(projectsPage.addProjectLink).toHaveCount(0);
      await expect(projectsPage.menuLink("Projects")).toBeVisible();
      await expect(projectsPage.menuLink("Dashboard")).toHaveCount(0);
      // Human Resources, under Departments, shows for everyone; Office
      // Staff and Role Management need Team Members or Role Management
      // Read (ADR CM-0036, ADR CM-0046).
      await projectsPage.mainMenu
        .getByRole("button", { name: "Show Departments list" })
        .click();
      await projectsPage.menuLink("Human Resources").click();
      await expect(page).toHaveURL("/app/departments/human-resources");
      const staff = page.getByRole("main").getByRole("region", {
        name: "Staff",
      });
      await expect(
        staff.getByRole("link", { name: /^Employees/ }),
      ).toBeVisible();
      await expect(staff.getByRole("link", { name: /^Vendor/ })).toBeVisible();
      await expect(
        staff.getByRole("link", { name: /^Office Staff/ }),
      ).toHaveCount(0);
      await expect(
        staff.getByRole("link", { name: /^Role Management/ }),
      ).toHaveCount(0);

      await page.goto("/app/staff/roles/new");
      await expect(
        page.getByText("You don't have access to adding Roles"),
      ).toBeVisible();
      await expect(new RoleFormPage(page).saveButton).toHaveCount(0);

      // The Project's header, then its forms opened by address.
      const activity = new ProjectActivityPage(page, project.id);
      await activity.goto();
      await expect(activity.projectOptionsButton).toBeVisible();
      await expect(activity.editLink).toHaveCount(0);
      const newProject = new ProjectFormPage(page);
      await newProject.goto();
      await expect(
        page.getByText("You don't have access to adding Projects"),
      ).toBeVisible();
      await expect(newProject.nameField).toHaveCount(0);
      const editProject = new ProjectFormPage(page, project.id);
      await editProject.goto();
      await expect(
        page.getByText("You don't have access to editing this Project"),
      ).toBeVisible();
      await expect(editProject.nameField).toHaveCount(0);

      // The same locators find the buttons for the Owner.
      const ownerProjects = new ProjectsPage(ownerPage);
      await ownerProjects.goto();
      await expect(ownerProjects.addProjectLink).toBeVisible();
      const ownerActivity = new ProjectActivityPage(ownerPage, project.id);
      await ownerActivity.goto();
      await expect(ownerActivity.editLink).toBeVisible();
    },
  );

  rolesPageTest(
    "should offer New Project and a Project's Edit, when a member's Role grants Project Add and Edit",
    async ({ owner, newMember }) => {
      const project = await createProject(owner.api);
      const member = await newMember({
        grants: { "projects.project": ["read", "create", "update"] },
        projectIds: [project.id],
      });
      const page = await member.page();
      const projectsPage = new ProjectsPage(page);

      await projectsPage.goto();
      await projectsPage.optionsButton(project.name).click();
      await expect(projectsPage.optionItems).toHaveText([
        "Pin to top",
        "Edit",
        "Change colour",
        "Hide modules",
      ]);
      await projectsPage.menuItem("Edit").click();
      const editProject = new ProjectFormPage(page, project.id);
      await expect(page).toHaveURL(editProject.url);
      await expect(editProject.nameField).toHaveValue(project.name);
      await expect(
        new ProjectActivityPage(page, project.id).editLink,
      ).toBeVisible();

      await projectsPage.goto();
      await projectsPage.addProjectLink.click();
      const newProject = new ProjectFormPage(page);
      await expect(page).toHaveURL(newProject.url);
      await expect(newProject.nameField).toBeVisible();
    },
  );

  rolesPageTest(
    "should show an empty Projects home without Add your first Project, when a view-only member is on no Project",
    async ({ newMember }) => {
      const member = await newMember({
        grants: { "projects.project": ["read"] },
      });
      const projectsPage = new ProjectsPage(await member.page());
      await projectsPage.goto();
      await expect(projectsPage.emptyState).toBeVisible();
      await expect(projectsPage.addProjectLink).toHaveCount(0);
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
        memberPage.getByRole("main").getByRole("link", { name: /^Employees/ }),
      ).toBeVisible();
      await expect(roleCard).toHaveCount(0);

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
