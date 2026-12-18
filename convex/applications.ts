import { contactFields } from "./contactFields";
import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { resolveDocumentWorkspace, resolveTargetWorkspace } from "./authHelpers";

const APPLICATION_STATUS = v.union(
  v.literal("preparing_materials"),
  v.literal("submitted_or_outreach"),
  v.literal("oa_or_initial_chat"),
  v.literal("interview_or_proposal"),
  v.literal("offer_or_accepted"),
  v.literal("rejected"),
  v.literal("withdrawn"),
  v.literal("ghosted"),
  v.literal("declined"),
  v.literal("refused"),
  v.literal("not_proceeded"),
);

const ARCHIVE_TERMINAL_STATUSES = new Set([
  "rejected",
  "withdrawn",
  "ghosted",
  "declined",
  "refused",
  "not_proceeded",
]);

const TERMINAL_OUTCOME_STATUSES = new Set([
  "offer_or_accepted",
  ...ARCHIVE_TERMINAL_STATUSES,
]);

// ─── List all applications with joined opportunity + org data ──────────
export const listWithDetails = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");
    const apps = await ctx.db
      .query("applications")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();

    const uniqueOppIds = Array.from(new Set(apps.map((app) => app.opportunity_id)));
    const oppDocs = await Promise.all(uniqueOppIds.map((id) => ctx.db.get(id)));
    const validOpps = oppDocs.filter(
      (o): o is NonNullable<typeof o> => Boolean(o && o.workspace_id === workspace._id)
    );
    const oppById = new Map(validOpps.map((o) => [String(o._id), o]));

    const uniqueOrgIds = Array.from(new Set(validOpps.map((o) => o.organization_id)));
    const orgDocs = await Promise.all(uniqueOrgIds.map((id) => ctx.db.get(id)));
    const orgById = new Map(
      orgDocs
        .filter((o): o is NonNullable<typeof o> => Boolean(o && o.workspace_id === workspace._id))
        .map((o) => [String(o._id), o])
    );

    return apps.map((app) => {
      const opp = oppById.get(String(app.opportunity_id)) ?? null;
      const org = opp ? orgById.get(String(opp.organization_id)) ?? null : null;
      return { ...app, opportunity: opp, organization: org };
    });
  },
});

// ─── Get single application ────────────────────────────────────────────
export const get = query({
  args: { id: v.id("applications"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { id, workspace_id }) => {
    const app = await ctx.db.get(id);
    if (!app) return null;
    await resolveDocumentWorkspace(ctx, app.workspace_id, workspace_id, "viewer");
    return app;
  },
});

export const getWithDetails = query({
  args: { id: v.id("applications"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { id, workspace_id }) => {
    const app = await ctx.db.get(id);
    if (!app) return null;
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      app.workspace_id,
      workspace_id,
      "viewer"
    );
    const oppDoc = await ctx.db.get(app.opportunity_id);
    const opp = oppDoc && oppDoc.workspace_id === workspace._id ? oppDoc : null;
    const orgDoc = opp ? await ctx.db.get(opp.organization_id) : null;
    const org = orgDoc && orgDoc.workspace_id === workspace._id ? orgDoc : null;
    
    // Fetch persons (contacts) linked to this opportunity within the same workspace
    const allPersons = await ctx.db
      .query("persons")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    const contacts = allPersons.filter(p => p.linked_opportunity_ids?.includes(app.opportunity_id)).map(contactFields);

    return { ...app, opportunity: opp, organization: org, contacts };
  },
});

// ─── Update application status (Kanban move) ──────────────────────────
export const updateStatus = mutation({
  args: {
    id: v.id("applications"),
    workspace_id: v.optional(v.id("workspaces")),
    status: APPLICATION_STATUS,
  },
  handler: async (ctx, { id, workspace_id, status }) => {
    const app = await ctx.db.get(id);
    if (!app) throw new Error("Application not found");
    await resolveDocumentWorkspace(ctx, app.workspace_id, workspace_id, "editor");
    const patch: Record<string, unknown> = { status };

    // Automatically stamp submission time if moving to submitted or later
    if (
      status !== "preparing_materials" &&
      !app.submitted_at &&
      !app.applied_at
    ) {
      const now = Date.now();
      patch.submitted_at = now;
      patch.applied_at = now;
    }

    // Set terminal outcome or clear stale outcome when moving back to an active stage
    patch.outcome = TERMINAL_OUTCOME_STATUSES.has(status) ? status : undefined;

    await ctx.db.patch(id, patch);

    // Mirror terminal archive vs active restoration to the linked opportunity
    const opp = await ctx.db.get(app.opportunity_id);
    if (opp) {
      if (ARCHIVE_TERMINAL_STATUSES.has(status)) {
        if (opp.status !== "archived") {
          await ctx.db.patch(app.opportunity_id, { status: "archived" });
        }
      } else if (opp.status === "archived") {
        await ctx.db.patch(app.opportunity_id, { status: "active" });
      }
    }
  },
});

// ─── Update Post-Application Tracking Fields ─────────────────────────
export const updateTracking = mutation({
  args: {
    id: v.id("applications"),
    workspace_id: v.optional(v.id("workspaces")),
    status: v.optional(APPLICATION_STATUS),
    applied_at: v.optional(v.union(v.number(), v.null())),
    submitted_at: v.optional(v.union(v.number(), v.null())),
    decision_date: v.optional(v.union(v.number(), v.null())),
    follow_up_date: v.optional(v.union(v.number(), v.null())),
    follow_up_notes: v.optional(v.union(v.string(), v.null())),
    oa_date: v.optional(v.union(v.number(), v.null())),
    portal_url: v.optional(v.union(v.string(), v.null())),
    status_portal_url: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, { id, workspace_id, ...updates }) => {
    const app = await ctx.db.get(id);
    if (!app) throw new Error("Application not found");
    await resolveDocumentWorkspace(ctx, app.workspace_id, workspace_id, "editor");
    const patch: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        patch[key] = value === null ? undefined : value;
      }
    }

    if (patch.status) {
      const status = patch.status as string;
      patch.outcome = TERMINAL_OUTCOME_STATUSES.has(status) ? status : undefined;
      if (
        status !== "preparing_materials" &&
        !patch.applied_at &&
        !app.applied_at &&
        !app.submitted_at
      ) {
        const now = Date.now();
        patch.applied_at = now;
        patch.submitted_at = now;
      }
      const opp = await ctx.db.get(app.opportunity_id);
      if (opp && opp.workspace_id === app.workspace_id) {
        if (ARCHIVE_TERMINAL_STATUSES.has(status)) {
          if (opp.status !== "archived") {
            await ctx.db.patch(app.opportunity_id, { status: "archived" });
          }
        } else if (opp.status === "archived") {
          await ctx.db.patch(app.opportunity_id, { status: "active" });
        }
      }
    }

    await ctx.db.patch(id, patch);
  },
});

