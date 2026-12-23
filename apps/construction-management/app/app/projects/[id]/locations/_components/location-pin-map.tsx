"use client";

import L from "leaflet";
import { useEffect, useRef } from "react";

import {
  INDIA,
  INDIA_ZOOM,
  addTiles,
  roundCoordinate,
} from "@/app/app/_components/map/leaflet-base";
import type { GeoPoint } from "@/src/shared-kernel/geo";

import { pinIcon } from "./map-pin";

export type LocationPinMapProps = {
  latitude: number | null;
  longitude: number | null;
  /** Where to open before there is a pin, such as the last Location. */
  near: GeoPoint | null;
  onPick: (point: GeoPoint) => void;
};

/** Close enough to see streets, so a tap here is not moved or zoomed. */
const STREET_ZOOM = 14;

/** The map a Location is tagged on: tap to drop the pin, or drag it. */
export default function LocationPinMap({
  latitude,
  longitude,
  near,
  onPick,
}: LocationPinMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const pin = useRef<L.Marker | null>(null);
  const pick = useRef(onPick);
  const start = useRef(near);

  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);

  useEffect(() => {
    if (container.current == null) return;
    const from = start.current;
    const created = L.map(container.current, {
      center: from == null ? INDIA : [from.latitude, from.longitude],
      zoom: from == null ? INDIA_ZOOM : 16,
      zoomControl: false,
    });
    L.control.zoom({ position: "topright" }).addTo(created);
    addTiles(created);
    created.on("click", (event: L.LeafletMouseEvent) => {
      pick.current({
        latitude: roundCoordinate(event.latlng.lat),
        longitude: roundCoordinate(event.latlng.wrap().lng),
      });
    });
    map.current = created;
    const resize = new ResizeObserver(() => {
      created.invalidateSize({ animate: false });
    });
    resize.observe(container.current);
    return () => {
      resize.disconnect();
      created.remove();
      map.current = null;
      pin.current = null;
    };
  }, []);

  useEffect(() => {
    const current = map.current;
    if (current == null) return;
    if (latitude == null || longitude == null) {
      pin.current?.remove();
      pin.current = null;
      return;
    }
    const point: L.LatLngTuple = [latitude, longitude];
    if (pin.current == null) {
      const marker = L.marker(point, {
        draggable: true,
        keyboard: false,
        icon: pinIcon({ selected: true }),
      }).addTo(current);
      marker.on("dragend", () => {
        const at = marker.getLatLng().wrap();
        pick.current({
          latitude: roundCoordinate(at.lat),
          longitude: roundCoordinate(at.lng),
        });
      });
      pin.current = marker;
    } else pin.current.setLatLng(point);
    if (current.getZoom() < STREET_ZOOM || !current.getBounds().contains(point))
      current.setView(point, Math.max(current.getZoom(), 16));
  }, [latitude, longitude]);

  return (
    <div
      ref={container}
      role="region"
      aria-label="Map. Tap to drop the pin, or type its coordinates below."
      className="isolate h-64 w-full"
    />
  );
}
