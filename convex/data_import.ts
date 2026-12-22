import { mutation, action, internalQuery, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { resolveTargetWorkspace } from "./authHelpers";

// ---------------------------------------------------------------------------
// Helper: Simple Levenshtein Distance for basic fuzzy matching
// ---------------------------------------------------------------------------
function levenshtein(a: string, b: string): number {
  const matrix = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) matrix[i][0] = i;
  for (let j = 0; j <= b.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1, // deletion
        matrix[i][j - 1] + 1, // insertion
        matrix[i - 1][j - 1] + cost // substitution
      );
    }
  }
  return matrix[a.length][b.length];
}

function isSimilar(a: string, b: string, threshold = 0.8): boolean {
  const aLower = a.toLowerCase().trim();
  const bLower = b.toLowerCase().trim();
  if (aLower === bLower) return true;
  if (aLower.includes(bLower) || bLower.includes(aLower)) return true;

  const maxLen = Math.max(aLower.length, bLower.length);
  const distance = levenshtein(aLower, bLower);
  const similarity = 1 - distance / maxLen;
  return similarity >= threshold;
}

// ---------------------------------------------------------------------------
// Upsert Organization with Deduplication
// ---------------------------------------------------------------------------
export const upsertOrganization = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    name: v.string(),
    type: v.union(
      v.literal("company"),
      v.literal("university"),
      v.literal("research_lab"),
      v.literal("government")
    ),
    location: v.string(),
    website: v.optional(v.string()),
    qs_ranking: v.optional(v.number()),
    metadata: v.optional(v.any()), // Raw CSV row
  },
  handler: async (ctx, args) => {
    const { workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "editor");
    // 1. Fetch all organizations within this workspace to check for matches
    const allOrgs = await ctx.db
      .query("organizations")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    
    let matchedOrg = null;
    for (const org of allOrgs) {
      if (isSimilar(org.name, args.name)) {
        matchedOrg = org;
        break;
      }
    }

    if (matchedOrg) {
      // Merge updates
      const patch: any = {};
      const changes: string[] = [];

      if (args.qs_ranking && args.qs_ranking !== matchedOrg.qs_ranking) {
        patch.qs_ranking = args.qs_ranking;
        changes.push(`Updated QS Ranking to ${args.qs_ranking}`);
      }
      if (args.website && args.website !== matchedOrg.website) {
        patch.website = args.website;
        changes.push(`Updated website`);
      }
      if (args.metadata) {
        patch.metadata = { ...(matchedOrg.metadata || {}), ...args.metadata };
        changes.push(`Merged metadata`);
      }

      if (Object.keys(patch).length > 0) {
        const newLog = {
          date: Date.now(),
          source: "Data Importer",
          changes: changes.join(", "),
        };
        patch.changelog = [...(matchedOrg.changelog || []), newLog];
        await ctx.db.patch(matchedOrg._id, patch);
      }
      return matchedOrg._id;
    } else {
      // Create new
      return await ctx.db.insert("organizations", {
        workspace_id: workspace._id,
        name: args.name,
        type: args.type,
        location: args.location,
        website: args.website,
        qs_ranking: args.qs_ranking,
        metadata: args.metadata,
        changelog: [
          {
            date: Date.now(),
            source: "Data Importer",
            changes: "Created organization",
          },
        ],
      });
    }
  },
});

