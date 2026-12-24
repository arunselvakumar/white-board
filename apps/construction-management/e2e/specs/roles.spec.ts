import { expect } from "@playwright/test";

import { createEmployee } from "../api/labour";
import { createProject } from "../api/projects";
import { unique } from "../api/session";
import { rolesPageTest } from "../helpers/rolesPageTest";
import { EmployeesPage } from "../pages/EmployeesPage";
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
      // Every other area needs its own View (ADR CM-0059).
      await expect(projectsPage.mainMenu.getByRole("link")).toHaveText([
        "Projects",
      ]);

      await page.goto("/app/departments/human-resources");
      await expect(
        page.getByText("You don't have access to Human Resources"),
      ).toBeVisible();
      // A list the Role refuses says so, not "Couldn't load this page".
      await page.goto("/app/masters/suppliers");
      await expect(
        page.getByText("You don't have access to Suppliers"),
      ).toBeVisible();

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
    "should open on HRMS without Projects in the menu, when a member's Role is HRMS Staff",
    async ({ newMember }) => {
      const member = await newMember({ roleName: "HRMS Staff" });
      const page = await member.page();
      const projectsPage = new ProjectsPage(page);
      await page.goto("/app");
      await expect(page).toHaveURL("/app/hrms");
      await page.goto("/app/departments");
      await expect(projectsPage.mainMenu.getByRole("link")).toHaveText([
        "Departments",
      ]);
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
      // A department is off until it is switched on (ADR CM-0072).
      await roleForm.departmentSwitch("Human Resources").click();
      await roleForm.permission("View", "Role Management").check();
      await expect(roleForm.menuPreview).toContainText("Role Management");
      await roleForm.saveButton.click();
      await expect(ownerPage).toHaveURL("/app/staff/roles");

      await memberPage.reload();
      await expect(roleCard).toBeVisible();

      // Switched off again, it is hidden though its tick is kept.
      await roleForm.goto();
      await roleForm.departmentSwitch("Human Resources").click();
      await expect(roleForm.matrix).toContainText(
        "Off. Hidden completely. Your 1 tick comes back if you turn it on.",
      );
      await roleForm.saveButton.click();
      await expect(ownerPage).toHaveURL("/app/staff/roles");
      await memberPage.reload();
      await expect(
        memberPage.getByText("You don't have access to Human Resources"),
      ).toBeVisible();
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
        grants: { "masters.tags": ["read"], "masters.contractors": ["read"] },
      });
      const page = await member.page();
      const shell = new ProjectsPage(page);
      await page.goto("/app/masters/suppliers");
      await expect(
        page.getByText("You don't have access to Suppliers"),
      ).toBeVisible();
      await expect(await shell.searchedMenuLink("Suppliers")).toHaveCount(0);

      const roleForm = new RoleFormPage(ownerPage, member.roleId);
      await roleForm.goto();
      await roleForm.permission("View", "Supplier").check();
      await roleForm.permission("View", "Contractors").uncheck();
      await roleForm.saveButton.click();
      await expect(ownerPage).toHaveURL("/app/staff/roles");

      // Contractors is refused now, which makes the menu read the Role again.
      await (await shell.searchedMenuLink("Contractors")).click();
      await expect(
        page.getByText("You don't have access to Contractors"),
      ).toBeVisible();
      await expect(await shell.searchedMenuLink("Contractors")).toHaveCount(0);
      await (await shell.searchedMenuLink("Suppliers")).click();
      await expect(page.getByText("No Suppliers yet")).toBeVisible();

      // Tags leaves the refusal to its read, which does the same.
      await roleForm.goto();
      await roleForm.permission("View", "Tags").uncheck();
      await roleForm.saveButton.click();
      await expect(ownerPage).toHaveURL("/app/staff/roles");
      await (await shell.searchedMenuLink("Tags")).click();
      await expect(page).toHaveURL("/app/masters/tags");
      await expect(
        page.getByText("You don't have access to this page"),
      ).toBeVisible();
      await expect(await shell.searchedMenuLink("Tags")).toHaveCount(0);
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
    "should add a Role under the Department its Add Role was clicked on, and return to it open",
    async ({ rolesPage, page }) => {
      await rolesPage.goto();
      // Closed Departments name their Roles; an empty one is listed too (ADR CM-0069).
      await expect(rolesPage.department("Project and Execution")).toContainText(
        "Labour, Site Engineer",
      );
      await expect(rolesPage.department("Marketing")).toContainText(
        "No Roles yet",
      );
      await expect(rolesPage.roles).toHaveCount(0);

      await rolesPage.departmentAddRoleLink("Marketing").click();
      const roleForm = new RoleFormPage(page);
      await expect(page).toHaveURL(/\/app\/staff\/roles\/new\?department=/);
      await expect(roleForm.departmentSelect).toContainText("Marketing");

      const name = unique("Field Executive");
      await roleForm.roleNameField.fill(name);
      await roleForm.saveButton.click();
      await expect(page).toHaveURL(rolesPage.url);
      await expect(rolesPage.departmentToggle("Marketing")).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      await expect(rolesPage.roles).toHaveCount(1);
      await expect(rolesPage.role(name)).toContainText("New");

      // Search opens what it finds, whichever Department it is under.
      await rolesPage.searchField.fill("engineer");
      await expect(rolesPage.role("Site Engineer")).toBeVisible();
      await expect(rolesPage.role("Structural Engineer")).toBeVisible();
      await expect(rolesPage.department("Marketing")).toHaveCount(0);
    },
  );

  rolesPageTest(
    "should mark an added Role New only until the list is left, and show an edited one under its new Department",
    async ({ owner, rolesPage, page }) => {
      await rolesPage.goto();
      await rolesPage.departmentAddRoleLink("Marketing").click();
      const roleForm = new RoleFormPage(page);
      const name = unique("Field Executive");
      await roleForm.roleNameField.fill(name);
      await roleForm.saveButton.click();
      await expect(rolesPage.role(name)).toContainText("New");

      await rolesPage.role(name).getByRole("link", { name }).click();
      await expect(roleForm.roleNameField).toHaveValue(name);
      await roleForm.departmentSelect.click();
      await page.getByRole("option", { name: "Human Resources" }).click();
      await roleForm.saveButton.click();

      await expect(page).toHaveURL(rolesPage.url);
      const moved = rolesPage
        .department("Human Resources")
        .getByRole("listitem")
        .filter({ hasText: name });
      await expect(moved).toBeInViewport();
      await expect(moved).not.toContainText("New");
      await expect(rolesPage.department("Marketing")).toContainText(
        "No Roles under Marketing yet.",
      );
      // Its empty departments show as off, but nobody switched them off.
      const { items } = await owner.api.get<{
        items: { name: string; offDepartments: string[] }[];
      }>("/api/construction/organization/roles");
      expect(items.find((item) => item.name === name)?.offDepartments).toEqual(
        [],
      );
    },
  );

  rolesPageTest(
    "should keep what was typed on Add Role, when the Departments cannot be read",
    async ({ rolesPage, page }) => {
      await page.route(
        "**/api/construction/organization/departments",
        (route) =>
          route.fulfill({
            status: 403,
            json: { code: "PERMISSION_DENIED", message: "Refused" },
          }),
      );
      await page.goto(
        "/app/staff/roles/new?department=00000000-0000-4000-8000-000000000000",
      );
      const roleForm = new RoleFormPage(page);
      const name = unique("Field Executive");
      await roleForm.roleNameField.fill(name);
      await expect(
        page.getByText("Your departments did not load"),
      ).toBeVisible();
      await expect(roleForm.roleNameField).toHaveValue(name);
      await roleForm.saveButton.click();

      await expect(page).toHaveURL(rolesPage.url);
      await expect(rolesPage.role(name)).toBeVisible();
    },
  );

  rolesPageTest(
    "should start Add Role with no Department, when it is opened from the top of the page",
    async ({ rolesPage, page }) => {
      await rolesPage.goto();
      await rolesPage.addRoleLink.click();
      await expect(page).toHaveURL("/app/staff/roles/new");
      await expect(new RoleFormPage(page).departmentSelect).toContainText(
        "No department",
      );
    },
  );

  rolesPageTest(
    "should add a Role with the ticked permissions, when the Owner duplicates a seed Role and edits the copy",
    async ({ rolesPage, page }) => {
      await rolesPage.goto();
      await rolesPage.departmentToggle("No department").click();
      await rolesPage.rowAction("Store Keeper", "Duplicate");

      // Duplicate opens Add Role filled in from Store Keeper; nothing is saved yet (ADR CM-0066).
      const roleForm = new RoleFormPage(page);
      await expect(page).toHaveURL(/\/app\/staff\/roles\/new\?from=/);
      await expect(roleForm.roleNameField).toHaveValue("Store Keeper copy");
      await expect(roleForm.permission("View", "Project")).toBeChecked();
      await expect(roleForm.permission("Add", "Project")).not.toBeChecked();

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
      await roles.departmentToggle("No department").click();
      await roles.rowAction(role.name, "Delete");
      await roles.alertDialog.getByRole("button", { name: /Delete/ }).click();
      await expect(roles.role(role.name)).toHaveCount(0);
    },
  );

  rolesPageTest(
    "should show the Owner Role as able to do everything, with no way to change, copy or delete it",
    async ({ rolesPage, page }) => {
      await rolesPage.goto();
      // The Owner's Employee is on it (ADR CM-0062 §3).
      await rolesPage.departmentToggle("Management").click();
      const owner = rolesPage
        .department("Management")
        .getByRole("listitem")
        .filter({ hasText: "Owner" });
      await expect(owner).toContainText("1 Employee");
      await page.getByRole("button", { name: "Actions for Owner" }).click();
      await expect(page.getByRole("menuitem")).toHaveText(["View"]);
      await rolesPage.menuItem("View").click();
      await expect(
        page.getByText("The Owner can do everything."),
      ).toBeVisible();
      await expect(new RoleFormPage(page).roleNameField).not.toBeEditable();
      await expect(rolesPage.button("Save")).toHaveCount(0);
    },
  );

  rolesPageTest(
    "should list everyone on a Role with their other Roles, when the Owner clicks its Employee count",
    async ({ owner, page, rolesPage }) => {
      const department = "Project and Execution";
      const site = await createRole(owner.api, {}, unique("Site"), department);
      const safety = await createRole(owner.api, {}, unique("Safety"));
      const project = await createProject(owner.api);
      const main = await createEmployee(owner.api, {
        projectId: project.id,
        name: unique("Priya Nair"),
        role: site.name,
      });
      const besides = await createEmployee(owner.api, {
        projectId: null,
        name: unique("Imran Sheikh"),
        role: safety.name,
        otherRoles: [site.name],
      });
      await owner.api.post(
        `/api/construction/labour/employees/${besides.id}/deactivate`,
      );

      await rolesPage.goto();
      await rolesPage.departmentToggle(department).click();
      const count = rolesPage.employeeCountButton(site.name);
      await expect(count).toHaveText("2 Employees");
      await count.click();
      const panel = rolesPage.employeesPanel(site.name);
      await expect(panel).toContainText(`${department} · 2 Employees`);
      const people = panel.getByRole("listitem");
      await expect(people).toHaveCount(2);
      await expect(people.filter({ hasText: main.name })).toContainText(
        project.name,
      );
      const second = people.filter({ hasText: besides.name });
      await expect(second).toContainText("Inactive");
      await expect(second).toContainText("No Project");
      await expect(second).toContainText(`Main role: ${safety.name}`);

      await panel.getByRole("searchbox").fill(main.name);
      await expect(people).toHaveCount(1);
      await panel.getByRole("searchbox").fill("nobody at all");
      await expect(panel).toContainText("No one on this Role matches");
      // The next search waits for its own answer before it says so again.
      const answers: (() => void)[] = [];
      const held = new Promise<void>((resolve) => {
        answers.push(resolve);
      });
      await page.route(/\/labour\/employees\?.*q=/, async (route) => {
        await held;
        await route.continue();
      });
      await panel.getByRole("searchbox").fill(besides.name);
      await expect(panel.getByText("Loading Employees")).toBeAttached();
      await expect(panel).not.toContainText("No one on this Role matches");
      for (const answer of answers) answer();
      await expect(people).toHaveCount(1);
      await page.unrouteAll({ behavior: "wait" });
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
      await expect(count).toBeFocused();

      // The same people on the Employees list, with the Role chosen there.
      await count.click();
      await panel.getByRole("link", { name: "Open in Employees" }).click();
      const employees = new EmployeesPage(page);
      await expect(employees.roleFilter).toContainText(site.name);
      await expect(employees.row(main.name)).toBeVisible();
      await expect(employees.row(besides.name)).toBeVisible();
      await expect(employees.table.getByRole("row")).toHaveCount(3);

      // And from the Role's own page, to one person's.
      const form = new RoleFormPage(page, site.id);
      await form.goto();
      await page.getByRole("button", { name: "2 Employees" }).click();
      await expect(panel.getByRole("link", { name: "Edit Role" })).toHaveCount(
        0,
      );
      await people.filter({ hasText: main.name }).getByRole("link").click();
      await expect(page).toHaveURL(`/app/staff/employees/${main.id}`);
    },
  );

  rolesPageTest(
    "should list the rest of a Role's Employees, when the Owner clicks Load more",
    async ({ owner, page, rolesPage }) => {
      const role = await createRole(owner.api, {}, unique("Mason"));
      for (let index = 0; index < 26; index += 1)
        await createEmployee(owner.api, { projectId: null, role: role.name });
      await rolesPage.goto();
      await rolesPage.departmentToggle("No department").click();
      await rolesPage.employeeCountButton(role.name).click();
      const panel = rolesPage.employeesPanel(role.name);
      await expect(panel.getByRole("listitem")).toHaveCount(25);
      await panel.getByRole("button", { name: "Load more" }).click();
      await expect(panel.getByRole("listitem")).toHaveCount(26);
      await expect(
        panel.getByRole("button", { name: "Load more" }),
      ).toHaveCount(0);

      // The menu's Employees drops the Role, and starts from the first page.
      await panel.getByRole("link", { name: "Open in Employees" }).click();
      const employees = new EmployeesPage(page);
      const rows = employees.table.getByRole("row");
      await expect(rows).toHaveCount(26);
      await employees.button("Next").click();
      await expect(rows).toHaveCount(2);
      await employees.link("Employees").click();
      await expect(page).toHaveURL(employees.url);
      await expect(employees.roleFilter).toContainText("All Roles");
      await expect(rows).toHaveCount(26);
      await expect(employees.button("Previous")).toBeDisabled();

      // An id that is none is no filter.
      await page.goto(`${employees.url}?roleId=${"-".repeat(36)}`);
      await expect(employees.roleFilter).toContainText("All Roles");
      await expect(rows).toHaveCount(26);
    },
  );

  rolesPageTest(
    "should show how many are on a Role but not who, when a member may not read Employees",
    async ({ owner, newMember }) => {
      const role = await createRole(owner.api, {}, unique("Mason"));
      await createEmployee(owner.api, { projectId: null, role: role.name });
      const member = await newMember({
        grants: { "organization.roles": ["read"] },
      });
      const roles = new RolesPage(await member.page());
      await roles.goto();
      await roles.departmentToggle("No department").click();
      await expect(roles.role(role.name)).toContainText("1 Employee");
      await expect(roles.employeeCountButton(role.name)).toHaveCount(0);
    },
  );
});
