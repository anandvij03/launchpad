"use client";

import { api } from "@/convex/_generated/api";
import { useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BookOpen, CheckCircle, FileText, Settings, Users } from "lucide-react";
import { useRouter } from "next/navigation";

export function RequirementsOverviewCard() {
  const router = useRouter();
  const stats = useWorkspaceQuery(api.academia.getRequirementsStats);

  return (
    <Card className="bg-card border-border/50 shadow-sm relative overflow-hidden shrink-0">
      <CardHeader className="pb-3 border-b border-border/50 bg-secondary/10">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <Settings className="h-5 w-5 text-academia" />
              Application Requirements Hub
            </CardTitle>
            <CardDescription className="mt-1">
              Centralized overview of Standardized Tests, Recommendations, and Transcripts.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button 
              variant="outline" 
              size="sm" 
              className="border-academia/50 text-academia hover:bg-academia/10"
              onClick={() => router.push("/academia/tests")}
            >
              Tests & Exams
            </Button>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => router.push("/academia/requirements")}
            >
              Requirements
            </Button>
          </div>
        </div>
      </CardHeader>
      
      <CardContent className="pt-4 flex flex-wrap items-center justify-start gap-6 md:gap-12">
        {stats === undefined ? (
          <div className="text-sm text-muted-foreground animate-pulse py-2">Loading stats...</div>
        ) : (
          <>
            <div className="flex flex-col items-start gap-1">
              <span className="text-2xl font-bold">{stats.testsCount}</span>
              <span className="text-xs text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                <BookOpen className="h-3 w-3" /> Tests Tracked
              </span>
            </div>
            <div className="flex flex-col items-start gap-1">
              <span className="text-2xl font-bold text-blue-500">
                {stats.totalLORsSubmitted} <span className="text-lg text-muted-foreground font-normal">/ {stats.totalLORsRequested}</span>
              </span>
              <span className="text-xs text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                <Users className="h-3 w-3" /> LORs Submitted
              </span>
            </div>
            <div className="flex flex-col items-start gap-1">
              <span className="text-2xl font-bold text-green-500">{stats.masterTranscripts}</span>
              <span className="text-xs text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                <FileText className="h-3 w-3" /> Master Transcripts
              </span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
