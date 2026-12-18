-- AlterTable
ALTER TABLE "Purchase" ADD COLUMN     "receiptEmail" TEXT;

-- CreateTable
CREATE TABLE "OrderMail" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "event" JSONB NOT NULL,
    "mode" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "due" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "OrderMail_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OrderMail_eventKey_key" ON "OrderMail"("eventKey");

-- CreateIndex
CREATE INDEX "OrderMail_mode_sentAt_due_idx" ON "OrderMail"("mode", "sentAt", "due");

-- AddForeignKey
ALTER TABLE "OrderMail" ADD CONSTRAINT "OrderMail_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Purchase"("id") ON DELETE CASCADE ON UPDATE CASCADE;
