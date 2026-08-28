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
    status: v.union(v.literal("exploring"), v.literal("applied"), v.literal("awarded"), v.literal("rejected")),
    requirements: v.optional(v.string()),
    notes: v.optional(v.string()),
    program_id: v.optional(v.id("programs")),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("scholarships", args);
  },
});

export const update = mutation({
  args: {
    id: v.id("scholarships"),
    name: v.optional(v.string()),
    provider: v.optional(v.string()),
    amount: v.optional(v.string()),
    deadline: v.optional(v.number()),
    link: v.optional(v.string()),
    application_portal: v.optional(v.string()),
    status: v.optional(v.union(v.literal("exploring"), v.literal("applied"), v.literal("awarded"), v.literal("rejected"))),
    requirements: v.optional(v.string()),
    notes: v.optional(v.string()),
    program_id: v.optional(v.union(v.id("programs"), v.null())),
  },
  handler: async (ctx, { id, ...updates }) => {
    // If program_id is explicitly null, we want to actually unset it.
    // In Convex patch, setting a field to undefined removes it (if optional).
    // However, we must strip out other undefined values so we don't accidentally unset them.
    const patch: any = {};
    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        if (key === 'program_id' && value === null) {
           patch[key] = undefined; // unset it
        } else {
           patch[key] = value;
        }
      }
    }
    
    return await ctx.db.patch(id, patch);
  },
});

export const remove = mutation({
  args: { id: v.id("scholarships") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});