// ─── Add outreach log entry ────────────────────────────────────────────
export const addOutreachEntry = mutation({
  args: {
    id: v.id("applications"),
    workspace_id: v.optional(v.id("workspaces")),
    date: v.number(),
    channel: v.union(
      v.literal("email"),
      v.literal("linkedin"),
      v.literal("in_person"),
      v.literal("referral"),
    ),
    summary: v.string(),
    follow_up_due: v.optional(v.number()),
  },
  handler: async (ctx, { id, workspace_id, ...entry }) => {
    const app = await ctx.db.get(id);
    if (!app) throw new Error("Application not found");
    await resolveDocumentWorkspace(ctx, app.workspace_id, workspace_id, "editor");
    await ctx.db.patch(id, {
      outreach_log: [...app.outreach_log, entry],
    });
  },
});

// ─── Set interview dates ───────────────────────────────────────────────
export const setInterviewDates = mutation({
  args: {
    id: v.id("applications"),
    workspace_id: v.optional(v.id("workspaces")),
    interview_dates: v.array(v.number()),
  },
  handler: async (ctx, { id, workspace_id, interview_dates }) => {
    const app = await ctx.db.get(id);
    if (!app) throw new Error("Application not found");
    await resolveDocumentWorkspace(ctx, app.workspace_id, workspace_id, "editor");
    await ctx.db.patch(id, { interview_dates });
  },
});

// ─── Mark submitted ────────────────────────────────────────────────────
export const markSubmitted = mutation({
  args: { id: v.id("applications"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { id, workspace_id }) => {
    const app = await ctx.db.get(id);
    if (!app) throw new Error("Application not found");
    await resolveDocumentWorkspace(ctx, app.workspace_id, workspace_id, "editor");
    await ctx.db.patch(id, {
      submitted_at: Date.now(),
      status: "submitted_or_outreach",
    });
  },
});

// ─── Delete application ────────────────────────────────────────────────
export const remove = mutation({
  args: { id: v.id("applications"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { id, workspace_id }) => {
    const app = await ctx.db.get(id);
    if (!app) throw new Error("Application not found");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      app.workspace_id,
      workspace_id,
      "editor"
    );
    
    // Also delete the linked opportunity in this workspace
    if (app.opportunity_id) {
      const opp = await ctx.db.get(app.opportunity_id);
      if (opp && opp.workspace_id === workspace._id) {
        await ctx.db.delete(app.opportunity_id);
      }
    }
    
    await ctx.db.delete(id);
  },
});
