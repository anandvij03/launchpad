"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/convex/_generated/api";
import {
  useWorkspaceAction,
  useWorkspaceMutation,
  useWorkspaceQuery,
} from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AlertCircle, ArrowUpRight, Camera, ClipboardPaste, Link2, Loader2, Sparkles, Upload } from "lucide-react";
import { AiNotConfiguredNotice } from "@/components/shared/AiNotConfiguredNotice";
import { cn, formatUserErrorMessage, isAiConfigErrorMessage } from "@/lib/utils";

export type IngestMode = "manual" | "smart_paste" | "vision";

export interface ExtractedOpportunityFields {
  title: string;
  organization_name: string;
  organization_type: "company" | "university" | "research_lab" | "government";
  organization_location: string;
  organization_website: string;
  type: "internship" | "job" | "capstone" | "undergrad_thesis";
  source:
    | "career_page"
    | "linkedin"
    | "professor_outreach"
    | "iaeste_daad_program"
    | "cold_email"
    | "manual_other";
  application_deadline_iso: string;
  website: string;
  jd_text: string;
}

export interface ExtractedProgramFields {
  university: string;
  location: string;
  university_website: string;
  program_name: string;
  department: string;
  degree_type: string;
  funding_type: "funded_assistantship" | "self_funded" | "mixed_unclear";
  application_opening_iso: string;
  application_deadline_iso: string;
  scholarship_deadline_iso: string;
  program_website: string;
  tier: "reach" | "match" | "safety";
  lor_count: number | null;
  ranking_note: string;
}

interface SmartIngestPanelProps {
  targetMode: "opportunity" | "program";
  mode: IngestMode;
  onModeChange: (mode: IngestMode) => void;
  onExtractedOpportunity?: (
    data: ExtractedOpportunityFields,
    method: "manual_paste" | "screenshot_vision_api" | "scraped"
  ) => void;
  onExtractedProgram?: (data: ExtractedProgramFields) => void;
}

