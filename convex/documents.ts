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

    const targetIdForIndex =
      args.target_type === "master_template" ? undefined : args.target_id;
    const targetDocs = await ctx.db
      .query("documents")
      .withIndex("by_workspace_target", (q) =>
        q
          .eq("workspace_id", workspace._id)
          .eq("target_type", args.target_type)
          .eq("target_id", targetIdForIndex)
      )
      .collect();

    const sameTypeDocs = targetDocs.filter((d) => d.type === args.type);
    const nextVersion =
      sameTypeDocs.length > 0
        ? Math.max(...sameTypeDocs.map((d) => d.version)) + 1
        : 1;

    let file_url = "";
    if (args.storage_id) {
      file_url = (await ctx.storage.getUrl(args.storage_id)) || "";
    } else if (args.external_url) {
      const trimmedUrl = args.external_url.trim();
      try {
        const parsed = new URL(trimmedUrl);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          throw new Error("External document URL must use http:// or https://.");
        }
        file_url = parsed.toString();
      } catch (err) {
        if (err instanceof Error && err.message.includes("http://")) throw err;
        throw new Error("Invalid external document URL.");
      }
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

    const existingDocs = (
      await ctx.db
        .query("documents")
        .withIndex("by_workspace_target", (q) =>
          q
            .eq("workspace_id", workspace._id)
            .eq("target_type", args.target_type)
            .eq("target_id", args.target_id)
        )
        .collect()
    ).filter((d) => d.type === masterDoc.type);
    const nextVersion =
      existingDocs.length > 0
        ? Math.max(...existingDocs.map((d) => d.version)) + 1
        : 1;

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
    if (args.target_type !== "master_template" && !args.target_id) {
      return [];
    }
    const targetIdForIndex =
      args.target_type === "master_template" ? undefined : args.target_id;
    return await ctx.db
      .query("documents")
      .withIndex("by_workspace_target", (q) =>
        q
          .eq("workspace_id", workspace._id)
          .eq("target_type", args.target_type)
          .eq("target_id", targetIdForIndex)
      )
      .order("desc")
      .collect();
  },
});

export const listMasterTemplates = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");
    return await ctx.db
      .query("documents")
      .withIndex("by_workspace_target", (q) =>
        q
          .eq("workspace_id", workspace._id)
          .eq("target_type", "master_template")
          .eq("target_id", undefined)
      )
      .order("desc")
      .collect();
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
      const stillReferenced = await ctx.db
        .query("documents")
        .withIndex("by_storage_id", (q) => q.eq("storage_id", doc.storage_id))
        .first();
      if (!stillReferenced) {
        await ctx.storage.delete(doc.storage_id);
      }
    }
  },
});
