import {
  action,
  internalMutation,
  internalQuery,
  query,
  mutation,
  type QueryCtx,
  type MutationCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { resolveDocumentWorkspace } from "./authHelpers";

async function digestToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function resolvePortal(ctx: QueryCtx | MutationCtx, token: string) {
  if (!/^rec_[a-f0-9]{64}$/.test(token)) return null;
  const digest = await digestToken(token);
  const person = await ctx.db.query("persons")
    .withIndex("by_portal_digest", q => q.eq("portal_digest", digest)).unique();
  if (!person?.workspace_id || !person.portal_enabled || (person.portal_expires_at ?? 0) <= Date.now()) return null;
  return person;
}

// ─── 1. Public Portal Query (Token Validated) ───────────────────────────────
export const getPortalData = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    if (!token || token.trim() === "") {
      return { valid: false as const, error: "Missing token" };
    }

    const person = await resolvePortal(ctx, token);
    if (!person?.workspace_id) {
      return { valid: false as const, error: "Invalid or expired recommendation portal link." };
    }
    const portalWorkspaceId = person.workspace_id;

    // Fetch recommender's organization name
    const org = person.organization_id ? await ctx.db.get(person.organization_id) : null;

    // Fetch all grad_applications within the same workspace that have this recommender in lor_status
    const allGradApps = await ctx.db
      .query("grad_applications")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", portalWorkspaceId))
      .collect();
    const assignedApps = allGradApps.filter((app) =>
      app.lor_status?.some((lor) => lor.recommender_id === person._id)
    );

    // Join with programs and their organizations
    const programsData = await Promise.all(
      assignedApps.map(async (app) => {
        const program = await ctx.db.get(app.program_id);
        if (!program || program.workspace_id !== portalWorkspaceId) return null;
        const progOrg = program.organization_id ? await ctx.db.get(program.organization_id) : null;
        const lorEntry = app.lor_status.find((lor) => lor.recommender_id === person._id);

        // Determine effective deadlines
        const hasBiyearly = Boolean(program.has_biyearly_intake);
        const targetIntake = program.target_intake || "primary";
        const isSecondary = hasBiyearly && targetIntake === "secondary";

        const regularDeadline = isSecondary && program.secondary_intake_deadline
          ? program.secondary_intake_deadline
          : program.application_deadline;

        const scholarshipDeadline = isSecondary
          ? program.secondary_scholarship_deadline
          : program.scholarship_deadline;

        return {
          program_id: program._id,
          university: program.university,
          program_name: program.program_name || `${program.degree_type} in ${program.department}`,
          department: program.department,
          degree_type: program.degree_type,
          organization_name: progOrg?.name || program.university,
          website: program.website,
          portal_url: program.portal_url,
          tier: program.tier,
          application_deadline: regularDeadline,
          scholarship_deadline: scholarshipDeadline,
          has_biyearly_intake: program.has_biyearly_intake,
          primary_intake_term: program.primary_intake_term || "Fall",
          secondary_intake_term: program.secondary_intake_term || "Spring",
          target_intake: program.target_intake || "primary",
          // LOR specific data for this professor
          lor_status: lorEntry?.status || "not_requested",
          letter_focus_points: lorEntry?.letter_focus_points || "",
          submission_channel: lorEntry?.submission_channel || (program.portal_url ? "portal_link" : "email_invitation"),
          added_to_portal_at: lorEntry?.added_to_portal_at,
          submitted_at: lorEntry?.submitted_at,
          recommender_note: lorEntry?.recommender_note || "",
        };
      })
    );

    // Filter nulls and sort chronologically by nearest target deadline
    const validPrograms = programsData
      .filter((p): p is NonNullable<typeof p> => p !== null)
      .sort((a, b) => {
        const aDeadline = a.scholarship_deadline || a.application_deadline;
        const bDeadline = b.scholarship_deadline || b.application_deadline;
        return aDeadline - bDeadline;
      });

    // Fetch only documents explicitly shared with this specific recommender
    const explicitShares = await ctx.db
      .query("recommender_document_shares")
      .withIndex("by_workspace_recommender", (q) =>
        q.eq("workspace_id", portalWorkspaceId).eq("recommender_id", person._id)
      )
      .collect();

    const siteUrl = (process.env.CONVEX_SITE_URL || "https://convex.site").replace(/\/+$/, "");
    const sharedDocResults = await Promise.all(
      explicitShares.map(async (share) => {
        const doc = await ctx.db.get(share.document_id);
        if (!doc || doc.workspace_id !== portalWorkspaceId) return null;
        const revocableUrl = doc.storage_id
          ? `${siteUrl}/portal/document?token=${encodeURIComponent(token)}&documentId=${encodeURIComponent(String(doc._id))}`
          : doc.file_url;
        return {
          _id: doc._id,
          type: doc.type,
          version: doc.version,
          file_url: revocableUrl,
          is_external_link: !doc.storage_id,
          diff_summary: doc.diff_summary,
          created_at: doc.created_at,
        };
      })
    );
    const sharedDocs = sharedDocResults.filter(
      (d): d is NonNullable<typeof d> => d !== null
    );

    // Fetch user settings / profile for this workspace
    const userSettings = await ctx.db
      .query("userSettings")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", portalWorkspaceId))
      .first();
    const workspace = portalWorkspaceId ? await ctx.db.get(portalWorkspaceId) : null;

    // Fetch recent messages sent by this recommender
    const messages = await ctx.db
      .query("recommender_messages")
      .withIndex("by_recommender", (q) => q.eq("recommender_id", person._id))
      .order("desc")
      .take(5);

    return {
      valid: true as const,
      recommender: {
        id: person._id,
        name: person.name,
        email: person.email,
        organization: org?.name || "Institution",
        notes_from_student: person.recommender_packet_notes || "",
      },
      student: {
        name: userSettings?.full_name || workspace?.owner_username || workspace?.name || "Applicant",
        email: userSettings?.email || workspace?.owner_email || "",
        phone: userSettings?.phone || "",
        research_interests: userSettings?.research_interests || "",
        keywords: userSettings?.profile_keywords || [],
      },
      programs: validPrograms,
      documents: sharedDocs,
      recent_messages: messages.map((m) => ({
        _id: m._id,
        message: m.message,
        created_at: m.created_at,
      })),
    };
  },
});

