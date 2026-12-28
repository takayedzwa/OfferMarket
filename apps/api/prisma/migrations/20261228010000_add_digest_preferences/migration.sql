-- Retention digest preferences (Phase 2, dark launch).
--
-- ConsentType.RETENTION_DIGEST is the opt-in for the profile-tips nudge block;
-- the factual stats email stays on the existing EMAIL_NOTIFICATIONS service
-- path. DigestFrequency is a separate cadence preference and defaults to AUTO.

ALTER TYPE "ConsentType" ADD VALUE IF NOT EXISTS 'RETENTION_DIGEST';

CREATE TYPE "DigestFrequency" AS ENUM ('AUTO', 'WEEKLY', 'MONTHLY', 'OFF');

ALTER TABLE "User"
    ADD COLUMN "digestFrequency" "DigestFrequency" NOT NULL DEFAULT 'AUTO';
