"use client";

import { useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import type { RestaurantCard } from "@/modules/catalog/shared";

type SmartFoodMapDynamicProps = {
  restaurants: RestaurantCard[];
  areas: Array<{ slug: string; displayName: string }>;
};

const SmartFoodMap = dynamic(
  () => import("@/components/map/smart-food-map").then((module) => module.SmartFoodMap),
  {
    ssr: false,
    loading: () => <MapLoading />
  }
);

function MapLoading() {
  const t = useTranslations("map");
  return (
    <div className="grid min-h-[520px] place-items-center rounded-[28px] bg-surface-elevated/[0.88] p-6 shadow-panel md:min-h-[680px]">
      <p className="font-bold text-brand-strong">{t("loading")}</p>
    </div>
  );
}

export function SmartFoodMapDynamic(props: SmartFoodMapDynamicProps) {
  return <SmartFoodMap {...props} />;
}
