# CM-0074 — A Location has an address and a pin on the map

- Status: accepted (2026-12-23, the owner asked for it and approved the layout)
- Date: 2026-12-23
- Amends: [CM-0013](CM-0013-projects-structure-product-decisions.md) §4 (a Location was a name and a description)
- Relates to: [CM-0061](CM-0061-remove-wings-and-amenities.md) (every Project uses Locations), [CM-0012](CM-0012-hrms-product-decisions.md) (fences, the first map in the app)

## Context

A Location was only a name in a list. Someone sent to "Pump house" could not tell where it was. The owner wants whoever adds a Location to write its address and tag it with GPS, and to see the map with the address under it.

## Decision

1. **A Location has a place**: address, city or town, state, PIN code, latitude and longitude. All six are required on Add and on Edit. They are columns on `construction_projects.locations`, and the database refuses a row with only some of them.
2. **Locations from before this have none**, and keep working on site entries. They show **No pin yet** with **Add pin**. They can be moved and removed as they are; saving an edit needs the place.
3. **The pin is set three ways**: tapping the map (or dragging the pin), **Use my current location**, or typing the coordinates. A pasted "10.994666, 77.021367" fills both fields.
4. **The screen** shows a map with a numbered pin for each tagged Location, and the addresses below with the same numbers. Choosing a pin or a row opens that address in full, with its GPS and **Get directions** (Google Maps).
5. **Edit** holds the form and **Remove Location**. Moving up and down stays in the row's menu.
6. **The map is Leaflet with OpenStreetMap tiles**, as for fences. The address is typed, never looked up from the pin or the other way round.

## Consequences

- `place` is new and required in the create and update requests, and nullable in the response.
- The Company backup lists the address and coordinates.
- A Location's pin and a Project's Site fence are separate: tagging a Location does not change where people may check in.

## Considered options

- **Optional GPS.** Easier to add a Location from the office, but the map would stay half empty, which is what the owner wants to end.
- **Filling the address from the pin.** Needs a geocoding service, a key and a cost for each lookup, and is often wrong for a survey number on open land.
- **A map on each Location's own card.** Reads well for one or two, but twenty maps on a page are slow and never show the places together.
