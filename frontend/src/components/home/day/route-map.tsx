"use client";

import { useEffect, useRef } from "react";

export type LatLng = { lat: number; lng: number };

/** What the route timeline drives: the camera, how much of the route is drawn, which stop is current. */
export type RouteMapApi = {
  view: (center: LatLng, zoom: number) => void;
  draw: (progress: number) => void;
  setActive: (index: number) => void;
  overviewZoom: number;
  overviewCenter: LatLng;
};

const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/**
 * A real map (Leaflet, OpenStreetMap tiles toned to the page) with the numbered route stops. In "live" mode the
 * map is not draggable: the scroll timeline moves it. In "still" mode it shows the whole route and can be explored.
 */
export function RouteMap({
  stops,
  live,
  onReady,
  className
}: {
  stops: Array<LatLng & { name: string }>;
  live: boolean;
  onReady?: (api: RouteMapApi) => void;
  className?: string;
}) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let disposed = false;
    let map: import("leaflet").Map | null = null;
    void import("leaflet").then((L) => {
      if (disposed || !container.current) return;
      const points = stops.map((s) => L.latLng(s.lat, s.lng));
      const bounds = L.latLngBounds(points).pad(0.12);
      map = L.map(container.current, {
        zoomControl: !live,
        attributionControl: true,
        zoomSnap: live ? 0 : 0.5,
        scrollWheelZoom: false,
        dragging: !live,
        touchZoom: !live,
        doubleClickZoom: !live,
        boxZoom: false,
        keyboard: !live
      });
      map.fitBounds(bounds, { animate: false });
      L.tileLayer(TILES, { attribution: ATTRIBUTION, maxZoom: 19, className: "route-tiles" }).addTo(map);

      const route = L.polyline(live ? [] : points, {
        color: "#e4572e",
        weight: 4,
        lineCap: "round",
        lineJoin: "round"
      }).addTo(map);
      const markers = stops.map((stop, i) =>
        L.marker([stop.lat, stop.lng], {
          keyboard: false,
          icon: L.divIcon({
            className: "route-marker",
            html: `<span class="route-marker-dot">${i + 1}</span><span class="route-marker-name">${escapeHtml(stop.name)}</span>`,
            iconSize: [28, 28],
            iconAnchor: [14, 14]
          })
        }).addTo(map!)
      );

      const overviewZoom = map.getBoundsZoom(bounds);
      const overviewCenter = bounds.getCenter();
      onReady?.({
        overviewZoom,
        overviewCenter: { lat: overviewCenter.lat, lng: overviewCenter.lng },
        view: (center, zoom) => map?.setView([center.lat, center.lng], zoom, { animate: false }),
        draw: (progress) => {
          // progress 0 → first stop, n-1 → last stop; fractions draw part of the next leg.
          const whole = Math.max(0, Math.min(points.length - 1, Math.floor(progress)));
          const line = points.slice(0, whole + 1);
          const next = points[whole + 1];
          const t = progress - whole;
          if (next && t > 0) {
            const from = points[whole];
            line.push(L.latLng(from.lat + (next.lat - from.lat) * t, from.lng + (next.lng - from.lng) * t));
          }
          route.setLatLngs(line);
        },
        setActive: (index) =>
          markers.forEach((marker, i) => {
            const el = marker.getElement();
            if (el) el.dataset.state = i === index ? "active" : i < index ? "visited" : "ahead";
          })
      });
    });
    return () => {
      disposed = true;
      map?.remove();
    };
    // Stops and mode are fixed for the life of this map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);

  return <div className={className} ref={container} />;
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!
  );
}
