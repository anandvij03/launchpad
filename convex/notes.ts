import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

export const list = query({
  args: {
    track: v.optional(v.union(v.literal("8th_sem"), v.literal("masters"))),
  },
  handler: async (ctx, args) => {
    let notes;
    if (args.track) {
      notes = await ctx.db
        .query("notes")
        .withIndex("by_track", (q) => q.eq("track", args.track!))
        .order("desc")
        .collect();
    } else {
      notes = await ctx.db
        .query("notes")
        .order("desc")
        .collect();
    }

    
    // Enrich notes with related entity names if they exist
    const enriched = await Promise.all(
      notes.map(async (note) => {
        let entityName = null;
        if (note.opportunity_id) {
          const opp = await ctx.db.get(note.opportunity_id);
          if (opp) {
            const org = await ctx.db.get(opp.organization_id);
            entityName = `${opp.title} at ${org?.name}`;
          }
        } else if (note.program_id) {
          const prog = await ctx.db.get(note.program_id);
          if (prog) {
            entityName = `${prog.university} - ${prog.program_name || prog.department}`;
          }
        }
        return { ...note, entityName };
      })
    );
    
    return enriched;
  },
});

export const addEighthSemNote = mutation({
  args: {
    type: v.union(v.literal("decision_change"), v.literal("detail_altered"), v.literal("general_log")),
    content: v.string(),
    opportunity_id: v.optional(v.id("opportunities")),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("notes", {
      track: "8th_sem",
      type: args.type,
      content: args.content,
      opportunity_id: args.opportunity_id,
    });
  },
});

export const addMastersNote = mutation({
  args: {
    type: v.union(v.literal("decision_change"), v.literal("detail_altered"), v.literal("general_log")),
    content: v.string(),
    program_id: v.optional(v.id("programs")),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("notes", {
      track: "masters",
      type: args.type,
      content: args.content,
      program_id: args.program_id,
    });
  },
});

export const remove = mutation({
  args: {
    id: v.id("notes"),
  },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

export const update = mutation({
  args: {
    id: v.id("notes"),
    content: v.string(),
    type: v.union(v.literal("decision_change"), v.literal("detail_altered"), v.literal("general_log")),
  },
  handler: async (ctx, args) => {
    return await ctx.db.patch(args.id, {
      content: args.content,
      type: args.type,
    });
  },
});
