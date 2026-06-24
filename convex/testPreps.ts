import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const getByTestType = query({
  args: { test_type: v.union(v.literal("GRE"), v.literal("TOEFL"), v.literal("IELTS")) },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("test_preps")
      .withIndex("by_test_type", (q) => q.eq("test_type", args.test_type))
      .first();
  },
});

export const saveTestPrep = mutation({
  args: {
    test_type: v.union(v.literal("GRE"), v.literal("TOEFL"), v.literal("IELTS")),
    target_date: v.number(),
    score_target: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("test_preps")
      .withIndex("by_test_type", (q) => q.eq("test_type", args.test_type))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        target_date: args.target_date,
        score_target: args.score_target,
      });
      return existing._id;
    } else {
      return await ctx.db.insert("test_preps", {
        test_type: args.test_type,
        target_date: args.target_date,
        score_target: args.score_target,
        practice_log: [],
      });
    }
  },
});

export const addPracticeEntry = mutation({
  args: {
    test_type: v.union(v.literal("GRE"), v.literal("TOEFL"), v.literal("IELTS")),
    date: v.number(),
    score: v.string(),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("test_preps")
      .withIndex("by_test_type", (q) => q.eq("test_type", args.test_type))
      .first();

    if (!existing) {
      throw new Error(`Test prep for ${args.test_type} not found. Save it first.`);
    }

    const practiceEntry = {
      date: args.date,
      practice_score: args.score,
      notes: args.notes,
    };

    await ctx.db.patch(existing._id, {
      practice_log: [...existing.practice_log, practiceEntry],
    });
  },
});