export function SmartIngestPanel({
  targetMode,
  mode,
  onModeChange,
  onExtractedOpportunity,
  onExtractedProgram,
}: SmartIngestPanelProps) {
  const extractOpportunity = useWorkspaceAction(api.ingestion.extractOpportunityFromInput);
  const extractProgram = useWorkspaceAction(api.ingestion.extractProgramFromInput);
  const generateUploadUrl = useWorkspaceMutation(api.documents.generateUploadUrl);
  const processImage = useWorkspaceAction(api.ingestion.processImage);
  const aiStatus = useWorkspaceQuery(api.aiSettings.getAiAccessStatus);
  const aiNotConfigured = Boolean(aiStatus && !aiStatus.ai_configured);

  const aiFooterText = aiStatus?.is_unlimited
    ? `Using your BYOK (${aiStatus.byok_provider}) · Unlimited`
    : aiStatus
      ? aiStatus.ai_configured
        ? `Uses ${mode === "vision" ? 2 : 1} AI credit${mode === "vision" ? "s" : ""} (${aiStatus.credits_remaining} left)`
        : "AI not configured yet"
      : "Runs via workspace AI";

  const [urlInput, setUrlInput] = useState("");
  const [rawText, setRawText] = useState("");
  const [isExtracting, setIsExtracting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleTextOrUrlExtract = async () => {
    setExtractError(null);
    const trimmedUrl = urlInput.trim();
    const trimmedText = rawText.trim();
    if (!trimmedUrl && !trimmedText) {
      setExtractError(
        targetMode === "program"
          ? "Paste a program webpage URL or copy-paste admissions details."
          : "Paste a job posting URL or copy-paste the job description."
      );
      return;
    }

    setIsExtracting(true);
    try {
      if (targetMode === "opportunity") {
        const result = await extractOpportunity({
          url: trimmedUrl || undefined,
          rawText: trimmedText || undefined,
        });
        onExtractedOpportunity?.(result, trimmedUrl ? "scraped" : "manual_paste");
      } else {
        const result = await extractProgram({
          url: trimmedUrl || undefined,
          rawText: trimmedText || undefined,
        });
        onExtractedProgram?.(result);
      }
      setUrlInput("");
      setRawText("");
      onModeChange("manual");
    } catch (err) {
      setExtractError(
        formatUserErrorMessage(err, "Failed to extract structured details.")
      );
    } finally {
      setIsExtracting(false);
    }
  };

  const handleImageFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) {
        setExtractError(
          "Please select a PNG, JPG, WEBP, or GIF image. For PDFs, copy and paste the text under Link / Text."
        );
        return;
      }
      if (file.size > 8 * 1024 * 1024) {
        setExtractError("Screenshot must be 8 MB or smaller.");
        return;
      }

      setExtractError(null);
      setIsExtracting(true);
      try {
        const uploadUrl = await generateUploadUrl({});
        const uploadRes = await fetch(uploadUrl, {
          method: "POST",
          headers: { "Content-Type": file.type || "image/png" },
          body: file,
        });
        if (!uploadRes.ok) {
          throw new Error("Failed to upload screenshot for extraction.");
        }
        const { storageId } = (await uploadRes.json()) as { storageId: string };
        const result = await processImage({
          storage_id: storageId as any,
          targetMode,
        });

        if (result.targetMode === "opportunity" && result.opportunity) {
          onExtractedOpportunity?.(result.opportunity, "screenshot_vision_api");
        } else if (result.targetMode === "program" && result.program) {
          onExtractedProgram?.(result.program);
        }
        onModeChange("manual");
      } catch (err) {
        setExtractError(
          formatUserErrorMessage(err, "Failed to extract details from screenshot.")
        );
      } finally {
        setIsExtracting(false);
      }
    },
    [
      generateUploadUrl,
      onExtractedOpportunity,
      onExtractedProgram,
      onModeChange,
      processImage,
      targetMode,
    ]
  );

  // Support Ctrl+V / Cmd+V screenshot paste while Vision tab is active
  useEffect(() => {
    if (mode !== "vision") return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void handleImageFile(file);
            return;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [mode, handleImageFile]);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-1 bg-secondary/50 p-1 rounded-lg border border-border/50">
        <button
          type="button"
          onClick={() => {
            setExtractError(null);
            onModeChange("manual");
          }}
          className={cn(
            "py-1.5 px-2 text-xs font-medium rounded-md transition-colors",
            mode === "manual"
              ? "bg-card text-foreground shadow-sm border border-border/60"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          Manual Form
        </button>
        <button
          type="button"
          onClick={() => {
            setExtractError(null);
            onModeChange("smart_paste");
          }}
          className={cn(
            "py-1.5 px-2 text-xs font-medium rounded-md transition-colors flex items-center justify-center gap-1.5",
            mode === "smart_paste"
              ? "bg-card text-foreground shadow-sm border border-border/60"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Link2 className="h-3.5 w-3.5 shrink-0" />
          <span>Link / Text</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setExtractError(null);
            onModeChange("vision");
          }}
          className={cn(
            "py-1.5 px-2 text-xs font-medium rounded-md transition-colors flex items-center justify-center gap-1.5",
            mode === "vision"
              ? "bg-card text-foreground shadow-sm border border-border/60"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Camera className="h-3.5 w-3.5 shrink-0" />
          <span>Screenshot</span>
        </button>
      </div>

      {mode === "smart_paste" && (
        <div className="rounded-xl border border-border/70 bg-secondary/20 p-4 space-y-3">
          <AiNotConfiguredNotice
            status={aiStatus}
            featureName="Link / Text extraction"
          />

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground block">
              {targetMode === "program"
                ? "Program Webpage URL (Optional)"
                : "Job / Opportunity URL (Optional)"}
            </label>
            <Input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              disabled={isExtracting}
              placeholder={
                targetMode === "program"
                  ? "https://www.cs.stanford.edu/admissions/masters..."
                  : "https://boards.greenhouse.io/company/jobs/..."
              }
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground block">
              {targetMode === "program"
                ? "Or Paste Admissions / Requirements Text"
                : "Or Paste Job Description / Message / Email"}
            </label>
            <Textarea
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              disabled={isExtracting}
              placeholder={
                targetMode === "program"
                  ? "Paste university requirements, deadlines, LOR count, funding details..."
                  : "Paste text from LinkedIn, a recruiter email, Slack, or career page..."
              }
              className="min-h-[110px]"
            />
          </div>

          {extractError && (
            <div className="rounded-lg border border-destructive/35 bg-destructive/10 px-3 py-2.5 text-left flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
              <div className="space-y-1.5 min-w-0 flex-1">
                <p className="text-xs text-destructive/95 leading-relaxed break-words">
                  {extractError}
                </p>
                {isAiConfigErrorMessage(extractError) && (
                  <Link
                    href="/settings#ai-settings"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-foreground bg-background/70 hover:bg-background border border-border/70 rounded-md px-2 py-1 transition-colors"
                  >
                    <span>Fix in AI Setup</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
            <p className="text-[11px] text-muted-foreground">
              {aiFooterText} ·{" "}
              <Link href="/settings#ai-settings" className="text-primary hover:underline underline-offset-4">
                BYOK Settings
              </Link>
            </p>
            <Button
              type="button"
              size="sm"
              onClick={handleTextOrUrlExtract}
              disabled={
                aiNotConfigured ||
                isExtracting ||
                (!urlInput.trim() && !rawText.trim())
              }
              className="gap-1.5 shrink-0"
            >
              {isExtracting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Extracting...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Extract &amp; Auto-Fill</span>
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {mode === "vision" && (
        <div
          onDragOver={(e) => {
            if (aiNotConfigured) return;
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            if (aiNotConfigured) return;
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) void handleImageFile(dropped);
          }}
          className={cn(
            "rounded-xl border-2 border-dashed p-5 text-center space-y-3 transition-colors",
            isDragging
              ? "border-primary bg-primary/10"
              : "border-border/70 bg-secondary/20"
          )}
        >
          <AiNotConfiguredNotice
            status={aiStatus}
            featureName="Screenshot extraction"
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(e) => {
              const selected = e.target.files?.[0];
              if (selected) void handleImageFile(selected);
              e.target.value = "";
            }}
          />

          <div className="mx-auto w-10 h-10 rounded-full bg-secondary flex items-center justify-center">
            {isExtracting ? (
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            ) : (
              <Camera className="h-5 w-5 text-primary" />
            )}
          </div>

          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">
              {isExtracting
                ? "Reading screenshot & pre-filling form..."
                : "Drop a screenshot or press Ctrl+V to paste"}
            </p>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              Works with LinkedIn screenshots, flyers, email forwards, or admissions pages (PNG/JPG/WEBP up to 8 MB). Temporary image is deleted right after extraction.
            </p>
          </div>

          {extractError && (
            <div className="rounded-lg border border-destructive/35 bg-destructive/10 px-3 py-2.5 text-left flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
              <div className="space-y-1.5 min-w-0 flex-1">
                <p className="text-xs text-destructive/95 leading-relaxed break-words">
                  {extractError}
                </p>
                {isAiConfigErrorMessage(extractError) && (
                  <Link
                    href="/settings#ai-settings"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-foreground bg-background/70 hover:bg-background border border-border/70 rounded-md px-2 py-1 transition-colors"
                  >
                    <span>Fix in AI Setup</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={aiNotConfigured || isExtracting}
              onClick={() => fileInputRef.current?.click()}
              className="gap-1.5 text-xs"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Choose Screenshot</span>
            </Button>
            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              <ClipboardPaste className="h-3.5 w-3.5" />
              or paste from clipboard
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {aiFooterText} ·{" "}
            <Link href="/settings#ai-settings" className="text-primary hover:underline underline-offset-4">
              BYOK Settings
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
