"use client";

import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { useWorkspaceAction, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Sparkles, CheckCircle2, AlertTriangle, Lightbulb, BookOpen, Loader2, ArrowRight, X, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AiNotConfiguredNotice } from "@/components/shared/AiNotConfiguredNotice";
import { cn, formatUserErrorMessage } from "@/lib/utils";

interface SopAiAssistantProps {
  prompt: string;
  wordLimit?: number | string;
  university: string;
  degreeType: string;
  department: string;
  essayType: string;
  faculty: any[];
  draftText: string;
  onApplyOutline: (sections: any[]) => void;
  onClose: () => void;
}

export function SopAiAssistant({
  prompt,
  wordLimit,
  university,
  degreeType,
  department,
  essayType,
  faculty,
  draftText,
  onApplyOutline,
  onClose,
}: SopAiAssistantProps) {
  const generateOutline = useWorkspaceAction(api.ai.generateSopOutline);
  const critiqueDraft = useWorkspaceAction(api.ai.critiqueSopDraft);
  const aiStatus = useWorkspaceQuery(api.aiSettings.getAiAccessStatus);
  const aiNotConfigured = Boolean(aiStatus && !aiStatus.ai_configured);

  const [activeTab, setActiveTab] = useState<"outline" | "critique">("outline");

  // Outline Generation State
  const [isGeneratingOutline, setIsGeneratingOutline] = useState(false);
  const [outlineResult, setOutlineResult] = useState<{
    sections: { id: string; title: string; target_words: number; notes: string }[];
    strategic_advice?: string;
  } | null>(null);
  const [outlineError, setOutlineError] = useState<string | null>(null);

  // Critique State
  const [isCritiquing, setIsCritiquing] = useState(false);
  const [critiqueResult, setCritiqueResult] = useState<{
    overall_score: number;
    verdict: string;
    strengths: string[];
    weaknesses: string[];
    actionable_suggestions: string[];
  } | null>(null);
  const [critiqueError, setCritiqueError] = useState<string | null>(null);

  const handleGenerateOutline = async () => {
    setIsGeneratingOutline(true);
    setOutlineError(null);
    try {
      const res = await generateOutline({
        prompt,
        wordLimit,
        university,
        degreeType,
        department,
        essayType,
        facultyProfiles: faculty.map((f) => ({
          name: f.name,
          title: f.title,
          research_areas: f.research_areas,
        })),
      });
      setOutlineResult(res);
    } catch (e: any) {
      console.error("Outline Generation Error", e);
      setOutlineError(formatUserErrorMessage(e, "Failed to generate outline. Check your AI setup in Settings."));
    } finally {
      setIsGeneratingOutline(false);
    }
  };

  const handleRunCritique = async () => {
    if (!draftText.trim()) {
      setCritiqueError("Draft is empty. Write or compile some text first before requesting a critique.");
      return;
    }
    setIsCritiquing(true);
    setCritiqueError(null);
    try {
      const res = await critiqueDraft({
        prompt,
        wordLimit,
        draftText,
        essayType,
        university,
        department,
      });
      setCritiqueResult(res);
    } catch (e: any) {
      console.error("Critique Error", e);
      setCritiqueError(formatUserErrorMessage(e, "Failed to run critique. Check your AI setup in Settings."));
    } finally {
      setIsCritiquing(false);
    }
  };

  return (
    <aside className="w-96 border-l border-border/50 bg-card/70 flex flex-col h-full overflow-hidden shadow-lg">
      {/* Top Header */}
      <div className="p-4 border-b border-border/50 flex items-center justify-between bg-secondary/15">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-academia" />
          <h3 className="font-semibold text-sm">Admissions AI Co-Pilot</h3>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
          onClick={onClose}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border/50 bg-secondary/5 text-xs font-medium">
        <button
          className={cn(
            "flex-1 py-2.5 text-center transition-colors border-b-2",
            activeTab === "outline"
              ? "border-academia text-academia font-semibold bg-background/50"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
          onClick={() => setActiveTab("outline")}
        >
          Prompt Outliner
        </button>
        <button
          className={cn(
            "flex-1 py-2.5 text-center transition-colors border-b-2",
            activeTab === "critique"
              ? "border-academia text-academia font-semibold bg-background/50"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
          onClick={() => setActiveTab("critique")}
        >
          Admissions Critique
        </button>
      </div>

      {/* Tab 1: Prompt Outliner */}
      {activeTab === "outline" && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="space-y-1 text-xs">
            <span className="text-muted-foreground font-medium uppercase tracking-wider block text-[10px]">
              Target Program & Prompt
            </span>
            <p className="font-semibold text-foreground leading-snug">
              {university} — {department}
            </p>
            <p className="text-muted-foreground line-clamp-3 bg-secondary/20 p-2 rounded border border-border/30 mt-1 italic text-[11px]">
              "{prompt || "Standard Statement of Purpose"}"
            </p>
          </div>

          <AiNotConfiguredNotice
            status={aiStatus}
            featureName="SOP outline generation"
          />

          <Button
            size="sm"
            onClick={handleGenerateOutline}
            disabled={aiNotConfigured || isGeneratingOutline}
            className="w-full bg-academia hover:bg-academia/90 text-white text-xs h-9"
          >
            {isGeneratingOutline ? (
              <>
                <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
                Deconstructing Prompt...
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5 mr-2" />
                {outlineResult ? "Regenerate Outline" : "Deconstruct & Generate Outline"}
              </>
            )}
          </Button>

          {outlineError && (
            <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-xs text-red-500 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{outlineError}</span>
            </div>
          )}

          {outlineResult && (
            <div className="space-y-3 pt-2">
              {outlineResult.strategic_advice && (
                <div className="p-3 bg-academia/10 border border-academia/30 rounded-lg text-xs text-foreground space-y-1">
                  <span className="font-semibold text-academia flex items-center gap-1.5 text-[11px] uppercase tracking-wide">
                    <Lightbulb className="h-3 w-3" /> Strategic Advice
                  </span>
                  <p className="text-muted-foreground text-[11px] leading-relaxed">
                    {outlineResult.strategic_advice}
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
                  Recommended Architecture ({outlineResult.sections.length} Blocks):
                </span>

                {outlineResult.sections.map((sec, idx) => (
                  <div
                    key={sec.id || idx}
                    className="p-2.5 rounded-lg border border-border/40 bg-secondary/10 space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between font-medium">
                      <span className="font-semibold text-foreground text-xs">{sec.title}</span>
                      <span className="text-[10px] bg-secondary/60 px-1.5 py-0.5 rounded text-muted-foreground">
                        {sec.target_words}w
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed whitespace-pre-wrap">
                      {sec.notes}
                    </p>
                  </div>
                ))}
              </div>

              <Button
                size="sm"
                variant="outline"
                className="w-full text-xs border-academia/40 text-academia hover:bg-academia/10"
                onClick={() =>
                  onApplyOutline(
                    outlineResult.sections.map((s) => ({
                      id: s.id,
                      title: s.title,
                      target_words: s.target_words,
                      notes: s.notes,
                      content: "",
                      completed: false,
                    }))
                  )
                }
              >
                Apply Outline to Storyboard <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Admissions Critique */}
      {activeTab === "critique" && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="text-xs text-muted-foreground leading-relaxed">
            Run an admissions committee evaluation against prompt alignment, technical specificity, and academic voice.
          </div>

          <AiNotConfiguredNotice
            status={aiStatus}
            featureName="Admissions Critique"
          />

          <Button
            size="sm"
            onClick={handleRunCritique}
            disabled={aiNotConfigured || isCritiquing}
            className="w-full bg-academia hover:bg-academia/90 text-white text-xs h-9"
          >
            {isCritiquing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
                Critiquing Draft...
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5 mr-2" />
                {critiqueResult ? "Re-evaluate Draft" : "Evaluate Current Draft"}
              </>
            )}
          </Button>

          {critiqueError && (
            <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-xs text-red-500 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{critiqueError}</span>
            </div>
          )}

          {critiqueResult && (
            <div className="space-y-4 pt-2">
              {/* Score HUD */}
              <div className="p-4 bg-secondary/20 border border-border/50 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider block">
                    Readiness Score
                  </span>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="text-2xl font-bold text-foreground">
                      {critiqueResult.overall_score}
                    </span>
                    <span className="text-xs text-muted-foreground">/ 100</span>
                  </div>
                </div>

                <span
                  className={cn(
                    "text-xs font-semibold px-2.5 py-1 rounded-full border",
                    critiqueResult.overall_score >= 80
                      ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30"
                      : critiqueResult.overall_score >= 60
                      ? "bg-amber-500/10 text-amber-500 border-amber-500/30"
                      : "bg-red-500/10 text-red-500 border-red-500/30"
                  )}
                >
                  {critiqueResult.verdict}
                </span>
              </div>

              {/* Strengths */}
              {critiqueResult.strengths?.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-emerald-500 flex items-center gap-1 uppercase tracking-wide">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Key Strengths
                  </span>
                  <ul className="space-y-1 text-xs text-muted-foreground pl-1">
                    {critiqueResult.strengths.map((str, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-emerald-500 mt-1">•</span>
                        <span>{str}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Weaknesses */}
              {critiqueResult.weaknesses?.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-amber-500 flex items-center gap-1 uppercase tracking-wide">
                    <AlertTriangle className="h-3.5 w-3.5" /> Gaps & Weaknesses
                  </span>
                  <ul className="space-y-1 text-xs text-muted-foreground pl-1">
                    {critiqueResult.weaknesses.map((weak, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-amber-500 mt-1">•</span>
                        <span>{weak}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Actionable Suggestions */}
              {critiqueResult.actionable_suggestions?.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <span className="text-[11px] font-semibold text-academia flex items-center gap-1 uppercase tracking-wide">
                    <Lightbulb className="h-3.5 w-3.5" /> Actionable Fixes
                  </span>
                  <div className="space-y-2">
                    {critiqueResult.actionable_suggestions.map((sug, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-lg bg-secondary/30 border border-border/30 text-xs text-muted-foreground leading-relaxed"
                      >
                        <span className="font-semibold text-foreground mr-1.5">{idx + 1}.</span>
                        {sug}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {/* AI Transparency Notice (EU AI Act Art. 50 & Advisory Disclaimer) */}
      <div className="px-4 py-2 border-t border-border/40 bg-secondary/10 text-[10px] text-muted-foreground leading-snug shrink-0">
        AI-assisted suggestions are sent to OpenRouter (zero-retention routing requested) and are advisory only—verify all prompt requirements independently.
      </div>
    </aside>
  );
}
