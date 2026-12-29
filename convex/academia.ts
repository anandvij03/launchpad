import { query } from "./_generated/server";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { resolveTargetWorkspace } from "./authHelpers";

function countUniqueMasterDocs(docs: Doc<"documents">[]): number {
  const keys = new Set<string>();
  for (const doc of docs) {
    const key =
      doc.title?.trim().toLowerCase() ||
      doc.file_name?.trim().toLowerCase() ||
      doc.file_url?.trim() ||
      String(doc._id);
    keys.add(key);
  }
  return keys.size;
}

export const getRequirementsStats = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");

    // 1. Tests
    const [tests, programs, apps, docs] = await Promise.all([
      ctx.db
        .query("test_preps")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
      ctx.db
        .query("programs")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
      ctx.db
        .query("grad_applications")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
      ctx.db
        .query("documents")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
    ]);

    const testsCompleted = tests.filter((t) => t.status === "completed").length;

    // 2. LORs (exclude dropped or orphaned programs)
    const activeProgramIds = new Set(
      programs.filter((p) => p.status !== "dropped").map((p) => String(p._id))
    );
    let totalLORsAssigned = 0;
    let totalLORsRequested = 0;
    let totalLORsSubmitted = 0;

    for (const app of apps) {
      if (!activeProgramIds.has(String(app.program_id))) continue;
      if (!app.lor_status) continue;
      for (const lor of app.lor_status) {
        totalLORsAssigned++;
        if (lor.status !== "not_requested") {
          totalLORsRequested++;
        }
        if (lor.status === "submitted") {
          totalLORsSubmitted++;
        }
      }
    }

    // 3. Master Transcripts & Test Score Reports (deduplicate versions of the same doc)
    const masterDocs = docs.filter((d) => d.target_type === "master_template");
    const transcriptDocs = masterDocs.filter((d) => d.type === "transcript");
    const scoreReportDocs = masterDocs.filter((d) => d.type === "test_score_report");

    return {
      testsCount: tests.length,
      testsCompleted,
      totalLORsAssigned,
      totalLORsRequested,
      totalLORsSubmitted,
      masterTranscripts: countUniqueMasterDocs(transcriptDocs),
      masterTranscriptVersions: transcriptDocs.length,
      testScoreReports: countUniqueMasterDocs(scoreReportDocs),
      testScoreReportVersions: scoreReportDocs.length,
    };
  },
});
