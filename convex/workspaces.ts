import { mutation, query, MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";
import {
  normalizeEmail,
  requireAuthenticatedIdentity,
  requireWorkspaceRole,
  WorkspaceRole,
} from "./authHelpers";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const CURRENT_POLICY_VERSION = "2026-12-11";

const WORKSPACE_SCOPED_TABLES = [
  "organizations",
  "persons",
  "opportunities",
  "applications",
  "programs",
  "grad_applications",
  "documents",
  "deadline_events",
  "test_preps",
  "notes",
  "userSettings",
  "scholarships",
  "recommender_messages",
  "essay_drafts",
] as const;

async function purgeWorkspaceAndData(ctx: MutationCtx, workspaceId: Id<"workspaces">) {
  const docStorageIds = new Set<Id<"_storage">>();

  const docs = await ctx.db
    .query("documents")
    .withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId))
    .collect();
  for (const doc of docs) {
    if (doc.storage_id) {
      docStorageIds.add(doc.storage_id);
    }
  }

  let deletedRecords = 0;
  for (const table of WORKSPACE_SCOPED_TABLES) {
    const rows = await ctx.db
      .query(table)
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId))
      .collect();
    for (const row of rows) {
      await ctx.db.delete(row._id);
      deletedRecords++;
    }
  }

  // Delete unreferenced storage blobs after document rows are removed
  if (docStorageIds.size > 0) {
    const remainingDocs = await ctx.db.query("documents").collect();
    const stillReferenced = new Set(
      remainingDocs
        .map((d) => d.storage_id)
        .filter((id): id is Id<"_storage"> => Boolean(id))
    );
    for (const storageId of docStorageIds) {
      if (!stillReferenced.has(storageId)) {
        await ctx.storage.delete(storageId);
      }
    }
  }

  const members = await ctx.db
    .query("workspace_members")
    .withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId))
    .collect();
  for (const member of members) {
    await ctx.db.delete(member._id);
    deletedRecords++;
  }

  const ws = await ctx.db.get(workspaceId);
  if (ws) {
    await ctx.db.delete(workspaceId);
    deletedRecords++;
  }

  return deletedRecords;
}

function buildDefaultWorkspaceName(name?: string, username?: string, email?: string): string {
  const label = (name || username || email?.split("@")[0] || "Personal").trim();
  return label.endsWith("s") ? `${label}' Launchpad` : `${label}'s Launchpad`;
}

/**
 * Ensures the signed-in user has a personal workspace and binds their auth subject
 * to any pending email whitelist invites addressed to them.
 */
