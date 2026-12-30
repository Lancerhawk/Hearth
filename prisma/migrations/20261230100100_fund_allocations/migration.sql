-- CreateTable
CREATE TABLE "FundAllocation" (
    "id" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "fundSourceId" TEXT,
    "expenseId" TEXT,
    "savingsId" TEXT,
    "chargeId" TEXT,
    "billInstanceId" TEXT,

    CONSTRAINT "FundAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FundAllocation_fundSourceId_idx" ON "FundAllocation"("fundSourceId");

-- CreateIndex
CREATE INDEX "FundAllocation_expenseId_idx" ON "FundAllocation"("expenseId");

-- CreateIndex
CREATE INDEX "FundAllocation_savingsId_idx" ON "FundAllocation"("savingsId");

-- CreateIndex
CREATE INDEX "FundAllocation_chargeId_idx" ON "FundAllocation"("chargeId");

-- CreateIndex
CREATE INDEX "FundAllocation_billInstanceId_idx" ON "FundAllocation"("billInstanceId");

-- AddForeignKey
ALTER TABLE "FundAllocation" ADD CONSTRAINT "FundAllocation_fundSourceId_fkey" FOREIGN KEY ("fundSourceId") REFERENCES "FundSource"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FundAllocation" ADD CONSTRAINT "FundAllocation_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "ExpenseEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FundAllocation" ADD CONSTRAINT "FundAllocation_savingsId_fkey" FOREIGN KEY ("savingsId") REFERENCES "SavingsEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FundAllocation" ADD CONSTRAINT "FundAllocation_chargeId_fkey" FOREIGN KEY ("chargeId") REFERENCES "ChargeEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FundAllocation" ADD CONSTRAINT "FundAllocation_billInstanceId_fkey" FOREIGN KEY ("billInstanceId") REFERENCES "BillInstance"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Each allocation belongs to exactly one outflow.
ALTER TABLE "FundAllocation" ADD CONSTRAINT "FundAllocation_single_parent_check" CHECK (num_nonnulls("expenseId", "savingsId", "chargeId", "billInstanceId") = 1);
