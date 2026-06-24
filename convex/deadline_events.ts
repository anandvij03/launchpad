import { query, internalMutation } from "./_generated/server";

export const list = query({
  args: {},
  handler: async (ctx) => {
    // Return events ordered by date or something similar if needed, 
    // using index if it exists (by_date). Let's use by_date.
    return await ctx.db
      .query("deadline_events")
      .withIndex("by_date")
      .order("asc")
      .collect();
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
      await ctx.db.patch(event._id, { urgency_score: score });
    }
  },
});