export const ensurePersonalWorkspace = mutation({
  args: {
    acceptedPolicyVersion: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireAuthenticatedIdentity(ctx);
    if (!user.email) {
      throw new Error(
        'Auth token is missing an email claim. In WorkOS Dashboard → Authentication → Sessions → JWT Template, include "email": "{{ user.email }}".'
      );
    }
    const now = Date.now();

    // 1. Find existing personal workspace by user_id, falling back to email claim
    let personalWorkspace = await ctx.db
      .query("workspaces")
      .withIndex("by_owner_user", (q) => q.eq("owner_user_id", user.subject))
      .first();

    if (!personalWorkspace && user.email) {
      const byEmail = await ctx.db
        .query("workspaces")
        .withIndex("by_owner_email", (q) => q.eq("owner_email", user.email))
        .first();
      if (byEmail) {
        await ctx.db.patch(byEmail._id, {
          owner_user_id: user.subject,
          owner_username: user.username || byEmail.owner_username,
        });
        personalWorkspace = { ...byEmail, owner_user_id: user.subject };
      }
    }

    if (!personalWorkspace) {
      const policyVer = args.acceptedPolicyVersion?.trim() || CURRENT_POLICY_VERSION;
      const workspaceId = await ctx.db.insert("workspaces", {
        name: buildDefaultWorkspaceName(user.name, user.username, user.email),
        owner_user_id: user.subject,
        owner_email: user.email,
        owner_username: user.username,
        created_at: now,
        ...(args.acceptedPolicyVersion
          ? {
              terms_accepted_at: now,
              privacy_accepted_at: now,
              policy_version: policyVer,
            }
          : {}),
      });

      if (user.email) {
        await ctx.db.insert("workspace_members", {
          workspace_id: workspaceId,
          email: user.email,
          user_id: user.subject,
          display_name: user.name || user.username,
          role: "owner",
          status: "active",
          invited_by: user.subject,
          invited_at: now,
          updated_at: now,
        });
      }

      personalWorkspace = await ctx.db.get(workspaceId);
    } else if (args.acceptedPolicyVersion && !personalWorkspace.terms_accepted_at) {
      await ctx.db.patch(personalWorkspace._id, {
        terms_accepted_at: now,
        privacy_accepted_at: now,
        policy_version: args.acceptedPolicyVersion.trim(),
      });
    }

    // 2. Bind auth user_id & profile metadata onto any active email whitelist rows for this user
    if (user.email) {
      const emailInvites = await ctx.db
        .query("workspace_members")
        .withIndex("by_email", (q) => q.eq("email", user.email))
        .collect();

      for (const invite of emailInvites) {
        if (invite.status === "active" && (!invite.user_id || invite.user_id !== user.subject)) {
          await ctx.db.patch(invite._id, {
            user_id: user.subject,
            display_name: user.name || user.username || invite.display_name,
            updated_at: now,
          });
        }
      }
    }

    return {
      workspaceId: personalWorkspace!._id,
    };
  },
});

/**
 * Lists every workspace the authenticated user owns or is actively whitelisted on.
 */
export const listAccessibleWorkspaces = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireAuthenticatedIdentity(ctx);

    const workspaceMap = new Map<
      string,
      {
        _id: Id<"workspaces">;
        name: string;
        owner_user_id: string;
        owner_email: string;
        owner_username?: string;
        role: WorkspaceRole;
        isPersonal: boolean;
        created_at: number;
        terms_accepted_at?: number;
        policy_version?: string;
      }
    >();

    const ownedByUser = await ctx.db
      .query("workspaces")
      .withIndex("by_owner_user", (q) => q.eq("owner_user_id", user.subject))
      .collect();

    for (const ws of ownedByUser) {
      workspaceMap.set(String(ws._id), {
        _id: ws._id,
        name: ws.name,
        owner_user_id: ws.owner_user_id,
        owner_email: ws.owner_email,
        owner_username: ws.owner_username,
        role: "owner",
        isPersonal: true,
        created_at: ws.created_at,
        terms_accepted_at: ws.terms_accepted_at,
        policy_version: ws.policy_version,
      });
    }

    const memberRows = [
      ...(await ctx.db
        .query("workspace_members")
        .withIndex("by_user", (q) => q.eq("user_id", user.subject))
        .collect()),
      ...(user.email
        ? await ctx.db
            .query("workspace_members")
            .withIndex("by_email", (q) => q.eq("email", user.email))
            .collect()
        : []),
    ];

    for (const row of memberRows) {
      if (row.status !== "active") continue;
      const ws = await ctx.db.get(row.workspace_id);
      if (!ws) continue;

      const isOwner =
        ws.owner_user_id === user.subject ||
        (user.email && normalizeEmail(ws.owner_email) === user.email);
      const effectiveRole: WorkspaceRole = isOwner ? "owner" : row.role;
      const existing = workspaceMap.get(String(ws._id));

      if (!existing || effectiveRole === "owner") {
        workspaceMap.set(String(ws._id), {
          _id: ws._id,
          name: ws.name,
          owner_user_id: ws.owner_user_id,
          owner_email: ws.owner_email,
          owner_username: ws.owner_username,
          role: effectiveRole,
          isPersonal: Boolean(isOwner),
          created_at: ws.created_at,
          terms_accepted_at: ws.terms_accepted_at,
          policy_version: ws.policy_version,
        });
      }
    }

    return Array.from(workspaceMap.values()).sort((a, b) => {
      if (a.isPersonal !== b.isPersonal) return a.isPersonal ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  },
});

