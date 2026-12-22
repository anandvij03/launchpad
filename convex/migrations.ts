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
    if (!args.ownerUserId && args.ownerEmail) {
      const targetEmail = normalizeEmail(args.ownerEmail);
      const matches = allWorkspaces.filter((w) => normalizeEmail(w.owner_email) === targetEmail);
      if (matches.length > 1) throw new Error("Multiple matching workspaces. Pass ownerUserId.");
      target = matches[0] || null;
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

    // Load unowned rows across all tables first so we can verify provenance before patching anything.
    const unownedByTable = new Map<(typeof WORKSPACE_SCOPED_TABLES)[number], Array<any>>();
    let totalUnowned = 0;

    for (const tableName of WORKSPACE_SCOPED_TABLES) {
      const rows = await ctx.db.query(tableName).collect();
      const unowned = rows.filter((row: any) => !row.workspace_id);
      unownedByTable.set(tableName, unowned);
      totalUnowned += unowned.length;
    }

    const assertRefMatchesTargetOrUnowned = async (refId: any, label: string) => {
      if (!refId) return false;
      const refDoc = await ctx.db.get(refId);
      if (!refDoc) return false;
      const refWs = (refDoc as any).workspace_id;
      if (refWs && refWs !== target._id) {
        throw new Error(
          `Cannot assign legacy records to workspace ${target._id}: linked ${label} (${String(refId)}) belongs to workspace ${String(refWs)}.`
        );
      }
      return refWs === target._id;
    };

    let hasTargetProvenanceLink = false;
    const unownedSettings = unownedByTable.get("userSettings") || [];
    const targetOwnerEmail = normalizeEmail(target.owner_email);
    const otherOwnerEmails = new Set(
      allWorkspaces
        .filter((w) => w._id !== target._id)
        .map((w) => normalizeEmail(w.owner_email))
        .filter(Boolean)
    );

    for (const settingsRow of unownedSettings) {
      const rowEmail = normalizeEmail(settingsRow.email);
      if (rowEmail) {
        if (otherOwnerEmails.has(rowEmail) && rowEmail !== targetOwnerEmail) {
          throw new Error(
            `Cannot assign legacy userSettings (${rowEmail}) to workspace owned by ${target.owner_email}.`
          );
        }
        if (rowEmail === targetOwnerEmail) {
          hasTargetProvenanceLink = true;
        }
      }
    }

    const arrayRefFields = [
      "linked_program_ids",
      "linked_opportunity_ids",
      "advisor_ids",
      "target_faculty_ids",
      "score_sent_programs",
      "cleared_programs",
      "document_ids",
    ] as const;
    const scalarRefFields = [
      "organization_id",
      "program_id",
      "opportunity_id",
      "application_id",
      "primary_contact_id",
      "recommender_id",
    ] as const;

    for (const [tableName, rows] of unownedByTable.entries()) {
      for (const row of rows) {
        for (const field of scalarRefFields) {
          if (row[field]) {
            const matchedTarget = await assertRefMatchesTargetOrUnowned(
              row[field],
              `${tableName}.${field}`
            );
            if (matchedTarget) hasTargetProvenanceLink = true;
          }
        }
        for (const field of arrayRefFields) {
          if (Array.isArray(row[field])) {
            for (const itemId of row[field]) {
              const matchedTarget = await assertRefMatchesTargetOrUnowned(
                itemId,
                `${tableName}.${field}`
              );
              if (matchedTarget) hasTargetProvenanceLink = true;
            }
          }
        }
        if (Array.isArray(row.lor_status)) {
          for (const lor of row.lor_status) {
            if (lor?.recommender_id) {
              const matchedTarget = await assertRefMatchesTargetOrUnowned(
                lor.recommender_id,
                `${tableName}.lor_status.recommender_id`
              );
              if (matchedTarget) hasTargetProvenanceLink = true;
            }
          }
        }
        if (
          tableName === "documents" &&
          (row.target_type === "program" || row.target_type === "opportunity") &&
          row.target_id
        ) {
          const matchedTarget = await assertRefMatchesTargetOrUnowned(
            row.target_id,
            `documents.target_id`
          );
          if (matchedTarget) hasTargetProvenanceLink = true;
        }
      }
    }

    if (allWorkspaces.length > 1 && totalUnowned > 0 && !hasTargetProvenanceLink) {
      throw new Error(
        "Ambiguous legacy ownership: multiple workspaces exist and unowned records lack clear provenance for the target workspace."
      );
    }

    const countsByTable: Record<string, number> = {};
    let totalPatched = 0;

    for (const tableName of WORKSPACE_SCOPED_TABLES) {
      const unowned = unownedByTable.get(tableName) || [];
      let patched = 0;
      for (const row of unowned) {
        await ctx.db.patch(row._id, { workspace_id: target._id } as any);
        patched++;
        totalPatched++;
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
