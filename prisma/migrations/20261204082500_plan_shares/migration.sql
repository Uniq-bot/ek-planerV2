CREATE TABLE "PlanShare" (
    "id" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "project" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlanShare_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PlanShare_recipientId_createdAt_idx" ON "PlanShare"("recipientId", "createdAt");
CREATE INDEX "PlanShare_senderId_createdAt_idx" ON "PlanShare"("senderId", "createdAt");

ALTER TABLE "PlanShare" ADD CONSTRAINT "PlanShare_senderId_fkey"
  FOREIGN KEY ("senderId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlanShare" ADD CONSTRAINT "PlanShare_recipientId_fkey"
  FOREIGN KEY ("recipientId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
