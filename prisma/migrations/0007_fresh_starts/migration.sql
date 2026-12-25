-- AlterTable
ALTER TABLE "Thread" ADD COLUMN     "freshStarts" TIMESTAMP(3)[] DEFAULT ARRAY[]::TIMESTAMP(3)[];
