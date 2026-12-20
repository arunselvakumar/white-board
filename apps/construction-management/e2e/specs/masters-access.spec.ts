import { expect } from "@playwright/test";

import {
  createContractor,
  createMaterial,
  createOtherParty,
  createSupplier,
  createTerms,
} from "../api/masters";
import type { Grants } from "../api/organization";
import { unique } from "../api/session";
import {
  accessTest,
  expectNoAccess,
  expectViewOnly,
  writeControls,
} from "../helpers/accessTest";
import { MasterListPage } from "../pages/MasterListPage";
import { PurchaseRequestPage } from "../pages/PurchaseRequestPage";
import { ResourcesPage } from "../pages/ResourcesPage";

/** Lists a new Company starts with, and one of the entries in each. */
const SEEDED = [
  ["labour-categories", "masters.labour_categories", "Mason"],
  ["measurement-units", "masters.units", "Bag"],
  ["material-categories", "masters.material_categories", /./],
  ["work-types", "masters.work_types", "RCC"],
  ["amenities", "masters.amenities", /./],
  ["common-developments", "masters.common_developments", /./],
] as const;

const ALL_LISTS = [
  ...SEEDED.map(([, menu]) => menu),
  "masters.contractors",
  "masters.suppliers",
  "masters.other_parties",
  "masters.materials",
  "masters.terms_conditions",
];

