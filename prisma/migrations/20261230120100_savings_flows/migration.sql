-- CreateEnum
CREATE TYPE "SavingsFlow" AS ENUM ('DEPOSIT', 'WITHDRAWAL', 'OPENING');

-- AlterTable
ALTER TABLE "SavingsEntry" ADD COLUMN     "flow" "SavingsFlow" NOT NULL DEFAULT 'DEPOSIT';

