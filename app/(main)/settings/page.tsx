"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { api } from "@/convex/_generated/api";
import { useWorkspace, useWorkspaceMutation, useWorkspaceQuery } from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useFeedback } from "@/components/ui/feedback";
import { X, Plus, Save, Upload, Database, RefreshCw, AlertCircle, CheckCircle2 } from "lucide-react";
import { UseCaseSection } from "@/components/settings/UseCaseSection";
import { WorkspaceAccessSection } from "@/components/settings/WorkspaceAccessSection";
import { DataPrivacySection } from "@/components/settings/DataPrivacySection";
import { AiAccessSection } from "@/components/settings/AiAccessSection";
import { ExtensionSection } from "@/components/settings/ExtensionSection";

const SalientExportTool = dynamic(
  () => import("@/components/settings/SalientExportTool").then((m) => m.SalientExportTool),
  { ssr: false, loading: () => <div className="bg-card border border-border rounded-xl p-6 text-sm text-muted-foreground">Loading salient exporter...</div> }
);

export default function SettingsPage() {
  const { toast } = useFeedback();
  const { useCaseConfig } = useWorkspace();
  const allowAcademia = useCaseConfig.tracks.academia;
  const allowIndustry = useCaseConfig.tracks.industry;
  const showBothTracks = allowAcademia && allowIndustry;
  const settings = useWorkspaceQuery(api.ai.getUserSettings);
  const saveSettings = useWorkspaceMutation(api.ai.saveUserSettings);

  const [fullNameDraft, setFullNameDraft] = useState<string | null>(null);
  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [keywordsDraft, setKeywordsDraft] = useState<string[] | null>(null);
  const [newKeyword, setNewKeyword] = useState("");
  const [interestsDraft, setInterestsDraft] = useState<string | null>(null);

  const fullName = fullNameDraft ?? settings?.full_name ?? "";
  const email = emailDraft ?? settings?.email ?? "";
  const phone = phoneDraft ?? settings?.phone ?? "";
  const keywords = keywordsDraft ?? settings?.profile_keywords ?? [];
  const interests = interestsDraft ?? settings?.research_interests ?? "";
  const setFullName = (value: string) => setFullNameDraft(value);
  const setEmail = (value: string) => setEmailDraft(value);
  const setPhone = (value: string) => setPhoneDraft(value);
  const setKeywords = (value: string[]) => setKeywordsDraft(value);
  const setInterests = (value: string) => setInterestsDraft(value);

  // Data import states
  const [csvModeOverride, setCsvModeOverride] = useState<"academia" | "industry" | null>(null);
  const csvMode: "academia" | "industry" = !showBothTracks
    ? allowAcademia
      ? "academia"
      : "industry"
    : csvModeOverride ?? "academia";
  const setCsvMode = setCsvModeOverride;
  const [csvText, setCsvText] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [results, setResults] = useState<{ type: string; msg: string }[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const upsertOrganization = useWorkspaceMutation(api.data_import.upsertOrganization);
  const upsertProgram = useWorkspaceMutation(api.data_import.upsertProgram);
  const upsertOpportunity = useWorkspaceMutation(api.data_import.upsertOpportunity);

  const handleAddKeyword = () => {
    if (newKeyword.trim() && !keywords.includes(newKeyword.trim())) {
      setKeywords([...keywords, newKeyword.trim()]);
      setNewKeyword("");
    }
  };

  const handleRemoveKeyword = (kw: string) => {
    setKeywords(keywords.filter(k => k !== kw));
  };

  const handleSave = async () => {
    await saveSettings({
      full_name: fullName.trim() || undefined,
      email: email.trim() || undefined,
      phone: phone.trim() || undefined,
      profile_keywords: keywords,
      research_interests: interests,
    });
    toast.success("Settings saved successfully!");
  };

  // Data import handlers
  const handleFileUpload = (file: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result;
      if (typeof text === "string") {
        setCsvText(text);
      }
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => setIsDragging(false);

  const loadSampleCsv = () => {
    if (csvMode === "industry") {
      setCsvText(
        "company,title,type,location,deadline,website,jd_text\nStripe,Backend Engineer Intern,internship,San Francisco,2026-11-15,https://stripe.com/jobs,Build resilient payment APIs and distributed ledger services."
      );
    } else {
      setCsvText(
        "organization_name,location,qs_ranking,department,degree_type,deadline,website\nMIT,Cambridge USA,1,EECS,MS,2026-12-15,https://www.eecs.mit.edu"
      );
    }
  };

  const handleProcessCsv = async () => {
    if (!csvText.trim()) return;

    setIsProcessing(true);
    setResults([]);

    const Papa = (await import("papaparse")).default;
    Papa.parse(csvText, {
      header: true,
      skipEmptyLines: true,
      complete: async (parsed) => {
        const rows = parsed.data as any[];
        const newResults: { type: string; msg: string }[] = [];

        for (const [index, row] of rows.entries()) {
          try {
            const orgName =
              row.organization_name ||
              row.company ||
              row.organization ||
              row.university ||
              row.name ||
              row.INSTITUTION ||
              row.Institution;
            if (!orgName) {
              newResults.push({ type: "error", msg: `Row ${index + 1}: Missing organization/company name` });
              continue;
            }

            const qsRankingRaw = row.qs_ranking || row["2026"] || row["2025"] || row.Rank || row.RANK;
            const qsRanking = qsRankingRaw ? parseInt(qsRankingRaw, 10) : undefined;
            const location = row.location || row.country || row["COUNTRY/TERRITORY"] || "Unknown";

            const defaultOrgType = csvMode === "industry" ? "company" : "university";
            const orgId = await upsertOrganization({
              name: String(orgName).trim(),
              type: row.organization_type || defaultOrgType,
              location: String(location).trim() || "Unknown",
              website: row.organization_website || row.website || undefined,
              qs_ranking: isNaN(qsRanking as number) ? undefined : qsRanking,
              metadata: row,
            });

            newResults.push({ type: "success", msg: `Row ${index + 1}: Upserted organization '${orgName}'` });

            if (csvMode === "industry") {
              const roleTitle = row.title || row.role || row.position;
              if (roleTitle) {
                const rawDeadline = row.deadline || row.application_deadline;
                const parsedDeadline = rawDeadline ? new Date(rawDeadline).getTime() : NaN;
                const validTypes = ["internship", "job", "capstone", "undergrad_thesis"];
                const oppType = validTypes.includes(String(row.type || "").toLowerCase())
                  ? (String(row.type).toLowerCase() as "internship" | "job" | "capstone" | "undergrad_thesis")
                  : "job";
                const validSources = ["career_page", "linkedin", "professor_outreach", "iaeste_daad_program", "cold_email", "manual_other"];
                const oppSource = validSources.includes(String(row.source || "").toLowerCase())
                  ? (String(row.source).toLowerCase() as any)
                  : "manual_other";

                const res = await upsertOpportunity({
                  organization_id: orgId,
                  title: String(roleTitle).trim(),
                  type: oppType,
                  source: oppSource,
                  application_deadline: Number.isFinite(parsedDeadline) ? parsedDeadline : undefined,
                  website: row.url || row.link || row.website || undefined,
                  jd_text: String(row.jd_text || row.description || row.notes || "").trim(),
                  ingestion_method: "manual_paste",
                });
                newResults.push({
                  type: "success",
                  msg: `Row ${index + 1}: ${res.deduplicated ? "Merged existing" : "Added draft"} opportunity '${roleTitle}'`,
                });
              }
            } else {
              const department = row.department || row.program_name || row.DEPARTMENT;
              if (department) {
                await upsertProgram({
                  university_id: orgId,
                  department: String(department).trim(),
                  degree_type: row.degree_type || "MS",
                  funding_type: row.funding_type || "mixed_unclear",
                  application_deadline: row.deadline ? new Date(row.deadline).getTime() : Date.now(),
                  website: row.program_website || row.website || "",
                  tier: row.tier || "match",
                });
                newResults.push({ type: "success", msg: `Row ${index + 1}: Upserted program '${department}'` });
              }
            }
          } catch (e: any) {
            newResults.push({ type: "error", msg: `Row ${index + 1} Failed: ${e.message}` });
          }
        }

        setResults(newResults);
        setIsProcessing(false);
      },
    });
  };

  if (settings === undefined) return <div className="p-8">Loading settings...</div>;

  return (
    <div className="flex-1 overflow-y-auto bg-background p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-2">Settings</h1>
          <p className="text-muted-foreground">
            Configure your profile and manage application data.
          </p>
        </div>

        <div className="bg-card border border-border rounded-xl p-6 shadow-sm space-y-4">
          <div>
            <h2 className="text-xl font-semibold">Profile</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Shown on recommender links and exports.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
                Full Name
              </label>
              <Input
                placeholder="Your full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
                Email Address
              </label>
              <Input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
                Phone (Optional)
              </label>
              <Input
                placeholder="+1 (555) 012-3456"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
          <h2 className="text-xl font-semibold mb-4">Profile Keywords</h2>
          <div className="flex gap-2 mb-4">
            <Input 
              placeholder="e.g. React, TypeScript, Product Management, CFD..."
              value={newKeyword}
              onChange={e => setNewKeyword(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleAddKeyword()}
            />
            <Button onClick={handleAddKeyword} variant="secondary">
              <Plus className="h-4 w-4 mr-2" /> Add
            </Button>
          </div>
          
          <div className="flex flex-wrap gap-2">
            {keywords.map(kw => (
              <div key={kw} className="flex items-center gap-1 bg-primary/10 text-primary px-3 py-1.5 rounded-full text-sm font-medium">
                {kw}
                <button onClick={() => handleRemoveKeyword(kw)} className="hover:bg-primary/20 rounded-full p-0.5 ml-1">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {keywords.length === 0 && (
              <span className="text-sm text-muted-foreground italic">No keywords added yet.</span>
            )}
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
          <h2 className="text-xl font-semibold mb-4">Research & Career Interests</h2>
          <Textarea 
            placeholder="Target roles, research areas, and goals..."
            className="min-h-[150px]"
            value={interests}
            onChange={e => setInterests(e.target.value)}
          />
          <div className="flex justify-end pt-4">
            <Button onClick={handleSave}>
              <Save className="h-4 w-4 mr-2" />
              Save Profile
            </Button>
          </div>
        </div>

        {/* View Mode & Use Case */}
        <UseCaseSection />

        {/* Workspace Access & Email Whitelist */}
        <WorkspaceAccessSection />

        {/* AI Credits & BYOK Configuration */}
        <AiAccessSection />

        {/* Chrome Extension Integration */}
        <ExtensionSection />

        {/* Data Export & Account Deletion (GDPR/CCPA) */}
        <DataPrivacySection />

        {/* Salient Information Export Tool for Distributing Context */}
        <SalientExportTool />

        <div>
          <h2 className="text-2xl font-bold tracking-tight mb-2 flex items-center gap-2">
            <Database className="h-6 w-6 text-primary" />
            Data Import
          </h2>
          <p className="text-muted-foreground mb-4">CSV/JSON import for universities and roles.</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section 
              className={`bg-card border-2 border-dashed rounded-xl p-6 flex flex-col h-full transition-colors ${
                isDragging ? "border-primary bg-primary/5" : "border-border/50"
              }`}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
            >
              <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
                <h3 className="text-md font-semibold flex items-center gap-2">
                  <Upload className="h-4 w-4" />
                  Paste or Drop CSV Data
                </h3>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={loadSampleCsv}
                    className="text-xs font-medium text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
                  >
                    Load Sample
                  </button>
                  <label className="cursor-pointer">
                    <span className="text-xs font-medium text-primary hover:underline">Select File</span>
                    <input 
                      type="file" 
                      className="hidden" 
                      accept=".csv"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          handleFileUpload(e.target.files[0]);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
              {showBothTracks && (
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-secondary/50 border border-border/50 mb-3">
                  <button
                    type="button"
                    onClick={() => setCsvMode("academia")}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                      csvMode === "academia"
                        ? "bg-card text-foreground shadow-xs border border-border/60"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Academia Programs
                  </button>
                  <button
                    type="button"
                    onClick={() => setCsvMode("industry")}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                      csvMode === "industry"
                        ? "bg-card text-foreground shadow-xs border border-border/60"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Industry Opportunities
                  </button>
                </div>
              )}
              <p className="text-xs text-muted-foreground mb-4">
                {csvMode === "industry" ? (
                  <>
                    Headers: <code className="mx-0.5 px-1 py-0.5 bg-muted rounded">company</code>,{" "}
                    <code className="mx-0.5 px-1 py-0.5 bg-muted rounded">title</code>,{" "}
                    <code className="mx-0.5 px-1 py-0.5 bg-muted rounded">type</code>,{" "}
                    <code className="mx-0.5 px-1 py-0.5 bg-muted rounded">location</code>,{" "}
                    <code className="mx-0.5 px-1 py-0.5 bg-muted rounded">deadline</code>,{" "}
                    <code className="mx-0.5 px-1 py-0.5 bg-muted rounded">website</code>,{" "}
                    <code className="mx-0.5 px-1 py-0.5 bg-muted rounded">jd_text</code>
                  </>
                ) : (
                  <>
                    Expected headers (optional but recommended):{" "}
                    <code className="mx-1 px-1 py-0.5 bg-muted rounded">organization_name</code>,{" "}
                    <code className="mx-1 px-1 py-0.5 bg-muted rounded">location</code>,{" "}
                    <code className="mx-1 px-1 py-0.5 bg-muted rounded">qs_ranking</code>,{" "}
                    <code className="mx-1 px-1 py-0.5 bg-muted rounded">department</code>,{" "}
                    <code className="mx-1 px-1 py-0.5 bg-muted rounded">deadline</code>
                  </>
                )}
              </p>
              <textarea
                className="flex-1 w-full min-h-[150px] p-4 bg-muted/30 border border-border rounded-md text-sm resize-none focus:outline-none focus:ring-1 focus:ring-primary"
                placeholder={
                  csvMode === "industry"
                    ? "company,title,type,location,deadline,website,jd_text\nStripe,SWE Intern,internship,San Francisco,2026-11-15,https://stripe.com/jobs,..."
                    : "organization_name,location,qs_ranking,department,deadline\nMIT,USA,1,EECS,2026-12-15\nStanford,USA,2,CS,2026-12-01"
                }
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
              />
              <div className="mt-4 flex justify-end">
                <Button onClick={handleProcessCsv} disabled={isProcessing || !csvText.trim()}>
                  {isProcessing ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
                  {isProcessing ? "Processing..." : "Import & Merge Data"}
                </Button>
              </div>
            </section>

            <section className="bg-card border border-border/50 rounded-xl p-6 flex flex-col h-full min-h-[300px] overflow-hidden">
              <h3 className="text-md font-semibold mb-4">Processing Log</h3>
              <div className="flex-1 overflow-y-auto bg-muted/10 rounded-md border border-border/50 p-4 font-mono text-xs space-y-2">
                {results.length === 0 && !isProcessing && (
                  <span className="text-muted-foreground">Ready to import...</span>
                )}
                {results.map((r, i) => (
                  <div key={i} className={`flex items-start gap-2 ${r.type === 'error' ? 'text-destructive' : 'text-primary'}`}>
                    {r.type === 'error' ? <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" /> : <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />}
                    <span>{r.msg}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>

      </div>
    </div>
  );
}
