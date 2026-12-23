"use client";

import { ArrowDown, ArrowUp, ImagePlus, Star, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { AppImage } from "@/components/common/app-image";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";
import { inputClass, Panel, useAdminRequest, type Status } from "./editor-kit";
import type { AdminImage, ImageResource } from "./types";

const MAX_BYTES = 10 * 1024 * 1024; // backend: settings.upload_max_bytes
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];

type Kind = "photo" | "menu";

/**
 * The photo gallery of a place, stay or restaurant: upload, alt text, order (the first photo is the cover), delete.
 * Restaurants have two groups, photos and menu pages; the order sent to the backend is photos first, then menus.
 */
export function ImageManager({
  resource,
  recordId,
  initialImages,
  recordName
}: {
  resource: ImageResource;
  recordId: string;
  initialImages: AdminImage[];
  recordName: string;
}) {
  const t = useTranslations("admin.content.images");
  const request = useAdminRequest();
  const [images, setImages] = useState(initialImages);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>({ tone: "idle", text: "" });
  const base = `/api/admin/${resource}/${encodeURIComponent(recordId)}/images`;
  const hasKinds = resource === "restaurants";
  const groups: Kind[] = hasKinds ? ["photo", "menu"] : ["photo"];
  const ofKind = (kind: Kind) => images.filter((image) => (image.kind ?? "photo") === kind);

  async function run(action: () => Promise<AdminImage[]>, success: string) {
    setBusy(true);
    setStatus({ tone: "idle", text: t("working") });
    try {
      setImages(await action());
      setStatus({ tone: "success", text: success });
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : t("failed") });
    } finally {
      setBusy(false);
    }
  }

  async function upload(files: FileList | null, kind: Kind) {
    const list = Array.from(files ?? []);
    if (list.length === 0) return;
    const invalid = list.find((file) => !ACCEPTED.includes(file.type));
    if (invalid) return setStatus({ tone: "error", text: t("wrongType", { name: invalid.name }) });
    const large = list.find((file) => file.size > MAX_BYTES);
    if (large) return setStatus({ tone: "error", text: t("tooLarge", { name: large.name }) });
    await run(
      async () => {
        let latest = images;
        for (const [index, file] of list.entries()) {
          setStatus({ tone: "idle", text: t("uploading", { current: index + 1, total: list.length }) });
          const params = new URLSearchParams({ kind });
          latest = await request<AdminImage[]>(`${base}?${params}`, {
            method: "POST",
            body: file,
            headers: { "Content-Type": file.type }
          });
          setImages(latest);
        }
        return latest;
      },
      t("uploaded", { count: list.length })
    );
  }

  function orderedIds(next: Record<Kind, AdminImage[]>) {
    return groups.flatMap((kind) => next[kind]).map((image) => image.id);
  }

  function move(kind: Kind, index: number, target: number) {
    const current = Object.fromEntries(groups.map((g) => [g, ofKind(g)])) as Record<Kind, AdminImage[]>;
    const list = [...current[kind]];
    const [item] = list.splice(index, 1);
    list.splice(target, 0, item);
    current[kind] = list;
    void run(
      () => request<AdminImage[]>(`${base}/order`, { method: "PUT", json: { ids: orderedIds(current) } }),
      target === 0 && kind === "photo" ? t("coverSet") : t("reordered")
    );
  }

  return (
    <Panel description={t("intro")} title={t("title")}>
      <p
        aria-live="polite"
        className={cn(
          "text-sm",
          status.tone === "error" ? "text-danger" : status.tone === "success" ? "text-success" : "text-content-muted"
        )}
      >
        {status.text || t("count", { count: images.length })}
      </p>
      {groups.map((kind) => (
        <ImageGroup
          busy={busy}
          hasKinds={hasKinds}
          images={ofKind(kind)}
          key={kind}
          kind={kind}
          onAlt={(image, alt) =>
            run(() => request<AdminImage[]>(`${base}/${image.id}`, { method: "PATCH", json: { alt } }), t("altSaved"))
          }
          onDelete={(image) => {
            if (!window.confirm(t("confirmDelete"))) return;
            void run(() => request<AdminImage[]>(`${base}/${image.id}`, { method: "DELETE" }), t("deleted"));
          }}
          onKind={(image, next) =>
            run(
              () => request<AdminImage[]>(`${base}/${image.id}`, { method: "PATCH", json: { kind: next } }),
              t("kindChanged")
            )
          }
          onMove={(index, target) => move(kind, index, target)}
          onUpload={(files) => upload(files, kind)}
          recordName={recordName}
        />
      ))}
    </Panel>
  );
}

