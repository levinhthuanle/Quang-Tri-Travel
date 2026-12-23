"use client";

import dynamic from "next/dynamic";
import { MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui";
import { Field, inputClass } from "./editor-kit";

const CoordinatePickerMap = dynamic(() => import("./coordinate-picker-map").then((m) => m.CoordinatePickerMap), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-surface-muted" />
});

/** Latitude/longitude as text inputs (so they can be cleared) plus an optional map picker. */
export function CoordinateField({
  latitude,
  longitude,
  onChange,
  fallbackCenter,
  required = false,
  edited = false
}: {
  latitude: string;
  longitude: string;
  onChange: (latitude: string, longitude: string) => void;
  fallbackCenter: [number, number];
  required?: boolean;
  edited?: boolean;
}) {
  const t = useTranslations("admin.content");
  const [open, setOpen] = useState(false);
  const lat = Number.parseFloat(latitude);
  const lng = Number.parseFloat(longitude);
  const point = Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
  const mapsHref = point ? `https://www.google.com/maps/search/?api=1&query=${point.lat},${point.lng}` : null;

  return (
    <div className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field edited={edited} label={t("fields.latitude")}>
          <input
            className={inputClass}
            inputMode="decimal"
            onChange={(event) => onChange(event.target.value, longitude)}
            placeholder="16.8165"
            required={required}
            value={latitude}
          />
        </Field>
        <Field label={t("fields.longitude")}>
          <input
            className={inputClass}
            inputMode="decimal"
            onChange={(event) => onChange(latitude, event.target.value)}
            placeholder="107.1003"
            required={required}
            value={longitude}
          />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setOpen((value) => !value)} size="sm" variant="outline">
          <MapPin aria-hidden className="size-4" />
          {open ? t("hideMap") : t("pickOnMap")}
        </Button>
        {mapsHref ? (
          <a
            className="text-sm font-semibold text-brand-strong underline-offset-4 hover:underline"
            href={mapsHref}
            rel="noreferrer"
            target="_blank"
          >
            {t("checkOnGoogleMaps")}
          </a>
        ) : null}
        {!required && point ? (
          <Button onClick={() => onChange("", "")} size="sm" variant="ghost">
            {t("clearCoordinates")}
          </Button>
        ) : null}
      </div>
      {open ? (
        <div className="grid gap-2">
          <p className="text-xs text-content-muted">{t("mapHint")}</p>
          <div className="h-80 overflow-hidden rounded-[22px] border border-line">
            <CoordinatePickerMap
              fallbackCenter={fallbackCenter}
              onPick={({ lat: newLat, lng: newLng }) => onChange(newLat.toFixed(6), newLng.toFixed(6))}
              value={point}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** "" -> null; anything else must be a number (validated by the browser pattern and the backend). */
export function parseCoordinate(value: string): number | null {
  const trimmed = value.trim().replace(",", ".");
  if (trimmed === "") return null;
  const number = Number(trimmed);
  return Number.isFinite(number) ? number : Number.NaN;
}
