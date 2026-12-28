-- Profile view instrumentation (Phase 1 of the worker retention digest).
-- One row per (worker, viewer, local day). `viewerKey` is a global HMAC of the
-- employer id (PROFILE_VIEW_PEPPER) — no employer id, IP, user-agent, referrer
-- or search filter is stored. Rows power aggregate worker stats only; workers
-- never see viewer identity. RetentionService purges rows after 90 days.

CREATE TABLE "ProfileViewDaily" (
    "id" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "viewerKey" TEXT NOT NULL,
    "viewDate" DATE NOT NULL,
    "firstViewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastViewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfileViewDaily_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProfileViewDaily_workerId_viewerKey_viewDate_key"
    ON "ProfileViewDaily"("workerId", "viewerKey", "viewDate");

CREATE INDEX "ProfileViewDaily_workerId_viewDate_idx"
    ON "ProfileViewDaily"("workerId", "viewDate");

CREATE INDEX "ProfileViewDaily_viewDate_idx"
    ON "ProfileViewDaily"("viewDate");

ALTER TABLE "ProfileViewDaily"
    ADD CONSTRAINT "ProfileViewDaily_workerId_fkey"
    FOREIGN KEY ("workerId") REFERENCES "Worker"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
