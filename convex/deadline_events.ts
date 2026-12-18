import { query, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { resolveTargetWorkspace } from "./authHelpers";

export const list = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");
    const events = await ctx.db
      .query("deadline_events")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    return events.sort((a, b) => a.date - b.date);
  },
});

export const recomputeUrgencyScores = internalMutation({
  args: {},
  handler: async (ctx) => {
    const events = await ctx.db.query("deadline_events").collect();
    const now = Date.now();
    for (const event of events) {
      const daysLeft = Math.max(0, (event.date - now) / (1000 * 60 * 60 * 24));
      let score = 0;
      if (daysLeft < 3) score = 100;
      else if (daysLeft < 7) score = 80;
      else if (daysLeft < 14) score = 50;
      else score = 20;
      if (event.urgency_score !== score) {
        await ctx.db.patch(event._id, { urgency_score: score });
      }
    }
  },
});
