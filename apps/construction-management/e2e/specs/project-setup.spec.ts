import { expect } from "@playwright/test";

import { executeSql, sqlText } from "../api/database";
import { createLocation, createProject } from "../api/projects";
import { unique } from "../api/session";
import { projectDashboardPageTest } from "../helpers/projectDashboardPageTest";
import { LocationsPage } from "../pages/LocationsPage";
import { ProjectFormPage } from "../pages/ProjectFormPage";
import { RoleFormPage } from "../pages/RoleFormPage";
import { ProjectsPage } from "../pages/ProjectsPage";

projectDashboardPageTest.describe("Project setup", () => {
  projectDashboardPageTest(
    "should list the Locations in order, when the Owner divides an Infrastructure Project",
    async ({ owner, page }) => {
      const road = await createProject(owner.api, {
        name: unique("NH 544 Widening"),
        projectType: "infrastructure",
      });
      const locationsPage = new LocationsPage(page, road.id);
      await locationsPage.goto();
      await locationsPage.addLocation("Km 0 – Km 5");
      await locationsPage.addLocation("Km 5 – Km 10");

      const items = locationsPage.locations.getByRole("listitem");
      await expect(items).toHaveCount(2);
      await expect(items.nth(0)).toContainText("Km 0 – Km 5");
      await expect(items.nth(1)).toContainText("Km 5 – Km 10");
    },
  );

  projectDashboardPageTest(
    "should show the Location on the map with its address, when the Owner tags it where they stand",
    async ({ project, page, context }) => {
      await context.grantPermissions(["geolocation"]);
      await context.setGeolocation({ latitude: 10.993406, longitude: 77.0228 });
      const locationsPage = new LocationsPage(page, project.id);
      await locationsPage.goto();

      await locationsPage.addLocationButton.click();
      await locationsPage.fillAddress(
        "Pump house",
        "Survey No. 212/3, Lake Bund Road",
      );
      await locationsPage.saveButton.click();
      await expect(
        locationsPage.dialog.getByText("Tag this Location on the map"),
      ).toBeVisible();
      await locationsPage.dialog
        .getByRole("button", { name: "Use my current location" })
        .click();
      await expect(locationsPage.dialog.getByLabel("Latitude")).toHaveValue(
        "10.993406",
      );
      await locationsPage.saveButton.click();

      await expect(locationsPage.pin("Pump house")).toBeVisible();
      const row = locationsPage.locations.getByRole("listitem");
      await expect(row).toContainText("Survey No. 212/3, Lake Bund Road");
      await expect(row).toContainText("Coimbatore, Tamil Nadu 641005");
      await expect(row).toContainText("10.993406, 77.022800");
    },
  );

  projectDashboardPageTest(
    "should move the pin and then take the Location away, when the Owner edits it",
    async ({ owner, project, page }) => {
      await createLocation(owner.api, project.id, "Pump house");
      await createLocation(owner.api, project.id, "Store yard");
      const locationsPage = new LocationsPage(page, project.id);
      await locationsPage.goto();
      const rows = locationsPage.locations.getByRole("listitem");

      await locationsPage.button("Edit Store yard").click();
      const latitude = locationsPage.dialog.getByLabel("Latitude");
      await expect(latitude).toHaveValue("10.994666");
      await locationsPage.dialog
        .getByRole("region", { name: /^Map/ })
        .click({ position: { x: 120, y: 90 } });
      await expect(latitude).not.toHaveValue("10.994666");
      const moved = await latitude.inputValue();
      await locationsPage.saveButton.click();
      await expect(rows.nth(1)).toContainText(moved);

      await locationsPage.button("Edit Store yard").click();
      await locationsPage.dialog
        .getByRole("button", { name: "Remove Location" })
        .click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Remove" })
        .click();
      await expect(rows).toHaveCount(1);
      await expect(locationsPage.pin("Store yard")).toHaveCount(0);
      await expect(locationsPage.pin("Pump house")).toBeVisible();
    },
  );

  projectDashboardPageTest(
    "should open Locations to a member as far as their Role allows, when the Owner ticks View and then Add and Edit",
    async ({ owner, project, newMember, page: ownerPage }) => {
      await createLocation(owner.api, project.id, "Pump house");
      const member = await newMember({
        grants: { "projects.project": ["read"] },
        projectIds: [project.id],
      });
      const page = await member.page();
      const locationsPage = new LocationsPage(page, project.id);
      const row = locationsPage.locations.getByRole("listitem");
      await locationsPage.goto();
      await expect(
        page.getByText("You don't have access to Locations"),
      ).toBeVisible();
      await expect(locationsPage.projectNavLink("Activity")).toBeVisible();
      await expect(locationsPage.projectNavLink("Locations")).toHaveCount(0);
      await expect(locationsPage.map).toHaveCount(0);

      const roleForm = new RoleFormPage(ownerPage, member.roleId);
      await roleForm.goto();
      await roleForm.permission("View", "Locations").check();
      await roleForm.saveButton.click();
      await expect(ownerPage).toHaveURL("/app/staff/roles");

      await page.reload();
      await expect(locationsPage.projectNavLink("Locations")).toBeVisible();
      await expect(locationsPage.pin("Pump house")).toBeVisible();
      await expect(row).toContainText("Pump house");
      await expect(locationsPage.addLocationButton).toHaveCount(0);
      await expect(locationsPage.button("Edit Pump house")).toHaveCount(0);
      await expect(locationsPage.button("Actions for Pump house")).toHaveCount(
        0,
      );

      await roleForm.goto();
      await roleForm.permission("Add", "Locations").check();
      await roleForm.permission("Edit", "Locations").check();
      await roleForm.saveButton.click();
      await expect(ownerPage).toHaveURL("/app/staff/roles");

      await page.reload();
      await expect(locationsPage.addLocationButton).toBeVisible();
      await locationsPage.button("Edit Pump house").click();
      await expect(locationsPage.saveButton).toBeVisible();
      await expect(
        locationsPage.dialog.getByRole("button", { name: "Remove Location" }),
      ).toHaveCount(0);
    },
  );

  projectDashboardPageTest(
    "should keep the pin the Owner chose, when the device finds its location later",
    async ({ owner, project, page }) => {
      await createLocation(owner.api, project.id, "Pump house");
      await page.addInitScript(() => {
        navigator.geolocation.getCurrentPosition = (found) => {
          window.addEventListener("test:located", () => {
            found({
              coords: { latitude: 12.9, longitude: 80.2, accuracy: 5 },
            } as GeolocationPosition);
          });
        };
      });
      const locationsPage = new LocationsPage(page, project.id);
      await locationsPage.goto();
      await locationsPage.button("Edit Pump house").click();
      const { dialog } = locationsPage;
      await dialog
        .getByRole("button", { name: "Use my current location" })
        .click();
      await expect(
        dialog.getByRole("button", { name: "Finding you…" }),
      ).toBeDisabled();
      // Changed and put back: still the Owner's choice.
      await dialog.getByLabel("Latitude").fill("11.000000");
      await dialog.getByLabel("Latitude").fill("10.994666");
      await page.evaluate(() =>
        window.dispatchEvent(new Event("test:located")),
      );
      await expect(
        dialog.getByRole("button", { name: "Use my current location" }),
      ).toBeEnabled();
      await expect(dialog.getByLabel("Latitude")).toHaveValue("10.994666");
      await expect(dialog.getByLabel("Longitude")).toHaveValue("77.021367");
    },
  );

  projectDashboardPageTest(
    "should offer to copy the GPS again, when the pin moves after it was copied",
    async ({ owner, project, page, context }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await createLocation(owner.api, project.id, "Pump house");
      const locationsPage = new LocationsPage(page, project.id);
      await locationsPage.goto();
      await locationsPage.button("Copy the GPS of Pump house").click();
      await expect(locationsPage.button("GPS copied")).toBeVisible();

      await locationsPage.button("Edit Pump house").click();
      await locationsPage.dialog.getByLabel("Latitude").fill("11.000000");
      await locationsPage.saveButton.click();
      await expect(
        locationsPage.button("Copy the GPS of Pump house"),
      ).toBeVisible();
      await expect(locationsPage.button("GPS copied")).toHaveCount(0);
    },
  );

  projectDashboardPageTest(
    "should show the description of a Location without a pin, when it is from before addresses",
    async ({ owner, project, page }) => {
      const location = await createLocation(
        owner.api,
        project.id,
        "Pump house",
      );
      executeSql(
        `UPDATE construction_projects.locations SET description = 'Beside the lake bund', address = NULL, city = NULL, state_code = NULL, pincode = NULL, latitude = NULL, longitude = NULL WHERE id = ${sqlText(location.id)}::uuid`,
      );
      const locationsPage = new LocationsPage(page, project.id);
      await locationsPage.goto();
      const row = locationsPage.locations.getByRole("listitem");
      await expect(row).toContainText("No pin yet");
      await expect(row).toContainText("Beside the lake bund");
    },
  );

  projectDashboardPageTest(
    "should drop a module from the Project menu, when the Owner hides it",
    async ({ projectDashboardPage }) => {
      await projectDashboardPage.goto();
      await expect(
        projectDashboardPage.projectNavLink("Hindrances"),
      ).toBeVisible();

      await projectDashboardPage.projectOptionsButton.click();
      await projectDashboardPage.menuItem("Hide / show modules").click();
      await projectDashboardPage.dialog
        .getByRole("checkbox", { name: "Hindrances", exact: true })
        .uncheck();
      await projectDashboardPage.dialog
        .getByRole("button", { name: "Save" })
        .click();
      await expect(projectDashboardPage.dialog).toHaveCount(0);

      await expect(
        projectDashboardPage.projectNavLink("Hindrances"),
      ).toHaveCount(0);
      await expect(
        projectDashboardPage.projectNavLink("Site Diary"),
      ).toBeVisible();
    },
  );

  projectDashboardPageTest(
    "should put the Project first on Projects, when the Owner pins it",
    async ({ projectDashboardPage, owner, project, page }) => {
      await createProject(owner.api, {
        name: unique("Aaa First Alphabetically"),
      });
      await projectDashboardPage.goto();
      await projectDashboardPage.projectOptionsButton.click();
      await projectDashboardPage.clickAndWaitFor(
        projectDashboardPage.menuItem("Pin to top"),
        /\/pin$/,
      );

      const projectsPage = new ProjectsPage(page);
      await projectsPage.goto();
      await expect(
        projectsPage.main.getByRole("listitem").first(),
      ).toContainText(project.name);
    },
  );

  projectDashboardPageTest(
    "should keep the client and contract details, when the Owner edits the Project",
    async ({ project, page }) => {
      const form = new ProjectFormPage(page, project.id);
      await form.goto();
      await form.openSection("Client");
      await form.field("Client name").fill("Sri Ganesh Developers");
      await form.field("Client mobile").fill("9840012345");
      await form.saveButton.click();
      await expect(page).not.toHaveURL(form.url);

      await form.goto();
      await form.openSection("Client");
      await expect(form.field("Client name")).toHaveValue(
        "Sri Ganesh Developers",
      );
    },
  );
});
