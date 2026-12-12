"use client";

import { api } from "@/convex/_generated/api";
import { useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";

export function useSubmittedCounts() {
  const counts = useWorkspaceQuery(api.workspaces.getSubmittedCounts);

  const isLoading = counts === undefined;
  const academiaCount = counts?.academiaCount ?? 0;
  const scholarshipCount = counts?.scholarshipCount ?? 0;
  const industryCount = counts?.industryCount ?? 0;
  const totalCount = counts?.totalCount ?? 0;

  return {
    academiaCount,
    scholarshipCount,
    industryCount,
    totalCount,
    isLoading,
    hasSubmitted: totalCount >= 1,
    hasAcademiaSubmitted: academiaCount + scholarshipCount >= 1,
    hasIndustrySubmitted: industryCount >= 1,
  };
}
