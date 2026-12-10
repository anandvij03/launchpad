import { QueryCtx, MutationCtx, ActionCtx } from "./_generated/server";
import { Id, Doc } from "./_generated/dataModel";

export type WorkspaceRole = "owner" | "editor" | "viewer";

const ROLE_WEIGHT: Record<WorkspaceRole, number> = {
  viewer: 1,
  editor: 2,
  owner: 3,
};

export interface AuthenticatedUser {
  subject: string;
  email: string;
  name?: string;
  username?: string;
}

export function normalizeEmail(raw?: string | null): string {
  return (raw || "").trim().toLowerCase();
}

/**
 * Verifies the caller has a valid WorkOS AuthKit JWT and returns their normalized identity.
 */
export async function requireAuthenticatedIdentity(
  ctx: QueryCtx | MutationCtx | ActionCtx
): Promise<AuthenticatedUser> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error("Unauthenticated: please sign in to continue.");
  }

  const customClaims = identity as Record<string, unknown>;
  const rawEmail =
    typeof identity.email === "string"
      ? identity.email
      : typeof customClaims["urn:launchpad:email"] === "string"
        ? customClaims["urn:launchpad:email"]
        : typeof customClaims["urn:myapp:email"] === "string"
          ? customClaims["urn:myapp:email"]
          : undefined;
  const rawNameSource =
    typeof identity.name === "string"
      ? identity.name
      : typeof customClaims["urn:launchpad:name"] === "string"
        ? customClaims["urn:launchpad:name"]
        : typeof customClaims["urn:myapp:full_name"] === "string"
          ? customClaims["urn:myapp:full_name"]
          : "";
  const email = normalizeEmail(rawEmail);
  const rawName = rawNameSource.trim();
  const rawUsername = typeof identity.nickname === "string" ? identity.nickname.trim() : "";
  return {
    subject: identity.subject,
    email,
    name: rawName || undefined,
    username: rawUsername || undefined,
  };
}

/**
 * Resolves the caller's highest active role on a specific workspace, or null if unauthorized.
 */
export async function getWorkspaceMembership(
  ctx: QueryCtx | MutationCtx,
  workspaceId: Id<"workspaces">,
  user: AuthenticatedUser
): Promise<{ workspace: Doc<"workspaces">; role: WorkspaceRole } | null> {
  const workspace = await ctx.db.get(workspaceId);
  if (!workspace) return null;

  if (
    workspace.owner_user_id === user.subject ||
    (user.email && normalizeEmail(workspace.owner_email) === user.email)
  ) {
    return { workspace, role: "owner" };
  }

  // Check active membership by user_id first, then by verified primary email
  const workspaceMembers = await ctx.db
    .query("workspace_members")
    .withIndex("by_workspace", (q) => q.eq("workspace_id", workspaceId))
    .collect();

  let bestRole: WorkspaceRole | null = null;
  for (const member of workspaceMembers) {
    if (member.status !== "active") continue;
    const matchesUser = member.user_id && member.user_id === user.subject;
    const matchesEmail = user.email && normalizeEmail(member.email) === user.email;
    if (!matchesUser && !matchesEmail) continue;

    if (!bestRole || ROLE_WEIGHT[member.role] > ROLE_WEIGHT[bestRole]) {
      bestRole = member.role;
    }
  }

  if (!bestRole) return null;
  return { workspace, role: bestRole };
}

/**
 * Enforces that the authenticated caller holds at least `minRole` on `workspaceId`.
 */
export async function requireWorkspaceRole(
  ctx: QueryCtx | MutationCtx,
  workspaceId: Id<"workspaces">,
  minRole: WorkspaceRole
): Promise<{ user: AuthenticatedUser; workspace: Doc<"workspaces">; role: WorkspaceRole }> {
  const user = await requireAuthenticatedIdentity(ctx);
  const access = await getWorkspaceMembership(ctx, workspaceId, user);
  if (!access) {
    throw new Error("Access denied: you are not whitelisted for this workspace.");
  }
  if (ROLE_WEIGHT[access.role] < ROLE_WEIGHT[minRole]) {
    throw new Error(
      `Insufficient permissions: requires ${minRole} access (you have ${access.role}).`
    );
  }
  return { user, workspace: access.workspace, role: access.role };
}

/**
 * Resolves the workspace context for a list/create query or mutation.
 * When `explicitWorkspaceId` is provided, verifies membership/role on that workspace.
 * When omitted, resolves the caller's personal workspace (owner access).
 */
export async function resolveTargetWorkspace(
  ctx: QueryCtx | MutationCtx,
  explicitWorkspaceId: Id<"workspaces"> | undefined,
  minRole: WorkspaceRole
): Promise<{ user: AuthenticatedUser; workspace: Doc<"workspaces">; role: WorkspaceRole }> {
  if (explicitWorkspaceId) {
    return await requireWorkspaceRole(ctx, explicitWorkspaceId, minRole);
  }
  const user = await requireAuthenticatedIdentity(ctx);
  let personal = await ctx.db
    .query("workspaces")
    .withIndex("by_owner_user", (q) => q.eq("owner_user_id", user.subject))
    .first();

  if (!personal && user.email) {
    personal = await ctx.db
      .query("workspaces")
      .withIndex("by_owner_email", (q) => q.eq("owner_email", user.email))
      .first();
  }

  if (!personal) {
    throw new Error("Personal workspace is not initialized yet. Please refresh to initialize.");
  }

  return { user, workspace: personal, role: "owner" };
}

/**
 * Resolves and verifies workspace access for an existing document being read or modified by ID.
 * Prevents cross-workspace IDOR and blocks viewer mutations.
 */
export async function resolveDocumentWorkspace(
  ctx: QueryCtx | MutationCtx,
  docWorkspaceId: Id<"workspaces"> | undefined,
  explicitWorkspaceId: Id<"workspaces"> | undefined,
  minRole: WorkspaceRole
): Promise<{ user: AuthenticatedUser; workspace: Doc<"workspaces">; role: WorkspaceRole }> {
  const effectiveWorkspaceId = docWorkspaceId ?? explicitWorkspaceId;
  if (!effectiveWorkspaceId) {
    throw new Error("Record is missing workspace ownership. Run workspace migration first.");
  }
  if (explicitWorkspaceId && docWorkspaceId && docWorkspaceId !== explicitWorkspaceId) {
    throw new Error("Access denied: record belongs to a different workspace.");
  }
  return await requireWorkspaceRole(ctx, effectiveWorkspaceId, minRole);
}
