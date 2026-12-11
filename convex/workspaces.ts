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
