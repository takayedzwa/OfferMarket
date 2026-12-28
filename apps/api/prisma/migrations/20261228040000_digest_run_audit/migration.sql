-- Audit attribution for manual digest runs and a supporting index for the
-- admin KPI report (which filters on digestType + periodKey).
ALTER TABLE "DigestRun" ADD COLUMN "triggeredBy" TEXT;

CREATE INDEX "DigestSend_digestType_periodKey_idx"
  ON "DigestSend"("digestType", "periodKey");
