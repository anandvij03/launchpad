import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { resolveDocumentWorkspace, resolveTargetWorkspace } from "./authHelpers";

// ─── List all organizations ────────────────────────────────────────────
export const list = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");
    const orgs = await ctx.db
      .query("organizations")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    return orgs.sort((a, b) => a.name.localeCompare(b.name));
  },
});

// ─── Get single organization ───────────────────────────────────────────
export const get = query({
  args: { id: v.id("organizations"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { id, workspace_id }) => {
    const org = await ctx.db.get(id);
    if (!org) return null;
    await resolveDocumentWorkspace(ctx, org.workspace_id, workspace_id, "viewer");
    return org;
  },
});

// ─── Create organization ───────────────────────────────────────────────
export const create = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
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
  handler: async (ctx, { workspace_id, ...args }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "editor");
    return await ctx.db.insert("organizations", {
      ...args,
      workspace_id: workspace._id,
    });
  },
});

// ─── Update organization ───────────────────────────────────────────────
export const update = mutation({
  args: {
    id: v.id("organizations"),
    workspace_id: v.optional(v.id("workspaces")),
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
  handler: async (ctx, { id, workspace_id, ...fields }) => {
    const existing = await ctx.db.get(id);
    if (!existing) throw new Error("Organization not found");
    await resolveDocumentWorkspace(ctx, existing.workspace_id, workspace_id, "editor");
    const patch = Object.fromEntries(
      Object.entries(fields).filter(([, v]) => v !== undefined),
    );
    await ctx.db.patch(id, patch);
  },
});