export const acceptWorkspacePolicies = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    policyVersion: v.optional(v.string()),
  },
  handler: async (ctx, { workspaceId, policyVersion }) => {
    await requireWorkspaceRole(ctx, workspaceId, "owner");
    const now = Date.now();
    await ctx.db.patch(workspaceId, {
      terms_accepted_at: now,
      privacy_accepted_at: now,
      policy_version: policyVersion?.trim() || CURRENT_POLICY_VERSION,
    });
    return { ok: true };
  },
});

/**
 * Returns workspace details and (for owners) the full email whitelist.
 */
export const getWorkspaceAccessDetails = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    const { workspace, role } = await requireWorkspaceRole(ctx, workspaceId, "viewer");

    const members =
      role === "owner"
        ? await ctx.db
            .query("workspace_members")
            .withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId))
            .collect()
        : [];

    const filteredMembers = members
      .filter((m) => m.role !== "owner")
      .sort((a, b) => b.updated_at - a.updated_at);

    return {
      workspace,
      callerRole: role,
      members: filteredMembers,
    };
  },
});

export const renameWorkspace = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    name: v.string(),
  },
  handler: async (ctx, { workspaceId, name }) => {
    await requireWorkspaceRole(ctx, workspaceId, "owner");
    const trimmed = name.trim();
    if (!trimmed) throw new Error("Workspace name cannot be empty.");
    if (trimmed.length > 80) throw new Error("Workspace name must be 80 characters or fewer.");
    await ctx.db.patch(workspaceId, { name: trimmed });
  },
});

/**
 * Adds an email to the workspace whitelist (or updates its role / reactivates it).
 */
export const addOrUpdateWhitelistMember = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    email: v.string(),
    role: v.union(v.literal("editor"), v.literal("viewer")),
  },
  handler: async (ctx, { workspaceId, email, role }) => {
    const { user, workspace } = await requireWorkspaceRole(ctx, workspaceId, "owner");
    const normalized = normalizeEmail(email);

    if (!EMAIL_REGEX.test(normalized)) {
      throw new Error("Please enter a valid email address.");
    }
    if (normalized === normalizeEmail(workspace.owner_email) || normalized === user.email) {
      throw new Error("You are already the owner of this workspace.");
    }

    const now = Date.now();
    const existing = await ctx.db
      .query("workspace_members")
      .withIndex("by_workspace_email", (q) =>
        q.eq("workspace_id", workspaceId).eq("email", normalized)
      )
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        role,
        status: "active",
        invited_by: user.subject,
        updated_at: now,
      });
      return existing._id;
    }

    return await ctx.db.insert("workspace_members", {
      workspace_id: workspaceId,
      email: normalized,
      role,
      status: "active",
      invited_by: user.subject,
      invited_at: now,
      updated_at: now,
    });
  },
});

export const revokeWhitelistMember = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    memberId: v.id("workspace_members"),
  },
  handler: async (ctx, { workspaceId, memberId }) => {
    await requireWorkspaceRole(ctx, workspaceId, "owner");
    const member = await ctx.db.get(memberId);
    if (!member || member.workspace_id !== workspaceId) {
      throw new Error("Whitelist entry not found in this workspace.");
    }
    if (member.role === "owner") {
      throw new Error("Cannot revoke the workspace owner.");
    }
    await ctx.db.patch(memberId, {
      status: "revoked",
      updated_at: Date.now(),
    });
  },
});

export const removeWhitelistMember = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    memberId: v.id("workspace_members"),
  },
  handler: async (ctx, { workspaceId, memberId }) => {
    await requireWorkspaceRole(ctx, workspaceId, "owner");
    const member = await ctx.db.get(memberId);
    if (!member || member.workspace_id !== workspaceId) {
      throw new Error("Whitelist entry not found in this workspace.");
    }
    if (member.role === "owner") {
      throw new Error("Cannot remove the workspace owner.");
    }
    await ctx.db.delete(memberId);
  },
});

