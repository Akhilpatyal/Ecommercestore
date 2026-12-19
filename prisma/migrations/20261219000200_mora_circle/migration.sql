BEGIN;
CREATE TABLE "CircleMember" (
 "userId" TEXT PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 code TEXT NOT NULL UNIQUE,
 "sponsorId" TEXT,
 "referralOrder" TEXT UNIQUE,
 "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK ("sponsorId" IS DISTINCT FROM "userId")
);
CREATE TABLE "CircleEntry" (
 id TEXT PRIMARY KEY,
 "memberId" TEXT NOT NULL REFERENCES "CircleMember"("userId") ON DELETE CASCADE ON UPDATE CASCADE,
 "orderId" TEXT,
 kind TEXT NOT NULL,
 points INTEGER NOT NULL,
 spend INTEGER NOT NULL DEFAULT 0,
 note TEXT,
 actor TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "CircleEntry_memberId_createdAt_idx" ON "CircleEntry"("memberId","createdAt");
CREATE INDEX "CircleEntry_orderId_idx" ON "CircleEntry"("orderId");
CREATE TABLE "CircleSettings" (id INTEGER PRIMARY KEY, redemption BOOLEAN NOT NULL DEFAULT false);
INSERT INTO "CircleSettings" (id) VALUES (1);
COMMIT;
