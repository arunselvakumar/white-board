import L from "leaflet";

const DROP = "M18 43C18 43 34 27.5 34 17A16 16 0 1 0 2 17C2 27.5 18 43 18 43Z";
const SVG = "http://www.w3.org/2000/svg";

/**
 * The teardrop pin, its tip on the point. A selected one is larger, in the
 * primary colour, with its name above. Built from DOM nodes, never an HTML
 * string: a Location's name is typed by a person.
 */
export function pinIcon({
  selected,
  number,
  name,
}: {
  selected: boolean;
  /** Its place in the list; left out for a dot. */
  number?: number;
  name?: string;
}): L.DivIcon {
  const [width, height] = selected ? [46, 56] : [36, 44];
  const root = document.createElement("div");
  root.className = "relative size-full cursor-pointer";

  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 36 44");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "size-full overflow-visible drop-shadow-md");
  const drop = document.createElementNS(SVG, "path");
  drop.setAttribute("d", DROP);
  // Not theme tokens: the map tiles are light in both themes.
  drop.setAttribute("fill", selected ? "#595fae" : "#2b2e45");
  drop.setAttribute("stroke", "#ffffff");
  drop.setAttribute("stroke-width", "2.5");
  svg.append(drop);
  if (number == null) {
    const dot = document.createElementNS(SVG, "circle");
    dot.setAttribute("cx", "18");
    dot.setAttribute("cy", "17");
    dot.setAttribute("r", "5.5");
    dot.setAttribute("fill", "#ffffff");
    svg.append(dot);
  } else {
    const label = document.createElementNS(SVG, "text");
    label.setAttribute("x", "18");
    label.setAttribute("y", "22.5");
    label.setAttribute("text-anchor", "middle");
    label.setAttribute("font-size", number > 99 ? "11" : "15");
    label.setAttribute("font-weight", "700");
    label.setAttribute("fill", "#ffffff");
    label.setAttribute("class", "font-sans");
    label.textContent = String(number);
    svg.append(label);
  }
  root.append(svg);

  if (selected && name != null) {
    const chip = document.createElement("span");
    chip.className =
      "bg-popover text-popover-foreground absolute bottom-full left-1/2 mb-1.5 max-w-52 -translate-x-1/2 truncate rounded-lg px-3 py-1.5 font-sans text-sm font-medium shadow-md";
    chip.textContent = name;
    root.append(chip);
  }

  return L.divIcon({
    className: "",
    html: root,
    iconSize: [width, height],
    iconAnchor: [width / 2, height],
  });
}
