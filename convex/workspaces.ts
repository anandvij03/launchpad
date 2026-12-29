import { contactFields } from "./contactFields";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import {
  normalizeEmail,
  requireAuthenticatedIdentity,
  requireWorkspaceRole,
  resolveTargetWorkspace,
  resolveWorkspaceOwnerName,
  type WorkspaceRole,
} from "./authHelpers";

import {
  deleteDocumentsAndUnreferencedBlobs,
  markStorageUploadAttached,
  requireWorkspaceStorageUpload,
} from "./documentHelpers";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const CURRENT_POLICY_VERSION = "2026-12-11";
export const ARCHIVE_SCHEMA_VERSION = 1;
const RECENT_AUTH_MAX_AGE_MS = 15 * 60 * 1000;

const WORKSPACE_SCOPED_TABLES = [
  "organizations",
  "persons",
  "opportunities",
  "applications",
  "programs",
  "grad_applications",
  "deadline_events",
  "test_preps",
  "notes",
  "userSettings",
  "scholarships",
  "recommender_messages",
  "essay_drafts",
  "workspace_ai_settings",
  "recommender_document_shares",
  "upload_tickets",
] as const;

async function purgeWorkspaceAndData(ctx: MutationCtx, workspaceId: Id<"workspaces">) {
  const docs = await ctx.db
    .query("documents")
    .withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId))
    .collect();

  const { deletedCount } = await deleteDocumentsAndUnreferencedBlobs(ctx, {
    workspaceId,
    documents: docs,
  });

  // Clean up any unattached storage uploads that belong to this workspace
  const workspaceUploads = await ctx.db
    .query("storage_uploads")
    .withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId))
    .collect();
  for (const upload of workspaceUploads) {
    const stillReferencedGlobally = await ctx.db
      .query("documents")
      .withIndex("by_storage_id", (q) => q.eq("storage_id", upload.storage_id))
      .first();
    await ctx.db.delete(upload._id);
    if (!stillReferencedGlobally) {
      await ctx.storage.delete(upload.storage_id).catch(() => {});
    }
  }

  let deletedRecords = deletedCount;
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

    let personalWorkspace = await ctx.db
      .query("workspaces")
      .withIndex("by_owner_user", (q) => q.eq("owner_user_id", user.subject))
      .first();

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

    if (user.emailVerified) {
      const emailInvites = await ctx.db
        .query("workspace_members")
        .withIndex("by_email", (q) => q.eq("email", user.email))
        .collect();

      for (const invite of emailInvites) {
        if (invite.status === "active" && !invite.user_id && invite.role !== "owner" &&
            (invite.invite_expires_at ?? 0) > now) {
          await ctx.db.patch(invite._id, {
            user_id: user.subject,
            invite_expires_at: undefined,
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
        owner_display_name: string;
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
      const ownerDisplayName = await resolveWorkspaceOwnerName(ctx, ws);
      workspaceMap.set(String(ws._id), {
        _id: ws._id,
        name: ws.name,
        owner_display_name: ownerDisplayName,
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

    const memberRows = await ctx.db
      .query("workspace_members")
      .withIndex("by_user", (q) => q.eq("user_id", user.subject))
      .collect();

    for (const row of memberRows) {
      if (row.status !== "active") continue;
      const ws = await ctx.db.get(row.workspace_id);
      if (!ws) continue;

      if (row.role === "owner") continue;
      const existing = workspaceMap.get(String(ws._id));
      if (!existing || (existing.role === "viewer" && row.role === "editor")) {
        const ownerDisplayName = await resolveWorkspaceOwnerName(ctx, ws);
        workspaceMap.set(String(ws._id), {
          _id: ws._id,
          name: ws.name,
          owner_display_name: ownerDisplayName,
          owner_user_id: ws.owner_user_id,
          owner_email: ws.owner_email,
          owner_username: ws.owner_username,
          role: row.role,
          isPersonal: false,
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
    advisor_type: v.optional(
      v.union(
        v.literal("admissions_counselor"),
        v.literal("job_agent"),
        v.literal("career_counselor"),
        v.literal("collaborator")
      )
    ),
  },
  handler: async (ctx, { workspaceId, email, role, advisor_type }) => {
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

    const expiresAt = now + 7 * 24 * 60 * 60 * 1000;
    if (existing) {
      if (existing.role === "owner") throw new Error("Cannot modify the workspace owner.");
      await ctx.db.patch(existing._id, {
        role,
        ...(advisor_type !== undefined ? { advisor_type } : {}),
        status: "active",
        ...(existing.user_id ? {} : { invited_at: now, invite_expires_at: expiresAt }),
        invited_by: user.subject,
        updated_at: now,
      });
      return existing._id;
    }

    return await ctx.db.insert("workspace_members", {
      workspace_id: workspaceId,
      email: normalized,
      role,
      ...(advisor_type !== undefined ? { advisor_type } : {}),
      status: "active",
      invited_by: user.subject,
      invited_at: now,
      invite_expires_at: expiresAt,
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

    const hydratedDocuments = await Promise.all(
      documents.map(async (d) => {
        if (!d.storage_id) return d;
        const freshUrl = await ctx.storage.getUrl(d.storage_id);
        return {
          ...d,
          file_url: freshUrl || d.file_url,
        };
      })
    );

    return {
      schema_version: ARCHIVE_SCHEMA_VERSION,
      exported_at: new Date().toISOString(),
      policy_version: CURRENT_POLICY_VERSION,
      workspace,
      userSettings,
      organizations,
      persons: persons.map(contactFields),
      programs,
      grad_applications,
      opportunities,
      applications,
      documents: hydratedDocuments,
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

function stripSystemFields(doc: Record<string, any>): any {
  const { _id, _creationTime, workspace_id, ...rest } = doc;
  void _id;
  void _creationTime;
  void workspace_id;
  return rest;
}

/**
 * Safely imports a full (unredacted) workspace JSON archive into the caller's
 * owned workspace, remapping all internal Convex IDs and deduplicating existing records.
 */
export const importWorkspaceData = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    payload: v.any(),
    reloadedBlobs: v.optional(
      v.array(
        v.object({
          old_doc_id: v.string(),
          storage_id: v.id("_storage"),
        })
      )
    ),
  },
  handler: async (ctx, { workspaceId, payload, reloadedBlobs }) => {
    await requireWorkspaceRole(ctx, workspaceId, "owner");

    if (!payload || typeof payload !== "object") {
      throw new Error("Invalid archive format: expected a JSON object.");
    }
    if (payload.redacted === true) {
      throw new Error(
        "Redacted exports cannot be imported because emails, tokens, and file URLs are scrubbed. Export a Full Personal Archive (Unredacted JSON) instead."
      );
    }
    if (
      payload.schema_version !== undefined &&
      payload.schema_version !== ARCHIVE_SCHEMA_VERSION
    ) {
      throw new Error(
        `Unsupported archive schema version (${String(payload.schema_version)}). Expected version ${ARCHIVE_SCHEMA_VERSION}.`
      );
    }

    const blobMap = new Map<string, Id<"_storage">>();
    for (const item of reloadedBlobs || []) {
      await requireWorkspaceStorageUpload(ctx, workspaceId, item.storage_id);
      blobMap.set(item.old_doc_id, item.storage_id);
    }

    const idMap = new Map<string, string>();
    const mapId = (oldId?: string | null): any => {
      if (!oldId) return undefined;
      return idMap.get(String(oldId));
    };
    const mapIdArray = (arr?: string[] | null): any[] => {
      if (!Array.isArray(arr)) return [];
      return arr
        .map((id) => idMap.get(String(id)))
        .filter((mapped): mapped is string => Boolean(mapped));
    };

    const stats: Record<string, { inserted: number; skipped: number }> = {};
    const bump = (table: string, kind: "inserted" | "skipped") => {
      if (!stats[table]) stats[table] = { inserted: 0, skipped: 0 };
      stats[table][kind]++;
    };

    // Load existing records in target workspace for idempotent deduplication
    const [
      existingSettings,
      existingOrgs,
      existingPersons,
      existingPrograms,
      existingOpps,
      existingApps,
      existingGradApps,
      existingDocs,
      existingTests,
      existingDeadlines,
      existingNotes,
      existingScholarships,
      existingEssays,
    ] = await Promise.all([
      ctx.db.query("userSettings").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("organizations").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("persons").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("programs").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("opportunities").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("applications").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("grad_applications").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("documents").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("test_preps").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("deadline_events").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("notes").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("scholarships").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
      ctx.db.query("essay_drafts").withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId)).collect(),
    ]);

    // 1. userSettings
    const incomingSettings = Array.isArray(payload.userSettings) ? payload.userSettings : [];
    for (const s of incomingSettings) {
      const clean = stripSystemFields(s);
      if (existingSettings.length > 0) {
        const current = existingSettings[0];
        const mergedKeywords = Array.from(
          new Set([...(current.profile_keywords || []), ...(clean.profile_keywords || [])])
        );
        await ctx.db.patch(current._id, {
          full_name: current.full_name || clean.full_name,
          email: current.email || clean.email,
          phone: current.phone || clean.phone,
          profile_keywords: mergedKeywords,
          research_interests: current.research_interests || clean.research_interests,
        });
        bump("userSettings", "skipped");
      } else {
        await ctx.db.insert("userSettings", {
          ...clean,
          profile_keywords: Array.isArray(clean.profile_keywords) ? clean.profile_keywords : [],
          workspace_id: workspaceId,
        });
        bump("userSettings", "inserted");
      }
    }

    // 2. organizations
    const orgLookup = new Map<string, Id<"organizations">>();
    for (const o of existingOrgs) {
      orgLookup.set(`${o.name.trim().toLowerCase()}|${o.type}`, o._id);
    }
    const incomingOrgs = Array.isArray(payload.organizations) ? payload.organizations : [];
    for (const o of incomingOrgs) {
      const oldId = String(o._id || o.id || "");
      const key = `${String(o.name || "").trim().toLowerCase()}|${o.type || "university"}`;
      const matched = orgLookup.get(key);
      if (matched) {
        if (oldId) idMap.set(oldId, matched);
        bump("organizations", "skipped");
        continue;
      }
      const clean = stripSystemFields(o);
      const newId = await ctx.db.insert("organizations", {
        ...clean,
        workspace_id: workspaceId,
      });
      orgLookup.set(key, newId);
      if (oldId) idMap.set(oldId, newId);
      bump("organizations", "inserted");
    }

    // 3. persons (defer linked_opportunity_ids / linked_program_ids until those tables are inserted)
    const personLookup = new Map<string, Id<"persons">>();
    for (const p of existingPersons) {
      personLookup.set(`${p.name.trim().toLowerCase()}|${normalizeEmail(p.email)}`, p._id);
    }
    const incomingPersons = Array.isArray(payload.persons) ? payload.persons : [];
    const deferredPersonLinks: Array<{
      newId: Id<"persons">;
      oldOppIds?: string[];
      oldProgIds?: string[];
    }> = [];

    for (const p of incomingPersons) {
      const oldId = String(p._id || p.id || "");
      const key = `${String(p.name || "").trim().toLowerCase()}|${normalizeEmail(p.email)}`;
      const matched = personLookup.get(key);
      if (matched) {
        if (oldId) idMap.set(oldId, matched);
        bump("persons", "skipped");
        continue;
      }
      const remappedOrgId = mapId(p.organization_id) || Array.from(orgLookup.values())[0];
      if (!remappedOrgId) {
        bump("persons", "skipped");
        continue;
      }

      const clean = stripSystemFields(p);
      const newId = await ctx.db.insert("persons", {
        ...clean,
        organization_id: remappedOrgId,
        portal_token: undefined,
        portal_digest: undefined,
        portal_token_created_at: undefined,
        portal_expires_at: undefined,
        portal_enabled: false,
        linked_opportunity_ids: undefined,
        linked_program_ids: undefined,
        workspace_id: workspaceId,
      });
      personLookup.set(key, newId);
      if (oldId) idMap.set(oldId, newId);
      deferredPersonLinks.push({
        newId,
        oldOppIds: p.linked_opportunity_ids,
        oldProgIds: p.linked_program_ids,
      });
      bump("persons", "inserted");
    }

    // 4. programs
    const programLookup = new Map<string, Id<"programs">>();
    for (const prog of existingPrograms) {
      programLookup.set(
        `${prog.university.trim().toLowerCase()}|${prog.department.trim().toLowerCase()}|${prog.degree_type.trim().toLowerCase()}`,
        prog._id
      );
    }
    const incomingPrograms = Array.isArray(payload.programs) ? payload.programs : [];
    for (const prog of incomingPrograms) {
      const oldId = String(prog._id || prog.id || "");
      const key = `${String(prog.university || "").trim().toLowerCase()}|${String(prog.department || "").trim().toLowerCase()}|${String(prog.degree_type || "").trim().toLowerCase()}`;
      const matched = programLookup.get(key);
      if (matched) {
        if (oldId) idMap.set(oldId, matched);
        bump("programs", "skipped");
        continue;
      }
      const remappedOrgId = mapId(prog.organization_id) || Array.from(orgLookup.values())[0];
      if (!remappedOrgId) {
        bump("programs", "skipped");
        continue;
      }
      const clean = stripSystemFields(prog);
      const newId = await ctx.db.insert("programs", {
        ...clean,
        organization_id: remappedOrgId,
        advisor_ids: mapIdArray(prog.advisor_ids),
        workspace_id: workspaceId,
      });
      programLookup.set(key, newId);
      if (oldId) idMap.set(oldId, newId);
      bump("programs", "inserted");
    }

    // 5. opportunities (defer application_id until applications are created)
    const oppLookup = new Map<string, Id<"opportunities">>();
    for (const opp of existingOpps) {
      oppLookup.set(
        `${opp.title.trim().toLowerCase()}|${opp.organization_id}|${opp.type}`,
        opp._id
      );
    }
    const incomingOpps = Array.isArray(payload.opportunities) ? payload.opportunities : [];
    const deferredOppApp: Array<{ newId: Id<"opportunities">; oldAppId?: string }> = [];

    for (const opp of incomingOpps) {
      const oldId = String(opp._id || opp.id || "");
      const remappedOrgId = mapId(opp.organization_id) || Array.from(orgLookup.values())[0];
      if (!remappedOrgId) {
        bump("opportunities", "skipped");
        continue;
      }
      const key = `${String(opp.title || "").trim().toLowerCase()}|${remappedOrgId}|${opp.type || "internship"}`;
      const matched = oppLookup.get(key);
      if (matched) {
        if (oldId) idMap.set(oldId, matched);
        bump("opportunities", "skipped");
        continue;
      }
      const clean = stripSystemFields(opp);
      const newId = await ctx.db.insert("opportunities", {
        ...clean,
        organization_id: remappedOrgId,
        primary_contact_id: mapId(opp.primary_contact_id),
        application_id: undefined,
        workspace_id: workspaceId,
      });
      oppLookup.set(key, newId);
      if (oldId) idMap.set(oldId, newId);
      if (opp.application_id) {
        deferredOppApp.push({ newId, oldAppId: String(opp.application_id) });
      }
      bump("opportunities", "inserted");
    }

    // 6. documents (remap target_id & attach re-uploaded storage blob if provided)
    const docLookup = new Set<string>();
    for (const doc of existingDocs) {
      docLookup.add(`${doc.type}|${doc.target_type}|${doc.target_id || ""}|${doc.version}|${doc.created_at}`);
    }
    const incomingDocs = Array.isArray(payload.documents) ? payload.documents : [];
    for (const doc of incomingDocs) {
      const oldId = String(doc._id || doc.id || "");
      const remappedTargetId =
        doc.target_type === "master_template" ? undefined : mapId(doc.target_id);
      if (doc.target_type !== "master_template" && !remappedTargetId) {
        bump("documents", "skipped");
        continue;
      }
      const dedupKey = `${doc.type}|${doc.target_type}|${remappedTargetId || ""}|${doc.version}|${doc.created_at}`;
      if (docLookup.has(dedupKey)) {
        bump("documents", "skipped");
        continue;
      }
      const reuploadedStorageId = oldId ? blobMap.get(oldId) : undefined;
      const reuploadedUrl = reuploadedStorageId
        ? await ctx.storage.getUrl(reuploadedStorageId)
        : null;
      if (reuploadedStorageId) {
        await markStorageUploadAttached(ctx, workspaceId, reuploadedStorageId);
      }
      const clean = stripSystemFields(doc);
      const newId = await ctx.db.insert("documents", {
        ...clean,
        target_id: remappedTargetId,
        storage_id: reuploadedStorageId,
        file_url: reuploadedUrl || doc.file_url || "",
        shared_with_recommenders: undefined,
        workspace_id: workspaceId,
      });
      docLookup.add(dedupKey);
      if (oldId) idMap.set(oldId, newId);
      bump("documents", "inserted");
    }

    // 7. applications
    const existingAppOpps = new Set(existingApps.map((a) => String(a.opportunity_id)));
    const incomingApps = Array.isArray(payload.applications) ? payload.applications : [];
    for (const app of incomingApps) {
      const oldId = String(app._id || app.id || "");
      const remappedOppId = mapId(app.opportunity_id);
      if (!remappedOppId || existingAppOpps.has(String(remappedOppId))) {
        bump("applications", "skipped");
        continue;
      }
      const clean = stripSystemFields(app);
      const remappedLor = Array.isArray(app.lor_status)
        ? app.lor_status
            .map((l: any) => {
              const recId = mapId(l.recommender_id);
              return recId ? { ...l, recommender_id: recId } : null;
            })
            .filter(Boolean)
        : undefined;
      const newId = await ctx.db.insert("applications", {
        ...clean,
        opportunity_id: remappedOppId,
        document_ids: mapIdArray(app.document_ids),
        ...(remappedLor ? { lor_status: remappedLor } : {}),
        workspace_id: workspaceId,
      });
      existingAppOpps.add(String(remappedOppId));
      if (oldId) idMap.set(oldId, newId);
      bump("applications", "inserted");
    }

    // Back-patch opportunities.application_id
    for (const entry of deferredOppApp) {
      const remappedAppId = mapId(entry.oldAppId);
      if (remappedAppId) {
        await ctx.db.patch(entry.newId, { application_id: remappedAppId });
      }
    }

    // Back-patch persons.linked_opportunity_ids & linked_program_ids
    for (const entry of deferredPersonLinks) {
      const linkedOpps = mapIdArray(entry.oldOppIds);
      const linkedProgs = mapIdArray(entry.oldProgIds);
      if (linkedOpps.length > 0 || linkedProgs.length > 0) {
        await ctx.db.patch(entry.newId, {
          ...(linkedOpps.length > 0 ? { linked_opportunity_ids: linkedOpps } : {}),
          ...(linkedProgs.length > 0 ? { linked_program_ids: linkedProgs } : {}),
        });
      }
    }

    // 8. grad_applications
    const existingGradProgs = new Set(existingGradApps.map((g) => String(g.program_id)));
    const incomingGradApps = Array.isArray(payload.grad_applications) ? payload.grad_applications : [];
    for (const ga of incomingGradApps) {
      const oldId = String(ga._id || ga.id || "");
      const remappedProgId = mapId(ga.program_id);
      if (!remappedProgId || existingGradProgs.has(String(remappedProgId))) {
        bump("grad_applications", "skipped");
        continue;
      }
      const clean = stripSystemFields(ga);
      const remappedLor = (Array.isArray(ga.lor_status) ? ga.lor_status : [])
        .map((l: any) => {
          const recId = mapId(l.recommender_id);
          return recId ? { ...l, recommender_id: recId } : null;
        })
        .filter(Boolean);
      const newId = await ctx.db.insert("grad_applications", {
        ...clean,
        program_id: remappedProgId,
        sop_document_id: mapId(ga.sop_document_id),
        lor_status: remappedLor,
        workspace_id: workspaceId,
      });
      existingGradProgs.add(String(remappedProgId));
      if (oldId) idMap.set(oldId, newId);
      bump("grad_applications", "inserted");
    }

    // 9. test_preps
    const existingTestKeys = new Set(
      existingTests.map((t) => `${t.test_type.trim().toLowerCase()}|${(t.title || "").trim().toLowerCase()}`)
    );
    const incomingTests = Array.isArray(payload.test_preps) ? payload.test_preps : [];
    for (const tp of incomingTests) {
      const oldId = String(tp._id || tp.id || "");
      const key = `${String(tp.test_type || "").trim().toLowerCase()}|${String(tp.title || "").trim().toLowerCase()}`;
      if (existingTestKeys.has(key)) {
        bump("test_preps", "skipped");
        continue;
      }
      const clean = stripSystemFields(tp);
      const newId = await ctx.db.insert("test_preps", {
        ...clean,
        score_sent_programs: tp.score_sent_programs ? mapIdArray(tp.score_sent_programs) : undefined,
        cleared_programs: tp.cleared_programs ? mapIdArray(tp.cleared_programs) : undefined,
        workspace_id: workspaceId,
      });
      existingTestKeys.add(key);
      if (oldId) idMap.set(oldId, newId);
      bump("test_preps", "inserted");
    }

    // 10. deadline_events
    const existingDeadlineKeys = new Set(
      existingDeadlines.map((d) => `${d.linked_entity_type}|${d.linked_entity_id}|${d.date}|${d.label}`)
    );
    const incomingDeadlines = Array.isArray(payload.deadline_events) ? payload.deadline_events : [];
    for (const dl of incomingDeadlines) {
      const remappedEntityId = mapId(dl.linked_entity_id) || String(dl.linked_entity_id || "");
      const key = `${dl.linked_entity_type}|${remappedEntityId}|${dl.date}|${dl.label}`;
      if (existingDeadlineKeys.has(key)) {
        bump("deadline_events", "skipped");
        continue;
      }
      const clean = stripSystemFields(dl);
      await ctx.db.insert("deadline_events", {
        ...clean,
        linked_entity_id: remappedEntityId,
        workspace_id: workspaceId,
      });
      existingDeadlineKeys.add(key);
      bump("deadline_events", "inserted");
    }

    // 11. notes
    const existingNoteKeys = new Set(
      existingNotes.map((n) => `${n.track}|${n.type}|${n.content}`)
    );
    const incomingNotes = Array.isArray(payload.notes) ? payload.notes : [];
    for (const note of incomingNotes) {
      const key = `${note.track}|${note.type}|${note.content}`;
      if (existingNoteKeys.has(key)) {
        bump("notes", "skipped");
        continue;
      }
      const clean = stripSystemFields(note);
      await ctx.db.insert("notes", {
        ...clean,
        opportunity_id: mapId(note.opportunity_id),
        program_id: mapId(note.program_id),
        workspace_id: workspaceId,
      });
      existingNoteKeys.add(key);
      bump("notes", "inserted");
    }

    // 12. scholarships
    const existingScholarshipKeys = new Set(
      existingScholarships.map((s) => `${s.name.trim().toLowerCase()}|${s.provider.trim().toLowerCase()}`)
    );
    const incomingScholarships = Array.isArray(payload.scholarships) ? payload.scholarships : [];
    for (const sch of incomingScholarships) {
      const key = `${String(sch.name || "").trim().toLowerCase()}|${String(sch.provider || "").trim().toLowerCase()}`;
      if (existingScholarshipKeys.has(key)) {
        bump("scholarships", "skipped");
        continue;
      }
      const clean = stripSystemFields(sch);
      await ctx.db.insert("scholarships", {
        ...clean,
        program_id: mapId(sch.program_id),
        workspace_id: workspaceId,
      });
      existingScholarshipKeys.add(key);
      bump("scholarships", "inserted");
    }

    // 13. essay_drafts
    const existingEssayKeys = new Set(
      existingEssays.map((e) => `${e.title.trim().toLowerCase()}|${e.essay_type}|${e.version}|${e.created_at}`)
    );
    const incomingEssays = Array.isArray(payload.essay_drafts) ? payload.essay_drafts : [];
    for (const draft of incomingEssays) {
      const key = `${String(draft.title || "").trim().toLowerCase()}|${draft.essay_type}|${draft.version}|${draft.created_at}`;
      if (existingEssayKeys.has(key)) {
        bump("essay_drafts", "skipped");
        continue;
      }
      const clean = stripSystemFields(draft);
      await ctx.db.insert("essay_drafts", {
        ...clean,
        program_id: mapId(draft.program_id),
        target_faculty_ids: draft.target_faculty_ids ? mapIdArray(draft.target_faculty_ids) : undefined,
        workspace_id: workspaceId,
      });
      existingEssayKeys.add(key);
      bump("essay_drafts", "inserted");
    }

    // 14. recommender_messages
    const incomingMessages = Array.isArray(payload.recommender_messages)
      ? payload.recommender_messages
      : [];
    for (const msg of incomingMessages) {
      const remappedRecId = mapId(msg.recommender_id);
      if (!remappedRecId) {
        bump("recommender_messages", "skipped");
        continue;
      }
      const clean = stripSystemFields(msg);
      await ctx.db.insert("recommender_messages", {
        ...clean,
        recommender_id: remappedRecId,
        workspace_id: workspaceId,
      });
      bump("recommender_messages", "inserted");
    }

    let totalInserted = 0;
    let totalSkipped = 0;
    for (const s of Object.values(stats)) {
      totalInserted += s.inserted;
      totalSkipped += s.skipped;
    }

    return {
      ok: true,
      totalInserted,
      totalSkipped,
      stats,
    };
  },
});

/**
 * Cleans up staged uploads for an aborted/failed archive import without deleting
 * any blob still referenced by a document record.
 */
export const deleteStagedUploads = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    storageIds: v.array(v.id("_storage")),
  },
  handler: async (ctx, { workspaceId, storageIds }) => {
    await requireWorkspaceRole(ctx, workspaceId, "owner");
    let deleted = 0;
    for (const storageId of storageIds) {
      const uploadGrant = await ctx.db
        .query("storage_uploads")
        .withIndex("by_storage_id", (q) => q.eq("storage_id", storageId))
        .first();
      if (!uploadGrant || uploadGrant.workspace_id !== workspaceId) continue;
      const attached = await ctx.db
        .query("documents")
        .withIndex("by_storage_id", (q) => q.eq("storage_id", storageId))
        .first();
      if (attached) continue;
      await ctx.db.delete(uploadGrant._id);
      await ctx.storage.delete(storageId).catch(() => {});
      deleted++;
    }
    return { deleted };
  },
});

/**
 * Fix #6: Exports a shareable structural summary using an explicit field allowlist.
 * Omits all free text, names, emails, phones, private links, essays, and notes by default.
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
      schema_version: 2,
      export_kind: "shareable_summary",
      exported_at: new Date().toISOString(),
      redacted: true,
      policy_version: CURRENT_POLICY_VERSION,
      workspace: {
        created_at: workspace.created_at,
      },
      profile_summary: {
        keyword_count: userSettings.reduce((acc, s) => acc + s.profile_keywords.length, 0),
        has_research_interests: userSettings.some((s) => Boolean(s.research_interests?.trim())),
      },
      organizations: organizations.map((o) => ({
        id: o._id,
        type: o.type,
        qs_ranking: o.qs_ranking,
      })),
      persons: persons.map((p) => ({
        id: p._id,
        role: p.role,
        organization_id: p.organization_id,
        relationship_type: p.relationship_type,
        fit_score: p.fit_score,
        last_contacted_at: p.last_contacted_at,
        follow_up_at: p.follow_up_at,
      })),
      programs: programs.map((p) => ({
        id: p._id,
        organization_id: p.organization_id,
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
        status: p.status,
        fit_score: p.fit_score,
        application_fee: p.application_fee
          ? { amount: p.application_fee.amount, currency: p.application_fee.currency }
          : undefined,
        course_fee: p.course_fee
          ? { amount: p.course_fee.amount, currency: p.course_fee.currency }
          : undefined,
        checklist_completed: (p.requirements_checklist || []).filter((c) => c.done).length,
        checklist_total: (p.requirements_checklist || []).length,
        decision_log_count: p.decision_log.length,
        sop_prompt_count: (p.sop_prompts || []).length,
      })),
      grad_applications: grad_applications.map((g) => ({
        id: g._id,
        program_id: g.program_id,
        status: g.status,
        test_scores_required: g.test_scores_required,
        submitted_at: g.submitted_at,
        decision_at: g.decision_at,
        outcome: g.outcome,
        checklist_completed: g.required_docs_checklist.filter((c) => c.done).length,
        checklist_total: g.required_docs_checklist.length,
        lor_summary: g.lor_status.map((l) => ({
          status: l.status,
          submission_channel: l.submission_channel,
          submitted_at: l.submitted_at,
        })),
      })),
      opportunities: opportunities.map((o) => ({
        id: o._id,
        organization_id: o.organization_id,
        type: o.type,
        source: o.source,
        posted_date: o.posted_date,
        application_deadline: o.application_deadline,
        status: o.status,
        preference_rank: o.preference_rank,
        fit_score: o.fit_score,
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
        checklist_completed: (a.checklist || []).filter((c) => c.done).length,
        checklist_total: (a.checklist || []).length,
        outreach_count: a.outreach_log.length,
      })),
      documents: documents.map((d) => ({
        id: d._id,
        type: d.type,
        target_type: d.target_type,
        version: d.version,
        created_at: d.created_at,
      })),
      deadline_events: deadline_events.map((e) => ({
        linked_entity_type: e.linked_entity_type,
        date: e.date,
        urgency_score: e.urgency_score,
        track: e.track,
      })),
      test_preps: test_preps.map((t) => ({
        test_type: t.test_type,
        category: t.category,
        status: t.status,
        target_date: t.target_date,
        score_target: t.score_target,
        actual_score: t.actual_score,
        practice_session_count: t.practice_log.length,
      })),
      notes_summary: {
        total_notes: notes.length,
        academia_notes: notes.filter((n) => n.track === "masters").length,
        industry_notes: notes.filter((n) => n.track === "8th_sem").length,
      },
      scholarships: scholarships.map((s) => ({
        amount: s.amount,
        deadline: s.deadline,
        status: s.status,
      })),
      essay_drafts: essay_drafts.map((d) => ({
        id: d._id,
        program_id: d.program_id,
        essay_type: d.essay_type,
        word_limit: d.word_limit,
        target_word_count: d.target_word_count,
        mode: d.mode,
        status: d.status,
        version: d.version,
        section_count: d.sections.length,
      })),
      recommender_messages_summary: {
        total_messages: recommender_messages.length,
      },
      collaborators_summary: {
        active_members: workspace_members.filter((m) => m.status === "active").length,
      },
    };
  },
});

/**
 * Fix #8: Stage 1 of resumable account deletion.
 * Persists a server-side deletion job for the caller's WorkOS subject before
 * purging any owned workspaces or memberships (idempotent on retry).
 */
export const startOrResumeAccountDeletion = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireAuthenticatedIdentity(ctx);
    const now = Date.now();

    let job = await ctx.db
      .query("account_deletion_jobs")
      .withIndex("by_user_id", (q) => q.eq("user_id", user.subject))
      .first();

    // Require recent authentication when initiating a new deletion job
    const rawIdentity = (await ctx.auth.getUserIdentity()) as Record<string, unknown> | null;
    const authTimeSec =
      typeof rawIdentity?.auth_time === "number"
        ? rawIdentity.auth_time
        : typeof rawIdentity?.iat === "number"
          ? rawIdentity.iat
          : undefined;
    if (
      !job &&
      authTimeSec !== undefined &&
      now - authTimeSec * 1000 > RECENT_AUTH_MAX_AGE_MS
    ) {
      throw new Error(
        "RECENT_AUTH_REQUIRED: Please sign out and sign back in to confirm account deletion."
      );
    }

    if (!job) {
      const jobId = await ctx.db.insert("account_deletion_jobs", {
        user_id: user.subject,
        status: "pending",
        attempt_count: 1,
        created_at: now,
        updated_at: now,
      });
      job = (await ctx.db.get(jobId))!;
    } else if (job.status !== "completed") {
      await ctx.db.patch(job._id, {
        attempt_count: job.attempt_count + 1,
        last_error: undefined,
        updated_at: now,
      });
    }

    let deletedRecords = 0;
    if (!job.convex_deleted_at) {
      const ownedBySubject = await ctx.db
        .query("workspaces")
        .withIndex("by_owner_user", (q) => q.eq("owner_user_id", user.subject))
        .collect();
      for (const workspace of ownedBySubject) {
        deletedRecords += await purgeWorkspaceAndData(ctx, workspace._id);
      }

      const byUserMemberships = await ctx.db
        .query("workspace_members")
        .withIndex("by_user", (q) => q.eq("user_id", user.subject))
        .collect();
      for (const member of byUserMemberships) {
        await ctx.db.delete(member._id);
        deletedRecords++;
      }

      await ctx.db.patch(job._id, {
        status: "convex_deleted",
        convex_deleted_at: Date.now(),
        updated_at: Date.now(),
      });
    }

    return {
      ok: true,
      jobId: job._id,
      status: job.status === "completed" ? "completed" : "convex_deleted",
      deletedRecords,
    };
  },
});

/**
 * Fix #8: Stage 2 completion marker — records WorkOS deletion confirmation.
 * Idempotent on retry and scoped strictly to the caller's WorkOS subject.
 */
export const completeAccountDeletionJob = mutation({
  args: {
    authProviderDeleted: v.boolean(),
    errorMessage: v.optional(v.string()),
  },
  handler: async (ctx, { authProviderDeleted, errorMessage }) => {
    const user = await requireAuthenticatedIdentity(ctx);
    const now = Date.now();
    const job = await ctx.db
      .query("account_deletion_jobs")
      .withIndex("by_user_id", (q) => q.eq("user_id", user.subject))
      .first();
    if (!job) {
      throw new Error("No active account deletion job found.");
    }
    if (!authProviderDeleted) {
      await ctx.db.patch(job._id, {
        status: "failed",
        last_error: (errorMessage || "Authentication provider deletion failed.").slice(0, 300),
        updated_at: now,
      });
      return { ok: false, status: "failed" as const, jobId: job._id };
    }
    if (!job.convex_deleted_at) {
      throw new Error("Cannot complete account deletion before Convex workspace cleanup finishes.");
    }
    await ctx.db.patch(job._id, {
      status: "completed",
      auth_deleted_at: job.auth_deleted_at ?? now,
      completed_at: job.completed_at ?? now,
      last_error: undefined,
      updated_at: now,
    });
    return { ok: true, status: "completed" as const, jobId: job._id };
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
      for (const workspace of ownedBySubject) {
        deletedRecords += await purgeWorkspaceAndData(ctx, workspace._id);
      }

      // Remove caller's memberships in any other shared workspaces
      const byUserMemberships = await ctx.db
        .query("workspace_members")
        .withIndex("by_user", (q) => q.eq("user_id", user.subject))
        .collect();
      for (const member of byUserMemberships) {
        await ctx.db.delete(member._id);
        deletedRecords++;
      }
    } else {
      deletedRecords = await purgeWorkspaceAndData(ctx, workspaceId);
    }

    return { ok: true, deletedRecords };
  },
});

const ACADEMIA_SUBMITTED_STATUSES = new Set([
  "submitted",
  "interview_additional_requested",
  "decision_received",
]);

const SCHOLARSHIP_SUBMITTED_STATUSES = new Set(["applied", "awarded", "rejected"]);

const INDUSTRY_DRAFT_STATUSES = new Set(["preparing_materials", "identified", "researching"]);

/**
 * Lightweight badge counter query for nav/status headers, avoiding expensive
 * joined org/opportunity payloads.
 */
export const getSubmittedCounts = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");
    const [gradApps, programs, scholarships, applications] = await Promise.all([
      ctx.db
        .query("grad_applications")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
      ctx.db
        .query("programs")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
      ctx.db
        .query("scholarships")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
      ctx.db
        .query("applications")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
    ]);

    const submittedProgramIds = new Set<string>();
    for (const g of gradApps) {
      if (ACADEMIA_SUBMITTED_STATUSES.has(g.status)) {
        submittedProgramIds.add(String(g.program_id));
      }
    }
    for (const p of programs) {
      if (p.status !== "dropped" && ACADEMIA_SUBMITTED_STATUSES.has(p.status)) {
        submittedProgramIds.add(String(p._id));
      }
    }

    const academiaCount = submittedProgramIds.size;
    let scholarshipCount = 0;
    for (const s of scholarships) {
      if (SCHOLARSHIP_SUBMITTED_STATUSES.has(s.status)) {
        scholarshipCount++;
      }
    }
    let industryCount = 0;
    for (const a of applications) {
      if (!INDUSTRY_DRAFT_STATUSES.has(a.status)) {
        industryCount++;
      }
    }

    return {
      academiaCount,
      scholarshipCount,
      industryCount,
      totalCount: academiaCount + scholarshipCount + industryCount,
    };
  },
});
