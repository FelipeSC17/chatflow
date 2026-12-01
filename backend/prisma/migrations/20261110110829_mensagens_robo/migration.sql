-- AlterTable
ALTER TABLE "settings" ADD COLUMN     "botAskPhoto" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "botTexts" JSONB NOT NULL DEFAULT '{}';
