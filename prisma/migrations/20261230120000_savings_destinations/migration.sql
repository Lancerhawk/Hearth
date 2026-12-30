-- CreateEnum
CREATE TYPE "SavingsType" AS ENUM ('REGULAR', 'FIXED_DEPOSIT', 'RECURRING_DEPOSIT', 'STOCKS', 'MUTUAL_FUND', 'PROVIDENT_FUND', 'GOLD', 'OTHER');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "FundSourceKind" ADD VALUE 'FIXED_DEPOSIT';
ALTER TYPE "FundSourceKind" ADD VALUE 'RECURRING_DEPOSIT';
ALTER TYPE "FundSourceKind" ADD VALUE 'STOCKS';
ALTER TYPE "FundSourceKind" ADD VALUE 'MUTUAL_FUND';
ALTER TYPE "FundSourceKind" ADD VALUE 'PROVIDENT_FUND';
ALTER TYPE "FundSourceKind" ADD VALUE 'GOLD';

-- AlterTable
ALTER TABLE "FundSource" ADD COLUMN     "savingsOnly" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "SavingsEntry" ADD COLUMN     "savedInId" TEXT,
ADD COLUMN     "savingsType" "SavingsType" NOT NULL DEFAULT 'REGULAR';

-- CreateIndex
CREATE INDEX "SavingsEntry_savedInId_idx" ON "SavingsEntry"("savedInId");

-- AddForeignKey
ALTER TABLE "SavingsEntry" ADD CONSTRAINT "SavingsEntry_savedInId_fkey" FOREIGN KEY ("savedInId") REFERENCES "FundSource"("id") ON DELETE SET NULL ON UPDATE CASCADE;

