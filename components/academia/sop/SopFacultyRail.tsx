"use client";

import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { useWorkspaceAction, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { GraduationCap, ExternalLink, Plus, Sparkles, Loader2, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AiNotConfiguredNotice } from "@/components/shared/AiNotConfiguredNotice";
import { formatUserErrorMessage, toSafeExternalUrl } from "@/lib/utils";

interface FacultyMember {
  _id: string;
  name: string;
  title?: string;
  research_areas?: string | string[];
  profile_url?: string;
  fit_score?: number;
}

interface SopFacultyRailProps {
  faculty: any[];
  onInsertText: (text: string) => void;
  studentInterests?: string;
  currentSectionText?: string;
}

export function SopFacultyRail({
  faculty,
  onInsertText,
  studentInterests,
  currentSectionText,
}: SopFacultyRailProps) {
  const suggestAlignment = useWorkspaceAction(api.ai.suggestFacultyAlignment);
  const aiStatus = useWorkspaceQuery(api.aiSettings.getAiAccessStatus);
  const aiNotConfigured = Boolean(aiStatus && !aiStatus.ai_configured);
  const [generatingForId, setGeneratingForId] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<Record<string, string[]>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [synergyError, setSynergyError] = useState<string | null>(null);

  const handleGenerateSynergy = async (prof: FacultyMember) => {
    setGeneratingForId(prof._id);
    setSynergyError(null);
    try {
      const researchStr = Array.isArray(prof.research_areas)
        ? prof.research_areas.join(", ")
        : prof.research_areas;
      const res = await suggestAlignment({
        facultyName: prof.name,
        facultyTitle: prof.title,
        researchAreas: researchStr,
        studentInterests: studentInterests || "Engineering and computing systems",
        currentSectionDraft: currentSectionText,
      });
      if (res?.suggestions) {
        setSuggestions((prev) => ({
          ...prev,
          [prof._id]: res.suggestions,
        }));
      }
    } catch (e) {
      setSynergyError(
        formatUserErrorMessage(e, "Failed to generate alignment suggestion.")
      );
    } finally {
      setGeneratingForId(null);
    }
  };

  const handleCopy = (text: string, key: string) => {
    onInsertText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <aside className="w-80 border-l border-border/50 bg-card/60 flex flex-col h-full overflow-hidden">
      <div className="p-4 border-b border-border/50 flex items-center justify-between bg-secondary/10">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-4 w-4 text-academia" />
          <h3 className="font-semibold text-sm">Faculty & Lab Context</h3>
        </div>
        <span className="text-xs bg-academia/10 text-academia font-medium px-2 py-0.5 rounded-full">
          {faculty.length} Shortlisted
        </span>
      </div>

      <div className="p-3 text-xs text-muted-foreground bg-secondary/5 border-b border-border/30 leading-relaxed space-y-1">
        <p>Weave shortlisted faculty into your SOP to demonstrate authentic research alignment. Click to insert details or generate synergy sentences.</p>
        <p className="text-[10px] text-muted-foreground/80">
          AI alignment sentences are advisory drafts via your workspace AI setup; verify faculty details before submitting.
        </p>
      </div>

      {synergyError && (
        <div className="mx-4 mt-3 rounded-md border border-destructive/40 bg-destructive/10 px-2.5 py-2 text-[11px] text-destructive">
          {synergyError}
        </div>
      )}

      {aiNotConfigured && (
        <AiNotConfiguredNotice
          compact
          status={aiStatus}
          className="mx-4 mt-3"
        />
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {faculty.length === 0 ? (
          <div className="text-center py-8 text-xs text-muted-foreground italic space-y-2">
            <p>No advisors shortlisted yet for this program.</p>
            <p className="text-[11px] opacity-75">
              Add advisors in the Program Detail page to see them here.
            </p>
          </div>
        ) : (
          faculty.map((prof) => {
            const profSuggestions = suggestions[prof._id] || [];
            const isGenerating = generatingForId === prof._id;

            return (
              <div
                key={prof._id}
                className="p-3 rounded-lg border border-border/50 bg-background/50 hover:border-academia/40 transition-colors space-y-2.5"
              >
                <div className="flex items-start justify-between gap-1">
                  <div>
                    <h4 className="font-semibold text-sm leading-tight text-foreground">
                      {prof.name}
                    </h4>
                    {prof.title && (
                      <p className="text-[11px] text-muted-foreground mt-0.5">{prof.title}</p>
                    )}
                  </div>
                  {toSafeExternalUrl(prof.profile_url) && (
                    <a
                      href={toSafeExternalUrl(prof.profile_url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-muted-foreground hover:text-academia p-1"
                      title="Open Lab / Faculty Page"
                    >
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>

                {prof.research_areas && (
                  <div className="text-[11px] text-muted-foreground/90 bg-secondary/20 p-2 rounded border border-border/30">
                    <span className="font-medium text-foreground/80">Focus: </span>
                    {Array.isArray(prof.research_areas)
                      ? prof.research_areas.join(", ")
                      : prof.research_areas}
                  </div>
                )}

                <div className="flex items-center gap-1.5 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-[11px] px-2 flex-1"
                    onClick={() => {
                      const researchStr = Array.isArray(prof.research_areas)
                        ? prof.research_areas.join(", ")
                        : prof.research_areas || "this domain";
                      const text = `Dr. ${prof.name}'s research in ${researchStr}`;
                      handleCopy(text, `${prof._id}-mention`);
                    }}
                  >
                    {copiedKey === `${prof._id}-mention` ? (
                      <Check className="h-3 w-3 mr-1 text-emerald-500" />
                    ) : (
                      <Plus className="h-3 w-3 mr-1" />
                    )}
                    Insert Mention
                  </Button>

                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-[11px] px-2 bg-academia/10 text-academia hover:bg-academia/20"
                    disabled={aiNotConfigured || isGenerating}
                    onClick={() => handleGenerateSynergy(prof)}
                    title={
                      aiNotConfigured
                        ? "Configure AI in Settings first"
                        : "Generate 2 synergy options with AI"
                    }
                  >
                    {isGenerating ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Sparkles className="h-3 w-3" />
                    )}
                  </Button>
                </div>

                {/* AI Synergy Suggestions */}
                {profSuggestions.length > 0 && (
                  <div className="space-y-1.5 pt-1 border-t border-border/30">
                    <p className="text-[10px] font-semibold text-academia uppercase tracking-wide">
                      Suggested Phrasing:
                    </p>
                    {profSuggestions.map((sugg, idx) => {
                      const suggKey = `${prof._id}-sugg-${idx}`;
                      return (
                        <div
                          key={idx}
                          onClick={() => handleCopy(sugg, suggKey)}
                          className="p-2 text-[11px] rounded bg-secondary/30 hover:bg-secondary/60 cursor-pointer border border-border/30 transition-all text-muted-foreground hover:text-foreground relative group"
                        >
                          <p>{sugg}</p>
                          <div className="mt-1 flex justify-end">
                            <span className="text-[11px] text-academia font-medium flex items-center gap-1 opacity-80 group-hover:opacity-100">
                              {copiedKey === suggKey ? (
                                <>
                                  <Check className="h-2.5 w-2.5 text-emerald-500" /> Inserted
                                </>
                              ) : (
                                <>
                                  <Plus className="h-2.5 w-2.5" /> Click to Insert
                                </>
                              )}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
