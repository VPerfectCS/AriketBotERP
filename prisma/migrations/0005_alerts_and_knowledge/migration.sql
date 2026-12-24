-- CreateTable
CREATE TABLE "AlertPlan" (
    "ownerId" TEXT NOT NULL,
    "kinds" TEXT[],
    "hour" INTEGER NOT NULL,
    "timezone" TEXT NOT NULL,
    "channels" "ChannelId"[] DEFAULT ARRAY[]::"ChannelId"[],
    "nextRunAt" TIMESTAMP(3) NOT NULL,
    "lastFindings" JSONB,
    "lastRunAt" TIMESTAMP(3),

    CONSTRAINT "AlertPlan_pkey" PRIMARY KEY ("ownerId")
);

-- CreateTable
CREATE TABLE "KnowledgeNote" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnowledgeNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AlertPlan_nextRunAt_idx" ON "AlertPlan"("nextRunAt");

-- CreateIndex
CREATE UNIQUE INDEX "KnowledgeNote_title_key" ON "KnowledgeNote"("title");

-- AddForeignKey
ALTER TABLE "AlertPlan" ADD CONSTRAINT "AlertPlan_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
