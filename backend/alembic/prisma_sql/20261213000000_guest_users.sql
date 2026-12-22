-- Guest mode: every visitor is a USER without signing in. Guest rows are created on the first save
-- and upgraded (register) or merged (login) later.
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isGuest" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "User_isGuest_idx" ON "User"("isGuest");

