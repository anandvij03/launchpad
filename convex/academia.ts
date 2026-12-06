import { query } from "./_generated/server";
import { v } from "convex/values";
import { resolveTargetWorkspace } from "./authHelpers";

export const getRequirementsStats = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");

    // 1. Tests
    const tests = await ctx.db
      .query("test_preps")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    
    // 2. LORs
    const apps = await ctx.db
      .query("grad_applications")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    let totalLORsRequested = 0;
    let totalLORsSubmitted = 0;
    
    apps.forEach(app => {
      if (app.lor_status) {
        app.lor_status.forEach(lor => {
          if (lor.status !== "not_requested") {
            totalLORsRequested++;
            if (lor.status === "submitted") {
              totalLORsSubmitted++;
            }
          }
        });
      }
    });

    // 3. Master Transcripts & Docs
    const docs = await ctx.db
      .query("documents")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    const masterDocs = docs.filter(d => d.target_type === "master_template");
      
    const masterTranscripts = masterDocs.filter(d => d.type === "transcript").length;
    const testScoreReports = masterDocs.filter(d => d.type === "test_score_report").length;

    return {
      testsCount: tests.length,
      totalLORsRequested,
      totalLORsSubmitted,
      masterTranscripts,
      testScoreReports
    };
  },
});
