-- Comments under the entries of the Feed and of a Project's Activity
-- (ADR CM-0082 §6).
-- Touches construction_reporting only (ADR-0030).

-- CreateTable
CREATE TABLE "construction_reporting"."feed_comments" (
    "id" UUID NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "subject_kind" TEXT NOT NULL,
    "subject_id" UUID NOT NULL,
    "record_kind" TEXT,
    "project_ids" UUID[],
    "entry_by" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),
    "deleted_by" TEXT,

    CONSTRAINT "feed_comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "feed_comments_workspace_id_subject_id_created_at_idx" ON "construction_reporting"."feed_comments"("workspace_id", "subject_id", "created_at");

-- CreateIndex
CREATE INDEX "feed_comments_workspace_id_created_at_idx" ON "construction_reporting"."feed_comments"("workspace_id", "created_at");
