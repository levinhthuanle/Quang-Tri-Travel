"use client";

import {
  Ban,
  CheckCircle2,
  Trash2,
  Flag,
  Image as ImageIcon,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  Store,
  Tags,
  Utensils,
  Unlock,
  Users
} from "lucide-react";
import type { PriceRange, RestaurantType, ReviewStatus, UserRole } from "@/lib/domain";
import { useLocale, useTranslations } from "next-intl";
import { FormEvent, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AdminSectionNav } from "@/components/admin/content/admin-section-nav";
import { AppImage } from "@/components/common/app-image";
import { Link } from "@/i18n/navigation";
import { formatNumber, formatRating, formatVnd } from "@/lib/format";
import { useApiErrorMessage } from "@/i18n/api-error";
import { areaName } from "@/modules/areas/shared";

type AdminT = ReturnType<typeof useTranslations<"admin">>;

type AreaLabel = { nameVi: string; nameEn?: string | null };

type AreaOption = {
  id: string;
  slug: string;
  nameVi: string;
  nameEn?: string | null;
  latitude: number;
  longitude: number;
  isActive: boolean;
};

type AdminPayload = {
  user: {
    id: string;
    fullName: string;
    email: string;
    role: string;
  };
  dashboard: {
    stats: {
      users: number;
      lockedUsers: number;
      restaurants: number;
      inactiveRestaurants: number;
      reviews: number;
      hiddenReviews: number;
      flaggedReviews: number;
      tours: number;
    };
    recentReviews: Array<{
      id: string;
      rating: number;
      status: string;
      comment: string;
      createdAt: string;
      user: { fullName: string; email: string };
      restaurant: { name: string; area: AreaLabel };
    }>;
    recentTours: Array<{
      id: string;
      title: string;
      totalCost: number;
      createdAt: string;
      user: { fullName: string; email: string };
      area: AreaLabel | null;
    }>;
  };
  restaurants: {
    items: AdminRestaurant[];
    pagination: { total: number };
  };
  users: {
    items: AdminUser[];
    pagination: { total: number };
  };
  reviews: {
    items: AdminReview[];
    pagination: { total: number };
  };
  areas: AreaOption[];
  enums: {
    roles: string[];
    reviewStatuses: string[];
    restaurantTypes: string[];
    priceRanges: string[];
  };
};

type AdminRestaurant = {
  id: string;
  name: string;
  slug: string;
  description: string;
  culturalStory: string;
  eatingTips: string;
  address: string;
  latitude: number;
  longitude: number;
  type: string;
  priceRange: string;
  minPrice: number;
  maxPrice: number;
  ratingAverage: number;
  ratingCount: number;
  averageMealMinutes: number;
  isVegetarianFriendly: boolean;
  isSpicy: boolean;
  isActive: boolean;
  area: { id: string; slug: string } & AreaLabel;
  images: Array<{ id: string; url: string; alt: string; sortOrder: number }>;
  tags: Array<{ id: string; name: string }>;
  menuCategories: Array<{
    id: string;
    name: string;
    sortOrder: number;
    items: Array<{
      id: string;
      name: string;
      description: string;
      price: number;
      isVegetarian: boolean;
      isSpicy: boolean;
      allergens: unknown;
    }>;
  }>;
  _count: { reviews: number; favorites: number; tourStops: number };
};

type MenuPayloadItem = {
  name: string;
  description?: string;
  price: number;
  isVegetarian: boolean;
  isSpicy: boolean;
  allergens: string[];
};

type RestaurantFormPayload = {
  areaId?: string;
  name?: string;
  description?: string;
  culturalStory?: string;
  eatingTips?: string;
  address?: string;
  imageUrl?: string;
  imageAlt?: string;
  tags?: string[];
  menuItems?: MenuPayloadItem[];
  latitude?: number;
  longitude?: number;
  type?: string;
  priceRange?: string;
  averageMealMinutes?: number;
  minPrice?: number;
  maxPrice?: number;
  isVegetarianFriendly?: boolean;
  isSpicy?: boolean;
  isActive?: boolean;
};

type UploadedImageState = {
  dataUrl: string;
  fileName: string;
};

type AdminUser = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  isLocked: boolean;
  _count: { reviews: number; favorites: number; foodTours: number };
};

type AdminReview = {
  id: string;
  rating: number;
  comment: string;
  status: string;
  moderationReason: string | null;
  user: { id: string; fullName: string; email: string };
  restaurant: { id: string; name: string; slug: string; area: AreaLabel };
};

const tabs = ["overview", "restaurants", "users", "reviews"] as const;
const moderatorTabs = ["reviews"] as const;
const MAX_IMAGE_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_IMAGE_DATA_URL_LENGTH = 1500000;
const IMAGE_MAX_DIMENSION = 1200;

function optionalFormText(form: FormData, key: string) {
  const value = String(form.get(key) ?? "").trim();
  return value.length > 0 ? value : undefined;
}

