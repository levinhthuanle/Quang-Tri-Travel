import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { AppShell, PageContainer } from "@/components/layout/app-shell";
import { Link } from "@/i18n/navigation";
import { backend } from "@/lib/api/backend";
import { areaName } from "@/modules/areas/shared";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const place = await backend.places.get(slug);
  if (place) return { title: place.nameVi, description: place.excerptVi };
  return { title: (await getTranslations("catalog.place"))("notFound") };
}

/** A real tourist place (GET /api/places/{slug}): photos, the docx description, stays nearby. */
export default async function PlaceDetailPage({ params }: Props) {
  const { slug } = await params;
  const [place, t, locale] = await Promise.all([
    backend.places.get(slug),
    getTranslations("catalog.place"),
    getLocale()
  ]);
  if (!place) notFound();
  const [cover, ...rest] = place.images;
  const paragraphs = place.descriptionVi.split(/\n{2,}/).filter(Boolean);
  const mapHref =
    place.latitude != null && place.longitude != null
      ? `https://www.openstreetmap.org/?mlat=${place.latitude}&mlon=${place.longitude}#map=15/${place.latitude}/${place.longitude}`
      : null;

  return (
    <AppShell>
      <PageContainer size="6xl">
        <Link className="text-sm font-bold text-brand-strong" href="/places">
          {t("back")}
        </Link>

        <header className="overflow-hidden rounded-[28px] bg-surface-elevated/[0.88] shadow-panel">
          {cover ? (
            <div className="relative aspect-[16/9] max-h-[520px] w-full">
              <Image
                alt={cover.alt}
                className="object-cover"
                fill
                priority
                quality={75}
                sizes="(min-width: 1280px) 1200px, 100vw"
                src={cover.url}
              />
              {cover.credit ? (
                <PhotoCredit
                  className="absolute bottom-2 right-3 rounded-full bg-black/55 px-2.5 py-1 text-white"
                  credit={cover.credit}
                  label={t("photoBy")}
                />
              ) : null}
            </div>
          ) : null}
          <div className="p-5 md:p-8">
            <p className="text-sm font-semibold text-brand-strong">{areaName(place.area, locale)}</p>
            <h1 className="mt-1 text-page-title text-content">{place.nameVi}</h1>
            {place.subtitleVi ? <p className="mt-2 text-lg text-content-muted">{place.subtitleVi}</p> : null}
            <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
              <div>
                <dt className="text-content-muted">{t("address")}</dt>
                <dd className="font-semibold">{place.address}</dd>
              </div>
              {place.openingHoursVi ? (
                <div>
                  <dt className="text-content-muted">{t("openingHours")}</dt>
                  <dd className="font-semibold">{place.openingHoursVi}</dd>
                </div>
              ) : null}
              {place.ticketPriceVi ? (
                <div>
                  <dt className="text-content-muted">{t("ticketPrice")}</dt>
                  <dd className="font-semibold">{place.ticketPriceVi}</dd>
                </div>
              ) : null}
              {mapHref ? (
                <div>
                  <dt className="text-content-muted">{t("area")}</dt>
                  <dd>
                    <a
                      className="font-semibold text-brand-strong underline-offset-4 hover:underline"
                      href={mapHref}
                      rel="noreferrer"
                      target="_blank"
                    >
                      {t("openMap")}
                    </a>
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
        </header>

        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <article className="rounded-[28px] bg-surface-elevated/[0.88] p-5 shadow-panel md:p-8">
            <h2 className="text-section-title">{t("about")}</h2>
            {paragraphs.length > 0 ? (
              <div className="mt-4 max-w-[70ch] space-y-4 text-base leading-8 text-content">
                {paragraphs.map((text, i) => (
                  <p key={i}>{text}</p>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-content-muted">{t("noDescription")}</p>
            )}

            {rest.length > 0 ? (
              <>
                <h2 className="mt-10 text-section-title">{t("photos")}</h2>
                <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
                  {rest.map((image) => (
                    <li key={image.url}>
                      <div className="relative aspect-[4/3] overflow-hidden rounded-app">
                        <Image
                          alt={image.alt}
                          className="object-cover"
                          fill
                          sizes="(min-width: 768px) 30vw, 60vw"
                          src={image.url}
                        />
                      </div>
                      {image.credit ? (
                        <PhotoCredit className="mt-1 text-content-muted" credit={image.credit} label={t("photoBy")} />
                      ) : null}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <p className="mt-6 text-xs text-content-muted">{t("rights")}</p>
          </article>

          {place.nearbyStays.length > 0 ? (
            <aside className="h-fit rounded-[28px] bg-surface-elevated/[0.88] p-5 shadow-panel">
              <h2 className="text-card-title">{t("stays")}</h2>
              <ul className="mt-4 space-y-4">
                {place.nearbyStays.map((stay) => (
                  <li className="flex gap-3" key={stay.slug}>
                    <span className="relative size-14 shrink-0 overflow-hidden rounded-app-sm bg-surface-muted">
                      {stay.image ? (
                        <Image alt="" className="object-cover" fill sizes="56px" src={stay.image.url} />
                      ) : null}
                    </span>
                    <span className="min-w-0 text-sm">
                      <span className="block font-semibold">{stay.name}</span>
                      <span className="block truncate text-content-muted">{stay.address}</span>
                      {stay.phones[0] ? (
                        <a className="font-semibold text-brand-strong" href={`tel:${stay.phones[0]}`}>
                          {t("call")} {stay.phones[0]}
                        </a>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </aside>
          ) : null}
        </div>
      </PageContainer>
    </AppShell>
  );
}

/** "Ảnh: Author · CC BY-SA 4.0" linking to the Commons file page (required attribution for imported photos). */
function PhotoCredit({
  credit,
  label,
  className
}: {
  credit: { author: string | null; license: string | null; sourceUrl: string | null };
  label: string;
  className?: string;
}) {
  const text = [credit.author, credit.license].filter(Boolean).join(" · ");
  const body = `${label}: ${text}`;
  return (
    <p className={`line-clamp-1 text-[11px] leading-5 ${className ?? ""}`}>
      {credit.sourceUrl ? (
        <a className="underline-offset-2 hover:underline" href={credit.sourceUrl} rel="noreferrer" target="_blank">
          {body}
        </a>
      ) : (
        body
      )}
    </p>
  );
}
