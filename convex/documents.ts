import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

export const saveDocument = mutation({
  args: {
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
    // Determine the next version number
    let nextVersion = 1;
    if (args.target_id) {
      const existingDocs = await ctx.db
        .query("documents")
        .withIndex("by_target", (q) =>
          q.eq("target_type", args.target_type).eq("target_id", args.target_id)
        )
        .filter((q) => q.eq(q.field("type"), args.type))
        .collect();
      if (existingDocs.length > 0) {
        nextVersion = Math.max(...existingDocs.map((d) => d.version)) + 1;
      }
    } else {
      // master_template logic
      const existingDocs = await ctx.db
        .query("documents")
        .withIndex("by_type", (q) => q.eq("type", args.type))
        .filter((q) => q.eq(q.field("target_type"), "master_template"))
        .collect();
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

    // Assign version 1 for the cloned doc
    let nextVersion = 1;
    const existingDocs = await ctx.db
      .query("documents")
      .withIndex("by_target", (q) =>
        q.eq("target_type", args.target_type).eq("target_id", args.target_id)
      )
      .filter((q) => q.eq(q.field("type"), masterDoc.type))
      .collect();
    if (existingDocs.length > 0) {
      nextVersion = Math.max(...existingDocs.map((d) => d.version)) + 1;
    }

    return await ctx.db.insert("documents", {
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
    target_type: v.union(
      v.literal("opportunity"),
      v.literal("program"),
      v.literal("master_template"),
    ),
    target_id: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (args.target_type === "master_template") {
      const docs = await ctx.db
        .query("documents")
        .withIndex("by_target", (q) => q.eq("target_type", "master_template"))
        .order("desc")
        .collect();
      // Group by type and get highest version
      return docs;
    } else {
      if (!args.target_id) return [];
      return await ctx.db
        .query("documents")
        .withIndex("by_target", (q) =>
          q.eq("target_type", args.target_type).eq("target_id", args.target_id)
        )
        .order("desc")
        .collect();
    }
  },
});

export const listMasterTemplates = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("documents")
      .withIndex("by_target", (q) => q.eq("target_type", "master_template"))
      .order("desc")
      .collect();
  },
});

export const deleteDocument = mutation({
  args: { id: v.id("documents") },
  handler: async (ctx, args) => {
    const doc = await ctx.db.get(args.id);
    if (!doc) return;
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
