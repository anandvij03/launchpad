import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const getPipeline = query({
  args: {},
  handler: async (ctx) => {
    const apps = await ctx.db.query("grad_applications").collect();
    
    // We also need the program and org details to render cards
    const enrichedApps = await Promise.all(
      apps.map(async (app) => {
        const program = await ctx.db.get(app.program_id);
        if (!program) return null;
        const org = await ctx.db.get(program.organization_id);
        
        return {
          ...app,
          program,
          organization: org,
        };
      })
    );
    
    return enrichedApps.filter((a) => a !== null);
  },
});

export const create = mutation({
  args: {
    program_id: v.id("programs"),
  },
  handler: async (ctx, args) => {
    // Check if it already exists
    const existing = await ctx.db
      .query("grad_applications")
      .withIndex("by_program", (q) => q.eq("program_id", args.program_id))
      .first();
      
    if (existing) {
      return existing._id;
    }
    
    return await ctx.db.insert("grad_applications", {
      program_id: args.program_id,
      status: "shortlisted",
      required_docs_checklist: [],
      lor_status: [],
      test_scores_required: [],
    });
  },
});

export const syncPipeline = mutation({
  args: {},
  handler: async (ctx) => {
    const programs = await ctx.db.query("programs").collect();
    for (const program of programs) {
      const existing = await ctx.db
        .query("grad_applications")
        .withIndex("by_program", (q) => q.eq("program_id", program._id))
        .first();
      
      if (!existing) {
        await ctx.db.insert("grad_applications", {
          program_id: program._id,
          status: "shortlisted",
          required_docs_checklist: [],
          lor_status: [],
          test_scores_required: [],
        });
      }
    }
  },
});

export const updateStatus = mutation({
  args: {
    id: v.id("grad_applications"),
    status: v.union(
      v.literal("shortlisted"),
      v.literal("requirements_mapped"),
      v.literal("application_started"),
      v.literal("materials_complete"),
      v.literal("submitted"),
      v.literal("interview_additional_requested"),
      v.literal("decision_received")
    ),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      status: args.status,
    });
  },
});

export const getByProgram = query({
  args: { program_id: v.id("programs") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("grad_applications")
      .withIndex("by_program", (q) => q.eq("program_id", args.program_id))
      .first();
  },
});

export const update = mutation({
  args: {
    id: v.id("grad_applications"),
    lor_status: v.optional(v.array(v.object({
      recommender_id: v.id("persons"),
      status: v.union(
        v.literal("not_requested"),
        v.literal("requested"),
        v.literal("in_progress"),
        v.literal("submitted")
      ),
      reminder_at: v.optional(v.number()),
    }))),
  },
  handler: async (ctx, args) => {
    const { id, ...patch } = args;
    await ctx.db.patch(id, patch);
  }
});

