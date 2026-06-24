"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import Papa from "papaparse";
import { Button } from "@/components/ui/button";
import { Upload, Database, RefreshCw, AlertCircle, CheckCircle2 } from "lucide-react";

export default function DataImporterPage() {
  const [csvText, setCsvText] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [results, setResults] = useState<{ type: string; msg: string }[]>([]);

  const upsertOrganization = useMutation(api.data_import.upsertOrganization);
  const upsertProgram = useMutation(api.data_import.upsertProgram);

  const [isDragging, setIsDragging] = useState(false);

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

  const handleProcessCsv = async () => {
    if (!csvText.trim()) return;

    setIsProcessing(true);
    setResults([]);

    Papa.parse(csvText, {
      header: true,
      skipEmptyLines: true,
      complete: async (parsed) => {
        const rows = parsed.data as any[];
        const newResults: { type: string; msg: string }[] = [];

        for (const [index, row] of rows.entries()) {
          try {
            // Check for minimum required fields for Organization
            const orgName = row.organization_name || row.university || row.name || row.INSTITUTION || row.Institution;
            if (!orgName) {
              newResults.push({ type: "error", msg: `Row ${index + 1}: Missing organization name` });
              continue;
            }

            const qsRankingRaw = row.qs_ranking || row["2026"] || row["2025"] || row.Rank || row.RANK;
            const qsRanking = qsRankingRaw ? parseInt(qsRankingRaw, 10) : undefined;

            const location = row.location || row.country || row["COUNTRY/TERRITORY"] || "Unknown";

            // Organization Upsert
            const orgId = await upsertOrganization({
              name: orgName,
              type: row.organization_type || "university",
              location: location,
              website: row.website || undefined,
              qs_ranking: isNaN(qsRanking as number) ? undefined : qsRanking,
              metadata: row, // save entire row as metadata
            });

            newResults.push({ type: "success", msg: `Row ${index + 1}: Upserted organization '${orgName}'` });

            // Program Upsert (if department is present)
            const department = row.department || row.program_name || row.DEPARTMENT;
            if (department) {
              await upsertProgram({
                university_id: orgId,
                department: department,
                degree_type: row.degree_type || "MS",
                funding_type: row.funding_type || "mixed_unclear",
                application_deadline: row.deadline ? new Date(row.deadline).getTime() : Date.now(),
                website: row.program_website || row.website || "",
                tier: row.tier || "match",
              });
              newResults.push({ type: "success", msg: `Row ${index + 1}: Upserted program '${department}'` });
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

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground">
      <header className="flex-none border-b border-border/50 bg-card px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold tracking-tight flex items-center gap-2">
            <Database className="h-5 w-5 text-primary" />
            Data Center (Ingestion & Deduplication)
          </h1>
          <p className="text-sm text-muted-foreground">Import QS Data, Universities, and Opportunities</p>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-6 max-w-5xl mx-auto w-full grid grid-cols-2 gap-6">
        <section 
          className={`bg-card border-2 border-dashed rounded-xl p-6 flex flex-col h-full transition-colors ${
            isDragging ? "border-primary bg-primary/5" : "border-border/50"
          }`}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
        >
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-md font-semibold flex items-center gap-2">
              <Upload className="h-4 w-4" />
              Paste or Drop CSV Data
            </h2>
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
          <p className="text-xs text-muted-foreground mb-4">
            Expected headers (optional but recommended): 
            <code className="mx-1 px-1 py-0.5 bg-muted rounded">organization_name</code>, 
            <code className="mx-1 px-1 py-0.5 bg-muted rounded">location</code>, 
            <code className="mx-1 px-1 py-0.5 bg-muted rounded">qs_ranking</code>, 
            <code className="mx-1 px-1 py-0.5 bg-muted rounded">department</code>,
            <code className="mx-1 px-1 py-0.5 bg-muted rounded">deadline</code>
          </p>
          <textarea
            className="flex-1 w-full p-4 bg-muted/30 border border-border rounded-md text-sm resize-none focus:outline-none focus:ring-1 focus:ring-primary"
            placeholder="organization_name,location,qs_ranking,department,deadline&#10;MIT,USA,1,EECS,2026-12-15&#10;Stanford,USA,2,CS,2026-12-01"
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

        <section className="bg-card border border-border/50 rounded-xl p-6 flex flex-col h-full overflow-hidden">
          <h2 className="text-md font-semibold mb-4">Processing Log</h2>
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
      </main>
    </div>
  );
}
