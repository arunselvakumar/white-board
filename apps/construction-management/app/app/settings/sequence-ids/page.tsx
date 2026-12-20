import type { Metadata } from "next";

import { viewerFlags } from "@/app/app/_lib/viewer-can";
import { ProjectNoAccess } from "@/app/app/_components/projects/files/project-no-access";
import { SequenceIdsManager } from "@/app/app/settings/sequence-ids/_components/sequence-ids-manager";
import { SequenceIdsSkeleton } from "@/app/app/settings/_components/settings-skeletons";
import { QuerySuspense } from "@/components/query-suspense";
import { RECORD_FLAGS } from "@/lib/record-actions";

export const metadata: Metadata = { title: "Sequence IDs" };

export default async function SequenceIdsPage() {
  const can = await viewerFlags("organization.settings", RECORD_FLAGS);
  if (!can.read) return <ProjectNoAccess what="Sequence IDs" />;
  return (
    <QuerySuspense fallback={<SequenceIdsSkeleton />}>
      <SequenceIdsManager actions={can} />
    </QuerySuspense>
  );
}
