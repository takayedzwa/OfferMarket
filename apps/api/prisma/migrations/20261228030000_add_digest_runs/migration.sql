-- Retention digest engine (Phase 3).
--
-- DigestRun: one row per (digestType, periodKey) — the cross-instance run lock
-- and audit summary. DigestSend: one row per (user, digestType, periodKey) —
-- the per-user idempotency claim. `sent` means enqueued into the
-- Notification/EmailOutbox pipeline, not delivered.

CREATE TABLE "DigestRun" (
    "id" TEXT NOT NULL,
    "digestType" TEXT NOT NULL,
    "periodKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'running',
    "summary" JSONB,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "DigestRun_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DigestRun_digestType_periodKey_key"
    ON "DigestRun"("digestType", "periodKey");

CREATE INDEX "DigestRun_digestType_startedAt_idx"
    ON "DigestRun"("digestType", "startedAt");

CREATE TABLE "DigestSend" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "digestType" TEXT NOT NULL,
    "periodKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'claimed',
    "reason" TEXT,
    "nudgeSent" BOOLEAN NOT NULL DEFAULT false,
    "stats" JSONB,
    "notificationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "DigestSend_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DigestSend_userId_digestType_periodKey_key"
    ON "DigestSend"("userId", "digestType", "periodKey");

CREATE INDEX "DigestSend_userId_idx" ON "DigestSend"("userId");
CREATE INDEX "DigestSend_digestType_createdAt_idx" ON "DigestSend"("digestType", "createdAt");
CREATE INDEX "DigestSend_digestType_sentAt_idx" ON "DigestSend"("digestType", "sentAt");

ALTER TABLE "DigestSend"
    ADD CONSTRAINT "DigestSend_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
