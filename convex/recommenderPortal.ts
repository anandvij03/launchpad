import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { resolveDocumentWorkspace } from "./authHelpers";

// ─── 1. Public Portal Query (Token Validated) ───────────────────────────────
export const getPortalData = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    if (!token || token.trim() === "") {
      return { valid: false as const, error: "Missing token" };
    }

    // Lookup person by portal_token
    const person = await ctx.db
      .query("persons")
      .withIndex("by_portal_token", (q) => q.eq("portal_token", token))
      .first();

    if (!person) {
      return { valid: false as const, error: "Invalid or expired recommendation portal link." };
    }

    if (person.portal_enabled === false) {
      return { valid: false as const, error: "Access to this recommendation portal has been closed by the applicant." };
    }

    const portalWorkspaceId = person.workspace_id;
    if (!portalWorkspaceId) {
      return { valid: false as const, error: "Invalid or expired recommendation portal link." };
    }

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

    // Fetch shared documents (CV, Master SOP, or explicitly shared docs) in this workspace
    const allDocs = await ctx.db
      .query("documents")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", portalWorkspaceId))
      .collect();
    const sharedDocs = allDocs
      .filter(
        (d) =>
          d.shared_with_recommenders === true ||
          (d.shared_with_recommenders !== false &&
            d.target_type === "master_template" &&
            (d.type === "cv" || d.type === "sop"))
      )
      .map((d) => ({
        _id: d._id,
        type: d.type,
        version: d.version,
        file_url: d.file_url,
        diff_summary: d.diff_summary,
        created_at: d.created_at,
      }));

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
    const person = await ctx.db
      .query("persons")
      .withIndex("by_portal_token", (q) => q.eq("portal_token", token))
      .first();

    if (!person || person.portal_enabled === false) {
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
    const person = await ctx.db
      .query("persons")
      .withIndex("by_portal_token", (q) => q.eq("portal_token", token))
      .first();

    if (!person || person.portal_enabled === false) {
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
export const generatePortalToken = mutation({
  args: {
    person_id: v.id("persons"),
    workspace_id: v.optional(v.id("workspaces")),
  },
  handler: async (ctx, { person_id, workspace_id }) => {
    const person = await ctx.db.get(person_id);
    if (!person) {
      throw new Error("Person not found.");
    }
    await resolveDocumentWorkspace(ctx, person.workspace_id, workspace_id, "editor");

    // Generate random 16-byte hex token prefixed with rec_
    const randomBytes = new Uint8Array(16);
    crypto.getRandomValues(randomBytes);
    const tokenPart = Array.from(randomBytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const portal_token = `rec_${tokenPart}`;

    await ctx.db.patch(person_id, {
      portal_token,
      portal_token_created_at: Date.now(),
      portal_enabled: true,
    });

    return portal_token;
  },
});

// ─── 6. Toggle Portal Access ────────────────────────────────────────────────
export const togglePortalAccess = mutation({
  args: {
    person_id: v.id("persons"),
    workspace_id: v.optional(v.id("workspaces")),
    enabled: v.boolean(),
  },
  handler: async (ctx, { person_id, workspace_id, enabled }) => {
    const person = await ctx.db.get(person_id);
    if (!person) throw new Error("Person not found.");
    await resolveDocumentWorkspace(ctx, person.workspace_id, workspace_id, "editor");
    await ctx.db.patch(person_id, {
      portal_enabled: enabled,
    });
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

// ─── 9. Toggle Document Sharing with Recommenders ───────────────────────────
export const toggleDocumentSharing = mutation({
  args: {
    document_id: v.id("documents"),
    workspace_id: v.optional(v.id("workspaces")),
    shared: v.boolean(),
  },
  handler: async (ctx, { document_id, workspace_id, shared }) => {
    const doc = await ctx.db.get(document_id);
    if (!doc) throw new Error("Document not found.");
    await resolveDocumentWorkspace(ctx, doc.workspace_id, workspace_id, "editor");
    await ctx.db.patch(document_id, {
      shared_with_recommenders: shared,
    });
    return { success: true };
  },
});
