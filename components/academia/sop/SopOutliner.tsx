"use client";

import { useState } from "react";
import { Plus, Trash2, CheckCircle2, Circle, ChevronDown, ChevronUp, FileText, Sparkles, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export interface SopSection {
  id: string;
  title: string;
  target_words?: number;
  notes?: string;
  content: string;
  completed?: boolean;
}

interface SopOutlinerProps {
  sections: SopSection[];
  targetTotalWords?: number;
  onUpdateSection: (index: number, field: keyof SopSection, value: any) => void;
  onAddSection: () => void;
  onRemoveSection: (index: number) => void;
  onSyncToContinuous: () => void;
  activeSectionIdx: number;
  setActiveSectionIdx: (idx: number) => void;
}

export function SopOutliner({
  sections,
  targetTotalWords = 1000,
  onUpdateSection,
  onAddSection,
  onRemoveSection,
  onSyncToContinuous,
  activeSectionIdx,
  setActiveSectionIdx,
}: SopOutlinerProps) {
  const [expandedNotes, setExpandedNotes] = useState<Record<number, boolean>>({
    0: true,
    1: true,
    2: true,
    3: true,
  });

  const toggleNotes = (idx: number) => {
    setExpandedNotes((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }));
  };

  const getWordCount = (str: string) => {
    return str.trim() ? str.trim().split(/\s+/).filter(Boolean).length : 0;
  };

  const totalCurrentWords = sections.reduce(
    (acc, s) => acc + getWordCount(s.content),
    0
  );

  const totalAllocatedTarget = sections.reduce(
    (acc, s) => acc + (s.target_words || 0),
    0
  );

  const progressPercent = Math.min(
    100,
    Math.round((totalCurrentWords / (targetTotalWords || 1000)) * 100)
  );

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      {/* Overview & Word Budget Banner */}
      <div className="bg-card border border-border/50 rounded-xl p-4 shadow-2xs space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="font-semibold text-sm flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-academia" />
              Storyboard & Section Architecture
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Break down the prompt into modular narrative arcs with dedicated word budgets.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <span className="text-xs text-muted-foreground block">Drafted / Target</span>
              <span className="text-sm font-bold text-foreground">
                {totalCurrentWords}{" "}
                <span className="text-muted-foreground font-normal">
                  / {targetTotalWords} words ({progressPercent}%)
                </span>
              </span>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={onSyncToContinuous}
              className="text-xs h-8"
              title="Compile all section paragraphs into continuous prose"
            >
              <FileText className="h-3.5 w-3.5 mr-1 text-academia" />
              Compile Draft
            </Button>
          </div>
        </div>

        {/* Progress bar */}
        <div className="w-full bg-secondary/50 rounded-full h-2 overflow-hidden">
          <div
            className={cn(
              "h-full transition-all duration-300 rounded-full",
              progressPercent > 105
                ? "bg-red-500"
                : progressPercent >= 90
                ? "bg-emerald-500"
                : "bg-academia"
            )}
            style={{ width: `${Math.min(100, progressPercent)}%` }}
          />
        </div>
      </div>

      {/* Sections List */}
      <div className="space-y-4">
        {sections.map((section, idx) => {
          const sectionWords = getWordCount(section.content);
          const targetWords = section.target_words || 200;
          const isTargetReached = sectionWords >= targetWords * 0.9 && sectionWords <= targetWords * 1.15;
          const isExceeded = sectionWords > targetWords * 1.25;
          const isActive = activeSectionIdx === idx;

          return (
            <div
              key={section.id || idx}
              onClick={() => setActiveSectionIdx(idx)}
              className={cn(
                "bg-card border rounded-xl transition-all shadow-2xs overflow-hidden",
                isActive
                  ? "border-academia ring-1 ring-academia/30"
                  : "border-border/50 hover:border-border"
              )}
            >
              {/* Card Header */}
              <div className="p-4 bg-secondary/10 border-b border-border/40 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2 flex-1 min-w-[240px]">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateSection(idx, "completed", !section.completed);
                    }}
                    className="text-muted-foreground hover:text-academia transition-colors"
                  >
                    {section.completed ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <Circle className="h-4 w-4" />
                    )}
                  </button>

                  <Input
                    value={section.title}
                    onChange={(e) => onUpdateSection(idx, "title", e.target.value)}
                    className="h-8 font-semibold text-sm bg-transparent border-transparent hover:border-border focus:border-academia focus:bg-background px-2"
                    placeholder="Section Title..."
                  />
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 bg-background border border-border/60 rounded-md px-2 py-1 text-xs">
                    <span className="text-muted-foreground">Words:</span>
                    <span
                      className={cn(
                        "font-semibold",
                        isExceeded
                          ? "text-red-500"
                          : isTargetReached
                          ? "text-emerald-500"
                          : "text-foreground"
                      )}
                    >
                      {sectionWords}
                    </span>
                    <span className="text-muted-foreground">/</span>
                    <input
                      type="number"
                      value={section.target_words || ""}
                      onChange={(e) =>
                        onUpdateSection(
                          idx,
                          "target_words",
                          parseInt(e.target.value, 10) || 0
                        )
                      }
                      className="w-12 bg-transparent text-xs text-muted-foreground font-medium focus:text-foreground focus:outline-hidden"
                      placeholder="target"
                    />
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleNotes(idx);
                    }}
                    title="Toggle Talking Points & Notes"
                  >
                    {expandedNotes[idx] ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </Button>

                  {sections.length > 1 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 text-red-500/70 hover:text-red-500 hover:bg-red-500/10"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveSection(idx);
                      }}
                      title="Delete Section"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              {/* Notes / Talking Points Accordion */}
              {expandedNotes[idx] && (
                <div className="px-4 py-2.5 bg-secondary/5 border-b border-border/30">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                      Talking Points & Prompt Prompts
                    </label>
                  </div>
                  <Textarea
                    value={section.notes || ""}
                    onChange={(e) => onUpdateSection(idx, "notes", e.target.value)}
                    placeholder="Key arguments, specific projects, quantitative results, or faculty papers to mention here..."
                    className="text-xs min-h-[50px] bg-background/50 border-border/40 focus:border-academia/50 resize-y"
                  />
                </div>
              )}

              {/* Section Drafting Textarea */}
              <div className="p-4">
                <Textarea
                  value={section.content}
                  onChange={(e) => onUpdateSection(idx, "content", e.target.value)}
                  placeholder={`Draft the content for ${section.title.toLowerCase()}...`}
                  className="min-h-[140px] text-sm leading-relaxed border-border/40 focus:border-academia resize-y font-sans text-foreground"
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Section Button */}
      <div className="flex justify-center pt-2">
        <Button
          variant="outline"
          size="sm"
          onClick={onAddSection}
          className="text-xs border-dashed border-border/80 hover:border-academia text-muted-foreground hover:text-academia"
        >
          <Plus className="h-3.5 w-3.5 mr-1.5" />
          Add Custom Section Block
        </Button>
      </div>
    </div>
  );
}
