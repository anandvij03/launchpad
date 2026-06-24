import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

// ─── List all organizations ────────────────────────────────────────────
export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("organizations").order("asc").collect();
  },
});

// ─── Get single organization ───────────────────────────────────────────
export const get = query({
  args: { id: v.id("organizations") },
  handler: async (ctx, { id }) => {
    return await ctx.db.get(id);
  },
});

// ─── Create organization ───────────────────────────────────────────────
export const create = mutation({
  args: {
    name: v.string(),
    type: v.union(
      v.literal("company"),
      v.literal("university"),
      v.literal("research_lab"),
      v.literal("government"),
    ),
    location: v.string(),
    website: v.string(),
    qs_ranking: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("organizations", args);
  },
});

// ─── Update organization ───────────────────────────────────────────────
export const update = mutation({
  args: {
    id: v.id("organizations"),
    name: v.optional(v.string()),
    type: v.optional(
      v.union(
        v.literal("company"),
        v.literal("university"),
        v.literal("research_lab"),
        v.literal("government"),
      ),
    ),
    location: v.optional(v.string()),
    website: v.optional(v.string()),
    qs_ranking: v.optional(v.number()),
  },
  handler: async (ctx, { id, ...fields }) => {
    const patch = Object.fromEntries(
      Object.entries(fields).filter(([, v]) => v !== undefined),
    );
    await ctx.db.patch(id, patch);
  },
});
