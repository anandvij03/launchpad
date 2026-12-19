import { internalMutation, internalQuery, mutation, query, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { resolveDocumentWorkspace, resolveTargetWorkspace } from "./authHelpers";
import {
  deleteDocumentsAndUnreferencedBlobs,
  markStorageUploadAttached,
  requireWorkspaceStorageUpload,
  validateDocumentDestination,
} from "./documentHelpers";
import { generateOpaqueToken, sha256Hex } from "./tokenHelpers";

async function clearOtherPrimaryCvs(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  keepDocId?: Id<"documents">
) {
  const masters = await ctx.db
    .query("documents")
    .withIndex("by_workspace_target", (q) =>
      q
        .eq("workspace_id", workspaceId)
        .eq("target_type", "master_template")
        .eq("target_id", undefined)
    )
    .collect();
  for (const doc of masters) {
    if (doc.type === "cv" && doc.is_primary && doc._id !== keepDocId) {
      await ctx.db.patch(doc._id, { is_primary: false });
    }
  }
}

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
    title: v.optional(v.string()),
    file_name: v.optional(v.string()),
    mime_type: v.optional(v.string()),
    extracted_text: v.optional(v.string()),
    diff_summary: v.optional(v.string()),
    is_primary: v.optional(v.boolean()),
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

    const cleanedText = args.extracted_text?.trim();
    if (!file_url && !cleanedText) {
      throw new Error("Must provide an uploaded file, external URL, or CV text.");
    }

    const shouldBePrimary =
      args.type === "cv" &&
      args.target_type === "master_template" &&
      (args.is_primary === true ||
        !sameTypeDocs.some((d) => d.is_primary));

    if (shouldBePrimary) {
      await clearOtherPrimaryCvs(ctx, workspace._id);
    }

    return await ctx.db.insert("documents", {
      workspace_id: workspace._id,
      type: args.type,
      target_type: args.target_type,
      target_id: validatedTargetId,
      storage_id: args.storage_id,
      file_url,
      version: nextVersion,
      title: args.title?.trim() || undefined,
      file_name: args.file_name?.trim() || undefined,
      mime_type: args.mime_type?.trim() || undefined,
      extracted_text: cleanedText || undefined,
      diff_summary: args.diff_summary?.trim() || undefined,
      is_primary: shouldBePrimary ? true : undefined,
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
      title: masterDoc.title,
      file_name: masterDoc.file_name,
      mime_type: masterDoc.mime_type,
      extracted_text: masterDoc.extracted_text,
      ai_summary: masterDoc.ai_summary,
      ai_skills: masterDoc.ai_skills,
      ai_highlights: masterDoc.ai_highlights,
      diff_summary: "Cloned from master template. Edit this field to track changes.",
      version: nextVersion,
      created_at: Date.now(),
    });
  },
});

export const updateDocument = mutation({
  args: {
    id: v.id("documents"),
    workspace_id: v.optional(v.id("workspaces")),
    title: v.optional(v.string()),
    diff_summary: v.optional(v.string()),
    extracted_text: v.optional(v.string()),
    is_primary: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const doc = await ctx.db.get(args.id);
    if (!doc) throw new Error("Document not found");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      doc.workspace_id,
      args.workspace_id,
      "editor"
    );

    const patch: Record<string, unknown> = {};
    if (args.title !== undefined) {
      patch.title = args.title.trim() || undefined;
    }
    if (args.diff_summary !== undefined) {
      patch.diff_summary = args.diff_summary.trim() || undefined;
    }
    if (args.extracted_text !== undefined) {
      patch.extracted_text = args.extracted_text.trim() || undefined;
    }
    if (
      args.is_primary === true &&
      doc.type === "cv" &&
      doc.target_type === "master_template"
    ) {
      await clearOtherPrimaryCvs(ctx, workspace._id, doc._id);
      patch.is_primary = true;
    } else if (args.is_primary === false) {
      patch.is_primary = false;
    }

    await ctx.db.patch(doc._id, patch);
    return { ok: true };
  },
});

