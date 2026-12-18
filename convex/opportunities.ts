import { contactFields } from "./contactFields";
import { query, mutation } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import {
  assertRecordsInWorkspace,
  resolveDocumentWorkspace,
  resolveTargetWorkspace,
} from "./authHelpers";
import { deleteDocumentsAndUnreferencedBlobs } from "./documentHelpers";

// ─── List opportunities (filtered by status) ──────────────────────────
export const list = query({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    status: v.optional(
      v.union(
        v.literal("draft"),
        v.literal("active"),
        v.literal("archived"),
      ),
    ),
  },
  handler: async (ctx, { workspace_id, status }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");
    if (status) {
      return await ctx.db
        .query("opportunities")
        .withIndex("by_workspace_status", (q) =>
          q.eq("workspace_id", workspace._id).eq("status", status)
        )
        .order("desc")
        .collect();
    }
    return await ctx.db
      .query("opportunities")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .order("desc")
      .collect();
  },
});

// ─── Get single opportunity ────────────────────────────────────────────
export const get = query({
  args: { id: v.id("opportunities"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { id, workspace_id }) => {
    const opp = await ctx.db.get(id);
    if (!opp) return null;
    await resolveDocumentWorkspace(ctx, opp.workspace_id, workspace_id, "viewer");
    return opp;
  },
});

// ─── Get opportunity with full application details ────────────────────────
export const getWithAppDetails = query({
  args: { id: v.id("opportunities"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { id, workspace_id }) => {
    const opp = await ctx.db.get(id);
    if (!opp) return null;
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      opp.workspace_id,
      workspace_id,
      "viewer"
    );
    
    const orgDoc = await ctx.db.get(opp.organization_id);
    const org = orgDoc && orgDoc.workspace_id === workspace._id ? orgDoc : null;
    
    // Fetch persons (contacts) linked to this opportunity within the same workspace
    const allPersons = await ctx.db
      .query("persons")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    const contacts = allPersons.filter(p => p.linked_opportunity_ids?.includes(id)).map(contactFields);

    // Fetch the application if it exists within the same workspace
    let app = null;
    if (opp.application_id) {
      const candidateApp = await ctx.db.get(opp.application_id);
      if (candidateApp && candidateApp.workspace_id === workspace._id) {
        app = candidateApp;
      }
    }
    if (!app) {
      const candidateApp = await ctx.db
        .query("applications")
        .withIndex("by_opportunity", (q) => q.eq("opportunity_id", id))
        .first();
      if (candidateApp && candidateApp.workspace_id === workspace._id) {
        app = candidateApp;
      }
    }

    const appFallback = {
      _id: undefined,
      document_ids: [] as Id<"documents">[],
      outreach_log: [],
      checklist: [],
      lor_status: [],
      applied_at: undefined as number | undefined,
      submitted_at: undefined as number | undefined,
      decision_date: undefined as number | undefined,
      follow_up_date: undefined as number | undefined,
      follow_up_notes: undefined as string | undefined,
      oa_date: undefined as number | undefined,
      portal_url: undefined as string | undefined,
      interview_dates: undefined as number[] | undefined,
    };

    return {
      ...(app || appFallback),
      application_id: app?._id,
      status: app ? app.status : opp.status,
      opportunity: opp,
      organization: org,
      contacts,
    };
  },
});

// ─── List opportunities with joined org name ───────────────────────────
export const listWithOrg = query({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    status: v.optional(
      v.union(
        v.literal("draft"),
        v.literal("active"),
        v.literal("archived"),
      ),
    ),
  },
  handler: async (ctx, { workspace_id, status }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");
    const opps = status
      ? await ctx.db
          .query("opportunities")
          .withIndex("by_workspace_status", (q) =>
            q.eq("workspace_id", workspace._id).eq("status", status)
          )
          .order("desc")
          .collect()
      : await ctx.db
          .query("opportunities")
          .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
          .order("desc")
          .collect();

    const uniqueOrgIds = Array.from(new Set(opps.map((o) => o.organization_id)));
    const orgEntries = await Promise.all(
      uniqueOrgIds.map(async (orgId) => [orgId, await ctx.db.get(orgId)] as const)
    );
    const orgMap = new Map(orgEntries);

    return opps.map((opp) => ({
      ...opp,
      organization: orgMap.get(opp.organization_id) ?? null,
    }));
  },
});

