-- CreateEnum
CREATE TYPE "FundSourceKind" AS ENUM ('CASH', 'BANK', 'WALLET', 'OTHER');

-- AlterTable
ALTER TABLE "IncomeEntry" ADD COLUMN     "fundSourceId" TEXT;

-- CreateTable
CREATE TABLE "FundSource" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "FundSourceKind" NOT NULL DEFAULT 'BANK',
    "holder" TEXT,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "workspaceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FundSource_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FundSource_workspaceId_name_key" ON "FundSource"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "IncomeEntry_fundSourceId_idx" ON "IncomeEntry"("fundSourceId");

-- AddForeignKey
ALTER TABLE "FundSource" ADD CONSTRAINT "FundSource_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncomeEntry" ADD CONSTRAINT "IncomeEntry_fundSourceId_fkey" FOREIGN KEY ("fundSourceId") REFERENCES "FundSource"("id") ON DELETE SET NULL ON UPDATE CASCADE;

