-- Bookings are removed (ADR CM-0061), so the Booking Report goes.
--
-- Business effect: Booking Report runs are deleted from Reports. Their
-- files expire on their own (7 days). Backups made earlier keep their
-- bookings part; new ones cannot ask for it.
--
-- Schemas: changes construction_reporting only (ADR-0030). Report runs are
-- generated files, not business records, so no audit event is written.

DELETE FROM "construction_reporting"."report_jobs" WHERE "kind" = 'booking_report';

ALTER TYPE "construction_reporting"."report_kind" RENAME TO "report_kind_old";
CREATE TYPE "construction_reporting"."report_kind" AS ENUM (
  'labour_attendance', 'labour_payment', 'labour_month', 'vendor_attendance', 'muster_roll',
  'daily_progress_report', 'daily_work', 'owned_equipment_usage', 'rented_equipment_usage',
  'equipment_maintenance', 'equipment_transfers',
  'account_ledger', 'petty_cash', 'transactions', 'contractor_payments', 'supplier_payments',
  'other_expenses', 'tds_194c', 'due_payments',
  'task_report', 'issue_snag_report', 'inspection_request_report', 'task_progress_report',
  'purchase_requests', 'purchase_orders', 'material_received', 'material_transfers',
  'stock_register', 'labour_attendance_central',
  'inquiry_report',
  'marketing_visit_register', 'marketing_person_summary', 'marketing_company_pipeline');
ALTER TABLE "construction_reporting"."report_jobs"
  ALTER COLUMN "kind" TYPE "construction_reporting"."report_kind"
  USING ("kind"::text::"construction_reporting"."report_kind");
DROP TYPE "construction_reporting"."report_kind_old";