// ─── Create opportunity ────────────────────────────────────────────────
export const create = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    title: v.string(),
    organization_id: v.id("organizations"),
    type: v.union(
      v.literal("internship"),
      v.literal("job"),
      v.literal("capstone"),
      v.literal("undergrad_thesis"),
    ),
    source: v.union(
      v.literal("career_page"),
      v.literal("linkedin"),
      v.literal("professor_outreach"),
      v.literal("iaeste_daad_program"),
      v.literal("cold_email"),
      v.literal("manual_other"),
    ),
    posted_date: v.optional(v.number()),
    application_deadline: v.optional(v.number()),
    website: v.optional(v.string()),
    jd_text: v.string(),
    ingestion_method: v.union(
      v.literal("manual_paste"),
      v.literal("screenshot_vision_api"),
      v.literal("pdf_vision_api"),
      v.literal("scraped"),
    ),
    primary_contact_id: v.optional(v.id("persons")),
    initial_status: v.optional(
      v.union(
        v.literal("draft"),
        v.literal("preparing_materials"),
        v.literal("submitted_or_outreach"),
      ),
    ),
    applied_at: v.optional(v.number()),
  },
  handler: async (ctx, { workspace_id, initial_status = "draft", applied_at, ...args }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "editor");
    const org = await ctx.db.get(args.organization_id);
    if (!org || org.workspace_id !== workspace._id) {
      throw new Error("Organization does not belong to this workspace.");
    }
    await assertRecordsInWorkspace(
      ctx,
      workspace._id,
      args.primary_contact_id ? [args.primary_contact_id] : undefined,
      "Primary contact"
    );

    if (initial_status === "draft") {
      return await ctx.db.insert("opportunities", {
        ...args,
        workspace_id: workspace._id,
        status: "draft",
      });
    }

    const oppId = await ctx.db.insert("opportunities", {
      ...args,
      workspace_id: workspace._id,
      status: "active",
    });

    const status = initial_status === "submitted_or_outreach" ? "submitted_or_outreach" : "preparing_materials";
    const submissionTimestamp = applied_at || (status === "submitted_or_outreach" ? Date.now() : undefined);

    const applicationId = await ctx.db.insert("applications", {
      workspace_id: workspace._id,
      opportunity_id: oppId,
      status,
      document_ids: [],
      outreach_log: [],
      applied_at: submissionTimestamp,
      submitted_at: submissionTimestamp,
    });

    await ctx.db.patch(oppId, {
      application_id: applicationId,
    });

    return oppId;
  },
});

// ─── Accept draft → active (and create linked Application) ────────────
export const acceptDraft = mutation({
  args: { id: v.id("opportunities"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { id, workspace_id }) => {
    const opp = await ctx.db.get(id);
    if (!opp) throw new Error("Opportunity not found");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      opp.workspace_id,
      workspace_id,
      "editor"
    );
    if (opp.status !== "draft") throw new Error("Opportunity is not a draft");

    // Create the Application record
    const applicationId = await ctx.db.insert("applications", {
      workspace_id: workspace._id,
      opportunity_id: id,
      status: "preparing_materials",
      document_ids: [],
      outreach_log: [],
    });

    // Mark opportunity active and link application
    await ctx.db.patch(id, {
      status: "active",
      application_id: applicationId,
    });

    return applicationId;
  },
});

// ─── Discard draft → archived ──────────────────────────────────────────
export const discardDraft = mutation({
  args: { id: v.id("opportunities"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { id, workspace_id }) => {
    const opp = await ctx.db.get(id);
    if (!opp) throw new Error("Opportunity not found");
    await resolveDocumentWorkspace(ctx, opp.workspace_id, workspace_id, "editor");
    await ctx.db.patch(id, { status: "archived" });
  },
});

// ─── Archive an active opportunity ────────────────────────────────────
export const archive = mutation({
  args: { id: v.id("opportunities"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { id, workspace_id }) => {
    const opp = await ctx.db.get(id);
    if (!opp) throw new Error("Opportunity not found");
    await resolveDocumentWorkspace(ctx, opp.workspace_id, workspace_id, "editor");
    await ctx.db.patch(id, { status: "archived" });
  },
});

// ─── Update opportunity fields ─────────────────────────────────────────
export const update = mutation({
  args: {
    id: v.id("opportunities"),
    workspace_id: v.optional(v.id("workspaces")),
    title: v.optional(v.string()),
    type: v.optional(
      v.union(
        v.literal("internship"),
        v.literal("job"),
        v.literal("capstone"),
        v.literal("undergrad_thesis"),
      ),
    ),
    source: v.optional(
      v.union(
        v.literal("career_page"),
        v.literal("linkedin"),
        v.literal("professor_outreach"),
        v.literal("iaeste_daad_program"),
        v.literal("cold_email"),
        v.literal("manual_other"),
      ),
    ),
    application_deadline: v.optional(v.number()),
    posted_date: v.optional(v.number()),
    department: v.optional(v.string()),
    website: v.optional(v.string()),
    jd_text: v.optional(v.string()),
    primary_contact_id: v.optional(v.id("persons")),
    preference_rank: v.optional(v.number()),
  },
  handler: async (ctx, { id, workspace_id, ...fields }) => {
    const opp = await ctx.db.get(id);
    if (!opp) throw new Error("Opportunity not found");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      opp.workspace_id,
      workspace_id,
      "editor"
    );
    await assertRecordsInWorkspace(
      ctx,
      workspace._id,
      fields.primary_contact_id ? [fields.primary_contact_id] : undefined,
      "Primary contact"
    );
    const patch = Object.fromEntries(
      Object.entries(fields).filter(([, v]) => v !== undefined),
    );
    await ctx.db.patch(id, patch);
  },
});

// ─── Delete opportunity ────────────────────────────────────────────────
export const remove = mutation({
  args: { id: v.id("opportunities"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { id, workspace_id }) => {
    const opp = await ctx.db.get(id);
    if (!opp) throw new Error("Opportunity not found");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      opp.workspace_id,
      workspace_id,
      "editor"
    );
    
    // Check if it has a same-workspace application linked
    if (opp.application_id) {
      const linkedApp = await ctx.db.get(opp.application_id);
      if (linkedApp && linkedApp.workspace_id === workspace._id) {
        await ctx.db.delete(opp.application_id);
      }
    }

    const oppDocs = await ctx.db
      .query("documents")
      .withIndex("by_workspace_target", (q) =>
        q.eq("workspace_id", workspace._id).eq("target_type", "opportunity").eq("target_id", id)
      )
      .collect();
    await deleteDocumentsAndUnreferencedBlobs(ctx, {
      workspaceId: workspace._id,
      documents: oppDocs,
    });
    
    await ctx.db.delete(id);
  },
});