accessTest.describe("Masters, as the Role allows", () => {
  accessTest(
    "should show every list and record without a way to change them, when the Role only grants View",
    async ({ owner, newMember, page: ownerPage }) => {
      const contractor = await createContractor(owner.api);
      const supplier = await createSupplier(owner.api);
      const other = await createOtherParty(owner.api);
      const material = await createMaterial(owner.api);
      const terms = unique("Delivery terms");
      await createTerms(owner.api, {
        title: terms,
        body: "One.\nTwo.\nThree.\nFour: unloading is the Supplier's.",
      });
      const grants: Grants = Object.fromEntries(
        ALL_LISTS.map((menu) => [menu, ["read"]]),
      );
      const page = await (await newMember({ grants })).page();

      for (const [list, , entry] of SEEDED) {
        await expectViewOnly(page, `/app/masters/${list}`, entry);
        await expect(
          page.getByRole("main").getByRole("listitem").first(),
        ).toBeVisible();
      }
      await expectViewOnly(
        page,
        "/app/masters/terms-conditions",
        /Four: unloading is the Supplier's/,
      );

      const records = [
        ["contractors", contractor, "Contractor name", "adding Contractors"],
        ["suppliers", supplier, "Supplier name", "adding Suppliers"],
        ["other-parties", other, "Party name", "adding Other Parties"],
        ["materials", material, "Material name", "adding Materials"],
      ] as const;
      for (const [list, record, label, adding] of records) {
        await expectViewOnly(page, `/app/masters/${list}`, record.name);
        await page
          .getByRole("main")
          .getByRole("link", { name: record.name })
          .first()
          .click();
        // The record opens read-only, under its own name.
        await expect(
          page.getByRole("heading", { name: record.name, exact: true }),
        ).toBeVisible();
        const name = page.getByLabel(label);
        await expect(name).toHaveValue(record.name);
        await expect(name).toBeDisabled();
        await expect(
          page.getByText("Your Role can view this but not change it."),
        ).toBeVisible();
        await expect(writeControls(page)).toHaveCount(0);

        await expectNoAccess(page, `/app/masters/${list}/new`, adding);
      }

      // The same locator finds the controls for the Owner.
      await ownerPage.goto("/app/masters/labour-categories");
      await expect(writeControls(ownerPage).first()).toBeVisible();
      await ownerPage.goto(`/app/masters/contractors/${contractor.id}`);
      await expect(ownerPage.getByLabel("Contractor name")).toBeEnabled();
      await expect(writeControls(ownerPage)).toHaveText([
        "Save",
        "Upload quotation",
      ]);
    },
  );

  accessTest(
    "should offer just the actions granted, when the Role grants a different one on each list",
    async ({ owner, newMember }) => {
      const contractor = await createContractor(owner.api);
      const supplier = await createSupplier(owner.api);
      const other = await createOtherParty(owner.api);
      const member = await newMember({
        grants: {
          "masters.contractors": ["read", "update"],
          "masters.suppliers": ["read", "delete"],
          "masters.other_parties": ["read", "update", "delete"],
          "masters.units": ["read", "create"],
          "masters.amenities": ["read", "create", "update", "delete"],
        },
      });
      const page = await member.page();
      const menuItems = page.getByRole("menu").getByRole("menuitem");

      const contractors = new MasterListPage(
        page,
        "/app/masters/contractors",
        "Contractors",
      );
      await contractors.goto();
      await contractors.button(`Actions for ${contractor.name}`).click();
      await expect(menuItems).toHaveText(["Edit", "Deactivate"]);
      await contractors.menuItem("Edit").click();
      await page.getByLabel("Contact person", { exact: true }).fill("Kumar");
      await contractors.button("Save").click();
      await expect(page).toHaveURL(/\/app\/masters\/contractors$/);
      await expect(contractors.main.getByText("Kumar").first()).toBeVisible();
      await expect(contractors.link("Add Contractor")).toHaveCount(0);

      const suppliers = new MasterListPage(
        page,
        "/app/masters/suppliers",
        "Suppliers",
      );
      await suppliers.goto();
      await suppliers.button(`Actions for ${supplier.name}`).click();
      await expect(menuItems).toHaveText(["Delete"]);
      await suppliers.menuItem("Delete").click();
      await suppliers.alertDialog
        .getByRole("button", { name: "Delete" })
        .click();
      await expect(suppliers.main.getByText(supplier.name)).toHaveCount(0);

      await page.goto("/app/masters/other-parties");
      await expect(writeControls(page)).toHaveText(["Edit", "Delete"]);
      await expect(
        page.getByRole("link", { name: `Edit ${other.name}` }),
      ).toBeVisible();

      // Create alone: Add, and nothing on the rows.
      await page.goto("/app/masters/measurement-units");
      await expect(writeControls(page)).toHaveText(["Add Measurement Unit"]);

      const amenity = unique("Yoga Deck");
      const amenities = new MasterListPage(
        page,
        "/app/masters/amenities",
        "Amenities",
      );
      await amenities.goto();
      await amenities.button("Add Amenity").click();
      await amenities.dialog.getByRole("textbox").first().fill(amenity);
      await amenities.dialog
        .getByRole("button", { name: /^(Add|Save)/ })
        .last()
        .click();
      await amenities.button(`Actions for ${amenity}`).click();
      await expect(menuItems).toHaveText([
        "Rename",
        "Assign Projects",
        "Disable",
        "Delete",
      ]);
    },
  );

  accessTest(
    "should not offer to add to a master from a Project, when the Role can't add to that master",
    async ({ owner, project, newMember, page: ownerPage }) => {
      const material = await createMaterial(owner.api);
      const grants: Grants = {
        "projects.project": ["read", "update"],
        "procurement.purchase_requests": ["read", "create"],
        "procurement.manage_materials": ["read"],
        "masters.contractors": ["read"],
        "masters.suppliers": ["read", "create"],
      };
      const member = await newMember({ grants, projectIds: [project.id] });
      const page = await member.page();

      const teams = new ResourcesPage(page, project.id);
      await teams.goto();
      await expect(teams.link("Add a Supplier")).toBeVisible();
      await expect(teams.link("Add a Contractor")).toHaveCount(0);
      await teams.button("Edit Contractors").click();
      await expect(teams.dialog.getByText("No Contractors yet")).toBeVisible();
      await expect(teams.dialog.getByRole("link")).toHaveCount(0);

      for (const [viewer, offered] of [
        [page, 0],
        [ownerPage, 1],
      ] as const) {
        await new PurchaseRequestPage(viewer, project.id).goto();
        await viewer.getByRole("combobox", { name: "Add a material" }).click();
        await expect(
          viewer.getByRole("option", { name: new RegExp(material.name) }),
        ).toBeVisible();
        await expect(
          viewer.getByRole("option", { name: "Create new material" }),
        ).toHaveCount(offered);
      }
    },
  );
});