// ─── 2. Update LOR Status from Public Portal ────────────────────────────────
export const updateLorStatusByToken = mutation({
  args: {
    token: v.string(),
    program_id: v.id("programs"),
    status: v.union(
      v.literal("not_requested"),
      v.literal("requested"),
      v.literal("in_progress"),
      v.literal("submitted")
    ),
    recommender_note: v.optional(v.string()),
  },
  handler: async (ctx, { token, program_id, status, recommender_note }) => {
    const person = await resolvePortal(ctx, token);

    if (!person) {
      throw new Error("Unauthorized or invalid portal session.");
    }

    const app = await ctx.db
      .query("grad_applications")
      .withIndex("by_program", (q) => q.eq("program_id", program_id))
      .first();

    if (!app || app.workspace_id !== person.workspace_id) {
      throw new Error("Application not found.");
    }

    if (recommender_note !== undefined && recommender_note.length > 2000) {
      throw new Error("Note is too long (maximum 2000 characters).");
    }

    let foundAssignment = false;
    const updatedLorStatus = (app.lor_status || []).map((lor) => {
      if (lor.recommender_id === person._id) {
        foundAssignment = true;
        return {
          ...lor,
          status,
          recommender_note: recommender_note !== undefined ? recommender_note : lor.recommender_note,
          submitted_at: status === "submitted" ? Date.now() : (status === "in_progress" ? undefined : lor.submitted_at),
        };
      }
      return lor;
    });

    if (!foundAssignment) {
      throw new Error("You are not assigned as a recommender for this program.");
    }

    await ctx.db.patch(app._id, {
      lor_status: updatedLorStatus,
    });

    return { success: true };
  },
});

// ─── 3. Send Quick Note to Student from Public Portal ───────────────────────
export const sendRecommenderMessage = mutation({
  args: {
    token: v.string(),
    message: v.string(),
  },
  handler: async (ctx, { token, message }) => {
    const person = await resolvePortal(ctx, token);

    if (!person) {
      throw new Error("Unauthorized or invalid portal session.");
    }

    const trimmed = message.trim();
    if (!trimmed) {
      throw new Error("Message cannot be empty.");
    }
    if (trimmed.length > 2000) {
      throw new Error("Message must be 2000 characters or fewer.");
    }

    await ctx.db.insert("recommender_messages", {
      workspace_id: person.workspace_id,
      recommender_id: person._id,
      message: trimmed,
      created_at: Date.now(),
      read: false,
    });

    return { success: true };
  },
});

// ─── 4. Query Recommender Messages (For Applicant Dashboard) ────────────────
export const getRecommenderMessages = query({
  args: {
    recommender_id: v.id("persons"),
    workspace_id: v.optional(v.id("workspaces")),
  },
  handler: async (ctx, { recommender_id, workspace_id }) => {
    const person = await ctx.db.get(recommender_id);
    if (!person) return [];
    await resolveDocumentWorkspace(ctx, person.workspace_id, workspace_id, "viewer");
    return await ctx.db
      .query("recommender_messages")
      .withIndex("by_recommender", (q) => q.eq("recommender_id", recommender_id))
      .order("desc")
      .collect();
  },
});

