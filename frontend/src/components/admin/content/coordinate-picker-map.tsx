"use client";

import L from "leaflet";
import { useEffect } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { LANDMARK_MARKER_SELECTED_HTML } from "@/components/map/marker-html";

const icon = L.divIcon({
  className: "",
  html: LANDMARK_MARKER_SELECTED_HTML,
  iconSize: [40, 40],
  iconAnchor: [20, 36]
});

type Point = { lat: number; lng: number };

/** Click the map (or drag the pin) to set the coordinates. Loaded client-side only (Leaflet needs `window`). */
export function CoordinatePickerMap({
  value,
  fallbackCenter,
  onPick
}: {
  value: Point | null;
  fallbackCenter: [number, number];
  onPick: (point: Point) => void;
}) {
  const center: [number, number] = value ? [value.lat, value.lng] : fallbackCenter;
  return (
    <MapContainer center={center} className="h-full w-full" scrollWheelZoom zoom={value ? 15 : 11}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ClickToPick onPick={onPick} />
      <Recenter center={center} />
      {value ? (
        <Marker
          draggable
          eventHandlers={{
            dragend: (event) => {
              const { lat, lng } = (event.target as L.Marker).getLatLng();
              onPick({ lat, lng });
            }
          }}
          icon={icon}
          position={[value.lat, value.lng]}
        />
      ) : null}
    </MapContainer>
  );
}

function ClickToPick({ onPick }: { onPick: (point: Point) => void }) {
  useMapEvents({ click: (event) => onPick({ lat: event.latlng.lat, lng: event.latlng.lng }) });
  return null;
}

/** Follow coordinates typed into the inputs (keeps the zoom; pans only when the pin leaves the view). */
function Recenter({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    if (!map.getBounds().contains(center)) map.panTo(center);
  }, [map, center]);
  return null;
}
