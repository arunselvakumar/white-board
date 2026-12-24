-- Share usage data in My Profile (ADR CM-0081 §7). identity only (ADR-0030).
-- On until the User turns it off, so every existing User starts true; nothing
-- is sent to PostHog before its keys are set.
ALTER TABLE "identity"."users" ADD COLUMN "share_usage_data" BOOLEAN NOT NULL DEFAULT true;
