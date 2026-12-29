"use client";

import Link from "next/link";
import { api } from "@/convex/_generated/api";
import { useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BookOpen, FileBadge2, FileText, Settings, Users } from "lucide-react";
import { useRouter } from "next/navigation";

export function RequirementsOverviewCard() {
  const router = useRouter();
  const stats = useWorkspaceQuery(api.academia.getRequirementsStats);

  const notRequestedLORs = stats
    ? Math.max(0, stats.totalLORsAssigned - stats.totalLORsRequested)
    : 0;

  return (
    <Card className="bg-card border-border/50 shadow-sm relative overflow-hidden shrink-0">
      <CardHeader className="pb-3 border-b border-border/50 bg-secondary/10">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="text-base sm:text-lg flex items-center gap-2">
              <Settings className="h-5 w-5 text-academia shrink-0" />
              <span>Application Requirements Hub</span>
            </CardTitle>
            <CardDescription className="mt-1">
              Centralized overview of Standardized Tests, Recommendations, and Transcripts.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="border-academia/50 text-academia hover:bg-academia/10 whitespace-nowrap shrink-0"
              onClick={() => router.push("/academia/tests")}
            >
              Tests & Exams
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="whitespace-nowrap shrink-0"
              onClick={() => router.push("/academia/requirements")}
            >
              Requirements
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-4 flex flex-wrap items-center justify-start gap-x-6 gap-y-4 md:gap-12">
        {stats === undefined ? (
          <div className="text-sm text-muted-foreground animate-pulse py-2">Loading stats...</div>
        ) : (
          <>
            <Link
              href="/academia/tests"
              className="flex flex-col items-start gap-1 rounded-md p-1 -m-1 hover:bg-secondary/40 transition-colors"
            >
              <span className="text-2xl font-bold">
                {stats.testsCount}
                {stats.testsCompleted > 0 && (
                  <span className="text-sm text-muted-foreground font-normal ml-1.5">
                    ({stats.testsCompleted} done)
                  </span>
                )}
              </span>
              <span className="text-xs text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                <BookOpen className="h-3 w-3" /> Tests Tracked
              </span>
            </Link>

            <Link
              href="/academia/recommenders"
              className="flex flex-col items-start gap-1 rounded-md p-1 -m-1 hover:bg-secondary/40 transition-colors"
              title={
                notRequestedLORs > 0
                  ? `${stats.totalLORsRequested} requested, ${notRequestedLORs} assigned not yet requested`
                  : undefined
              }
            >
              <span className="text-2xl font-bold text-blue-500">
                {stats.totalLORsSubmitted}{" "}
                <span className="text-lg text-muted-foreground font-normal">
                  / {stats.totalLORsAssigned}
                </span>
              </span>
              <span className="text-xs text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                <Users className="h-3 w-3" /> LORs Submitted
                {notRequestedLORs > 0 && (
                  <span className="normal-case tracking-normal text-[11px] text-amber-500 ml-0.5">
                    ({notRequestedLORs} unrequested)
                  </span>
                )}
              </span>
            </Link>

            <Link
              href="/academia/requirements"
              className="flex flex-col items-start gap-1 rounded-md p-1 -m-1 hover:bg-secondary/40 transition-colors"
              title={
                stats.masterTranscriptVersions > stats.masterTranscripts
                  ? `${stats.masterTranscriptVersions} total uploaded versions`
                  : undefined
              }
            >
              <span className="text-2xl font-bold text-green-500">
                {stats.masterTranscripts}
              </span>
              <span className="text-xs text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                <FileText className="h-3 w-3" /> Master Transcripts
              </span>
            </Link>

            <Link
              href="/academia/requirements"
              className="flex flex-col items-start gap-1 rounded-md p-1 -m-1 hover:bg-secondary/40 transition-colors"
              title={
                stats.testScoreReportVersions > stats.testScoreReports
                  ? `${stats.testScoreReportVersions} total uploaded versions`
                  : undefined
              }
            >
              <span className="text-2xl font-bold text-emerald-500">
                {stats.testScoreReports}
              </span>
              <span className="text-xs text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                <FileBadge2 className="h-3 w-3" /> Score Reports
              </span>
            </Link>
          </>
        )}
      </CardContent>
    </Card>
  );
}
