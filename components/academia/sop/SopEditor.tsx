"use client";

import { useState } from "react";
import { Copy, Check, Download, FileText, Sparkles, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface SopEditorProps {
  content: string;
  onChange: (val: string) => void;
  targetTotalWords?: number;
  title: string;
  essayType: string;
}

export function SopEditor({
  content,
  onChange,
  targetTotalWords = 1000,
  title,
  essayType,
}: SopEditorProps) {
  const [copied, setCopied] = useState(false);

  const getWordCount = (str: string) => {
    return str.trim() ? str.trim().split(/\s+/).filter(Boolean).length : 0;
  };

  const wordCount = getWordCount(content);
  const charCount = content.length;
  const paragraphCount = content.trim()
    ? content.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length
    : 0;
  const readingTimeMin = (wordCount / 225).toFixed(1);

  const progressPercent = Math.min(
    100,
    Math.round((wordCount / (targetTotalWords || 1000)) * 100)
  );

  const isExceeded = wordCount > (targetTotalWords || 1000);
  const isClose = wordCount >= (targetTotalWords || 1000) * 0.9 && !isExceeded;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error("Failed to copy", e);
    }
  };

  const handleDownload = () => {
    const element = document.createElement("a");
    const file = new Blob([content], { type: "text/plain;charset=utf-8" });
    element.href = URL.createObjectURL(file);
    element.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "essay-draft"}.md`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-background">
      {/* Editor Statistics Top Bar */}
      <div className="border-b border-border/50 px-6 py-3 bg-card/60 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground">Words:</span>
            <span
              className={cn(
                "font-bold text-sm",
                isExceeded
                  ? "text-red-500"
                  : isClose
                  ? "text-amber-500"
                  : "text-emerald-500"
              )}
            >
              {wordCount}
            </span>
            <span className="text-muted-foreground">/ {targetTotalWords}</span>
            <span
              className={cn(
                "text-[10px] px-1.5 py-0.5 rounded-full font-medium ml-1",
                isExceeded
                  ? "bg-red-500/10 text-red-500"
                  : isClose
                  ? "bg-amber-500/10 text-amber-500"
                  : "bg-emerald-500/10 text-emerald-500"
              )}
            >
              {progressPercent}%
            </span>
          </div>

          <span className="text-border">|</span>

          <div className="text-muted-foreground hidden sm:inline">
            <span>{charCount} chars</span>
          </div>

          <span className="text-border hidden sm:inline">|</span>

          <div className="text-muted-foreground hidden sm:inline">
            <span>{paragraphCount} paragraphs</span>
          </div>

          <span className="text-border hidden md:inline">|</span>

          <div className="text-muted-foreground hidden md:inline">
            <span>~{readingTimeMin} min read</span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopy}
            className="h-8 text-xs gap-1.5"
            disabled={!content.trim()}
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" /> Copied!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" /> Copy Clean Text
              </>
            )}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleDownload}
            className="h-8 text-xs gap-1.5"
            disabled={!content.trim()}
          >
            <Download className="h-3.5 w-3.5" /> Export .md
          </Button>
        </div>
      </div>

      {/* Editor Canvas — High Contrast Document Paper */}
      <div className="flex-1 p-6 overflow-y-auto max-w-4xl w-full mx-auto flex flex-col">
        <div className="flex-1 flex flex-col bg-white rounded-xl border border-border/80 shadow-md p-1 overflow-hidden">
          <Textarea
            value={content}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Begin writing your continuous essay draft here, or compile your sections from the Storyboard tab..."
            className="flex-1 min-h-[550px] w-full p-6 text-base leading-relaxed font-serif tracking-normal border-0 focus-visible:ring-0 focus:outline-hidden rounded-lg bg-white text-black placeholder:text-neutral-400 selection:bg-academia/20 selection:text-black resize-none"
            style={{ color: "#000000", backgroundColor: "#ffffff" }}
          />
        </div>
      </div>
    </div>
  );
}