export const syncProfileFromCv = mutation({
  args: {
    id: v.id("documents"),
    workspace_id: v.optional(v.id("workspaces")),
  },
  handler: async (ctx, { id, workspace_id }) => {
    const doc = await ctx.db.get(id);
    if (!doc) throw new Error("CV document not found.");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      doc.workspace_id,
      workspace_id,
      "editor"
    );
    const skills = doc.ai_skills || [];
    if (skills.length === 0 && !doc.ai_summary) {
      throw new Error("Run AI Analyze on this CV first before syncing to your profile.");
    }

    const existing = await ctx.db
      .query("userSettings")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .first();

    const mergedKeywords = Array.from(
      new Set([...(existing?.profile_keywords || []), ...skills].map((s) => s.trim()).filter(Boolean))
    ).slice(0, 40);

    if (existing) {
      await ctx.db.patch(existing._id, {
        profile_keywords: mergedKeywords,
        research_interests: existing.research_interests?.trim()
          ? existing.research_interests
          : doc.ai_summary,
      });
    } else {
      await ctx.db.insert("userSettings", {
        workspace_id: workspace._id,
        profile_keywords: mergedKeywords,
        research_interests: doc.ai_summary,
      });
    }
    return { keywordCount: mergedKeywords.length };
  },
});

export const getDocumentForAi = internalQuery({
  args: {
    id: v.id("documents"),
    workspace_id: v.optional(v.id("workspaces")),
  },
  handler: async (ctx, args) => {
    const doc = await ctx.db.get(args.id);
    if (!doc) throw new Error("Document not found.");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      doc.workspace_id,
      args.workspace_id,
      "editor"
    );
    return { doc, workspaceId: workspace._id };
  },
});

export const getTargetForAiTailor = internalQuery({
  args: {
    workspace_id: v.id("workspaces"),
    target_type: v.union(v.literal("opportunity"), v.literal("program")),
    target_id: v.string(),
  },
  handler: async (ctx, args) => {
    await validateDocumentDestination(
      ctx,
      args.workspace_id,
      args.target_type,
      args.target_id
    );
    if (args.target_type === "opportunity") {
      const opp = await ctx.db.get(args.target_id as Id<"opportunities">);
      if (!opp || opp.workspace_id !== args.workspace_id) {
        throw new Error("Opportunity not found.");
      }
      const org = await ctx.db.get(opp.organization_id);
      return {
        kind: "opportunity" as const,
        label: `${opp.title}${org ? ` @ ${org.name}` : ""}`,
        context: [
          `Role Title: ${opp.title}`,
          org ? `Company: ${org.name}` : null,
          `Type: ${opp.type}`,
          opp.department ? `Department: ${opp.department}` : null,
          `Job Description:\n${opp.jd_text}`,
        ]
          .filter(Boolean)
          .join("\n"),
      };
    }

    const prog = await ctx.db.get(args.target_id as Id<"programs">);
    if (!prog || prog.workspace_id !== args.workspace_id) {
      throw new Error("Program not found.");
    }
    const org = await ctx.db.get(prog.organization_id);
    return {
      kind: "program" as const,
      label: `${prog.program_name}${org ? ` @ ${org.name}` : ""}`,
      context: [
        `Program: ${prog.program_name} (${prog.degree_type})`,
        `University: ${prog.university}`,
        org ? `Department/Org: ${org.name}` : null,
        prog.sop_prompts?.[0]?.prompt
          ? `Program Focus / Prompt: ${prog.sop_prompts[0].prompt}`
          : null,
        `Website: ${prog.website}`,
      ]
        .filter(Boolean)
        .join("\n"),
    };
  },
});

