import { ProjectPage } from "./ProjectPage";

/** Locations: a Project's places on a map, with their addresses (ADR CM-0074). */
export class LocationsPage extends ProjectPage {
  public get url() {
    return `${this.base}/locations`;
  }

  /** Opens the screen without asking OpenStreetMap for tiles; pins need none. */
  public override async goto() {
    await this.page.route("https://tile.openstreetmap.org/**", (route) =>
      route.abort(),
    );
    await super.goto();
  }

  public get addLocationButton() {
    return this.button("Add Location").first();
  }

  public get locations() {
    return this.page.getByRole("list", { name: "Locations" });
  }

  public get map() {
    return this.page.getByRole("region", { name: "Map of the Locations" });
  }

  public pin(name: string) {
    return this.map.getByRole("button", { name: `Show ${name}` });
  }

  public get saveButton() {
    return this.dialog.getByRole("button", { name: "Save Location" });
  }

  public async fillAddress(name: string, address = "Plot 14, Lakeview Road") {
    await this.dialog.getByLabel("Location name").fill(name);
    await this.dialog.getByLabel("Address").fill(address);
    await this.dialog.getByLabel("City or town").fill("Coimbatore");
    await this.dialog.getByLabel("State").click();
    await this.page.getByRole("option", { name: "Tamil Nadu" }).click();
    await this.dialog.getByLabel("PIN code").fill("641005");
  }

  public async addLocation(name: string) {
    await this.addLocationButton.click();
    await this.dialog.getByLabel("Latitude").fill("10.994666");
    await this.dialog.getByLabel("Longitude").fill("77.021367");
    await this.fillAddress(name);
    await this.saveButton.click();
    await this.dialog.waitFor({ state: "detached" });
  }
}
