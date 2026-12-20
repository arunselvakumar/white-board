"use client";

import { useSuspenseQuery } from "@tanstack/react-query";

import { projectQuery, projectsQuery } from "@/src/queries/projects";

import { EditProjectForm } from "@/app/app/projects/_components/project-form";

/**
 * `/app/projects/[id]/edit`, inside the project shell. The Projects list
 * says whether the viewer has the Financial flag.
 */
export function ProjectEditScreen({
  id,
  canDelete,
}: {
  id: string;
  canDelete: boolean;
}) {
  const { data: project } = useSuspenseQuery(projectQuery(id));
  const { data: list } = useSuspenseQuery(projectsQuery);
  return (
    <EditProjectForm
      key={project.updatedAt}
      project={project}
      financial={list.financial}
      canDelete={canDelete}
    />
  );
}
