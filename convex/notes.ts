import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { resolveDocumentWorkspace, resolveTargetWorkspace } from "./authHelpers";

export const list = query({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    track: v.optional(v.union(v.literal("8th_sem"), v.literal("masters"))),
  },
  handler: async (ctx, args) => {
    const { workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "viewer");
    const notes = args.track
      ? await ctx.db
          .query("notes")
          .withIndex("by_workspace_track", (q) =>
            q.eq("workspace_id", workspace._id).eq("track", args.track!)
          )
          .order("desc")
          .collect()
      : await ctx.db
          .query("notes")
          .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
          .order("desc")
          .collect();

    const oppCache = new Map<string, string | null>();
    const progCache = new Map<string, string | null>();

    return await Promise.all(
      notes.map(async (note) => {
        let entityName: string | null = null;
        if (note.opportunity_id) {
          const oppKey = String(note.opportunity_id);
          if (!oppCache.has(oppKey)) {
            const opp = await ctx.db.get(note.opportunity_id);
            if (opp && opp.workspace_id === workspace._id) {
              const org = await ctx.db.get(opp.organization_id);
              oppCache.set(oppKey, `${opp.title} at ${org?.name}`);
            } else {
              oppCache.set(oppKey, null);
            }
          }
          entityName = oppCache.get(oppKey) ?? null;
        } else if (note.program_id) {
          const progKey = String(note.program_id);
          if (!progCache.has(progKey)) {
            const prog = await ctx.db.get(note.program_id);
            if (prog && prog.workspace_id === workspace._id) {
              progCache.set(progKey, `${prog.university} - ${prog.program_name || prog.department}`);
            } else {
              progCache.set(progKey, null);
            }
          }
          entityName = progCache.get(progKey) ?? null;
        }
        return { ...note, entityName };
      })
    );
  },
});

export const addEighthSemNote = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    type: v.union(v.literal("decision_change"), v.literal("detail_altered"), v.literal("general_log")),
    content: v.string(),
    opportunity_id: v.optional(v.id("opportunities")),
  },
  handler: async (ctx, args) => {
    const { workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "editor");
    if (args.opportunity_id) {
      const opp = await ctx.db.get(args.opportunity_id);
      if (!opp || opp.workspace_id !== workspace._id) {
        throw new Error("Opportunity does not belong to this workspace.");
      }
    }
    return await ctx.db.insert("notes", {
      workspace_id: workspace._id,
      track: "8th_sem",
      type: args.type,
      content: args.content,
      opportunity_id: args.opportunity_id,
    });
  },
});

export const addMastersNote = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    type: v.union(v.literal("decision_change"), v.literal("detail_altered"), v.literal("general_log")),
    content: v.string(),
    program_id: v.optional(v.id("programs")),
  },
  handler: async (ctx, args) => {
    const { workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "editor");
    if (args.program_id) {
      const prog = await ctx.db.get(args.program_id);
      if (!prog || prog.workspace_id !== workspace._id) {
        throw new Error("Program does not belong to this workspace.");
      }
    }
    return await ctx.db.insert("notes", {
      workspace_id: workspace._id,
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
    workspace_id: v.optional(v.id("workspaces")),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) return;
    await resolveDocumentWorkspace(ctx, existing.workspace_id, args.workspace_id, "editor");
    await ctx.db.delete(args.id);
  },
});

export const update = mutation({
  args: {
    id: v.id("notes"),
    workspace_id: v.optional(v.id("workspaces")),
    content: v.string(),
    type: v.union(v.literal("decision_change"), v.literal("detail_altered"), v.literal("general_log")),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Note not found");
    await resolveDocumentWorkspace(ctx, existing.workspace_id, args.workspace_id, "editor");
    return await ctx.db.patch(args.id, {
      content: args.content,
      type: args.type,
    });
  },
});
