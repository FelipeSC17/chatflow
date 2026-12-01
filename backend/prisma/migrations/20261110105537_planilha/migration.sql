-- AlterTable
ALTER TABLE "requests" ADD COLUMN     "prismaLaunchedAt" TIMESTAMP(3),
ADD COLUMN     "sheetSyncedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "settings" ADD COLUMN     "sheetToken" TEXT,
ADD COLUMN     "sheetUrl" TEXT,
ALTER COLUMN "companyName" DROP NOT NULL;
