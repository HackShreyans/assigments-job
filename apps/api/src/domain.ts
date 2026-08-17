import type { JobStatus } from "@field-ops/contracts";

const next: Partial<Record<JobStatus, JobStatus>> = {
  ASSIGNED: "EN_ROUTE",
  EN_ROUTE: "ON_SITE",
  ON_SITE: "COMPLETED",
};
export function canTransition(from: JobStatus, to: JobStatus): boolean {
  return to === "CANCELED"
    ? from !== "COMPLETED" && from !== "CANCELED"
    : next[from] === to;
}
