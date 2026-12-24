-- The Feed (ADR CM-0080) reads check-in entries for the whole Company, newest
-- day first; the index by Project cannot give it that order.
-- Touches construction_labour only (ADR-0030).

-- CreateIndex
CREATE INDEX "check_in_events_workspace_id_attendance_date_occurred_at_idx" ON "construction_labour"."check_in_events"("workspace_id", "attendance_date", "occurred_at");
