import "leaflet/dist/leaflet.css";

import L from "leaflet";

/*
 * What every Leaflet map here shares. Leaflet needs `window`, so import this
 * only from a component loaded with `next/dynamic` and no SSR.
 */

const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/** India, when there is no point yet. */
export const INDIA: L.LatLngTuple = [21.1458, 79.0882];
export const INDIA_ZOOM = 4;

export function addTiles(map: L.Map): void {
  L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(map);
}

/** Six decimals: about 10 cm. */
export function roundCoordinate(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}