// ---------------------------------------------------------------------------
// Upsert Program with Deduplication
// ---------------------------------------------------------------------------
export const upsertProgram = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    university_id: v.id("organizations"),
    department: v.string(),
    degree_type: v.union(v.literal("MS"), v.literal("PhD")),
    funding_type: v.union(
      v.literal("funded_assistantship"),
      v.literal("self_funded"),
      v.literal("mixed_unclear")
    ),
    application_deadline: v.number(),
    website: v.string(),
    tier: v.union(v.literal("reach"), v.literal("match"), v.literal("safety")),
  },
  handler: async (ctx, args) => {
    const { workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "editor");
    const org = await ctx.db.get(args.university_id);
    if (!org || org.workspace_id !== workspace._id) {
      throw new Error("Organization does not belong to this workspace.");
    }
    // 1. Fetch programs for this org inside this workspace
    const existingPrograms = (
      await ctx.db
        .query("programs")
        .withIndex("by_organization", (q) => q.eq("organization_id", args.university_id))
        .collect()
    ).filter((p) => p.workspace_id === workspace._id);

    let matchedProgram = null;
    for (const prog of existingPrograms) {
      if (isSimilar(prog.department, args.department) && prog.degree_type === args.degree_type) {
        matchedProgram = prog;
        break;
      }
    }

    if (matchedProgram) {
      // Merge
      const patch: any = {};
      const changes: string[] = [];

      if (args.application_deadline && args.application_deadline !== matchedProgram.application_deadline) {
        patch.application_deadline = args.application_deadline;
        changes.push(`Updated deadline`);
      }
      
      if (Object.keys(patch).length > 0) {
        const newLog = {
          date: Date.now(),
          source: "Data Importer",
          changes: changes.join(", "),
        };
        patch.changelog = [...(matchedProgram.changelog || []), newLog];
        await ctx.db.patch(matchedProgram._id, patch);
      }
      return matchedProgram._id;
    } else {
      // Create new
      return await ctx.db.insert("programs", {
        workspace_id: workspace._id,
        university: org.name,
        department: args.department,
        degree_type: args.degree_type,
        organization_id: args.university_id,
        funding_type: args.funding_type,
        application_deadline: args.application_deadline,
        website: args.website,
        tier: args.tier,
        advisor_ids: [],
        decision_log: [],
        status: "under_consideration",
        changelog: [
          {
            date: Date.now(),
            source: "Data Importer",
            changes: "Created program",
          },
        ],
      });
    }
  },
});

// ---------------------------------------------------------------------------
// Upsert Opportunity with Deduplication
// ---------------------------------------------------------------------------
export const upsertOpportunity = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    organization_id: v.id("organizations"),
    title: v.string(),
    type: v.union(
      v.literal("internship"),
      v.literal("job"),
      v.literal("capstone"),
      v.literal("undergrad_thesis")
    ),
    source: v.union(
      v.literal("career_page"),
      v.literal("linkedin"),
      v.literal("professor_outreach"),
      v.literal("iaeste_daad_program"),
      v.literal("cold_email"),
      v.literal("manual_other")
    ),
    application_deadline: v.optional(v.number()),
    website: v.optional(v.string()),
    jd_text: v.string(),
    ingestion_method: v.optional(
      v.union(
        v.literal("manual_paste"),
        v.literal("screenshot_vision_api"),
        v.literal("pdf_vision_api"),
        v.literal("scraped")
      )
    ),
  },
  handler: async (ctx, args) => {
    const { workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "editor");
    const org = await ctx.db.get(args.organization_id);
    if (!org || org.workspace_id !== workspace._id) {
      throw new Error("Organization does not belong to this workspace.");
    }

    const existing = (
      await ctx.db
        .query("opportunities")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect()
    ).filter((o) => o.organization_id === args.organization_id);

    const matched = existing.find((o) => isSimilar(o.title, args.title));
    if (matched) {
      const patch: Record<string, unknown> = {};
      if (args.application_deadline && !matched.application_deadline) {
        patch.application_deadline = args.application_deadline;
      }
      if (args.website && !matched.website) {
        patch.website = args.website;
      }
      if (args.jd_text.trim().length > matched.jd_text.trim().length) {
        patch.jd_text = args.jd_text;
      }
      if (Object.keys(patch).length > 0) {
        await ctx.db.patch(matched._id, patch);
      }
      return { id: matched._id, deduplicated: true };
    }

    const id = await ctx.db.insert("opportunities", {
      workspace_id: workspace._id,
      organization_id: args.organization_id,
      title: args.title,
      type: args.type,
      source: args.source,
      application_deadline: args.application_deadline,
      website: args.website,
      jd_text: args.jd_text,
      ingestion_method: args.ingestion_method ?? "manual_paste",
      status: "draft",
    });

    return { id, deduplicated: false };
  },
});
