"use client";

import L from "leaflet";
import { useEffect, useMemo, useRef } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { LANDMARK_MARKER_HTML, LANDMARK_MARKER_SELECTED_HTML } from "@/components/map/marker-html";
import { QUANG_TRI_CENTER } from "@/config/geo";
import { Link } from "@/i18n/navigation";
import type { PlaceView } from "./places-explorer";

const icon = L.divIcon({
  className: "",
  html: LANDMARK_MARKER_HTML,
  iconSize: [34, 34],
  iconAnchor: [17, 30],
  popupAnchor: [0, -26]
});
const selectedIcon = L.divIcon({
  className: "",
  html: LANDMARK_MARKER_SELECTED_HTML,
  iconSize: [40, 40],
  iconAnchor: [20, 36],
  popupAnchor: [0, -30]
});

type Props = {
  places: PlaceView[];
  selected: string | null;
  onSelect: (slug: string) => void;
  labels: { open: string; label: string };
};

/** All visible places on a real map; fits to the current filter, flies to the selected one. */
export function PlacesMap({ places, selected, onSelect, labels }: Props) {
  const located = useMemo(() => places.filter((p) => p.latitude != null && p.longitude != null), [places]);
  return (
    <div aria-label={labels.label} className="h-full w-full" role="region">
      <MapContainer center={QUANG_TRI_CENTER} className="h-full w-full" scrollWheelZoom={false} zoom={9}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Fit places={located} selected={selected} />
        {located.map((place) => (
          <PlaceMarker
            isSelected={place.slug === selected}
            key={place.slug}
            labels={labels}
            onSelect={onSelect}
            place={place}
          />
        ))}
      </MapContainer>
    </div>
  );
}

function PlaceMarker({
  place,
  isSelected,
  onSelect,
  labels
}: {
  place: PlaceView;
  isSelected: boolean;
  onSelect: (slug: string) => void;
  labels: Props["labels"];
}) {
  const ref = useRef<L.Marker>(null);
  useEffect(() => {
    if (isSelected) ref.current?.openPopup();
  }, [isSelected]);
  return (
    <Marker
      eventHandlers={{ click: () => onSelect(place.slug) }}
      icon={isSelected ? selectedIcon : icon}
      position={[place.latitude!, place.longitude!]}
      ref={ref}
      zIndexOffset={isSelected ? 1000 : 0}
    >
      <Popup>
        <p className="!my-0 text-xs font-semibold text-content-muted">{place.areaName}</p>
        <p className="!mb-0 !mt-0.5 text-base font-bold text-content">{place.name}</p>
        <Link
          className="mt-2 inline-block text-sm font-bold !text-brand-strong"
          href={{ pathname: "/places/[slug]", params: { slug: place.slug } }}
        >
          {labels.open}
        </Link>
      </Popup>
    </Marker>
  );
}

function Fit({ places, selected }: { places: PlaceView[]; selected: string | null }) {
  const map = useMap();
  const key = places.map((p) => p.slug).join(",");
  useEffect(() => {
    if (places.length === 0) return;
    if (places.length === 1) map.setView([places[0].latitude!, places[0].longitude!], 13);
    else map.fitBounds(L.latLngBounds(places.map((p) => [p.latitude!, p.longitude!])), { padding: [36, 36] });
    // Refit only when the filtered set changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  useEffect(() => {
    const place = places.find((p) => p.slug === selected);
    if (place) map.flyTo([place.latitude!, place.longitude!], Math.max(map.getZoom(), 12), { duration: 0.8 });
    // Fly only when the selection changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, map]);
  return null;
}