/**
 * Exports all records belonging to an owned workspace for data portability (GDPR Art. 20).
 */
export const exportWorkspaceData = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    const { workspace } = await requireWorkspaceRole(ctx, workspaceId, "owner");

    const [
      organizations,
      persons,
      opportunities,
      applications,
      programs,
      grad_applications,
      documents,
      deadline_events,
      test_preps,
      notes,
      userSettings,
      scholarships,
      recommender_messages,
      essay_drafts,
      workspace_members,
    ] = await Promise.all([
      ctx.db.query("organizations").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("persons").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("opportunities").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("applications").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("programs").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("grad_applications").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("documents").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("deadline_events").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("test_preps").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("notes").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("userSettings").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("scholarships").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("recommender_messages").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("essay_drafts").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("workspace_members").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
    ]);

    return {
      exported_at: new Date().toISOString(),
      policy_version: CURRENT_POLICY_VERSION,
      workspace,
      userSettings,
      organizations,
      persons,
      programs,
      grad_applications,
      opportunities,
      applications,
      documents,
      deadline_events,
      test_preps,
      notes,
      scholarships,
      recommender_messages,
      essay_drafts,
      workspace_members,
    };
  },
});

function redactPiiText(value?: string | null): string | undefined {
  if (!value) return value ?? undefined;
  return value
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[REDACTED EMAIL]")
    .replace(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/g, "[REDACTED PHONE]");
}

/**
 * Exports a complete copy of all workspace records with PII, credentials,
 * storage URLs, tokens, and collaborator emails redacted for safe external sharing.
 */
