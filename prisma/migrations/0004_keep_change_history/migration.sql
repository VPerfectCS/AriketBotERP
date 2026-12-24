-- Removing a database keeps the history of the changes made in it.
ALTER TABLE "OdooChange" DROP CONSTRAINT "OdooChange_connectionId_fkey";

ALTER TABLE "OdooChange" ADD COLUMN     "databaseName" TEXT,
ADD COLUMN     "origin" TEXT,
ADD COLUMN     "database" TEXT,
ALTER COLUMN "connectionId" DROP NOT NULL;

UPDATE "OdooChange" SET "databaseName" = c."name", "origin" = c."origin", "database" = c."database"
FROM "OdooConnection" c WHERE c."id" = "OdooChange"."connectionId";

ALTER TABLE "OdooChange" ALTER COLUMN "databaseName" SET NOT NULL,
ALTER COLUMN "origin" SET NOT NULL,
ALTER COLUMN "database" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "OdooChange" ADD CONSTRAINT "OdooChange_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "OdooConnection"("id") ON DELETE SET NULL ON UPDATE CASCADE;
