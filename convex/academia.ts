import { query } from "./_generated/server";
import { v } from "convex/values";

export const getRequirementsStats = query({
  args: {},
  handler: async (ctx) => {
    // 1. Tests
    const tests = await ctx.db.query("test_preps").collect();
    
    // 2. LORs
    const apps = await ctx.db.query("grad_applications").collect();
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
    const masterDocs = await ctx.db
      .query("documents")
      .withIndex("by_target", (q) => q.eq("target_type", "master_template"))
      .collect();
      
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
