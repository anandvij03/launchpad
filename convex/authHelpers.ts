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
 * Verifies the caller has a valid Clerk JWT and returns their normalized identity.
 */
export async function requireAuthenticatedIdentity(
  ctx: QueryCtx | MutationCtx | ActionCtx
): Promise<AuthenticatedUser> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error("Unauthenticated: please sign in to continue.");
  }

  const email = normalizeEmail(identity.email);
  return {
    subject: identity.subject,
    email,
    name: typeof identity.name === "string" ? identity.name : undefined,
    username: typeof identity.nickname === "string" ? identity.nickname : undefined,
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
