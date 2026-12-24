import { expect } from "@playwright/test";

import { createEmployee, createVendor } from "../api/labour";
import { createContractor, createSupplier } from "../api/masters";
import { createRole } from "../api/organization";
import { resourcesPageTest } from "../helpers/resourcesPageTest";
import { EmployeePage } from "../pages/EmployeePage";
import { ProjectActivityPage } from "../pages/ProjectActivityPage";
import { ProjectsPage } from "../pages/ProjectsPage";

resourcesPageTest.describe("Project Teams", () => {
  resourcesPageTest(
    "should let a Site Engineer who signs in see the Project, when the Owner adds them on the Site Engineer tab",
    async ({ resourcesPage, project, newMember }) => {
      const member = await newMember({ roleName: "Site Engineer" });
      const memberPage = await member.page();
      const memberProjects = new ProjectsPage(memberPage);
      await memberProjects.goto();
      await expect(memberProjects.projectCard(project.name)).toHaveCount(0);

      // Their Projects are their sign-in's (ADR CM-0055 §4, CM-0062 §1).
      await resourcesPage.goto();
      await resourcesPage.addEmployees(
        [member.name],
        undefined,
        "Site Engineer",
      );
      await expect(resourcesPage.section("Site Engineer")).toContainText(
        member.name,
      );
      await resourcesPage.roleTab("Labour").click();
      await expect(resourcesPage.section("Labour")).toContainText(
        "No Labour on this Project",
      );

      await memberProjects.goto();
      await expect(memberProjects.projectCard(project.name)).toBeVisible();
    },
  );

  resourcesPageTest(
    "should give a Role the Company added under Project and Execution its own tab, when the Owner opens Teams",
    { tag: ["@mobile"] },
    async ({ resourcesPage, owner, page }) => {
      const role = await createRole(
        owner.api,
        {},
        "Safety Engineer",
        "Project and Execution",
      );
      const [safety, labour] = await Promise.all([
        createEmployee(owner.api, { projectId: null, role: role.name }),
        createEmployee(owner.api, { projectId: null }),
      ]);

      await resourcesPage.goto();
      // Empty Roles have a tab too; Other has none until someone is under it.
      await expect(resourcesPage.roleTab("Safety Engineer")).toContainText("0");
      await expect(resourcesPage.roleTab("Other")).toHaveCount(0);
      await resourcesPage.roleTab("Safety Engineer").click();
      await resourcesPage.button("Add Safety Engineer").click();
      await expect(
        resourcesPage.dialog.getByRole("checkbox", {
          name: new RegExp(safety.name),
        }),
      ).toBeVisible();
      await expect(
        resourcesPage.dialog.getByRole("checkbox", {
          name: new RegExp(labour.name),
        }),
      ).toHaveCount(0);
      await resourcesPage.dialog
        .getByRole("button", { name: "Cancel" })
        .click();

      await resourcesPage.addEmployees([safety.name], undefined, role.name);
      await expect(resourcesPage.roleTab("Safety Engineer")).toContainText("1");
      await expect(page).toHaveURL(new RegExp(`[?&]role=${role.id}`));

      // The address keeps the tab.
      await page.reload();
      await expect(resourcesPage.section("Safety Engineer")).toContainText(
        safety.name,
      );
      await expect(resourcesPage.roleTab("Safety Engineer")).toBeInViewport({
        ratio: 1,
      });
      await resourcesPage.tab("Vendors").click();
      await expect(resourcesPage.section("Vendors")).toBeVisible();
      await expect(page).toHaveURL(/[?&]tab=vendors/);
    },
  );

  resourcesPageTest(
    "should add everyone listed, when the Owner ticks Select all on a Role's tab",
    async ({ resourcesPage, owner }) => {
      const names = ["Ajay Arya", "Anup Murmu", "Babulal Mandi"];
      await Promise.all([
        ...names.map((name) =>
          createEmployee(owner.api, { projectId: null, name }),
        ),
        ...["Site One", "Site Two"].map((name) =>
          createEmployee(owner.api, {
            projectId: null,
            name,
            role: "Site Engineer",
          }),
        ),
      ]);
      const { dialog } = resourcesPage;
      const selectAll = dialog.getByRole("checkbox", { name: /^Select all/ });
      const employee = (name: string) =>
        dialog.getByRole("checkbox", { name: new RegExp(name) });

      await resourcesPage.goto();
      await resourcesPage.roleTab("Labour").click();
      await resourcesPage.button("Add Labour").click();
      await selectAll.check();
      for (const name of names) await expect(employee(name)).toBeChecked();
      await expect(dialog).toContainText("3 selected");

      await employee("Anup Murmu").uncheck();
      await expect(selectAll).toBeChecked({ indeterminate: true });
      await selectAll.click();
      await expect(dialog).toContainText("3 selected");

      // While searching it changes only the Employees listed.
      await dialog.getByRole("searchbox").fill("Ajay");
      await expect(employee("Babulal Mandi")).toHaveCount(0);
      await selectAll.uncheck();
      await expect(dialog).toContainText("2 selected");
      await dialog.getByRole("searchbox").fill("");
      await expect(employee("Ajay Arya")).not.toBeChecked();
      await expect(employee("Babulal Mandi")).toBeChecked();

      await selectAll.click();
      await dialog.getByRole("button", { name: "Add 3 Employees" }).click();
      await dialog.waitFor({ state: "hidden" });
      await expect(resourcesPage.roleTab("Labour")).toContainText("3");

      await resourcesPage.roleTab("Site Engineer").click();
      await resourcesPage.button("Add Site Engineer").click();
      await selectAll.check();
      await dialog.getByRole("button", { name: "Add 2 Employees" }).click();
      await dialog.waitFor({ state: "hidden" });
      await expect(resourcesPage.roleTab("Site Engineer")).toContainText("2");
    },
  );

  resourcesPageTest(
    "should put every party listed on the Project, when the Owner ticks Select all in a party's Edit pop-up",
    async ({ resourcesPage, project, owner }) => {
      await Promise.all([
        createContractor(owner.api, {
          name: "Asha Builders",
          projectIds: [project.id],
        }),
        createContractor(owner.api, { name: "Bala Works" }),
        createContractor(owner.api, { name: "Chitra Civil" }),
        ...["Supplier One", "Supplier Two"].map((name) =>
          createSupplier(owner.api, { name }),
        ),
        ...["Vendor One", "Vendor Two"].map((name) =>
          createVendor(owner.api, { name }),
        ),
      ]);
      const { dialog } = resourcesPage;
      const selectAll = dialog.getByRole("checkbox", { name: /^Select all/ });
      const save = async () => {
        await dialog.getByRole("button", { name: "Save" }).click();
        await dialog.waitFor({ state: "hidden" });
      };

      await resourcesPage.goto();
      await resourcesPage.tab("Contractors").click();
      await resourcesPage.editButton("Contractors").click();
      // Asha Builders is on the Project already.
      await expect(selectAll).toBeChecked({ indeterminate: true });
      await selectAll.click();
      await expect(dialog).toContainText("3 selected");
      // While searching it changes only the parties listed.
      await dialog.getByRole("searchbox").fill("Bala");
      await selectAll.uncheck();
      await expect(dialog).toContainText("2 selected");
      await save();
      await expect(resourcesPage.tab("Contractors")).toContainText("2");
      const contractors = resourcesPage.section("Contractors");
      await expect(contractors).toContainText("Asha Builders");
      await expect(contractors).toContainText("Chitra Civil");
      await expect(contractors).not.toContainText("Bala Works");

      for (const party of ["Suppliers", "Vendors"] as const) {
        await resourcesPage.tab(party).click();
        await resourcesPage.editButton(party).click();
        await selectAll.check();
        await save();
        await expect(resourcesPage.tab(party)).toContainText("2");
      }
    },
  );

  resourcesPageTest(
    "should hold an Add to 500 and lock the list while it saves, when the Owner ticks more Employees than that",
    async ({ resourcesPage, page }) => {
      // Creating 501 Employees would take minutes, so the lists are made up.
      const option = (name: string) => ({
        id: crypto.randomUUID(),
        name,
        employeeCode: null,
        role: { id: crypto.randomUUID(), name: "Labour" },
        additionalRoles: [],
        labourCategory: null,
        joiningDate: "2026-01-01",
      });
      const first = Array.from({ length: 500 }, (_, index) =>
        option(`Worker ${String(index + 1).padStart(3, "0")}`),
      );
      const last = option("Zoya Khan");
      await page.route(/\/resources\/employees\/options\?/, (route) => {
        const searching = new URL(route.request().url()).searchParams.has(
          "search",
        );
        return route.fulfill({
          json: searching
            ? { items: [last], hasMore: false }
            : { items: first, hasMore: true },
        });
      });
      let adds = 0;
      let answer: () => void = () => undefined;
      const answered = new Promise<void>((resolve) => {
        answer = resolve;
      });
      await page.route(/\/resources\/employees$/, async (route) => {
        if (route.request().method() !== "POST") return route.fallback();
        adds += 1;
        await answered;
        return route.abort();
      });
      const { dialog } = resourcesPage;
      const selectAll = dialog.getByRole("checkbox", { name: /^Select all/ });
      const worker = dialog.getByRole("checkbox", { name: "Worker 001" });

      await resourcesPage.goto();
      await resourcesPage.button("Add Employees").click();
      await dialog.getByRole("searchbox").fill("Zoya");
      await dialog.getByRole("checkbox", { name: "Zoya Khan" }).check();
      await dialog.getByRole("searchbox").fill("");
      await expect(worker).toBeVisible();
      await selectAll.check();
      await expect(dialog).toContainText("501 selected");
      await expect(dialog).toContainText("Untick 1 to continue");
      await dialog.getByRole("button", { name: "Add 501 Employees" }).click();
      await expect(dialog).toContainText("501 selected");
      expect(adds).toBe(0);

      await worker.uncheck();
      await expect(dialog).not.toContainText("Untick 1 to continue");
      await dialog.getByRole("button", { name: "Add 500 Employees" }).click();
      await expect(selectAll).toBeDisabled();
      await expect(worker).toBeDisabled();
      answer();
      await expect(selectAll).toBeEnabled();
      await expect(dialog).toContainText("500 selected");
      expect(adds).toBe(1);
    },
  );

  resourcesPageTest(
    "should show an Employee with their Role in both Activity feeds, when the Owner adds them on the Project's Teams",
    { tag: ["@pr"] },
    async ({ resourcesPage, project, owner, page }) => {
      const employee = await createEmployee(owner.api, {
        projectId: null,
        role: "Site Engineer",
      });

      await resourcesPage.goto();
      await resourcesPage.addEmployees(
        [employee.name],
        "Slab work",
        "Site Engineer",
      );
      await resourcesPage.roleTab("All").click();
      const everyone = resourcesPage.section("Employees");
      await expect(everyone).toContainText(employee.name);
      await expect(everyone).toContainText("Site Engineer");

      const projectActivity = new ProjectActivityPage(page, project.id);
      await projectActivity.goto();
      const today = projectActivity.day("Today");
      await expect(today).toContainText(`added ${employee.name}`);
      await expect(today).toContainText("Slab work");

      const employeePage = new EmployeePage(page, employee.id);
      await employeePage.goto();
      await employeePage.tab("Activity").click();
      await expect(page).toHaveURL(/[?&]tab=activity/);
      await expect(employeePage.day("Today")).toContainText(
        `Added to ${project.name}`,
      );
    },
  );

  // Teams and Activity are drawn on the server too (ADR-0052). A difference
  // React finds between the two reaches the page as an uncaught error.
  resourcesPageTest(
    "should draw the same page on the server and in the browser, when Teams and Activity are opened by address",
    async ({ resourcesPage, project, page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));

      for (const screen of [
        resourcesPage,
        new ProjectActivityPage(page, project.id),
      ])
        // The difference depends on timing, so one visit can miss it.
        for (let visit = 0; visit < 4; visit += 1) {
          await screen.goto();
          await expect(screen.projectNavLink("Teams")).toBeVisible();
        }

      expect(errors).toEqual([]);
    },
  );
});
