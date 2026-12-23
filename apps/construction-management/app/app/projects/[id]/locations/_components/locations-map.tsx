"use client";

import L from "leaflet";
import { useEffect, useRef } from "react";

import {
  INDIA,
  INDIA_ZOOM,
  addTiles,
} from "@/app/app/_components/map/leaflet-base";

import { pinIcon } from "./map-pin";

export type MapLocation = {
  id: string;
  name: string;
  /** Its place in the list below the map. */
  number: number;
  latitude: number;
  longitude: number;
};

export type LocationsMapProps = {
  locations: MapLocation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

/** Room for a selected pin and its name inside the edges. */
const PADDING = {
  paddingTopLeft: [56, 104] as L.PointTuple,
  paddingBottomRight: [56, 32] as L.PointTuple,
};

/** Every tagged Location of the Project, numbered as in the list. */
export default function LocationsMap({
  locations,
  selectedId,
  onSelect,
}: LocationsMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const select = useRef(onSelect);

  useEffect(() => {
    select.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (container.current == null) return;
    const created = L.map(container.current, {
      center: INDIA,
      zoom: INDIA_ZOOM,
      zoomControl: false,
      // The page scrolls past the map; the buttons and a pinch zoom it.
      scrollWheelZoom: false,
    });
    L.control.zoom({ position: "topright" }).addTo(created);
    addTiles(created);
    layer.current = L.layerGroup().addTo(created);
    map.current = created;
    const resize = new ResizeObserver(() => {
      created.invalidateSize({ animate: false });
    });
    resize.observe(container.current);
    return () => {
      resize.disconnect();
      created.remove();
      map.current = null;
      layer.current = null;
    };
  }, []);

  // Fit when the points change, not each time one is selected.
  const points = JSON.stringify(
    locations.map((item) => [item.latitude, item.longitude]),
  );
  useEffect(() => {
    const all = JSON.parse(points) as L.LatLngTuple[];
    if (map.current == null || all.length === 0) return;
    map.current.fitBounds(L.latLngBounds(all), {
      ...PADDING,
      maxZoom: 17,
      animate: false,
    });
  }, [points]);

  useEffect(() => {
    if (map.current == null || layer.current == null) return;
    const hadFocus =
      document.activeElement?.classList.contains("leaflet-marker-icon") ===
        true && container.current?.contains(document.activeElement) === true;
    layer.current.clearLayers();
    for (const item of locations) {
      const selected = item.id === selectedId;
      const point: L.LatLngTuple = [item.latitude, item.longitude];
      const marker = L.marker(point, {
        icon: pinIcon({ selected, number: item.number, name: item.name }),
        zIndexOffset: selected ? 1000 : 0,
      });
      marker.on("click", () => {
        select.current(item.id);
      });
      marker.addTo(layer.current);
      const element = marker.getElement();
      element?.setAttribute("aria-label", `Show ${item.name}`);
      element?.setAttribute("aria-pressed", String(selected));
      if (!selected) continue;
      // Redrawing drops the focused pin; keep the keyboard where it was.
      if (hadFocus) element?.focus({ preventScroll: true });
      map.current.panInside(point, {
        ...PADDING,
        animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      });
    }
  }, [locations, selectedId]);

  return (
    <div
      ref={container}
      role="region"
      aria-label="Map of the Locations"
      className="isolate h-72 w-full sm:h-96"
    />
  );
}