// ─── 5. Generate / Reset Token (For Applicant Dashboard) ────────────────────
const portalTarget = { person_id: v.id("persons"), workspace_id: v.optional(v.id("workspaces")) };
const linkLifetime = 30 * 24 * 60 * 60 * 1000;

export const generatePortalToken = action({
  args: portalTarget,
  handler: async (ctx, args): Promise<string> => {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const token = "rec_" + Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
    await ctx.runMutation(internal.recommenderPortal.installPortalLink, {
      ...args, digest: await digestToken(token),
    });
    return token;
  },
});

export const installPortalLink = internalMutation({
  args: { ...portalTarget, digest: v.string() },
  handler: async (ctx, { person_id, workspace_id, digest }) => {
    const person = await ctx.db.get(person_id);
    if (!person?.workspace_id) throw new Error("Contact is missing workspace ownership.");
    await resolveDocumentWorkspace(ctx, person.workspace_id, workspace_id, "editor");
    const expires = Date.now() + linkLifetime;
    await ctx.db.patch(person_id, {
      portal_token: undefined, portal_token_created_at: undefined,
      portal_digest: digest, portal_expires_at: expires, portal_enabled: true,
    });
    await ctx.scheduler.runAt(expires, internal.recommenderPortal.expirePortalLink, { person_id, digest });
  },
});

const closedPortal = {
  portal_enabled: false, portal_token: undefined, portal_token_created_at: undefined,
  portal_digest: undefined, portal_expires_at: undefined,
};

export const expirePortalLink = internalMutation({
  args: { person_id: v.id("persons"), digest: v.string() },
  handler: async (ctx, { person_id, digest }) => {
    const person = await ctx.db.get(person_id);
    if (person?.portal_digest === digest && (person.portal_expires_at ?? 0) <= Date.now()) {
      await ctx.db.patch(person_id, closedPortal);
    }
  },
});

export const togglePortalAccess = mutation({
  args: { ...portalTarget, enabled: v.boolean() },
  handler: async (ctx, { person_id, workspace_id, enabled }) => {
    const person = await ctx.db.get(person_id);
    if (!person?.workspace_id) throw new Error("Contact is missing workspace ownership.");
    await resolveDocumentWorkspace(ctx, person.workspace_id, workspace_id, "editor");
    if (enabled) throw new Error("Generate a new link to reopen this portal.");
    await ctx.db.patch(person_id, closedPortal);
    return { success: true };
  },
});

// ─── 7. Update Student Packet Instructions ──────────────────────────────────
export const updateRecommenderPacketNotes = mutation({
  args: {
    person_id: v.id("persons"),
    workspace_id: v.optional(v.id("workspaces")),
    notes: v.string(),
  },
  handler: async (ctx, { person_id, workspace_id, notes }) => {
    const person = await ctx.db.get(person_id);
    if (!person) throw new Error("Person not found.");
    await resolveDocumentWorkspace(ctx, person.workspace_id, workspace_id, "editor");
    await ctx.db.patch(person_id, {
      recommender_packet_notes: notes,
    });
    return { success: true };
  },
});

// ─── 8. Update Letter Focus Points & Channel per Program ───────────────────
export const updateLetterFocusPoints = mutation({
  args: {
    program_id: v.id("programs"),
    recommender_id: v.id("persons"),
    workspace_id: v.optional(v.id("workspaces")),
    letter_focus_points: v.optional(v.string()),
    submission_channel: v.optional(
      v.union(
        v.literal("email_invitation"),
        v.literal("portal_link"),
        v.literal("postal_or_other")
      )
    ),
    added_to_portal_at: v.optional(v.union(v.number(), v.null())),
  },
  handler: async (ctx, { program_id, recommender_id, workspace_id, letter_focus_points, submission_channel, added_to_portal_at }) => {
    const app = await ctx.db
      .query("grad_applications")
      .withIndex("by_program", (q) => q.eq("program_id", program_id))
      .first();

    if (!app) {
      throw new Error("Application not found.");
    }
    await resolveDocumentWorkspace(ctx, app.workspace_id, workspace_id, "editor");

    const updatedLorStatus = (app.lor_status || []).map((lor) => {
      if (lor.recommender_id === recommender_id) {
        return {
          ...lor,
          letter_focus_points: letter_focus_points !== undefined ? letter_focus_points : (lor.letter_focus_points || ""),
          submission_channel: submission_channel !== undefined ? submission_channel : lor.submission_channel,
          added_to_portal_at: added_to_portal_at === null ? undefined : (added_to_portal_at !== undefined ? added_to_portal_at : lor.added_to_portal_at),
        };
      }
      return lor;
    });

    await ctx.db.patch(app._id, {
      lor_status: updatedLorStatus,
    });

    return { success: true };
  },
});

