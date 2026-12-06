import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { resolveDocumentWorkspace, resolveTargetWorkspace } from "./authHelpers";

export const generateUploadUrl = mutation({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    await resolveTargetWorkspace(ctx, workspace_id, "editor");
    return await ctx.storage.generateUploadUrl();
  },
});

export const saveDocument = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    type: v.union(
      v.literal("cv"),
      v.literal("cover_letter"),
      v.literal("sop"),
      v.literal("transcript"),
      v.literal("test_score_report"),
      v.literal("other"),
    ),
    target_type: v.union(
      v.literal("opportunity"),
      v.literal("program"),
      v.literal("master_template"),
    ),
    target_id: v.optional(v.string()),
    storage_id: v.optional(v.id("_storage")),
    external_url: v.optional(v.string()), // e.g., Google Drive link
  },
  handler: async (ctx, args) => {
    const { workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "editor");

    const wsDocs = await ctx.db
      .query("documents")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();

    // Determine the next version number within this workspace
    let nextVersion = 1;
    if (args.target_id) {
      const existingDocs = wsDocs.filter(
        (d) =>
          d.target_type === args.target_type &&
          d.target_id === args.target_id &&
          d.type === args.type
      );
      if (existingDocs.length > 0) {
        nextVersion = Math.max(...existingDocs.map((d) => d.version)) + 1;
      }
    } else {
      // master_template logic
      const existingDocs = wsDocs.filter(
        (d) => d.target_type === "master_template" && d.type === args.type
      );
      if (existingDocs.length > 0) {
        nextVersion = Math.max(...existingDocs.map((d) => d.version)) + 1;
      }
    }

    let file_url = args.external_url || "";
    if (args.storage_id) {
      file_url = (await ctx.storage.getUrl(args.storage_id)) || "";
    }

    if (!file_url) {
      throw new Error("Must provide either an uploaded file or an external URL.");
    }

    return await ctx.db.insert("documents", {
      workspace_id: workspace._id,
      type: args.type,
      target_type: args.target_type,
      target_id: args.target_id,
      storage_id: args.storage_id,
      file_url,
      version: nextVersion,
      created_at: Date.now(),
    });
  },
});

export const cloneMasterTemplate = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    master_document_id: v.id("documents"),
    target_type: v.union(v.literal("opportunity"), v.literal("program")),
    target_id: v.string(),
  },
  handler: async (ctx, args) => {
    const masterDoc = await ctx.db.get(args.master_document_id);
    if (!masterDoc) throw new Error("Master document not found");
    if (masterDoc.target_type !== "master_template") {
      throw new Error("Can only clone from a master_template document");
    }
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      masterDoc.workspace_id,
      args.workspace_id,
      "editor"
    );

    let nextVersion = 1;
    const existingDocs = (
      await ctx.db
        .query("documents")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect()
    ).filter(
      (d) =>
        d.target_type === args.target_type &&
        d.target_id === args.target_id &&
        d.type === masterDoc.type
    );
    if (existingDocs.length > 0) {
      nextVersion = Math.max(...existingDocs.map((d) => d.version)) + 1;
    }

    return await ctx.db.insert("documents", {
      workspace_id: workspace._id,
      type: masterDoc.type,
      target_type: args.target_type,
      target_id: args.target_id,
      storage_id: masterDoc.storage_id,
      file_url: masterDoc.file_url,
      diff_summary: "Cloned from master template. Edit this field to track changes.",
      version: nextVersion,
      created_at: Date.now(),
    });
  },
});

export const listByTarget = query({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    target_type: v.union(
      v.literal("opportunity"),
      v.literal("program"),
      v.literal("master_template"),
    ),
    target_id: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "viewer");
    const docs = await ctx.db
      .query("documents")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .order("desc")
      .collect();

    if (args.target_type === "master_template") {
      return docs.filter((d) => d.target_type === "master_template");
    }
    if (!args.target_id) return [];
    return docs.filter(
      (d) => d.target_type === args.target_type && d.target_id === args.target_id
    );
  },
});

export const listMasterTemplates = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");
    const docs = await ctx.db
      .query("documents")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .order("desc")
      .collect();
    return docs.filter((d) => d.target_type === "master_template");
  },
});

export const deleteDocument = mutation({
  args: { id: v.id("documents"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, args) => {
    const doc = await ctx.db.get(args.id);
    if (!doc) return;
    await resolveDocumentWorkspace(ctx, doc.workspace_id, args.workspace_id, "editor");
    await ctx.db.delete(args.id);
    if (doc.storage_id) {
      // Cloned templates share storage_id with the master document; only delete the blob when unreferenced.
      const remaining = await ctx.db.query("documents").collect();
      const stillReferenced = remaining.some((d) => d.storage_id === doc.storage_id);
      if (!stillReferenced) {
        await ctx.storage.delete(doc.storage_id);
      }
    }
  },
});
