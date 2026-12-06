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

    return await Promise.all(
      apps.map(async (app) => {
        const opp = await ctx.db.get(app.opportunity_id);
        const org = opp ? await ctx.db.get(opp.organization_id) : null;
        return { ...app, opportunity: opp, organization: org };
      }),
    );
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
    const opp = await ctx.db.get(app.opportunity_id);
    const org = opp ? await ctx.db.get(opp.organization_id) : null;
    
    // Fetch persons (contacts) linked to this opportunity within the same workspace
    const allPersons = await ctx.db
      .query("persons")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    const contacts = allPersons.filter(p => p.linked_opportunity_ids?.includes(app.opportunity_id));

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
      if (opp) {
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
    await resolveDocumentWorkspace(ctx, app.workspace_id, workspace_id, "editor");
    
    // Also delete the linked opportunity
    if (app.opportunity_id) {
      await ctx.db.delete(app.opportunity_id);
    }
    
    await ctx.db.delete(id);
  },
});