// ─── 9. Explicit Per-Recipient, Per-Version Document Sharing ─────────────────
export const listRecommenderDocumentShares = query({
  args: {
    recommender_id: v.id("persons"),
    workspace_id: v.optional(v.id("workspaces")),
  },
  handler: async (ctx, { recommender_id, workspace_id }) => {
    const recommender = await ctx.db.get(recommender_id);
    if (!recommender) return [];
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      recommender.workspace_id,
      workspace_id,
      "viewer"
    );

    const [docs, shares, programs] = await Promise.all([
      ctx.db
        .query("documents")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
      ctx.db
        .query("recommender_document_shares")
        .withIndex("by_workspace_recommender", (q) =>
          q.eq("workspace_id", workspace._id).eq("recommender_id", recommender_id)
        )
        .collect(),
      ctx.db
        .query("programs")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
    ]);

    const sharedDocIds = new Set(shares.map((s) => String(s.document_id)));
    const programLabelById = new Map(
      programs.map((p) => [
        String(p._id),
        `${p.university}${p.program_name ? ` — ${p.program_name}` : p.department ? ` — ${p.department}` : ""}`,
      ])
    );

    return docs
      .sort((a, b) => b.created_at - a.created_at)
      .map((d) => ({
        _id: d._id,
        type: d.type,
        target_type: d.target_type,
        target_id: d.target_id,
        target_label:
          d.target_type === "master_template"
            ? "Master Template"
            : d.target_type === "program"
            ? programLabelById.get(String(d.target_id || "")) || "Program Document"
            : "Opportunity Document",
        version: d.version,
        created_at: d.created_at,
        diff_summary: d.diff_summary,
        has_storage_blob: Boolean(d.storage_id),
        shared: sharedDocIds.has(String(d._id)),
      }));
  },
});

export const toggleDocumentSharing = mutation({
  args: {
    document_id: v.id("documents"),
    recommender_id: v.id("persons"),
    workspace_id: v.optional(v.id("workspaces")),
    shared: v.boolean(),
  },
  handler: async (ctx, { document_id, recommender_id, workspace_id, shared }) => {
    const doc = await ctx.db.get(document_id);
    if (!doc) throw new Error("Document not found.");
    const { user, workspace } = await resolveDocumentWorkspace(
      ctx,
      doc.workspace_id,
      workspace_id,
      "editor"
    );

    const recommender = await ctx.db.get(recommender_id);
    if (!recommender || recommender.workspace_id !== workspace._id) {
      throw new Error("Recommender does not belong to this workspace.");
    }

    const existingShares = await ctx.db
      .query("recommender_document_shares")
      .withIndex("by_recommender_document", (q) =>
        q.eq("recommender_id", recommender_id).eq("document_id", document_id)
      )
      .collect();

    if (shared) {
      if (existingShares.length === 0) {
        await ctx.db.insert("recommender_document_shares", {
          workspace_id: workspace._id,
          recommender_id,
          document_id,
          shared_by: user.subject,
          shared_at: Date.now(),
        });
      }
    } else {
      for (const existing of existingShares) {
        if (existing.workspace_id === workspace._id) {
          await ctx.db.delete(existing._id);
        }
      }
    }

    return { success: true, shared };
  },
});

export const authorizePortalDocumentDownload = internalQuery({
  args: {
    token: v.string(),
    documentId: v.string(),
  },
  handler: async (ctx, { token, documentId }) => {
    const person = await resolvePortal(ctx, token);
    if (!person?.workspace_id) {
      return {
        authorized: false as const,
        status: 401,
        reason: "Invalid or expired recommendation portal link.",
      };
    }

    const dbWithNormalize = ctx.db as typeof ctx.db & {
      normalizeId?: (tableName: "documents", id: string) => Id<"documents"> | null;
    };
    const normalizedId =
      typeof dbWithNormalize.normalizeId === "function"
        ? dbWithNormalize.normalizeId("documents", documentId)
        : (documentId as Id<"documents">);
    if (!normalizedId) {
      return {
        authorized: false as const,
        status: 404,
        reason: "Document not found.",
      };
    }

    const doc = await ctx.db.get(normalizedId);
    if (!doc || doc.workspace_id !== person.workspace_id) {
      return {
        authorized: false as const,
        status: 404,
        reason: "Document not found.",
      };
    }

    const share = await ctx.db
      .query("recommender_document_shares")
      .withIndex("by_recommender_document", (q) =>
        q.eq("recommender_id", person._id).eq("document_id", doc._id)
      )
      .first();

    if (!share || share.workspace_id !== person.workspace_id) {
      return {
        authorized: false as const,
        status: 403,
        reason: "Document access has been revoked or was not granted.",
      };
    }

    return {
      authorized: true as const,
      storage_id: doc.storage_id,
      file_url: doc.file_url,
      type: doc.type,
      version: doc.version,
    };
  },
});
