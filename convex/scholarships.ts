import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const listAll = query({
  args: {},
  handler: async (ctx) => {
    const scholarships = await ctx.db.query("scholarships").order("desc").collect();
    
    // Enrich with program data if linked
    return await Promise.all(
      scholarships.map(async (s) => {
        if (s.program_id) {
          const program = await ctx.db.get(s.program_id);
          if (program) {
            const org = await ctx.db.get(program.organization_id);
            return { ...s, program, organization: org };
          }
        }
        return s;
      })
    );
  },
});

export const getByProgram = query({
  args: { program_id: v.id("programs") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("scholarships")
      .withIndex("by_program", (q) => q.eq("program_id", args.program_id))
      .collect();
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    provider: v.string(),
    amount: v.optional(v.string()),
    deadline: v.optional(v.number()),
    link: v.optional(v.string()),
    application_portal: v.optional(v.string()),
    status_portal_url: v.optional(v.string()),
    status: v.union(v.literal("exploring"), v.literal("applied"), v.literal("awarded"), v.literal("rejected")),
    applied_at: v.optional(v.number()),
    decision_date: v.optional(v.number()),
    follow_up_date: v.optional(v.number()),
    follow_up_notes: v.optional(v.string()),
    requirements: v.optional(v.string()),
    notes: v.optional(v.string()),
    program_id: v.optional(v.id("programs")),
  },
  handler: async (ctx, args) => {
    const data: any = { ...args };
    if (data.status === "applied" && !data.applied_at) {
      data.applied_at = Date.now();
    }
    return await ctx.db.insert("scholarships", data);
  },
});

export const update = mutation({
  args: {
    id: v.id("scholarships"),
    name: v.optional(v.string()),
    provider: v.optional(v.string()),
    amount: v.optional(v.string()),
    deadline: v.optional(v.union(v.number(), v.null())),
    link: v.optional(v.string()),
    application_portal: v.optional(v.string()),
    status_portal_url: v.optional(v.union(v.string(), v.null())),
    status: v.optional(v.union(v.literal("exploring"), v.literal("applied"), v.literal("awarded"), v.literal("rejected"))),
    applied_at: v.optional(v.union(v.number(), v.null())),
    decision_date: v.optional(v.union(v.number(), v.null())),
    follow_up_date: v.optional(v.union(v.number(), v.null())),
    follow_up_notes: v.optional(v.union(v.string(), v.null())),
    requirements: v.optional(v.string()),
    notes: v.optional(v.string()),
    program_id: v.optional(v.union(v.id("programs"), v.null())),
  },
  handler: async (ctx, { id, ...updates }) => {
    const existing = await ctx.db.get(id);
    const patch: any = {};
    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        if (value === null) {
          patch[key] = undefined; // unset it in Convex
        } else {
          patch[key] = value;
        }
      }
    }
    
    // If switching to applied and no applied_at exists yet
    if (patch.status === "applied" && !patch.applied_at && !existing?.applied_at) {
      patch.applied_at = Date.now();
    }

    return await ctx.db.patch(id, patch);
  },
});

export const updateStatus = mutation({
  args: {
    id: v.id("scholarships"),
    status: v.union(v.literal("exploring"), v.literal("applied"), v.literal("awarded"), v.literal("rejected")),
    applied_at: v.optional(v.number()),
    decision_date: v.optional(v.number()),
    follow_up_date: v.optional(v.number()),
    follow_up_notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    const patch: any = { status: args.status };
    if (args.status === "applied") {
      patch.applied_at = args.applied_at ?? existing?.applied_at ?? Date.now();
      if (args.decision_date !== undefined) patch.decision_date = args.decision_date;
      if (args.follow_up_date !== undefined) patch.follow_up_date = args.follow_up_date;
      if (args.follow_up_notes !== undefined) patch.follow_up_notes = args.follow_up_notes;
    }
    return await ctx.db.patch(args.id, patch);
  },
});

export const remove = mutation({
  args: { id: v.id("scholarships") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});