export const exportRedactedWorkspaceData = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    const { workspace } = await requireWorkspaceRole(ctx, workspaceId, "owner");

    const [
      organizations,
      persons,
      opportunities,
      applications,
      programs,
      grad_applications,
      documents,
      deadline_events,
      test_preps,
      notes,
      userSettings,
      scholarships,
      recommender_messages,
      essay_drafts,
      workspace_members,
    ] = await Promise.all([
      ctx.db.query("organizations").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("persons").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("opportunities").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("applications").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("programs").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("grad_applications").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("documents").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("deadline_events").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("test_preps").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("notes").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("userSettings").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("scholarships").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("recommender_messages").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("essay_drafts").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("workspace_members").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
    ]);

    return {
      exported_at: new Date().toISOString(),
      redacted: true,
      policy_version: CURRENT_POLICY_VERSION,
      workspace: {
        name: "Redacted Launchpad Workspace",
        created_at: workspace.created_at,
      },
      userSettings: userSettings.map((s) => ({
        full_name: "[REDACTED NAME]",
        email: s.email ? "[REDACTED EMAIL]" : undefined,
        phone: s.phone ? "[REDACTED PHONE]" : undefined,
        profile_keywords: s.profile_keywords,
        research_interests: redactPiiText(s.research_interests),
      })),
      organizations: organizations.map((o) => ({
        id: o._id,
        name: o.name,
        type: o.type,
        location: o.location,
        website: o.website,
        qs_ranking: o.qs_ranking,
      })),
      persons: persons.map((p) => ({
        id: p._id,
        name: p.name,
        role: p.role,
        organization_id: p.organization_id,
        email: "[REDACTED EMAIL]",
        linkedin_url: p.linkedin_url ? "[REDACTED URL]" : undefined,
        relationship_type: p.relationship_type,
        research_areas: p.research_areas,
        notes: redactPiiText(p.notes) || "",
        last_contacted_at: p.last_contacted_at,
        follow_up_at: p.follow_up_at,
        fit_score: p.fit_score,
        fit_rationale: redactPiiText(p.fit_rationale),
        profile_url: p.profile_url,
        portal_token: p.portal_token ? "[REDACTED TOKEN]" : undefined,
        recommender_packet_notes: redactPiiText(p.recommender_packet_notes),
      })),
      programs: programs.map((p) => ({
        id: p._id,
        university: p.university,
        program_name: p.program_name,
        department: p.department,
        degree_type: p.degree_type,
        tier: p.tier,
        preference_rank: p.preference_rank,
        funding_type: p.funding_type,
        application_opening_date: p.application_opening_date,
        application_deadline: p.application_deadline,
        scholarship_deadline: p.scholarship_deadline,
        rolling_admissions: p.rolling_admissions,
        has_biyearly_intake: p.has_biyearly_intake,
        primary_intake_term: p.primary_intake_term,
        secondary_intake_term: p.secondary_intake_term,
        secondary_intake_deadline: p.secondary_intake_deadline,
        secondary_scholarship_deadline: p.secondary_scholarship_deadline,
        target_intake: p.target_intake,
        website: p.website,
        portal_url: p.portal_url,
        portal_username: p.portal_username ? "[REDACTED USERNAME]" : undefined,
        status: p.status,
        fit_score: p.fit_score,
        requirements: p.requirements,
        sop_prompts: p.sop_prompts,
        requirements_checklist: p.requirements_checklist,
        application_fee: p.application_fee,
        course_fee: p.course_fee,
        decision_log: p.decision_log.map((d) => ({
          ...d,
          reason: redactPiiText(d.reason) || "",
        })),
      })),
      grad_applications: grad_applications.map((g) => ({
        id: g._id,
        program_id: g.program_id,
        status: g.status,
        required_docs_checklist: g.required_docs_checklist,
        test_scores_required: g.test_scores_required,
        submitted_at: g.submitted_at,
        decision_at: g.decision_at,
        outcome: g.outcome,
        funding_offer_notes: redactPiiText(g.funding_offer_notes),
        lor_status: g.lor_status.map((l) => ({
          recommender_id: l.recommender_id,
          status: l.status,
          submission_channel: l.submission_channel,
          submitted_at: l.submitted_at,
          letter_focus_points: redactPiiText(l.letter_focus_points),
          recommender_note: l.recommender_note ? "[REDACTED]" : undefined,
        })),
      })),
      opportunities: opportunities.map((o) => ({
        id: o._id,
        title: o.title,
        organization_id: o.organization_id,
        type: o.type,
        source: o.source,
        posted_date: o.posted_date,
        application_deadline: o.application_deadline,
        department: o.department,
        website: o.website,
        jd_text: redactPiiText(o.jd_text) || "",
        status: o.status,
        preference_rank: o.preference_rank,
        fit_score: o.fit_score,
        fit_rationale: redactPiiText(o.fit_rationale),
      })),
      applications: applications.map((a) => ({
        id: a._id,
        opportunity_id: a.opportunity_id,
        status: a.status,
        submitted_at: a.submitted_at,
        applied_at: a.applied_at,
        decision_date: a.decision_date,
        follow_up_date: a.follow_up_date,
        oa_date: a.oa_date,
        outcome: a.outcome,
        follow_up_notes: redactPiiText(a.follow_up_notes),
        checklist: a.checklist,
        outreach_log: a.outreach_log.map((e) => ({
          ...e,
          summary: redactPiiText(e.summary) || "",
        })),
      })),
      documents: documents.map((d) => ({
        id: d._id,
        type: d.type,
        target_type: d.target_type,
        version: d.version,
        file_url: "[REDACTED FILE URL]",
        diff_summary: redactPiiText(d.diff_summary),
        created_at: d.created_at,
      })),
      deadline_events: deadline_events.map((e) => ({
        linked_entity_type: e.linked_entity_type,
        date: e.date,
        label: redactPiiText(e.label) || "",
        urgency_score: e.urgency_score,
        track: e.track,
      })),
      test_preps: test_preps.map((t) => ({
        test_type: t.test_type,
        title: t.title,
        category: t.category,
        status: t.status,
        target_date: t.target_date,
        score_target: t.score_target,
        actual_score: t.actual_score,
        score_breakdown: t.score_breakdown,
        registration_number: t.registration_number ? "[REDACTED]" : undefined,
        test_center: t.test_center ? "[REDACTED]" : undefined,
        portal_url: t.portal_url ? "[REDACTED]" : undefined,
        notes: redactPiiText(t.notes),
        practice_log: t.practice_log.map((p) => ({
          ...p,
          notes: redactPiiText(p.notes),
        })),
      })),
      notes: notes.map((n) => ({
        track: n.track,
        type: n.type,
        content: redactPiiText(n.content) || "",
      })),
      scholarships: scholarships.map((s) => ({
        name: s.name,
        provider: s.provider,
        amount: s.amount,
        deadline: s.deadline,
        link: s.link,
        status: s.status,
        requirements: redactPiiText(s.requirements),
        notes: redactPiiText(s.notes),
      })),
      essay_drafts: essay_drafts.map((d) => ({
        id: d._id,
        program_id: d.program_id,
        title: d.title,
        essay_type: d.essay_type,
        prompt_text: redactPiiText(d.prompt_text),
        word_limit: d.word_limit,
        target_word_count: d.target_word_count,
        mode: d.mode,
        status: d.status,
        version: d.version,
        google_doc_url: d.google_doc_url ? "[REDACTED URL]" : undefined,
        sections: d.sections.map((sec) => ({
          ...sec,
          notes: redactPiiText(sec.notes),
          content: redactPiiText(sec.content) || "",
        })),
        content: redactPiiText(d.content) || "",
      })),
      recommender_messages_summary: {
        total_messages: recommender_messages.length,
        redacted: true,
      },
      collaborators_summary: {
        active_members: workspace_members.filter((m) => m.status === "active").length,
        redacted: true,
      },
    };
  },
});