function ImageGroup({
  kind,
  images,
  hasKinds,
  busy,
  recordName,
  onUpload,
  onMove,
  onAlt,
  onDelete,
  onKind
}: {
  kind: Kind;
  images: AdminImage[];
  hasKinds: boolean;
  busy: boolean;
  recordName: string;
  onUpload: (files: FileList | null) => void;
  onMove: (index: number, target: number) => void;
  onAlt: (image: AdminImage, alt: string) => void;
  onDelete: (image: AdminImage) => void;
  onKind: (image: AdminImage, kind: Kind) => void;
}) {
  const t = useTranslations("admin.content.images");
  const fileInput = useRef<HTMLInputElement>(null);
  return (
    <div className="grid gap-3 rounded-[22px] border border-line/70 bg-surface/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">{hasKinds ? t(kind === "photo" ? "photos" : "menus") : t("photos")}</h3>
        <input
          accept={ACCEPTED.join(",")}
          className="sr-only"
          multiple
          onChange={(event) => {
            onUpload(event.target.files);
            event.target.value = "";
          }}
          ref={fileInput}
          tabIndex={-1}
          type="file"
        />
        <Button disabled={busy} onClick={() => fileInput.current?.click()} size="sm" variant="outline">
          <ImagePlus aria-hidden className="size-4" />
          {kind === "menu" ? t("uploadMenu") : t("upload")}
        </Button>
      </div>
      <p className="text-xs text-content-muted">{t("rules")}</p>
      {images.length === 0 ? (
        <p className="rounded-app bg-surface-muted/60 px-3 py-4 text-sm text-content-muted">{t("empty")}</p>
      ) : (
        <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {images.map((image, index) => (
            <ImageCard
              busy={busy}
              hasKinds={hasKinds}
              image={image}
              index={index}
              isCover={kind === "photo" && index === 0}
              key={image.id}
              last={index === images.length - 1}
              onAlt={(alt) => onAlt(image, alt)}
              onDelete={() => onDelete(image)}
              onKind={(next) => onKind(image, next)}
              onMove={(target) => onMove(index, target)}
              recordName={recordName}
            />
          ))}
        </ol>
      )}
    </div>
  );
}

function ImageCard({
  image,
  index,
  last,
  isCover,
  hasKinds,
  busy,
  recordName,
  onMove,
  onAlt,
  onDelete,
  onKind
}: {
  image: AdminImage;
  index: number;
  last: boolean;
  isCover: boolean;
  hasKinds: boolean;
  busy: boolean;
  recordName: string;
  onMove: (target: number) => void;
  onAlt: (alt: string) => void;
  onDelete: () => void;
  onKind: (kind: Kind) => void;
}) {
  const t = useTranslations("admin.content.images");
  const [alt, setAlt] = useState(image.alt);
  const uploaded = image.url.startsWith("/api/media/uploads/");
  return (
    <li className="overflow-hidden rounded-[20px] border border-line bg-surface-elevated shadow-sm">
      <div className="relative">
        <AppImage
          alt={image.alt || recordName}
          className="aspect-[4/3] rounded-none"
          sizes="(min-width: 1280px) 300px, (min-width: 640px) 45vw, 90vw"
          src={image.url}
        />
        <span className="absolute left-2 top-2 rounded-full bg-surface-inverse/80 px-2 py-0.5 text-xs font-semibold text-content-inverse">
          {isCover ? t("cover") : `#${index + 1}`}
        </span>
        <span className="absolute right-2 top-2 rounded-full bg-surface-elevated/90 px-2 py-0.5 text-[11px] font-semibold text-content-muted">
          {uploaded ? t("sourceUpload") : t("sourceCatalog")}
        </span>
      </div>
      <div className="grid gap-2 p-3">
        <label className="grid gap-1 text-xs font-semibold text-content-muted">
          {t("alt")}
          <input
            className={inputClass}
            maxLength={300}
            onBlur={() => {
              if (alt.trim() && alt !== image.alt) onAlt(alt.trim());
            }}
            onChange={(event) => setAlt(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                event.currentTarget.blur();
              }
            }}
            value={alt}
          />
        </label>
        <div className="flex flex-wrap gap-1.5">
          {!isCover && image.kind !== "menu" ? (
            <Button disabled={busy} onClick={() => onMove(0)} size="sm" variant="outline">
              <Star aria-hidden className="size-3.5" />
              {t("makeCover")}
            </Button>
          ) : null}
          <Button
            aria-label={t("moveUp")}
            disabled={busy || index === 0}
            onClick={() => onMove(index - 1)}
            size="sm"
            title={t("moveUp")}
            variant="ghost"
          >
            <ArrowUp aria-hidden className="size-4" />
          </Button>
          <Button
            aria-label={t("moveDown")}
            disabled={busy || last}
            onClick={() => onMove(index + 1)}
            size="sm"
            title={t("moveDown")}
            variant="ghost"
          >
            <ArrowDown aria-hidden className="size-4" />
          </Button>
          {hasKinds ? (
            <Button
              disabled={busy}
              onClick={() => onKind(image.kind === "menu" ? "photo" : "menu")}
              size="sm"
              variant="ghost"
            >
              {image.kind === "menu" ? t("toPhoto") : t("toMenu")}
            </Button>
          ) : null}
          <Button
            aria-label={t("delete")}
            className="ml-auto text-danger"
            disabled={busy}
            onClick={onDelete}
            size="sm"
            title={t("delete")}
            variant="ghost"
          >
            <Trash2 aria-hidden className="size-4" />
          </Button>
        </div>
      </div>
    </li>
  );
}
