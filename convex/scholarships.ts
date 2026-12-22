import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { resolveDocumentWorkspace, resolveTargetWorkspace } from "./authHelpers";

export const listAll = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");
    const scholarships = await ctx.db
      .query("scholarships")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .order("desc")
      .collect();
    
    // Enrich with program & organization data using deduplicated batch lookups
    const linkedProgramIds = Array.from(
      new Set(scholarships.map((s) => s.program_id).filter(Boolean))
    ) as NonNullable<typeof scholarships[number]["program_id"]>[];
    const programDocs = await Promise.all(linkedProgramIds.map((id) => ctx.db.get(id)));
    const validPrograms = programDocs.filter(
      (p): p is NonNullable<typeof p> => Boolean(p && p.workspace_id === workspace._id)
    );
    const programById = new Map(validPrograms.map((p) => [String(p._id), p]));

    const orgIds = Array.from(new Set(validPrograms.map((p) => p.organization_id)));
    const orgDocs = await Promise.all(orgIds.map((id) => ctx.db.get(id)));
    const orgById = new Map(
      orgDocs
        .filter((o): o is NonNullable<typeof o> => Boolean(o && o.workspace_id === workspace._id))
        .map((o) => [String(o._id), o])
    );

    return scholarships.map((s) => {
      if (s.program_id) {
        const program = programById.get(String(s.program_id));
        if (program) {
          return {
            ...s,
            program,
            organization: orgById.get(String(program.organization_id)) ?? null,
          };
        }
      }
      return s;
    });
  },
});

export const getByProgram = query({
  args: { program_id: v.id("programs"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, args) => {
    const program = await ctx.db.get(args.program_id);
    if (!program) return [];
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      program.workspace_id,
      args.workspace_id,
      "viewer"
    );
    const items = await ctx.db
      .query("scholarships")
      .withIndex("by_program", (q) => q.eq("program_id", args.program_id))
      .collect();
    return items.filter((s) => s.workspace_id === workspace._id);
  },
});

export const create = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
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
  handler: async (ctx, { workspace_id, ...args }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "editor");
    if (args.program_id) {
      const prog = await ctx.db.get(args.program_id);
      if (!prog || prog.workspace_id !== workspace._id) {
        throw new Error("Linked program does not belong to this workspace.");
      }
    }
    const data: any = { ...args, workspace_id: workspace._id };
    if (data.status === "applied" && !data.applied_at) {
      data.applied_at = Date.now();
    }
    return await ctx.db.insert("scholarships", data);
  },
});

export const update = mutation({
  args: {
    id: v.id("scholarships"),
    workspace_id: v.optional(v.id("workspaces")),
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
  handler: async (ctx, { id, workspace_id, ...updates }) => {
    const existing = await ctx.db.get(id);
    if (!existing) throw new Error("Scholarship not found");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      existing.workspace_id,
      workspace_id,
      "editor"
    );
    if (updates.program_id) {
      const prog = await ctx.db.get(updates.program_id);
      if (!prog || prog.workspace_id !== workspace._id) {
        throw new Error("Linked program does not belong to this workspace.");
      }
    }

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
    workspace_id: v.optional(v.id("workspaces")),
    status: v.union(v.literal("exploring"), v.literal("applied"), v.literal("awarded"), v.literal("rejected")),
    applied_at: v.optional(v.number()),
    decision_date: v.optional(v.number()),
    follow_up_date: v.optional(v.number()),
    follow_up_notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Scholarship not found");
    await resolveDocumentWorkspace(ctx, existing.workspace_id, args.workspace_id, "editor");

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
  args: { id: v.id("scholarships"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) return;
    await resolveDocumentWorkspace(ctx, existing.workspace_id, args.workspace_id, "editor");
    await ctx.db.delete(args.id);
  },
});