/**
 * Permanently deletes an owned workspace (and optionally all owned workspaces +
 * shared memberships when deleting the entire user account).
 */
export const deleteOwnedWorkspace = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    deleteAccount: v.optional(v.boolean()),
  },
  handler: async (ctx, { workspaceId, deleteAccount }) => {
    const { user } = await requireWorkspaceRole(ctx, workspaceId, "owner");

    let deletedRecords = 0;

    if (deleteAccount) {
      const ownedBySubject = await ctx.db
        .query("workspaces")
        .withIndex("by_owner_user", (q) => q.eq("owner_user_id", user.subject))
        .collect();
      const ownedByEmail = user.email
        ? await ctx.db
            .query("workspaces")
            .withIndex("by_owner_email", (q) => q.eq("owner_email", user.email))
            .collect()
        : [];

      const ownedMap = new Map<string, Id<"workspaces">>();
      ownedMap.set(String(workspaceId), workspaceId);
      for (const ws of [...ownedBySubject, ...ownedByEmail]) {
        ownedMap.set(String(ws._id), ws._id);
      }

      for (const wsId of ownedMap.values()) {
        deletedRecords += await purgeWorkspaceAndData(ctx, wsId);
      }

      // Remove caller's memberships in any other shared workspaces
      const byUserMemberships = await ctx.db
        .query("workspace_members")
        .withIndex("by_user", (q) => q.eq("user_id", user.subject))
        .collect();
      const byEmailMemberships = user.email
        ? await ctx.db
            .query("workspace_members")
            .withIndex("by_email", (q) => q.eq("email", user.email))
            .collect()
        : [];

      const memberIds = new Set<Id<"workspace_members">>();
      for (const m of [...byUserMemberships, ...byEmailMemberships]) {
        memberIds.add(m._id);
      }
      for (const memberId of memberIds) {
        const existing = await ctx.db.get(memberId);
        if (existing) {
          await ctx.db.delete(memberId);
          deletedRecords++;
        }
      }
    } else {
      deletedRecords = await purgeWorkspaceAndData(ctx, workspaceId);
    }

    return { ok: true, deletedRecords };
  },
});
