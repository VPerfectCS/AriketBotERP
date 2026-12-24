-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('admin', 'user');

-- CreateEnum
CREATE TYPE "ChangeStatus" AS ENUM ('proposed', 'sending', 'done', 'cancelled', 'failed', 'unknown');

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "role" "UserRole" NOT NULL DEFAULT 'user';

-- CreateTable
CREATE TABLE "OdooConnection" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "database" TEXT NOT NULL,
    "login" TEXT NOT NULL,
    "keyCipher" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "uid" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OdooConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OdooChange" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "botId" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "change" JSONB NOT NULL,
    "status" "ChangeStatus" NOT NULL DEFAULT 'proposed',
    "result" JSONB,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "OdooChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppSettings" (
    "id" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "secrets" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OdooConnection_ownerId_name_key" ON "OdooConnection"("ownerId", "name");

-- CreateIndex
CREATE INDEX "OdooChange_ownerId_createdAt_idx" ON "OdooChange"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "OdooChange_status_decidedAt_idx" ON "OdooChange"("status", "decidedAt");

-- AddForeignKey
ALTER TABLE "OdooConnection" ADD CONSTRAINT "OdooConnection_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OdooChange" ADD CONSTRAINT "OdooChange_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OdooChange" ADD CONSTRAINT "OdooChange_botId_fkey" FOREIGN KEY ("botId") REFERENCES "Bot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OdooChange" ADD CONSTRAINT "OdooChange_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "OdooConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