function parseCsv(value: FormDataEntryValue | null) {
  return String(value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseBooleanToken(value: string | undefined, fallback = false) {
  if (!value) return fallback;
  return ["true", "yes", "1", "vegetarian", "spicy", "y"].includes(value.trim().toLowerCase());
}

function parseMenuItems(value: FormDataEntryValue | null): MenuPayloadItem[] | undefined {
  const lines = String(value ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return undefined;

  return lines.map((line) => {
    const [name = "", description = "", price = "0", vegetarian = "", spicy = "", allergens = ""] = line
      .split("|")
      .map((part) => part.trim());

    return {
      name,
      description: description || undefined,
      price: Number(price || 0),
      isVegetarian: parseBooleanToken(vegetarian),
      isSpicy: parseBooleanToken(spicy),
      allergens: allergens
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    };
  });
}

function menuItemsToText(restaurant: AdminRestaurant) {
  return restaurant.menuCategories
    .flatMap((category) => category.items)
    .map((item) => {
      const allergens = Array.isArray(item.allergens)
        ? item.allergens.filter((allergen): allergen is string => typeof allergen === "string").join(", ")
        : "";
      return [
        item.name,
        item.description,
        String(item.price),
        item.isVegetarian ? "true" : "false",
        item.isSpicy ? "true" : "false",
        allergens
      ].join(" | ");
    })
    .join("\n");
}

function defaultMenuText(t: AdminT) {
  return [t("form.defaultMenuSignature"), t("form.defaultMenuDrink")].join("\n");
}

function tagsToText(restaurant: AdminRestaurant) {
  return restaurant.tags.map((tag) => tag.name).join(", ");
}

async function compressImageFile(file: File, t: AdminT): Promise<UploadedImageState> {
  if (!file.type.startsWith("image/")) {
    throw new Error(t("errors.imageType"));
  }

  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    throw new Error(t("errors.imageTooLarge"));
  }

  const objectUrl = URL.createObjectURL(file);

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new window.Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error(t("errors.imageUnreadable")));
      element.src = objectUrl;
    });

    const scale = Math.min(1, IMAGE_MAX_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");
    if (!context) throw new Error(t("errors.imageUnsupported"));

    context.drawImage(image, 0, 0, width, height);

    let dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    if (dataUrl.length > MAX_IMAGE_DATA_URL_LENGTH) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.68);
    }
    if (dataUrl.length > MAX_IMAGE_DATA_URL_LENGTH) {
      throw new Error(t("errors.imageStillTooLarge"));
    }

    return {
      dataUrl,
      fileName: file.name
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

type DescribeError = (body: unknown, fallback: string) => string;

async function patchJson<T>(url: string, body: unknown, fallbackError: string, describe: DescribeError) {
  const response = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  const payload = await response.json();
  if (!response.ok) throw new Error(describe(payload, fallbackError));
  // Admin writes answer { ok: true, data: <record> } (specs/008-fastapi-backend/contracts/api.md).
  return payload.data as T;
}

async function deleteJson<T>(url: string, fallbackError: string, describe: DescribeError) {
  const response = await fetch(url, {
    method: "DELETE"
  });

  const payload = await response.json();
  if (!response.ok) throw new Error(describe(payload, fallbackError));
  // Admin writes answer { ok: true, data: <record> } (specs/008-fastapi-backend/contracts/api.md).
  return payload.data as T;
}

export function AdminDashboard({ initialData }: { initialData: AdminPayload }) {
  const t = useTranslations("admin");
  const apiErrorMessage = useApiErrorMessage();
  const tCommon = useTranslations("common");
  const tEnums = useTranslations("enums");
  const locale = useLocale();
  const isModeratorOnly = initialData.user.role === "MODERATOR";
  const availableTabs = isModeratorOnly ? moderatorTabs : tabs;
  const [activeTab, setActiveTab] = useState<(typeof tabs)[number]>(
    isModeratorOnly ? "reviews" : "overview"
  );
  const [restaurants, setRestaurants] = useState(initialData.restaurants.items);
  const [users, setUsers] = useState(initialData.users.items);
  const [reviews, setReviews] = useState(initialData.reviews.items);
  const [editingRestaurantId, setEditingRestaurantId] = useState<string | null>(null);
  const [createImageUpload, setCreateImageUpload] = useState<UploadedImageState | null>(null);
  const [editImageUploads, setEditImageUploads] = useState<Record<string, UploadedImageState>>({});
  const [message, setMessage] = useState(() => t("status.ready"));
  const [messageTone, setMessageTone] = useState<"info" | "success" | "error">("info");
  const [isPending, startTransition] = useTransition();
  const restaurantEditorRef = useRef<HTMLFormElement | null>(null);

  const selectedRestaurant = useMemo(
    () => restaurants.find((restaurant) => restaurant.id === editingRestaurantId) ?? null,
    [editingRestaurantId, restaurants]
  );
  const selectedEditImage = selectedRestaurant ? editImageUploads[selectedRestaurant.id] : undefined;
  const selectedImageUrl = selectedEditImage?.dataUrl ?? selectedRestaurant?.images[0]?.url ?? "";

  useEffect(() => {
    if (!editingRestaurantId || activeTab !== "restaurants") return;

    const timer = window.setTimeout(() => {
      restaurantEditorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);

    return () => window.clearTimeout(timer);
  }, [activeTab, editingRestaurantId]);

  function showMessage(text: string, tone: "info" | "success" | "error" = "info") {
    setMessage(text);
    setMessageTone(tone);
  }

  function runAction(action: () => Promise<void>) {
    startTransition(async () => {
      try {
        await action();
      } catch (error) {
        showMessage(error instanceof Error ? error.message : t("status.unexpectedError"), "error");
      }
    });
  }

  function updateRestaurant(id: string, body: RestaurantFormPayload) {
    runAction(async () => {
      const payload = await patchJson<AdminRestaurant>(
        `/api/admin/restaurants/${id}`,
        body,
        t("errors.requestFailed"),
        apiErrorMessage
      );
      setRestaurants((current) =>
        current.map((restaurant) => (restaurant.id === id ? payload : restaurant))
      );
      showMessage(t("status.restaurantUpdated"), "success");
    });
  }

  function deleteRestaurant(restaurant: AdminRestaurant) {
    const confirmed = window.confirm(t("confirmDelete", { name: restaurant.name }));
    if (!confirmed) return;

    runAction(async () => {
      await deleteJson<{ deleted: boolean; id: string; name: string }>(
        `/api/admin/restaurants/${restaurant.id}`,
        t("errors.requestFailed"),
        apiErrorMessage
      );
      setRestaurants((current) => current.filter((item) => item.id !== restaurant.id));
      setEditingRestaurantId((current) => (current === restaurant.id ? null : current));
      setEditImageUploads((current) => {
        const next = { ...current };
        delete next[restaurant.id];
        return next;
      });
      showMessage(t("status.restaurantDeleted", { name: restaurant.name }), "success");
    });
  }

  function openRestaurantEditor(id: string) {
    setEditingRestaurantId(id);
    showMessage(t("status.editorOpened"), "info");
  }

  async function handleCreateImageFile(file: File | undefined) {
    if (!file) {
      setCreateImageUpload(null);
      return;
    }

    try {
      showMessage(t("status.processingImage"), "info");
      const image = await compressImageFile(file, t);
      setCreateImageUpload(image);
      showMessage(t("status.imageReadyCreate"), "success");
    } catch (error) {
      setCreateImageUpload(null);
      showMessage(error instanceof Error ? error.message : t("errors.imageProcessFailed"), "error");
    }
  }

  async function handleEditImageFile(restaurantId: string, file: File | undefined) {
    if (!file) {
      setEditImageUploads((current) => {
        const next = { ...current };
        delete next[restaurantId];
        return next;
      });
      return;
    }

    try {
      showMessage(t("status.processingImage"), "info");
      const image = await compressImageFile(file, t);
      setEditImageUploads((current) => ({ ...current, [restaurantId]: image }));
      showMessage(t("status.imageReadyEdit"), "success");
    } catch (error) {
      showMessage(error instanceof Error ? error.message : t("errors.imageProcessFailed"), "error");
    }
  }

  function updateUser(id: string, body: Partial<AdminUser>) {
    runAction(async () => {
      const payload = await patchJson<AdminUser>(`/api/admin/users/${id}`, body, t("errors.requestFailed"), apiErrorMessage);
      setUsers((current) => current.map((user) => (user.id === id ? payload : user)));
      showMessage(t("status.userUpdated"), "success");
    });
  }

  function moderateReview(id: string, status: string) {
    runAction(async () => {
      const payload = await patchJson<AdminReview>(
        `/api/admin/reviews/${id}`,
        {
          status,
          reason: t("moderationReason", { status: tEnums(`reviewStatus.${status as ReviewStatus}`) })
        },
        t("errors.requestFailed"),
        apiErrorMessage
      );
      setReviews((current) => current.map((review) => (review.id === id ? payload : review)));
      showMessage(t("status.reviewModerated"), "success");
    });
  }

  function createRestaurant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const area = initialData.areas.find((item) => item.id === String(form.get("areaId"))) ?? initialData.areas[0];

    const body: RestaurantFormPayload = {
      areaId: String(form.get("areaId")),
      name: String(form.get("name")),
      description: String(form.get("description")),
      culturalStory: String(form.get("culturalStory")),
      eatingTips: String(form.get("eatingTips")),
      address: String(form.get("address")),
      imageUrl: optionalFormText(form, "imageUrl"),
      imageAlt: optionalFormText(form, "imageAlt"),
      tags: parseCsv(form.get("tags")),
      menuItems: parseMenuItems(form.get("menuItems")),
      latitude: Number(form.get("latitude") || area.latitude),
      longitude: Number(form.get("longitude") || area.longitude),
      type: String(form.get("type")),
      priceRange: String(form.get("priceRange")),
      averageMealMinutes: Number(form.get("averageMealMinutes") || 45),
      minPrice: Number(form.get("minPrice") || 30000),
      maxPrice: Number(form.get("maxPrice") || 120000),
      isVegetarianFriendly: form.get("isVegetarianFriendly") === "on",
      isSpicy: form.get("isSpicy") === "on",
      isActive: true
    };

    runAction(async () => {
      const response = await fetch("/api/admin/restaurants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(apiErrorMessage(payload, t("errors.createFailed")));
      const created = payload.data as AdminRestaurant;
      setRestaurants((current) => [created, ...current]);
      setEditingRestaurantId(created.id);
      showMessage(t("status.restaurantCreated"), "success");
      setCreateImageUpload(null);
      event.currentTarget.reset();
    });
  }

  return (
    <main className="min-h-screen p-4 text-ink md:p-6">
      <section className="mx-auto max-w-7xl space-y-5">
        {isModeratorOnly ? null : <AdminSectionNav />}
        <header className="rounded-[24px] bg-white/90 p-5 shadow-panel">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-clay-700">{t("header.eyebrow")}</p>
              <h1 className="mt-2 text-3xl font-bold md:text-4xl">
                {isModeratorOnly ? t("header.titleModerator") : t("header.titleAdmin")}
              </h1>
              <p className="mt-2 text-sm leading-6 text-stone-600">
                {t("header.signedInAs", { name: initialData.user.fullName, email: initialData.user.email })}{" "}
                {isModeratorOnly ? t("header.introModerator") : t("header.introAdmin")}
              </p>
            </div>
            <div className="space-y-3">
              <div className="flex flex-wrap justify-start gap-2 lg:justify-end">
                <Link
                  className="rounded-2xl border border-clay-100 bg-white px-4 py-3 text-sm font-bold text-clay-700 shadow-sm transition hover:text-ink"
                  href="/"
                >
                  {t("header.backToDashboard")}
                </Link>
              </div>
              <div className="flex flex-wrap gap-2">
                {availableTabs.map((tab) => (
                  <button
                    className={`rounded-2xl px-4 py-3 text-sm font-bold transition ${
                      activeTab === tab ? "bg-ink text-white" : "bg-white text-stone-600 shadow-sm hover:text-ink"
                    }`}
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    type="button"
                  >
                    {t(`tabs.${tab}`)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </header>

        <div
          className={`flex items-center gap-2 rounded-2xl px-4 py-3 text-sm ${
            messageTone === "error"
              ? "bg-red-50 text-red-700"
              : messageTone === "success"
                ? "bg-leaf-500/10 text-leaf-700"
                : "bg-white/80 text-stone-600"
          }`}
        >
          <RefreshCw className={isPending ? "animate-spin" : ""} size={16} />
          {message}
        </div>

        {activeTab === "overview" ? (
          <section className="space-y-5">
            <div className="grid gap-4 md:grid-cols-4">
              <Stat label={t("stats.users")} locale={locale} value={initialData.dashboard.stats.users} detail={t("stats.lockedCount", { count: initialData.dashboard.stats.lockedUsers })} icon={<Users size={20} />} />
              <Stat label={t("stats.restaurants")} locale={locale} value={initialData.dashboard.stats.restaurants} detail={t("stats.hiddenCount", { count: initialData.dashboard.stats.inactiveRestaurants })} icon={<Store size={20} />} />
              <Stat label={t("stats.reviews")} locale={locale} value={initialData.dashboard.stats.reviews} detail={t("stats.flaggedCount", { count: initialData.dashboard.stats.flaggedReviews })} icon={<Flag size={20} />} />
              <Stat label={t("stats.tours")} locale={locale} value={initialData.dashboard.stats.tours} detail={t("stats.toursDetail")} icon={<Shield size={20} />} />
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <section className="rounded-[24px] bg-white/88 p-5 shadow-panel">
                <h2 className="text-xl font-bold">{t("overview.recentReviews")}</h2>
                <div className="mt-4 space-y-3">
                  {initialData.dashboard.recentReviews.map((review) => (
                    <article className="rounded-2xl border border-clay-100 p-4" key={review.id}>
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-bold">{review.restaurant.name}</p>
                        <span className="rounded-full bg-clay-50 px-3 py-1 text-xs font-bold text-clay-700">
                          {tEnums(`reviewStatus.${review.status as ReviewStatus}`)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-stone-600">
                        {t("overview.reviewLine", { rating: review.rating, name: review.user.fullName, comment: review.comment })}
                      </p>
                    </article>
                  ))}
                </div>
              </section>

              <section className="rounded-[24px] bg-white/88 p-5 shadow-panel">
                <h2 className="text-xl font-bold">{t("overview.recentTours")}</h2>
                <div className="mt-4 space-y-3">
                  {initialData.dashboard.recentTours.map((tour) => (
                    <article className="rounded-2xl border border-clay-100 p-4" key={tour.id}>
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-bold">{tour.title}</p>
                        <span className="text-sm font-bold text-leaf-700">{formatVnd(tour.totalCost, locale)}</span>
                      </div>
                      <p className="mt-1 text-sm text-stone-600">
                        {t("overview.tourLine", {
                          area: tour.area ? areaName(tour.area, locale) : "Quảng Trị",
                          name: tour.user.fullName
                        })}
                      </p>
                    </article>
                  ))}
                </div>
              </section>
            </div>
          </section>
        ) : null}

        {activeTab === "restaurants" ? (
          <section className="grid gap-5 xl:grid-cols-[0.95fr_1.05fr]">
            <form className="rounded-[24px] bg-white/88 p-5 shadow-panel" onSubmit={createRestaurant}>
              <h2 className="text-xl font-bold">{t("form.createTitle")}</h2>
              <p className="mt-1 text-sm leading-6 text-stone-600">
                {t("form.createIntro")}
              </p>
              <div className="mt-4 grid gap-4">
                <div className="grid gap-3">
                  <label className="grid gap-1 text-sm font-bold text-stone-700">
                    {t("form.name")}
                    <input className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="name" placeholder={t("form.namePlaceholder")} required />
                  </label>
                  <label className="grid gap-1 text-sm font-bold text-stone-700">
                    {t("form.address")}
                    <input className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="address" placeholder={t("form.addressPlaceholder")} required />
                  </label>
                  <label className="grid gap-1 text-sm font-bold text-stone-700">
                    {t("form.description")}
                    <textarea className="min-h-24 rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="description" placeholder={t("form.descriptionPlaceholder")} required />
                  </label>
                  <label className="grid gap-1 text-sm font-bold text-stone-700">
                    {t("form.culturalStory")}
                    <textarea className="min-h-20 rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="culturalStory" placeholder={t("form.culturalStoryPlaceholder")} required defaultValue={t("form.culturalStoryDefault")} />
                  </label>
                  <label className="grid gap-1 text-sm font-bold text-stone-700">
                    {t("form.eatingTips")}
                    <input className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="eatingTips" placeholder={t("form.eatingTipsPlaceholder")} required defaultValue={t("form.eatingTipsDefault")} />
                  </label>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="grid gap-1 text-sm font-bold text-stone-700">
                    {t("form.area")}
                    <select className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="areaId" required>
                      {initialData.areas.map((area) => (
                        <option key={area.id} value={area.id}>
                          {areaName(area, locale)}
                          {area.isActive ? "" : t("form.areaHidden")}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm font-bold text-stone-700">
                    {t("form.type")}
                    <select className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="type" required>
                      {initialData.enums.restaurantTypes.map((type) => (
                        <option key={type} value={type}>
                          {tEnums(`restaurantType.${type as RestaurantType}`)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm font-bold text-stone-700">
                    {t("form.priceRange")}
                    <select className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="priceRange" required>
                      {initialData.enums.priceRanges.map((range) => (
                        <option key={range} value={range}>
                          {tEnums(`priceRange.${range as PriceRange}`)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm font-bold text-stone-700">
                    {t("form.mealMinutes")}
                    <input className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="averageMealMinutes" type="number" defaultValue={45} />
                  </label>
                  <label className="grid gap-1 text-sm font-bold text-stone-700">
                    {t("form.minPrice")}
                    <input className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="minPrice" type="number" defaultValue={30000} />
                  </label>
                  <label className="grid gap-1 text-sm font-bold text-stone-700">
                    {t("form.maxPrice")}
                    <input className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="maxPrice" type="number" defaultValue={120000} />
                  </label>
                  <label className="grid gap-1 text-sm font-bold text-stone-700">
                    {t("form.latitude")}
                    <input className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="latitude" placeholder={t("form.coordinatePlaceholder")} type="number" step="0.000001" />
                  </label>
                  <label className="grid gap-1 text-sm font-bold text-stone-700">
                    {t("form.longitude")}
                    <input className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="longitude" placeholder={t("form.coordinatePlaceholder")} type="number" step="0.000001" />
                  </label>
                </div>
                <div className="grid gap-3 rounded-2xl border border-clay-100 bg-clay-50/45 p-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-clay-700">
                    <ImageIcon size={17} />
                    {t("form.image")}
                  </div>
                  <input name="imageUrl" readOnly type="hidden" value={createImageUpload?.dataUrl ?? ""} />
                  <label className="grid gap-1 text-sm font-bold text-stone-700">
                    {t("form.uploadImage")}
                    <input
                      accept="image/jpeg,image/png,image/webp"
                      className="rounded-2xl border border-clay-100 bg-white px-4 py-3 font-normal"
                      onChange={(event) => void handleCreateImageFile(event.currentTarget.files?.[0])}
                      type="file"
                    />
                  </label>
                  {createImageUpload ? (
                    <div className="grid gap-2 rounded-2xl bg-white p-3">
                      <AppImage
                        alt={t("form.previewAlt")}
                        className="aspect-[4/3] rounded-xl"
                        sizes="280px"
                        src={createImageUpload.dataUrl}
                      />
                      <p className="truncate text-xs font-semibold text-stone-500">{createImageUpload.fileName}</p>
                    </div>
                  ) : null}
                  <label className="grid gap-1 text-sm font-bold text-stone-700">
                    {t("form.imageAlt")}
                    <input className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="imageAlt" placeholder={t("form.imageAltPlaceholder")} />
                  </label>
                </div>
                <div className="grid gap-3 rounded-2xl border border-clay-100 bg-clay-50/45 p-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-clay-700">
                    <Tags size={17} />
                    {t("form.tags")}
                  </div>
                  <input className="rounded-2xl border border-clay-100 px-4 py-3 text-sm" name="tags" placeholder={t("form.tagsPlaceholder")} />
                </div>
                <div className="grid gap-3 rounded-2xl border border-clay-100 bg-clay-50/45 p-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-clay-700">
                    <Utensils size={17} />
                    {t("form.menuItems")}
                  </div>
                  <p className="text-xs leading-5 text-stone-500">
                    {t("form.menuHint")}
                  </p>
                  <textarea
                    className="min-h-28 rounded-2xl border border-clay-100 px-4 py-3 text-sm"
                    name="menuItems"
                    defaultValue={defaultMenuText(t)}
                  />
                </div>
                <div className="flex flex-wrap gap-4 text-sm text-stone-600">
                  <label className="flex items-center gap-2">
                    <input name="isVegetarianFriendly" type="checkbox" /> {t("form.vegetarianFriendly")}
                  </label>
                  <label className="flex items-center gap-2">
                    <input name="isSpicy" type="checkbox" /> {t("form.spicy")}
                  </label>
                </div>
                <button className="inline-flex items-center justify-center gap-2 rounded-2xl bg-ink px-4 py-3 text-sm font-bold text-white" disabled={isPending} type="submit">
                  <Plus size={17} />
                  {t("form.create")}
                </button>
              </div>
            </form>

            <section className="space-y-4">
              <div className="rounded-[24px] bg-white/88 p-5 shadow-panel">
                <h2 className="text-xl font-bold">{t("restaurants.title", { total: initialData.restaurants.pagination.total })}</h2>
                <div className="mt-4 space-y-3">
                  {restaurants.map((restaurant) => {
                    const isEditing = restaurant.id === editingRestaurantId;
                    return (
                    <article
                      className={`rounded-2xl border p-4 transition ${
                        isEditing ? "border-clay-500 bg-clay-50/70 shadow-sm" : "border-clay-100"
                      }`}
                      key={restaurant.id}
                    >
                      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                        <div>
                          <p className="font-bold">{restaurant.name}</p>
                          <p className="mt-1 text-sm text-stone-600">
                            {areaName(restaurant.area, locale)} • {tEnums(`restaurantType.${restaurant.type as RestaurantType}`)} •{" "}
                            {formatVnd(restaurant.minPrice, locale)}-{formatVnd(restaurant.maxPrice, locale)} •{" "}
                            {formatRating(restaurant.ratingAverage, locale)}
                          </p>
                          <p className="mt-1 text-xs text-stone-500">
                            {t("restaurants.counts", {
                              images: restaurant.images.length,
                              menuItems: restaurant.menuCategories.reduce((total, category) => total + category.items.length, 0),
                              tags: restaurant.tags.length
                            })}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            aria-pressed={isEditing}
                            className={`rounded-xl px-3 py-2 text-xs font-bold ${
                              isEditing ? "bg-ink text-white" : "bg-clay-50 text-clay-700"
                            }`}
                            onClick={() => openRestaurantEditor(restaurant.id)}
                            type="button"
                          >
                            {isEditing ? t("restaurants.editing") : tCommon("edit")}
                          </button>
                          <button
                            className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold ${
                              restaurant.isActive ? "bg-red-50 text-red-700" : "bg-leaf-500/10 text-leaf-700"
                            }`}
                            onClick={() => updateRestaurant(restaurant.id, { isActive: !restaurant.isActive })}
                            type="button"
                          >
                            {restaurant.isActive ? <Ban size={14} /> : <CheckCircle2 size={14} />}
                            {restaurant.isActive ? t("restaurants.hide") : t("restaurants.restore")}
                          </button>
                          <button
                            className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-red-700"
                            onClick={() => deleteRestaurant(restaurant)}
                            type="button"
                          >
                            <Trash2 size={14} />
                            {tCommon("delete")}
                          </button>
                        </div>
                      </div>
                    </article>
                    );
                  })}
                </div>
              </div>

              {selectedRestaurant ? (
                <form
                  key={selectedRestaurant.id}
                  ref={restaurantEditorRef}
                  className="rounded-[24px] bg-white/88 p-5 shadow-panel"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    updateRestaurant(selectedRestaurant.id, {
                      name: String(form.get("name")),
                      description: String(form.get("description")),
                      culturalStory: String(form.get("culturalStory")),
                      eatingTips: String(form.get("eatingTips")),
                      address: String(form.get("address")),
                      imageUrl: optionalFormText(form, "imageUrl"),
                      imageAlt: optionalFormText(form, "imageAlt"),
                      tags: parseCsv(form.get("tags")),
                      menuItems: parseMenuItems(form.get("menuItems")),
                      latitude: Number(form.get("latitude")),
                      longitude: Number(form.get("longitude")),
                      type: String(form.get("type")) as AdminRestaurant["type"],
                      minPrice: Number(form.get("minPrice")),
                      maxPrice: Number(form.get("maxPrice")),
                      priceRange: String(form.get("priceRange")) as AdminRestaurant["priceRange"],
                      averageMealMinutes: Number(form.get("averageMealMinutes")),
                      isVegetarianFriendly: form.get("isVegetarianFriendly") === "on",
                      isSpicy: form.get("isSpicy") === "on"
                    });
                  }}
                >
                  <h2 className="text-xl font-bold">{t("form.editTitle")}</h2>
                  <p className="mt-1 text-sm text-stone-600">{selectedRestaurant.name}</p>
                  <div className="mt-4 grid gap-4">
                    <div className="grid gap-3 md:grid-cols-2">
                      <label className="grid gap-1 text-sm font-bold text-stone-700 md:col-span-2">
                        {t("form.name")}
                        <input className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="name" defaultValue={selectedRestaurant.name} />
                      </label>
                      <label className="grid gap-1 text-sm font-bold text-stone-700 md:col-span-2">
                        {t("form.address")}
                        <input className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="address" defaultValue={selectedRestaurant.address} />
                      </label>
                      <label className="grid gap-1 text-sm font-bold text-stone-700 md:col-span-2">
                        {t("form.description")}
                        <textarea className="min-h-24 rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="description" defaultValue={selectedRestaurant.description} />
                      </label>
                      <label className="grid gap-1 text-sm font-bold text-stone-700 md:col-span-2">
                        {t("form.culturalStory")}
                        <textarea className="min-h-20 rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="culturalStory" defaultValue={selectedRestaurant.culturalStory} />
                      </label>
                      <label className="grid gap-1 text-sm font-bold text-stone-700 md:col-span-2">
                        {t("form.eatingTips")}
                        <input className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="eatingTips" defaultValue={selectedRestaurant.eatingTips} />
                      </label>
                      <label className="grid gap-1 text-sm font-bold text-stone-700">
                        {t("form.type")}
                        <select className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="type" defaultValue={selectedRestaurant.type}>
                          {initialData.enums.restaurantTypes.map((type) => (
                            <option key={type} value={type}>
                              {tEnums(`restaurantType.${type as RestaurantType}`)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-1 text-sm font-bold text-stone-700">
                        {t("form.priceRange")}
                        <select className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="priceRange" defaultValue={selectedRestaurant.priceRange}>
                          {initialData.enums.priceRanges.map((range) => (
                            <option key={range} value={range}>
                              {tEnums(`priceRange.${range as PriceRange}`)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-1 text-sm font-bold text-stone-700">
                        {t("form.minPrice")}
                        <input className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="minPrice" type="number" defaultValue={selectedRestaurant.minPrice} />
                      </label>
                      <label className="grid gap-1 text-sm font-bold text-stone-700">
                        {t("form.maxPrice")}
                        <input className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="maxPrice" type="number" defaultValue={selectedRestaurant.maxPrice} />
                      </label>
                      <label className="grid gap-1 text-sm font-bold text-stone-700">
                        {t("form.latitude")}
                        <input className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="latitude" type="number" step="0.000001" defaultValue={selectedRestaurant.latitude} />
                      </label>
                      <label className="grid gap-1 text-sm font-bold text-stone-700">
                        {t("form.longitude")}
                        <input className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="longitude" type="number" step="0.000001" defaultValue={selectedRestaurant.longitude} />
                      </label>
                      <label className="grid gap-1 text-sm font-bold text-stone-700">
                        {t("form.mealMinutes")}
                        <input className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="averageMealMinutes" type="number" defaultValue={selectedRestaurant.averageMealMinutes} />
                      </label>
                    </div>
                    <div className="grid gap-3 rounded-2xl border border-clay-100 bg-clay-50/45 p-4">
                      <div className="flex items-center gap-2 text-sm font-bold text-clay-700">
                        <ImageIcon size={17} />
                        {t("form.image")}
                      </div>
                      <input name="imageUrl" readOnly type="hidden" value={selectedImageUrl} />
                      <label className="grid gap-1 text-sm font-bold text-stone-700">
                        {t("form.replaceImage")}
                        <input
                          accept="image/jpeg,image/png,image/webp"
                          className="rounded-2xl border border-clay-100 bg-white px-4 py-3 font-normal"
                          onChange={(event) => void handleEditImageFile(selectedRestaurant.id, event.currentTarget.files?.[0])}
                          type="file"
                        />
                      </label>
                      {selectedImageUrl ? (
                        <div className="grid gap-2 rounded-2xl bg-white p-3">
                          <AppImage
                            alt={selectedRestaurant.images[0]?.alt ?? t("form.defaultImageAlt", { name: selectedRestaurant.name })}
                            className="aspect-[4/3] rounded-xl"
                            sizes="320px"
                            src={selectedImageUrl}
                          />
                          <p className="truncate text-xs font-semibold text-stone-500">
                            {selectedEditImage?.fileName ?? t("form.currentImage")}
                          </p>
                        </div>
                      ) : null}
                      <label className="grid gap-1 text-sm font-bold text-stone-700">
                        {t("form.imageAlt")}
                        <input className="rounded-2xl border border-clay-100 px-4 py-3 font-normal" name="imageAlt" defaultValue={selectedRestaurant.images[0]?.alt ?? t("form.defaultImageAlt", { name: selectedRestaurant.name })} />
                      </label>
                    </div>
                    <div className="grid gap-3 rounded-2xl border border-clay-100 bg-clay-50/45 p-4">
                      <div className="flex items-center gap-2 text-sm font-bold text-clay-700">
                        <Tags size={17} />
                        {t("form.tags")}
                      </div>
                      <input className="rounded-2xl border border-clay-100 px-4 py-3 text-sm" name="tags" defaultValue={tagsToText(selectedRestaurant)} />
                    </div>
                    <div className="grid gap-3 rounded-2xl border border-clay-100 bg-clay-50/45 p-4">
                      <div className="flex items-center gap-2 text-sm font-bold text-clay-700">
                        <Utensils size={17} />
                        {t("form.menuItems")}
                      </div>
                      <p className="text-xs leading-5 text-stone-500">
                        {t("form.menuHint")}
                      </p>
                      <textarea className="min-h-36 rounded-2xl border border-clay-100 px-4 py-3 text-sm" name="menuItems" defaultValue={menuItemsToText(selectedRestaurant)} />
                    </div>
                    <div className="flex flex-wrap gap-4 text-sm text-stone-600">
                      <label className="flex items-center gap-2">
                        <input name="isVegetarianFriendly" type="checkbox" defaultChecked={selectedRestaurant.isVegetarianFriendly} /> {t("form.vegetarianFriendly")}
                      </label>
                      <label className="flex items-center gap-2">
                        <input name="isSpicy" type="checkbox" defaultChecked={selectedRestaurant.isSpicy} /> {t("form.spicy")}
                      </label>
                    </div>
                  </div>
                  <button className="mt-4 rounded-2xl bg-ink px-4 py-3 text-sm font-bold text-white" disabled={isPending} type="submit">
                    {t("form.save")}
                  </button>
                </form>
              ) : null}
            </section>
          </section>
        ) : null}

        {activeTab === "users" ? (
          <section className="rounded-[24px] bg-white/88 p-5 shadow-panel">
            <h2 className="text-xl font-bold">{t("users.title", { total: initialData.users.pagination.total })}</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="text-xs uppercase text-stone-500">
                  <tr>
                    <th className="px-3 py-2">{t("users.columnUser")}</th>
                    <th className="px-3 py-2">{t("users.columnRole")}</th>
                    <th className="px-3 py-2">{t("users.columnActivity")}</th>
                    <th className="px-3 py-2">{t("users.columnStatus")}</th>
                    <th className="px-3 py-2">{t("users.columnActions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr className="border-t border-clay-100" key={user.id}>
                      <td className="px-3 py-3">
                        <p className="font-bold">{user.fullName}</p>
                        <p className="text-stone-500">{user.email}</p>
                      </td>
                      <td className="px-3 py-3">
                        <select
                          className="rounded-xl border border-clay-100 px-3 py-2"
                          disabled={user.id === initialData.user.id}
                          onChange={(event) => updateUser(user.id, { role: event.target.value })}
                          value={user.role}
                        >
                          {initialData.enums.roles.map((role) => (
                            <option key={role} value={role}>
                              {tEnums(`userRole.${role as UserRole}`)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-3 text-stone-600">
                        {t("users.activity", {
                          tours: user._count.foodTours,
                          reviews: user._count.reviews,
                          favorites: user._count.favorites
                        })}
                      </td>
                      <td className="px-3 py-3">
                        <span className={`rounded-full px-3 py-1 text-xs font-bold ${user.isLocked ? "bg-red-50 text-red-700" : "bg-leaf-500/10 text-leaf-700"}`}>
                          {user.isLocked ? t("users.locked") : t("users.active")}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <button
                          className="inline-flex items-center gap-2 rounded-xl bg-clay-50 px-3 py-2 text-xs font-bold text-clay-700 disabled:opacity-40"
                          disabled={user.id === initialData.user.id}
                          onClick={() => updateUser(user.id, { isLocked: !user.isLocked })}
                          type="button"
                        >
                          {user.isLocked ? <Unlock size={14} /> : <Lock size={14} />}
                          {user.isLocked ? t("users.unlock") : t("users.lock")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {activeTab === "reviews" ? (
          <section className="rounded-[24px] bg-white/88 p-5 shadow-panel">
            <h2 className="text-xl font-bold">{t("reviews.title", { total: initialData.reviews.pagination.total })}</h2>
            <div className="mt-4 space-y-3">
              {reviews.map((review) => (
                <article className="rounded-2xl border border-clay-100 p-4" key={review.id}>
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold">{review.restaurant.name}</p>
                        <span className="rounded-full bg-clay-50 px-3 py-1 text-xs font-bold text-clay-700">
                          {tEnums(`reviewStatus.${review.status as ReviewStatus}`)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-stone-600">
                        {t("overview.reviewLine", { rating: review.rating, name: review.user.fullName, comment: review.comment })}
                      </p>
                      {review.moderationReason ? (
                        <p className="mt-1 text-xs text-stone-500">{t("reviews.reason", { reason: review.moderationReason })}</p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button className="rounded-xl bg-leaf-500/10 px-3 py-2 text-xs font-bold text-leaf-700" onClick={() => moderateReview(review.id, "PUBLISHED")} type="button">
                        {t("reviews.publish")}
                      </button>
                      <button className="rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700" onClick={() => moderateReview(review.id, "HIDDEN")} type="button">
                        {t("reviews.hide")}
                      </button>
                      <button className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700" onClick={() => moderateReview(review.id, "FLAGGED")} type="button">
                        {t("reviews.flag")}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ) : null}
      </section>
    </main>
  );
}

function Stat({
  label,
  locale,
  value,
  detail,
  icon
}: {
  label: string;
  locale: "vi" | "en";
  value: number;
  detail: string;
  icon: React.ReactNode;
}) {
  return (
    <article className="rounded-[24px] bg-white/88 p-5 shadow-panel">
      <div className="flex items-center justify-between">
        <p className="text-sm text-stone-500">{label}</p>
        <span className="text-clay-700">{icon}</span>
      </div>
      <p className="mt-2 text-3xl font-bold">{formatNumber(value, locale)}</p>
      <p className="mt-1 text-sm text-stone-500">{detail}</p>
    </article>
  );
}
