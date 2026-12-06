"use client";

import { useMemo } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { computeSubmittedCounts } from "@/lib/submittedApplications";

export function useSubmittedCounts() {
  const gradApps = useQuery(api.gradApplications.getPipeline);
  const programs = useQuery(api.programs.listWithOrg);
  const scholarships = useQuery(api.scholarships.listAll);
  const applications = useQuery(api.applications.listWithDetails);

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
