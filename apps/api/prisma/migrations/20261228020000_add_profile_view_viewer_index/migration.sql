-- Employer-side erasure and DSAR queries filter on viewerKey alone (or with
-- viewDate). Add the matching composite index so those queries do not scan the
-- whole 90-day table.

CREATE INDEX "ProfileViewDaily_viewerKey_viewDate_idx"
    ON "ProfileViewDaily"("viewerKey", "viewDate");
