import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

const APPLICATION_STATUS = v.union(
  v.literal("preparing_materials"),
  v.literal("submitted_or_outreach"),
  v.literal("oa_or_initial_chat"),
  v.literal("interview_or_proposal"),
  v.literal("offer_or_accepted"),
  v.literal("rejected"),
  v.literal("withdrawn"),
  v.literal("ghosted"),
);

// ─── List all applications with joined opportunity + org data ──────────
export const listWithDetails = query({
  args: {},
  handler: async (ctx) => {
    const apps = await ctx.db.query("applications").collect();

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
  args: { id: v.id("applications") },
  handler: async (ctx, { id }) => {
    return await ctx.db.get(id);
  },
});

export const getWithDetails = query({
  args: { id: v.id("applications") },
  handler: async (ctx, { id }) => {
    const app = await ctx.db.get(id);
    if (!app) return null;
    const opp = await ctx.db.get(app.opportunity_id);
    const org = opp ? await ctx.db.get(opp.organization_id) : null;
    
    // Fetch persons (contacts) linked to this opportunity
    const allPersons = await ctx.db.query("persons").collect();
    const contacts = allPersons.filter(p => p.linked_opportunity_ids?.includes(app.opportunity_id));

    return { ...app, opportunity: opp, organization: org, contacts };
  },
});

// ─── Update application status (Kanban move) ──────────────────────────
export const updateStatus = mutation({
  args: {
    id: v.id("applications"),
    status: APPLICATION_STATUS,
  },
  handler: async (ctx, { id, status }) => {
    const patch: Record<string, unknown> = { status };

    // Terminal state → set outcome field too
    if (
      status === "offer_or_accepted" ||
      status === "rejected" ||
      status === "withdrawn" ||
      status === "ghosted"
    ) {
      patch.outcome = status;
    }

    await ctx.db.patch(id, patch);

    // Mirror terminal states to the linked opportunity → archived
    if (
      status === "rejected" ||
      status === "withdrawn" ||
      status === "ghosted"
    ) {
      const app = await ctx.db.get(id);
      if (app) {
        await ctx.db.patch(app.opportunity_id, { status: "archived" });
      }
    }
  },
});

// ─── Add outreach log entry ────────────────────────────────────────────
export const addOutreachEntry = mutation({
  args: {
    id: v.id("applications"),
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
  handler: async (ctx, { id, ...entry }) => {
    const app = await ctx.db.get(id);
    if (!app) throw new Error("Application not found");
    await ctx.db.patch(id, {
      outreach_log: [...app.outreach_log, entry],
    });
  },
});

// ─── Set interview dates ───────────────────────────────────────────────
export const setInterviewDates = mutation({
  args: {
    id: v.id("applications"),
    interview_dates: v.array(v.number()),
  },
  handler: async (ctx, { id, interview_dates }) => {
    await ctx.db.patch(id, { interview_dates });
  },
});

// ─── Mark submitted ────────────────────────────────────────────────────
export const markSubmitted = mutation({
  args: { id: v.id("applications") },
  handler: async (ctx, { id }) => {
    await ctx.db.patch(id, {
      submitted_at: Date.now(),
      status: "submitted_or_outreach",
    });
  },
});

// ─── Delete application ────────────────────────────────────────────────
export const remove = mutation({
  args: { id: v.id("applications") },
  handler: async (ctx, { id }) => {
    const app = await ctx.db.get(id);
    if (!app) throw new Error("Application not found");
    
    // Also delete the linked opportunity
    if (app.opportunity_id) {
      await ctx.db.delete(app.opportunity_id);
    }
    
    await ctx.db.delete(id);
  },
});
