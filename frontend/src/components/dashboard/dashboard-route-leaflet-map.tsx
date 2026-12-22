"use client";

import L from "leaflet";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";

import type { DashboardRoutePoint } from "@/components/dashboard/dashboard-route-preview";
import { PLACE_MARKER_HTML } from "@/components/map/marker-html";
import { QUANG_TRI_CENTER } from "@/config/geo";

type DashboardRouteLeafletMapProps = {
  points: DashboardRoutePoint[];
};

type LatLng = [number, number];

const routeIcon = L.divIcon({
  className: "",
  html: PLACE_MARKER_HTML,
  iconSize: [34, 34],
  iconAnchor: [17, 30],
  popupAnchor: [0, -26]
});

const userIcon = L.divIcon({
  className: "",
  html: '<div class="foodtour-user-marker"></div>',
  iconSize: [22, 22],
  iconAnchor: [11, 11]
});

function MapCenter({ center, zoom }: { center: LatLng; zoom: number }) {
  const map = useMap();

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.setView(center, zoom, { animate: !prefersReducedMotion });
  }, [center, map, zoom]);

  return null;
}

export function DashboardRouteLeafletMap({ points }: DashboardRouteLeafletMapProps) {
  const t = useTranslations("dashboard.preview");
  const shouldUseDeviceLocation = points.length === 0;
  const fallbackCenter = useMemo(() => resolveFallbackCenter(points), [points]);
  const [userCenter, setUserCenter] = useState<LatLng | null>(null);
  const center = userCenter ?? fallbackCenter;
  const zoom = userCenter ? 15 : points.length > 0 ? 14 : 5;

  useEffect(() => {
    if (!shouldUseDeviceLocation) return;
    if (!navigator.geolocation) return;

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUserCenter([position.coords.latitude, position.coords.longitude]);
      },
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 60_000, timeout: 5000 }
    );
  }, [shouldUseDeviceLocation]);

  return (
    <MapContainer
      center={center}
      className="h-full min-h-[320px] w-full"
      scrollWheelZoom={false}
      zoom={zoom}
      zoomControl={false}
    >
      <MapCenter center={center} zoom={zoom} />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {points.map((point) => (
        <Marker icon={routeIcon} key={point.id} position={[point.latitude, point.longitude]}>
          <Popup>{point.label}</Popup>
        </Marker>
      ))}
      {userCenter ? (
        <Marker icon={userIcon} position={userCenter}>
          <Popup>{t("yourLocation")}</Popup>
        </Marker>
      ) : null}
    </MapContainer>
  );
}

function resolveFallbackCenter(points: DashboardRoutePoint[]): LatLng {
  if (points.length === 0) return QUANG_TRI_CENTER;

  const latitude = points.reduce((sum, point) => sum + point.latitude, 0) / points.length;
  const longitude = points.reduce((sum, point) => sum + point.longitude, 0) / points.length;
  return [latitude, longitude];
}
