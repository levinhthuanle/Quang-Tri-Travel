-- Real venues/tours created by staff or users must not be flagged as demo by default.
-- The seed sets isDemo = true explicitly for fictional data (spec 001, constitution principle V).
-- AlterTable
ALTER TABLE "FoodTour" ALTER COLUMN "isDemo" SET DEFAULT false;

-- AlterTable
ALTER TABLE "Restaurant" ALTER COLUMN "isDemo" SET DEFAULT false;

