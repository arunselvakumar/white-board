import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { kindFromSegment } from "@/app/app/_components/check-in/check-in-format";
import { ProjectCheckInCapture } from "@/app/app/projects/[id]/attendance/check-in/[kind]/[personId]/_components/project-check-in-capture";

export const metadata: Metadata = { title: "Check-In" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `[kind]` is `employee` or `vendor`; anything else is not found. */
export default async function ProjectCheckInCapturePage({
  params,
}: {
  params: Promise<{ id: string; kind: string; personId: string }>;
}) {
  const { id, kind, personId } = await params;
  const personKind = kindFromSegment(kind);
  if (personKind == null || !UUID.test(personId)) notFound();
  return (
    <ProjectCheckInCapture
      projectId={id}
      kind={personKind}
      personId={personId.toLowerCase()}
    />
  );
}
