-- Feature 001 / Phase 2: replace nationwide City with Quang Tri tourism Area, add PARTNER role,
-- preferred locale, nullable email/password and OAuth AuthAccount.
-- See specs/001-platform-foundation/research.md (R11) and data-model.md.
--
-- WARNING: this migration DELETES all City-based demo content (restaurants, tours, reviews,
-- favorites, soundscapes) and the old demo accounts (*@foodtour.demo). Run `npm run preflight`
-- first: it refuses to continue when non-demo users exist.

-- 1. Remove City-dependent demo content (children first; FoodTourStop -> Restaurant has no cascade).
DELETE FROM "ModerationAction";
DELETE FROM "FoodTourStop";
DELETE FROM "FoodTour";
DELETE FROM "Favorite";
DELETE FROM "ReviewImage";
DELETE FROM "Review";
DELETE FROM "MenuItem";
DELETE FROM "MenuCategory";
DELETE FROM "OpeningHour";
DELETE FROM "RestaurantTag";
DELETE FROM "RestaurantImage";
DELETE FROM "Restaurant";
DELETE FROM "Soundscape";

-- 2. Remove old demo accounts (UserPreference cascades).
DELETE FROM "User" WHERE "email" LIKE '%@foodtour.demo';

-- 3. Schema changes (generated with `prisma migrate diff`).
-- CreateEnum
CREATE TYPE "Locale" AS ENUM ('vi', 'en');

-- CreateEnum
CREATE TYPE "AuthProvider" AS ENUM ('GOOGLE', 'ZALO');

-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'PARTNER';

-- DropForeignKey
ALTER TABLE "FoodTour" DROP CONSTRAINT "FoodTour_cityId_fkey";

-- DropForeignKey
ALTER TABLE "Restaurant" DROP CONSTRAINT "Restaurant_cityId_fkey";

-- DropForeignKey
ALTER TABLE "Soundscape" DROP CONSTRAINT "Soundscape_cityId_fkey";

-- DropIndex
DROP INDEX "FoodTour_cityId_idx";

-- DropIndex
DROP INDEX "Restaurant_cityId_idx";

-- AlterTable
ALTER TABLE "FoodTour" DROP COLUMN "cityId",
ADD COLUMN     "areaId" TEXT;

-- AlterTable
ALTER TABLE "Restaurant" DROP COLUMN "cityId",
ADD COLUMN     "areaId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "preferredLocale" "Locale" NOT NULL DEFAULT 'vi',
ALTER COLUMN "email" DROP NOT NULL,
ALTER COLUMN "passwordHash" DROP NOT NULL;

-- DropTable
DROP TABLE "City";

-- DropTable
DROP TABLE "Soundscape";

-- CreateTable
CREATE TABLE "AuthAccount" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" "AuthProvider" NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "email" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Area" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameVi" TEXT NOT NULL,
    "nameEn" TEXT,
    "summaryVi" TEXT NOT NULL,
    "summaryEn" TEXT,
    "descriptionVi" TEXT,
    "descriptionEn" TEXT,
    "coverImageUrl" TEXT NOT NULL,
    "coverImageAlt" TEXT NOT NULL,
    "coverImageCredit" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Area_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AuthAccount_userId_idx" ON "AuthAccount"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "AuthAccount_provider_providerAccountId_key" ON "AuthAccount"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "AuthAccount_userId_provider_key" ON "AuthAccount"("userId", "provider");

-- CreateIndex
CREATE UNIQUE INDEX "Area_slug_key" ON "Area"("slug");

-- CreateIndex
CREATE INDEX "Area_isActive_sortOrder_idx" ON "Area"("isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "FoodTour_areaId_idx" ON "FoodTour"("areaId");

-- CreateIndex
CREATE INDEX "Restaurant_areaId_idx" ON "Restaurant"("areaId");

-- AddForeignKey
ALTER TABLE "AuthAccount" ADD CONSTRAINT "AuthAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Restaurant" ADD CONSTRAINT "Restaurant_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FoodTour" ADD CONSTRAINT "FoodTour_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE SET NULL ON UPDATE CASCADE;

