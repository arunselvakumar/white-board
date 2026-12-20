"use client";

import { useRouter } from "next/navigation";
import { parseAsString, useQueryState } from "nuqs";
import { useCallback } from "react";

import { CheckInCaptureScreen } from "@/app/app/_components/check-in/check-in-capture-screen";
import { checkInFindPath } from "@/app/app/_components/check-in/check-in-format";
import type { CheckInKind } from "@/src/queries/check-ins";

/**
 * Capture on a Project (ADR CM-0043 §7): back keeps the typed search, and
 * an entry goes back to an empty one for the next person.
 */
export function ProjectCheckInCapture({
  projectId,
  kind,
  personId,
}: {
  projectId: string;
  kind: CheckInKind;
  personId: string;
}) {
  const router = useRouter();
  const [q] = useQueryState("q", parseAsString.withDefault(""));
  const onBack = useCallback(() => {
    router.replace(checkInFindPath(projectId, q));
  }, [router, projectId, q]);
  const onDone = useCallback(() => {
    router.replace(checkInFindPath(projectId));
  }, [router, projectId]);
  return (
    <CheckInCaptureScreen
      projectId={projectId}
      kind={kind}
      personId={personId}
      backTo="search"
      onBack={onBack}
      onDone={onDone}
    />
  );
}
