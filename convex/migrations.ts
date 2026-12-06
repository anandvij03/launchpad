import { internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { normalizeEmail } from "./authHelpers";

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

/**
 * One-time idempotent migration that assigns all legacy rows missing `workspace_id`
 * across all 14 data tables to the target user's workspace.
 */
export const assignLegacyData = internalMutation({
  args: {
    ownerEmail: v.optional(v.string()),
    ownerUserId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const allWorkspaces = await ctx.db.query("workspaces").collect();
    if (allWorkspaces.length === 0) {
      throw new Error("No workspaces exist yet. Sign into the app once first so your workspace is created.");
    }

    let target = null;
    if (args.ownerUserId) {
      target = allWorkspaces.find((w) => w.owner_user_id === args.ownerUserId) || null;
    }
    if (!target && args.ownerEmail) {
      const targetEmail = normalizeEmail(args.ownerEmail);
      target = allWorkspaces.find((w) => normalizeEmail(w.owner_email) === targetEmail) || null;
    }
    if (!target && !args.ownerEmail && !args.ownerUserId) {
      if (allWorkspaces.length === 1) {
        target = allWorkspaces[0];
      } else {
        throw new Error(
          `Multiple workspaces found (${allWorkspaces.map((w) => w.owner_email).join(", ")}). Pass ownerEmail or ownerUserId.`
        );
      }
    }

    if (!target) {
      throw new Error("Matching workspace not found for the given ownerEmail / ownerUserId.");
    }

    const countsByTable: Record<string, number> = {};
    let totalPatched = 0;

    for (const tableName of WORKSPACE_SCOPED_TABLES) {
      const rows = await ctx.db.query(tableName).collect();
      let patched = 0;
      for (const row of rows) {
        if (!(row as any).workspace_id) {
          await ctx.db.patch(row._id, { workspace_id: target._id } as any);
          patched++;
          totalPatched++;
        }
      }
      countsByTable[tableName] = patched;
    }

    return {
      workspaceId: target._id,
      workspaceName: target.name,
      ownerEmail: target.owner_email,
      totalPatched,
      countsByTable,
    };
  },
});