export const applyAiCvAnalysis = internalMutation({
  args: {
    id: v.id("documents"),
    title: v.optional(v.string()),
    extracted_text: v.optional(v.string()),
    ai_summary: v.string(),
    ai_skills: v.array(v.string()),
    ai_highlights: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const doc = await ctx.db.get(args.id);
    if (!doc) throw new Error("Document not found.");
    await ctx.db.patch(args.id, {
      ...(args.title && !doc.title ? { title: args.title.trim() } : {}),
      ...(args.extracted_text ? { extracted_text: args.extracted_text.trim() } : {}),
      ai_summary: args.ai_summary.trim(),
      ai_skills: args.ai_skills.slice(0, 20),
      ai_highlights: args.ai_highlights.slice(0, 10),
      ai_last_analyzed_at: Date.now(),
    });
  },
});

export const saveTailoredCvVersion = internalMutation({
  args: {
    workspace_id: v.id("workspaces"),
    source_doc_id: v.id("documents"),
    target_type: v.union(v.literal("opportunity"), v.literal("program")),
    target_id: v.string(),
    title: v.string(),
    diff_summary: v.string(),
    extracted_text: v.string(),
    ai_summary: v.string(),
    ai_skills: v.array(v.string()),
    ai_highlights: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const sourceDoc = await ctx.db.get(args.source_doc_id);
    if (!sourceDoc || sourceDoc.workspace_id !== args.workspace_id) {
      throw new Error("Source CV document not found.");
    }
    const existingDocs = (
      await ctx.db
        .query("documents")
        .withIndex("by_workspace_target", (q) =>
          q
            .eq("workspace_id", args.workspace_id)
            .eq("target_type", args.target_type)
            .eq("target_id", args.target_id)
        )
        .collect()
    ).filter((d) => d.type === "cv");
    const nextVersion =
      existingDocs.length > 0
        ? Math.max(...existingDocs.map((d) => d.version)) + 1
        : 1;

    return await ctx.db.insert("documents", {
      workspace_id: args.workspace_id,
      type: "cv",
      target_type: args.target_type,
      target_id: args.target_id,
      storage_id: sourceDoc.storage_id,
      file_url: sourceDoc.file_url,
      title: args.title.trim(),
      file_name: sourceDoc.file_name,
      mime_type: "text/markdown",
      extracted_text: args.extracted_text.trim(),
      ai_summary: args.ai_summary.trim(),
      ai_skills: args.ai_skills.slice(0, 20),
      ai_highlights: args.ai_highlights.slice(0, 10),
      ai_last_analyzed_at: Date.now(),
      diff_summary: args.diff_summary.trim(),
      version: nextVersion,
      created_at: Date.now(),
    });
  },
});

export const listCvLibrary = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");
    const allDocs = await ctx.db
      .query("documents")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .order("desc")
      .collect();

    const cvDocs = allDocs.filter((d) => d.type === "cv");
    const [opps, programs, orgs] = await Promise.all([
      ctx.db
        .query("opportunities")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
      ctx.db
        .query("programs")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
      ctx.db
        .query("organizations")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
    ]);

    const orgMap = new Map(orgs.map((o) => [String(o._id), o.name]));
    const oppMap = new Map(
      opps.map((o) => [
        String(o._id),
        `${o.title}${orgMap.get(String(o.organization_id)) ? ` @ ${orgMap.get(String(o.organization_id))}` : ""}`,
      ])
    );
    const progMap = new Map(
      programs.map((p) => [
        String(p._id),
        `${p.program_name} — ${p.university}`,
      ])
    );

    return cvDocs
      .map((doc) => ({
        ...doc,
        target_label:
          doc.target_type === "master_template"
            ? "Master CV Template"
            : doc.target_type === "opportunity" && doc.target_id
              ? oppMap.get(doc.target_id) || "Industry Application"
              : doc.target_type === "program" && doc.target_id
                ? progMap.get(doc.target_id) || "Academia Program"
                : "CV",
      }))
      .sort((a, b) => {
        if (a.target_type === "master_template" && b.target_type !== "master_template") {
          return -1;
        }
        if (b.target_type === "master_template" && a.target_type !== "master_template") {
          return 1;
        }
        if (Boolean(a.is_primary) !== Boolean(b.is_primary)) {
          return a.is_primary ? -1 : 1;
        }
        return b.created_at - a.created_at;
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
