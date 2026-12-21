/**
 * Project Types (ADR CM-0013 §1): a fixed list that describes the work.
 * Every Project keeps its places as Locations (ADR CM-0061 §2).
 */
export const PROJECT_TYPES = [
  { key: "residential", label: "Residential" },
  { key: "commercial", label: "Commercial" },
  { key: "mixed_use", label: "Mixed use" },
  { key: "villas", label: "Villas / Bungalows" },
  { key: "plotting", label: "Plotting / Layout" },
  { key: "industrial", label: "Industrial" },
  { key: "institutional", label: "Institutional" },
  { key: "infrastructure", label: "Infrastructure" },
  { key: "interiors", label: "Interiors / Renovation" },
  { key: "other", label: "Other" },
] as const;

export type ProjectType = (typeof PROJECT_TYPES)[number]["key"];

export const PROJECT_TYPE_KEYS: readonly ProjectType[] = PROJECT_TYPES.map(
  (type) => type.key,
);

export function isProjectType(value: string): value is ProjectType {
  return (PROJECT_TYPE_KEYS as readonly string[]).includes(value);
}

export function projectTypeLabel(type: ProjectType): string {
  return PROJECT_TYPES.find((item) => item.key === type)?.label ?? type;
}
