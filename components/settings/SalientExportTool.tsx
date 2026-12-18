"use client";

import { useState, useMemo } from "react";
import { api } from "@/convex/_generated/api";
import { useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  FileText, 
  Download, 
  Copy, 
  Check, 
  ShieldCheck, 
  Eye, 
  EyeOff, 
  Table, 
  Code2, 
  Sparkles,
  Search
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useNow } from "@/lib/hooks";
import { useFeedback } from "@/components/ui/feedback";

type ExportFormat = "markdown" | "csv" | "json";

function toTitle(raw?: string | null) {
  if (!raw) return "";
  return String(raw)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatReqFlag(val: unknown) {
  if (val === true || val === "yes") return "Required";
  if (val === false || val === "no" || val === undefined || val === null) return "Not Required";
  return toTitle(String(val));
}

export function SalientExportTool() {
  const { toast } = useFeedback();
  const now = useNow();
  const exportData = useWorkspaceQuery(api.programs.getSalientExportData);

  const [format, setFormat] = useState<ExportFormat>("markdown");
  const [tierFilter, setTierFilter] = useState<"all" | "reach" | "match" | "safety">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [includeAddenda, setIncludeAddenda] = useState(true);
  const [includeFees, setIncludeFees] = useState(true);
  const [includeTestScores, setIncludeTestScores] = useState(true);
  const [isPreviewOpen, setIsPreviewOpen] = useState(true);
  const [copied, setCopied] = useState(false);

  // Format date helper
  const formatDate = (timestamp?: number | null) => {
    if (!timestamp) return "TBD";
    return new Date(timestamp).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  // Filter programs based on user controls
  const filteredData = useMemo(() => {
    if (!exportData) return [];
    return exportData.filter((item) => {
      if (tierFilter !== "all" && item.tier !== tierFilter) return false;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesUni = item.university.toLowerCase().includes(query);
        const matchesDept = item.department.toLowerCase().includes(query);
        const matchesName = item.program_name.toLowerCase().includes(query);
        const matchesLoc = item.location.toLowerCase().includes(query);
        if (!matchesUni && !matchesDept && !matchesName && !matchesLoc) return false;
      }
      return true;
    });
  }, [exportData, tierFilter, searchQuery]);

  // Generate Markdown
  const markdownContent = useMemo(() => {
    if (!filteredData.length) return "No programs match the current filter.";

    const reachPrograms = filteredData.filter((p) => p.tier === "reach").length;
    const matchPrograms = filteredData.filter((p) => p.tier === "match").length;
    const safetyPrograms = filteredData.filter((p) => p.tier === "safety").length;

    const lines: string[] = [];
    lines.push("# Graduate Admissions Shortlist & Requirements Brief");
    lines.push(
      `> **Sanitized Context Export** · Generated ${new Date().toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })} · **${filteredData.length} Programs** (${reachPrograms} Reach · ${matchPrograms} Match · ${safetyPrograms} Safety)\n`
    );

    // Quick Comparison Matrix
    lines.push("## 1. Quick Comparison Matrix\n");
    lines.push(
      "| # | University | Program | Tier | Deadline | LORs | GRE | English | Stage |"
    );
    lines.push(
      "|---:|---|---|---|---|---:|---|---|---|"
    );

    filteredData.forEach((p, idx) => {
      const lorText = p.requirements.lor_count === 0 ? "None" : `${p.requirements.lor_count}`;
      const greText = formatReqFlag(p.requirements.gre_required);
      const toeflText = formatReqFlag(p.requirements.toefl_required);
      const statusText = toTitle(p.pipeline_status);
      const deadlineText = p.rolling_admissions
        ? `${formatDate(p.application_deadline)} (Rolling)`
        : formatDate(p.application_deadline);
      lines.push(
        `| ${idx + 1} | **${p.university}** | ${p.degree_type} in ${p.department} | ${toTitle(p.tier)} | ${deadlineText} | ${lorText} | ${greText} | ${toeflText} | ${statusText} |`
      );
    });

    lines.push("\n---\n");
    lines.push("## 2. Detailed Program Breakdown\n");

    filteredData.forEach((p, idx) => {
      lines.push(`### ${idx + 1}. ${p.university} — ${p.degree_type} in ${p.department}`);
      if (p.program_name && p.program_name !== p.department) {
        lines.push(`*Official Program Title:* ${p.program_name}\n`);
      }

      // Institutional & Priority Context
      const rankBits: string[] = [];
      if (p.qs_ranking) rankBits.push(`QS #${p.qs_ranking}`);
      if (p.ranking_note) rankBits.push(p.ranking_note);
      const rankStr = rankBits.length > 0 ? ` (${rankBits.join(" · ")})` : "";
      const priorityStr = p.preference_rank ? ` · Priority #${p.preference_rank}` : "";

      lines.push("#### Overview & Timeline");
      lines.push(`- **Location:** ${p.location}${rankStr}`);
      lines.push(`- **Tier & Funding:** ${toTitle(p.tier)}${priorityStr} · ${toTitle(p.funding_type)}`);
      lines.push(
        `- **Stage:** ${toTitle(p.pipeline_status)}${p.outcome ? ` · **Outcome:** ${toTitle(p.outcome)}` : ""}`
      );

      const dateParts: string[] = [];
      dateParts.push(`**Primary Deadline:** ${formatDate(p.application_deadline)}${p.rolling_admissions ? " *(Rolling)*" : ""}`);
      if (p.scholarship_deadline) {
        dateParts.push(`**Priority / Scholarship:** ${formatDate(p.scholarship_deadline)}`);
      }
      if (p.application_opening_date) {
        const isOpened = now >= p.application_opening_date;
        dateParts.push(`**Opens:** ${formatDate(p.application_opening_date)}${isOpened ? " *(Open Now)*" : ""}`);
      }
      lines.push(`- ${dateParts.join(" · ")}`);

      if (p.decision_timeline) {
        lines.push(`- **Expected Decision:** ${formatDate(p.decision_timeline)}`);
      }

      if (p.has_biyearly_intake) {
        const activeTarget =
          p.target_intake === "secondary"
            ? p.secondary_intake_term || "Spring"
            : p.target_intake === "both"
              ? "Evaluating Both Cycles"
              : p.primary_intake_term || "Fall";
        lines.push(
          `- **Intake Cycles:** Biyearly (${p.primary_intake_term || "Fall"} & ${p.secondary_intake_term || "Spring"}) · Target: **${activeTarget}**`
        );
        if (p.secondary_intake_deadline || p.secondary_opening_date) {
          const secOpens = p.secondary_opening_date ? ` · Opens ${formatDate(p.secondary_opening_date)}` : "";
          lines.push(
            `  - *Secondary (${p.secondary_intake_term || "Spring"}) Deadline:* ${formatDate(p.secondary_intake_deadline)}${p.secondary_scholarship_deadline ? ` (Scholarship: ${formatDate(p.secondary_scholarship_deadline)})` : ""}${secOpens}`
          );
        }
      }

      // Standardized Tests & Writing Requirements
      lines.push("\n#### Admissions Requirements");
      lines.push(
        `- **Recommendation Letters:** ${p.requirements.lor_count === 0 ? "None required" : `${p.requirements.lor_count} required`}`
      );

      const greLabel = formatReqFlag(p.requirements.gre_required);
      if (greLabel !== "Not Required" || (includeTestScores && (p.requirements.min_gre_verbal || p.requirements.min_gre_quant || p.requirements.min_gre_writing))) {
        const greScores = includeTestScores
          ? [
              p.requirements.min_gre_verbal ? `Verbal ${p.requirements.min_gre_verbal}` : null,
              p.requirements.min_gre_quant ? `Quant ${p.requirements.min_gre_quant}` : null,
              p.requirements.min_gre_writing ? `AWA ${p.requirements.min_gre_writing}` : null,
            ].filter(Boolean).join(", ")
          : "";
        lines.push(`- **GRE:** ${greLabel}${greScores ? ` *(Target: ${greScores})*` : ""}`);
      }

      const engLabel = formatReqFlag(p.requirements.toefl_required);
      if (engLabel !== "Not Required" || (includeTestScores && (p.requirements.min_toefl_score || p.requirements.min_ielts_score))) {
        const engScores = includeTestScores
          ? [
              p.requirements.min_toefl_score ? `TOEFL ${p.requirements.min_toefl_score}` : null,
              p.requirements.min_ielts_score ? `IELTS ${p.requirements.min_ielts_score}` : null,
            ].filter(Boolean).join(", ")
          : "";
        lines.push(`- **English Proficiency:** ${engLabel}${engScores ? ` *(Min: ${engScores})*` : ""}`);
      }

      const gmatLabel = formatReqFlag(p.requirements.gmat_required);
      if (gmatLabel !== "Not Required") {
        lines.push(`- **GMAT:** ${gmatLabel}${p.requirements.min_gmat_score ? ` *(Target: ${p.requirements.min_gmat_score})*` : ""}`);
      }

      const gateLabel = formatReqFlag(p.requirements.gate_required);
      if (gateLabel !== "Not Required") {
        lines.push(`- **GATE:** ${gateLabel}${p.requirements.min_gate_score ? ` *(Cutoff: ${p.requirements.min_gate_score})*` : ""}`);
      }

      if (p.requirements.additional_exams && p.requirements.additional_exams.length > 0) {
        const examList = p.requirements.additional_exams
          .map((e: any) => `${e.name} (${toTitle(e.required)}${e.min_score ? `, Cutoff: ${e.min_score}` : ""}${e.notes ? ` — ${e.notes}` : ""})`)
          .join("; ");
        lines.push(`- **Additional Exams:** ${examList}`);
      }

      const writingBits: string[] = [];
      const hasSop = p.requirements.sop_required ?? p.requirements.writing_sample_required;
      const hasWritingSample = p.requirements.sop_required !== undefined ? p.requirements.writing_sample_required : false;
      if (hasSop) writingBits.push("Statement of Purpose");
      if (p.requirements.personal_statement_required) writingBits.push("Personal Statement");
      if (hasWritingSample) writingBits.push("Writing Sample");
      if (p.requirements.foreign_language_required) writingBits.push("Foreign Language Proof");
      lines.push(`- **Written Materials:** ${writingBits.length > 0 ? writingBits.join(", ") : "Standard / Optional"}`);

      // Addenda: Checklist
      if (includeAddenda && p.requirements_checklist && p.requirements_checklist.length > 0) {
        lines.push(`\n#### Required Documents Checklist`);
        p.requirements_checklist.forEach((item) => {
          lines.push(`- [${item.done ? "x" : " "}] ${item.label}${item.notes ? ` *(${item.notes})*` : ""}`);
        });
      }

      // Addenda: SOP Prompts
      if (includeAddenda && p.sop_prompts && p.sop_prompts.length > 0) {
        lines.push(`\n#### Essay & SOP Prompts`);
        p.sop_prompts.forEach((sp) => {
          const limitStr = sp.word_limit ? ` *(Limit: ${sp.word_limit})*` : "";
          lines.push(`- **${sp.type}**${limitStr}`);
          lines.push(`  > ${sp.prompt}`);
        });
      }

      // Addenda: Target Faculty / Advisors
      if (includeAddenda && p.advisors && p.advisors.length > 0) {
        lines.push(`\n#### Target Faculty & Labs`);
        p.advisors.forEach((adv) => {
          const areas = adv.research_areas.length > 0 ? ` — ${adv.research_areas.join(", ")}` : "";
          const link = adv.profile_url ? ` ([Profile](${adv.profile_url}))` : "";
          lines.push(`- **${adv.name}**${areas}${link}`);
        });
      }

      // Financials & Official Links
      if (includeFees && (p.application_fee || p.course_fee)) {
        const feeDetails: string[] = [];
        if (p.application_fee) feeDetails.push(`Application: ${p.application_fee.amount} ${p.application_fee.currency}`);
        if (p.course_fee) feeDetails.push(`Tuition: ${p.course_fee.amount} ${p.course_fee.currency}`);
        lines.push(`\n- **Estimated Costs:** ${feeDetails.join(" · ")}`);
      }

      const linkParts: string[] = [];
      if (p.website) linkParts.push(`[Program Website](${p.website})`);
      if (p.portal_url) linkParts.push(`[Application Portal](${p.portal_url})`);
      if (linkParts.length > 0) {
        lines.push(`- **Official Links:** ${linkParts.join(" · ")}`);
      }

      lines.push("\n---\n");
    });

    return lines.join("\n");
  }, [filteredData, includeAddenda, includeFees, includeTestScores, now]);

  // Generate CSV
  const csvContent = useMemo(() => {
    if (!filteredData.length) return "";

    const headers = [
      "University",
      "Degree",
      "Department",
      "Program Name",
      "Tier",
      "Priority Rank",
      "Location",
      "QS Ranking",
      "Ranking Note",
      "Application Opening Date",
      "Application Deadline",
      "Scholarship Deadline",
      "Rolling Admissions",
      "Intake Availability",
      "Primary Intake Term",
      "Secondary Intake Term",
      "Secondary Intake Deadline",
      "Target Intake Evaluation",
      "Pipeline Status",
      "Expected Decision",
      "LOR Count",
      "GRE Required",
      "Min GRE Verbal",
      "Min GRE Quant",
      "Min GRE AWA",
      "TOEFL Required",
      "Min TOEFL",
      "Min IELTS",
      "GMAT Required",
      "Min GMAT",
      "GATE Required",
      "Min GATE",
      "Additional Exams",
      "SOP Required",
      "Personal Statement Required",
      "Writing Sample Required",
      "Foreign Language Required",
      "Required Documents Checklist",
      "SOP Prompts",
      "Target Faculty Advisors",
      "Funding Type",
      "Application Fee",
      "Course Fee",
      "Website",
      "Application Portal",
    ];

    const escapeCsv = (val: any) => {
      if (val === null || val === undefined) return "";
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows = filteredData.map((p) => {
      const checklistStr = (p.requirements_checklist || []).map((c) => c.label).join("; ");
      const promptsStr = (p.sop_prompts || [])
        .map((sp) => `${sp.type}${sp.word_limit ? ` [${sp.word_limit}]` : ""}: ${sp.prompt}`)
        .join("; ");
      const advisorsStr = (p.advisors || [])
        .map((a) => `${a.name}${a.research_areas.length > 0 ? ` (${a.research_areas.join(", ")})` : ""}`)
        .join("; ");

      const targetIntakeStr = p.has_biyearly_intake
        ? (p.target_intake === "secondary" ? p.secondary_intake_term || "Spring" : p.target_intake === "both" ? "Both Cycles" : p.primary_intake_term || "Fall")
        : p.primary_intake_term || "Fall";

      return [
        escapeCsv(p.university),
        escapeCsv(p.degree_type),
        escapeCsv(p.department),
        escapeCsv(p.program_name),
        escapeCsv(p.tier),
        escapeCsv(p.preference_rank ?? ""),
        escapeCsv(p.location),
        escapeCsv(p.qs_ranking ?? ""),
        escapeCsv(p.ranking_note ?? ""),
        escapeCsv(formatDate(p.application_opening_date)),
        escapeCsv(formatDate(p.application_deadline)),
        escapeCsv(formatDate(p.scholarship_deadline)),
        escapeCsv(p.rolling_admissions ? "Yes" : "No"),
        escapeCsv(p.has_biyearly_intake ? "Biyearly Intake" : "Single Intake"),
        escapeCsv(p.primary_intake_term || "Fall"),
        escapeCsv(p.has_biyearly_intake ? p.secondary_intake_term || "Spring" : ""),
        escapeCsv(formatDate(p.secondary_intake_deadline)),
        escapeCsv(targetIntakeStr),
        escapeCsv(p.pipeline_status),
        escapeCsv(formatDate(p.decision_timeline)),
        escapeCsv(p.requirements.lor_count),
        escapeCsv(p.requirements.gre_required),
        escapeCsv(p.requirements.min_gre_verbal ?? ""),
        escapeCsv(p.requirements.min_gre_quant ?? ""),
        escapeCsv(p.requirements.min_gre_writing ?? ""),
        escapeCsv(p.requirements.toefl_required),
        escapeCsv(p.requirements.min_toefl_score ?? ""),
        escapeCsv(p.requirements.min_ielts_score ?? ""),
        escapeCsv(p.requirements.gmat_required ?? "no"),
        escapeCsv(p.requirements.min_gmat_score ?? ""),
        escapeCsv(p.requirements.gate_required ?? "no"),
        escapeCsv(p.requirements.min_gate_score ?? ""),
        escapeCsv((p.requirements.additional_exams || []).map((e: any) => `${e.name} (${e.required}${e.min_score ? `, min: ${e.min_score}` : ""})`).join("; ")),
        escapeCsv((p.requirements.sop_required ?? p.requirements.writing_sample_required) ? "Yes" : "Optional/Standard"),
        escapeCsv(p.requirements.personal_statement_required ? "Yes" : "No"),
        escapeCsv((p.requirements.sop_required !== undefined ? p.requirements.writing_sample_required : false) ? "Yes" : "No"),
        escapeCsv(p.requirements.foreign_language_required ? "Yes" : "No"),
        escapeCsv(checklistStr),
        escapeCsv(promptsStr),
        escapeCsv(advisorsStr),
        escapeCsv(p.funding_type),
        escapeCsv(p.application_fee ? `${p.application_fee.amount} ${p.application_fee.currency}` : ""),
        escapeCsv(p.course_fee ? `${p.course_fee.amount} ${p.course_fee.currency}` : ""),
        escapeCsv(p.website),
        escapeCsv(p.portal_url ?? ""),
      ];
    });

    return [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  }, [filteredData]);

  // Generate JSON
  const jsonContent = useMemo(() => {
    if (!filteredData.length) return "[]";
    const cleaned = filteredData.map((p) => {
      const item: any = {
        university: p.university,
        degree_type: p.degree_type,
        department: p.department,
        program_name: p.program_name,
        tier: p.tier,
        preference_rank: p.preference_rank,
        location: p.location,
        qs_ranking: p.qs_ranking,
        ranking_note: p.ranking_note,
        funding_type: p.funding_type,
        timelines: {
          application_opening_date: formatDate(p.application_opening_date),
          application_deadline: formatDate(p.application_deadline),
          scholarship_deadline: p.scholarship_deadline ? formatDate(p.scholarship_deadline) : null,
          rolling_admissions: p.rolling_admissions,
          expected_decision_date: formatDate(p.decision_timeline),
        },
        intake_cycles: {
          has_biyearly_intake: p.has_biyearly_intake,
          primary_intake_term: p.primary_intake_term || "Fall",
          secondary_intake_term: p.secondary_intake_term || (p.has_biyearly_intake ? "Spring" : null),
          secondary_intake_deadline: p.secondary_intake_deadline ? formatDate(p.secondary_intake_deadline) : null,
          secondary_scholarship_deadline: p.secondary_scholarship_deadline ? formatDate(p.secondary_scholarship_deadline) : null,
          secondary_opening_date: p.secondary_opening_date ? formatDate(p.secondary_opening_date) : null,
          target_intake_evaluation: p.target_intake || (p.has_biyearly_intake ? "primary" : null),
        },
        pipeline_status: p.pipeline_status,
        outcome: p.outcome,
        requirements: {
          lor_count: p.requirements.lor_count,
          gre_required: p.requirements.gre_required,
          toefl_required: p.requirements.toefl_required,
          gmat_required: p.requirements.gmat_required,
          min_gmat_score: p.requirements.min_gmat_score,
          gate_required: p.requirements.gate_required,
          min_gate_score: p.requirements.min_gate_score,
          additional_exams: p.requirements.additional_exams,
          sop_required: p.requirements.sop_required ?? p.requirements.writing_sample_required,
          personal_statement_required: p.requirements.personal_statement_required,
          writing_sample_required: p.requirements.sop_required !== undefined ? p.requirements.writing_sample_required : false,
          foreign_language_required: p.requirements.foreign_language_required,
        },
        official_links: {
          website: p.website,
          portal_url: p.portal_url,
        },
      };

      if (includeAddenda) {
        item.required_documents_checklist = p.requirements_checklist;
        item.sop_prompts = p.sop_prompts;
        item.target_faculty_advisors = p.advisors.map((a) => ({
          name: a.name,
          role: a.role,
          research_areas: a.research_areas,
          profile_url: a.profile_url,
        }));
      }

      if (includeTestScores) {
        item.requirements.min_gre_verbal = p.requirements.min_gre_verbal;
        item.requirements.min_gre_quant = p.requirements.min_gre_quant;
        item.requirements.min_gre_writing = p.requirements.min_gre_writing;
        item.requirements.min_toefl_score = p.requirements.min_toefl_score;
        item.requirements.min_ielts_score = p.requirements.min_ielts_score;
      }

      if (includeFees) {
        item.application_fee = p.application_fee;
        item.course_fee = p.course_fee;
      }

      return item;
    });

    return JSON.stringify(cleaned, null, 2);
  }, [filteredData, includeAddenda, includeFees, includeTestScores]);

  // Current active text based on format
  const activeExportText = useMemo(() => {
    if (format === "markdown") return markdownContent;
    if (format === "csv") return csvContent;
    return jsonContent;
  }, [format, markdownContent, csvContent, jsonContent]);

  // Statistics on generated export text
  const exportStats = useMemo(() => {
    const chars = activeExportText.length;
    const words = activeExportText.trim() ? activeExportText.trim().split(/\s+/).length : 0;
    const lines = activeExportText.split("\n").length;
    const estTokens = Math.round(words * 1.3);
    return { chars, words, lines, estTokens };
  }, [activeExportText]);

  // Handle Copy to Clipboard
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeExportText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Failed to copy text to clipboard.");
    }
  };

  // Handle Download File
  const handleDownload = () => {
    let extension = "md";
    let mimeType = "text/markdown";
    if (format === "csv") {
      extension = "csv";
      mimeType = "text/csv";
    } else if (format === "json") {
      extension = "json";
      mimeType = "application/json";
    }

    const blob = new Blob([activeExportText], { type: `${mimeType};charset=utf-8;` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute(
      "download",
      `launchpad_salient_context_${format}_${new Date().toISOString().slice(0, 10)}.${extension}`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (exportData === undefined) {
    return (
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm animate-pulse text-sm text-muted-foreground">
        Loading salient export data...
      </div>
    );
  }

  const reachCount = exportData.filter((p) => p.tier === "reach").length;
  const matchCount = exportData.filter((p) => p.tier === "match").length;
  const safetyCount = exportData.filter((p) => p.tier === "safety").length;

  return (
    <div className="bg-card border border-border rounded-xl p-6 shadow-sm space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/50 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-academia" />
              Salient Context & Addenda Export Tool
            </h2>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Export comprehensive, public-facing academic context (colleges, degree requirements, SOP prompts, document checklists, and target faculty) ready to distribute to mentors or AI without exposing credentials.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <ShieldCheck className="h-3.5 w-3.5" />
            100% Sanitized & Safe to Share
          </span>
        </div>
      </div>

      {/* KPI Stats Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-secondary/20 p-3.5 rounded-lg border border-border/50 text-xs">
        <div>
          <span className="text-muted-foreground block">Ready to Export</span>
          <span className="text-base font-bold text-foreground mt-0.5 block">
            {filteredData.length} <span className="text-xs font-normal text-muted-foreground">/ {exportData.length} Programs</span>
          </span>
        </div>
        <div>
          <span className="text-muted-foreground block">Reach Programs</span>
          <span className="text-base font-bold text-red-500 mt-0.5 block">{reachCount}</span>
        </div>
        <div>
          <span className="text-muted-foreground block">Match Programs</span>
          <span className="text-base font-bold text-academia mt-0.5 block">{matchCount}</span>
        </div>
        <div>
          <span className="text-muted-foreground block">Safety Programs</span>
          <span className="text-base font-bold text-emerald-500 mt-0.5 block">{safetyCount}</span>
        </div>
      </div>

      {/* Control Bar: Format & Filtering */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-1">
        {/* Format Selector */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mr-1">
            Format:
          </span>
          <button
            onClick={() => setFormat("markdown")}
            className={cn(
              "px-3 py-1.5 text-xs font-medium rounded-lg border transition-all flex items-center gap-1.5",
              format === "markdown"
                ? "bg-academia text-white border-academia shadow-sm"
                : "bg-secondary/40 hover:bg-secondary border-border/60 text-muted-foreground hover:text-foreground"
            )}
          >
            <FileText className="h-3.5 w-3.5" />
            Markdown (AI / Mentors)
          </button>
          <button
            onClick={() => setFormat("csv")}
            className={cn(
              "px-3 py-1.5 text-xs font-medium rounded-lg border transition-all flex items-center gap-1.5",
              format === "csv"
                ? "bg-academia text-white border-academia shadow-sm"
                : "bg-secondary/40 hover:bg-secondary border-border/60 text-muted-foreground hover:text-foreground"
            )}
          >
            <Table className="h-3.5 w-3.5" />
            CSV (Spreadsheet)
          </button>
          <button
            onClick={() => setFormat("json")}
            className={cn(
              "px-3 py-1.5 text-xs font-medium rounded-lg border transition-all flex items-center gap-1.5",
              format === "json"
                ? "bg-academia text-white border-academia shadow-sm"
                : "bg-secondary/40 hover:bg-secondary border-border/60 text-muted-foreground hover:text-foreground"
            )}
          >
            <Code2 className="h-3.5 w-3.5" />
            JSON (API / Agents)
          </button>
        </div>

        {/* Filters and Options */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative w-44 sm:w-56">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search college, dept..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 pl-8 text-xs bg-background"
            />
          </div>

          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value as any)}
            className="h-8 text-xs rounded-md border border-border/60 bg-background px-2.5 font-medium outline-none focus:ring-1 focus:ring-academia"
          >
            <option value="all">All Tiers ({exportData.length})</option>
            <option value="reach">Reach Only ({reachCount})</option>
            <option value="match">Match Only ({matchCount})</option>
            <option value="safety">Safety Only ({safetyCount})</option>
          </select>

          <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none text-muted-foreground hover:text-foreground">
            <input
              type="checkbox"
              checked={includeAddenda}
              onChange={(e) => setIncludeAddenda(e.target.checked)}
              className="rounded border-border text-academia focus:ring-academia"
            />
            Addenda (SOP, Checklist & PIs)
          </label>

          <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none text-muted-foreground hover:text-foreground">
            <input
              type="checkbox"
              checked={includeFees}
              onChange={(e) => setIncludeFees(e.target.checked)}
              className="rounded border-border text-academia focus:ring-academia"
            />
            Fees
          </label>

          <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none text-muted-foreground hover:text-foreground">
            <input
              type="checkbox"
              checked={includeTestScores}
              onChange={(e) => setIncludeTestScores(e.target.checked)}
              className="rounded border-border text-academia focus:ring-academia"
            />
            Min Test Scores
          </label>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
        <div className="flex items-center gap-2">
          <Button
            onClick={handleCopy}
            className="bg-academia text-white hover:bg-academia/90 text-xs h-9 px-4 flex items-center gap-1.5 shadow-sm"
          >
            {copied ? <Check className="h-4 w-4 text-white" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied to Clipboard!" : "Copy Salient Context"}
          </Button>

          <Button
            variant="outline"
            onClick={handleDownload}
            className="text-xs h-9 px-4 flex items-center gap-1.5"
          >
            <Download className="h-4 w-4" />
            Download {format.toUpperCase()}
          </Button>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[11px] text-muted-foreground hidden sm:inline-block">
            {exportStats.words.toLocaleString()} words · ~{exportStats.estTokens.toLocaleString()} tokens
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsPreviewOpen(!isPreviewOpen)}
            className="text-xs text-muted-foreground hover:text-foreground self-start sm:self-auto"
          >
            {isPreviewOpen ? <EyeOff className="h-3.5 w-3.5 mr-1" /> : <Eye className="h-3.5 w-3.5 mr-1" />}
            {isPreviewOpen ? "Hide Preview" : "Show Preview"}
          </Button>
        </div>
      </div>

      {/* Live Preview Section */}
      {isPreviewOpen && (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
            <span>
              Live Sanitized Preview ({filteredData.length} programs in {format.toUpperCase()})
            </span>
            <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
              No passwords, applicant notes, or private credentials are included in this output.
            </span>
          </div>
          <pre className="max-h-[360px] overflow-auto p-4 rounded-lg bg-secondary/30 border border-border/60 text-xs font-mono text-foreground whitespace-pre leading-relaxed select-all">
            {activeExportText}
          </pre>
        </div>
      )}
    </div>
  );
}
