import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { resolveDocumentWorkspace, resolveTargetWorkspace } from "./authHelpers";
import {
  deleteDocumentsAndUnreferencedBlobs,
  markStorageUploadAttached,
  requireWorkspaceStorageUpload,
  validateDocumentDestination,
} from "./documentHelpers";
import { generateOpaqueToken, sha256Hex } from "./tokenHelpers";

const UPLOAD_TICKET_TTL_MS = 15 * 60 * 1000;

export const generateUploadUrl = mutation({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { user, workspace } = await resolveTargetWorkspace(ctx, workspace_id, "editor");
    const rawTicket = generateOpaqueToken(32);
    const tokenHash = await sha256Hex(rawTicket);

    await ctx.db.insert("upload_tickets", {
      token_hash: tokenHash,
      workspace_id: workspace._id,
      uploaded_by: user.subject,
      expires_at: Date.now() + UPLOAD_TICKET_TTL_MS,
    });

    const siteUrl = (process.env.CONVEX_SITE_URL || "https://convex.site").replace(/\/+$/, "");
    return `${siteUrl}/documents/upload?ticket=${encodeURIComponent(rawTicket)}`;
  },
});

export const claimUploadTicket = internalMutation({
  args: { ticket: v.string() },
  handler: async (ctx, { ticket }) => {
    const trimmed = ticket.trim();
    if (!trimmed) {
      throw new Error("Missing upload ticket.");
    }
    const tokenHash = await sha256Hex(trimmed);
    const ticketRow = await ctx.db
      .query("upload_tickets")
      .withIndex("by_token_hash", (q) => q.eq("token_hash", tokenHash))
      .first();

    if (!ticketRow) {
      throw new Error("Invalid upload ticket.");
    }
    if (ticketRow.consumed_at) {
      throw new Error("Upload ticket has already been used.");
    }
    if (ticketRow.expires_at <= Date.now()) {
      throw new Error("Upload ticket has expired.");
    }

    await ctx.db.patch(ticketRow._id, {
      consumed_at: Date.now(),
    });

    return {
      ticketId: ticketRow._id,
      workspace_id: ticketRow.workspace_id,
      uploaded_by: ticketRow.uploaded_by,
    };
  },
});

export const recordUploadOwnership = internalMutation({
  args: {
    ticketId: v.id("upload_tickets"),
    workspace_id: v.id("workspaces"),
    uploaded_by: v.string(),
    storage_id: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const ticketRow = await ctx.db.get(args.ticketId);
    if (!ticketRow || ticketRow.workspace_id !== args.workspace_id) {
      throw new Error("Upload ticket mismatch.");
    }

    await ctx.db.patch(args.ticketId, {
      storage_id: args.storage_id,
    });

    return await ctx.db.insert("storage_uploads", {
      storage_id: args.storage_id,
      workspace_id: args.workspace_id,
      uploaded_by: args.uploaded_by,
      created_at: Date.now(),
    });
  },
});

export const verifyWorkspaceStorageAccess = internalQuery({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    storage_id: v.id("_storage"),
    allowExistingDocument: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "editor");
    await requireWorkspaceStorageUpload(ctx, workspace._id, args.storage_id, {
      allowExistingDocument: args.allowExistingDocument ?? false,
    });
    return { workspace_id: workspace._id };
  },
});

export const cleanupUnusedStorageUpload = internalMutation({
  args: {
    workspace_id: v.id("workspaces"),
    storage_id: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const stillReferencedGlobally = await ctx.db
      .query("documents")
      .withIndex("by_storage_id", (q) => q.eq("storage_id", args.storage_id))
      .first();
    if (stillReferencedGlobally) {
      return { deleted: false };
    }

    const grants = await ctx.db
      .query("storage_uploads")
      .withIndex("by_storage_id", (q) => q.eq("storage_id", args.storage_id))
      .collect();
    let ownedByWorkspace = false;
    for (const grant of grants) {
      if (grant.workspace_id === args.workspace_id) {
        ownedByWorkspace = true;
        await ctx.db.delete(grant._id);
      }
    }
    if (!ownedByWorkspace) {
      return { deleted: false };
    }

    await ctx.storage.delete(args.storage_id);
    return { deleted: true };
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
    const validatedTargetId = await validateDocumentDestination(
      ctx,
      workspace._id,
      args.target_type,
      args.target_id
    );

    const targetDocs = await ctx.db
      .query("documents")
      .withIndex("by_workspace_target", (q) =>
        q
          .eq("workspace_id", workspace._id)
          .eq("target_type", args.target_type)
          .eq("target_id", validatedTargetId)
      )
      .collect();

    const sameTypeDocs = targetDocs.filter((d) => d.type === args.type);
    const nextVersion =
      sameTypeDocs.length > 0
        ? Math.max(...sameTypeDocs.map((d) => d.version)) + 1
        : 1;

    let file_url = "";
    if (args.storage_id) {
      await requireWorkspaceStorageUpload(ctx, workspace._id, args.storage_id);
      file_url = (await ctx.storage.getUrl(args.storage_id)) || "";
      if (!file_url) {
        throw new Error("Uploaded storage blob could not be resolved.");
      }
      await markStorageUploadAttached(ctx, workspace._id, args.storage_id);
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
      target_id: validatedTargetId,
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
    const validatedTargetId = await validateDocumentDestination(
      ctx,
      workspace._id,
      args.target_type,
      args.target_id
    );

    const existingDocs = (
      await ctx.db
        .query("documents")
        .withIndex("by_workspace_target", (q) =>
          q
            .eq("workspace_id", workspace._id)
            .eq("target_type", args.target_type)
            .eq("target_id", validatedTargetId)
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
      target_id: validatedTargetId,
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
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      doc.workspace_id,
      args.workspace_id,
      "editor"
    );
    await deleteDocumentsAndUnreferencedBlobs(ctx, {
      workspaceId: workspace._id,
      documents: [doc],
    });
  },
});
