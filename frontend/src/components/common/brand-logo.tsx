import Image from "next/image";
import { brand } from "@/config/brand";
import { cn } from "@/lib/utils";

export const BRAND_LOGO_SRC = brand.logo;

export function BrandLogo({ className, priority = false }: { className?: string; priority?: boolean }) {
  return (
    <span aria-hidden="true" className={cn("relative block shrink-0 overflow-hidden rounded-app shadow-sm", className)}>
      <Image alt="" className="object-cover" fill priority={priority} sizes="64px" src={BRAND_LOGO_SRC} unoptimized />
    </span>
  );
}
