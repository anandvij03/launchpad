"use client";

import { useMemo } from "react";
import { api } from "@/convex/_generated/api";
import { computeSubmittedCounts } from "@/lib/submittedApplications";
import { useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";

export function useSubmittedCounts() {
  const gradApps = useWorkspaceQuery(api.gradApplications.getPipeline);
  const programs = useWorkspaceQuery(api.programs.listWithOrg);
  const scholarships = useWorkspaceQuery(api.scholarships.listAll);
  const applications = useWorkspaceQuery(api.applications.listWithDetails);

  const isLoading =
    gradApps === undefined ||
    programs === undefined ||
    scholarships === undefined ||
    applications === undefined;

  const counts = useMemo(() => {
    return computeSubmittedCounts({
      gradApps: gradApps ?? [],
      programs: programs ?? [],
      scholarships: scholarships ?? [],
      applications: applications ?? [],
    });
  }, [gradApps, programs, scholarships, applications]);

  return {
    ...counts,
    isLoading,
    hasSubmitted: counts.totalCount >= 1,
    hasAcademiaSubmitted: counts.academiaCount + counts.scholarshipCount >= 1,
    hasIndustrySubmitted: counts.industryCount >= 1,
  };
}
