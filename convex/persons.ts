import { contactFields } from "./contactFields";
import { query, mutation, internalMutation, type MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import {
  assertRecordsInWorkspace,
  resolveDocumentWorkspace,
  resolveTargetWorkspace,
} from "./authHelpers";

async function syncProgramAdvisorId(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  programId: Id<"programs">,
  personId: Id<"persons">,
  include: boolean
) {
  const prog = await ctx.db.get(programId);
  if (!prog || prog.workspace_id !== workspaceId) return;
  const current = prog.advisor_ids || [];
  if (include && !current.includes(personId)) {
    await ctx.db.patch(programId, { advisor_ids: [...current, personId] });
  } else if (!include && current.includes(personId)) {
    await ctx.db.patch(programId, {
      advisor_ids: current.filter((aid) => aid !== personId),
    });
  }
}

export const listWithOrg = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");
    const persons = await ctx.db
      .query("persons")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .order("desc")
      .collect();
    
    const uniqueOrgIds = Array.from(new Set(persons.map((p) => p.organization_id)));
    const orgDocs = await Promise.all(uniqueOrgIds.map((orgId) => ctx.db.get(orgId)));
    const orgById = new Map(
      orgDocs
        .filter((o): o is NonNullable<typeof o> => Boolean(o && o.workspace_id === workspace._id))
        .map((o) => [String(o._id), o])
    );

    return persons.map((p) => ({
      ...contactFields(p),
      organization: orgById.get(String(p.organization_id)) ?? null,
    }));
  },
});

export const create = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    name: v.string(),
    role: v.union(
      v.literal("recruiter"),
      v.literal("professor_pi"),
      v.literal("alumnus"),
      v.literal("hr_contact"),
      v.literal("recommender"),
      v.literal("other")
    ),
    organization_id: v.id("organizations"),
    email: v.string(),
    linkedin_url: v.optional(v.string()),
    relationship_type: v.union(
      v.literal("cold"),
      v.literal("warm_intro"),
      v.literal("met_in_person"),
      v.literal("existing_mentor")
    ),
    notes: v.string(),
    linked_program_ids: v.optional(v.array(v.id("programs"))),
    linked_opportunity_ids: v.optional(v.array(v.id("opportunities"))),
    profile_url: v.optional(v.string()),
    is_starred: v.optional(v.boolean()),
  },
  handler: async (ctx, { workspace_id, ...args }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "editor");
    const org = await ctx.db.get(args.organization_id);
    if (!org || org.workspace_id !== workspace._id) {
      throw new Error("Organization does not belong to this workspace.");
    }
    await assertRecordsInWorkspace(
      ctx,
      workspace._id,
      args.linked_program_ids,
      "Linked program"
    );
    await assertRecordsInWorkspace(
      ctx,
      workspace._id,
      args.linked_opportunity_ids,
      "Linked opportunity"
    );

    const personId = await ctx.db.insert("persons", {
      ...args,
      workspace_id: workspace._id,
    });
    if (args.role === "professor_pi" && args.linked_program_ids?.length) {
      for (const programId of args.linked_program_ids) {
        await syncProgramAdvisorId(ctx, workspace._id, programId, personId, true);
      }
    }
    return personId;
  },
});

export const triggerFollowUpReminders = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const persons = await ctx.db
      .query("persons")
      .withIndex("by_follow_up_at", (q) => q.gte("follow_up_at", 0).lte("follow_up_at", now))
      .collect();

    for (const person of persons) {
      if (person.follow_up_at && person.follow_up_at <= now) {
        const isAcademiaContact =
          person.role === "professor_pi" ||
          person.role === "recommender" ||
          (person.linked_program_ids && person.linked_program_ids.length > 0);
        await ctx.db.insert("deadline_events", {
          workspace_id: person.workspace_id,
          linked_entity_type: "person",
          linked_entity_id: person._id,
          date: now,
          label: `Follow up with ${person.name}`,
          track: isAcademiaContact ? "academia" : "industry",
        });
        
        // Unset follow_up_at
        await ctx.db.patch(person._id, { follow_up_at: undefined });
      }
    }
  },
});

// ─── Update person ─────────────────────────────────────────────────────
export const update = mutation({
  args: {
    id: v.id("persons"),
    workspace_id: v.optional(v.id("workspaces")),
    name: v.optional(v.string()),
    role: v.optional(
      v.union(
        v.literal("recruiter"),
        v.literal("professor_pi"),
        v.literal("alumnus"),
        v.literal("hr_contact"),
        v.literal("recommender"),
        v.literal("other")
      )
    ),
    email: v.optional(v.string()),
    linkedin_url: v.optional(v.string()),
    relationship_type: v.optional(
      v.union(
        v.literal("cold"),
        v.literal("warm_intro"),
        v.literal("met_in_person"),
        v.literal("existing_mentor")
      )
    ),
    notes: v.optional(v.string()),
    research_areas: v.optional(v.array(v.string())),
    organization_id: v.optional(v.id("organizations")),
    profile_url: v.optional(v.string()),
    is_starred: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { id, workspace_id, ...patch } = args;
    const existing = await ctx.db.get(id);
    if (!existing) throw new Error("Person not found");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      existing.workspace_id,
      workspace_id,
      "editor"
    );
    if (patch.organization_id) {
      const org = await ctx.db.get(patch.organization_id);
      if (!org || org.workspace_id !== workspace._id) {
        throw new Error("Organization does not belong to this workspace.");
      }
    }
    await ctx.db.patch(id, patch);

    if (args.role && args.role !== existing.role && existing.linked_program_ids?.length) {
      const shouldBeAdvisor = args.role === "professor_pi";
      for (const programId of existing.linked_program_ids) {
        await syncProgramAdvisorId(ctx, workspace._id, programId, id, shouldBeAdvisor);
      }
    }
  },
});

// ─── Link to target (Program or Opportunity) ───────────────────────────
export const linkToTarget = mutation({
  args: {
    id: v.id("persons"),
    workspace_id: v.optional(v.id("workspaces")),
    targetId: v.union(v.id("programs"), v.id("opportunities")),
    targetType: v.union(v.literal("program"), v.literal("opportunity")),
  },
  handler: async (ctx, { id, workspace_id, targetId, targetType }) => {
    const person = await ctx.db.get(id);
    if (!person) throw new Error("Person not found");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      person.workspace_id,
      workspace_id,
      "editor"
    );

    if (targetType === "program") {
      const programId = targetId as Id<"programs">;
      const prog = await ctx.db.get(programId);
      if (!prog || prog.workspace_id !== workspace._id) {
        throw new Error("Target program does not belong to this workspace.");
      }
      const current = person.linked_program_ids || [];
      if (!current.includes(programId)) {
        await ctx.db.patch(id, { linked_program_ids: [...current, programId] });
      }
      if (person.role === "professor_pi") {
        await syncProgramAdvisorId(ctx, workspace._id, programId, id, true);
      }
    } else {
      const oppId = targetId as Id<"opportunities">;
      const opp = await ctx.db.get(oppId);
      if (!opp || opp.workspace_id !== workspace._id) {
        throw new Error("Target opportunity does not belong to this workspace.");
      }
      const current = person.linked_opportunity_ids || [];
      if (!current.includes(oppId)) {
        await ctx.db.patch(id, { linked_opportunity_ids: [...current, oppId] });
      }
    }
  },
});

// ─── Unlink from target ────────────────────────────────────────────────
export const unlinkFromTarget = mutation({
  args: {
    id: v.id("persons"),
    workspace_id: v.optional(v.id("workspaces")),
    targetId: v.union(v.id("programs"), v.id("opportunities")),
    targetType: v.union(v.literal("program"), v.literal("opportunity")),
  },
  handler: async (ctx, { id, workspace_id, targetId, targetType }) => {
    const person = await ctx.db.get(id);
    if (!person) throw new Error("Person not found");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      person.workspace_id,
      workspace_id,
      "editor"
    );

    if (targetType === "program") {
      const programId = targetId as Id<"programs">;
      const current = person.linked_program_ids || [];
      const updated = current.filter(pid => pid !== programId);
      await ctx.db.patch(id, { linked_program_ids: updated });
      await syncProgramAdvisorId(ctx, workspace._id, programId, id, false);
    } else {
      const oppId = targetId as Id<"opportunities">;
      const opp = await ctx.db.get(oppId);
      if (opp && opp.workspace_id !== workspace._id) {
        throw new Error("Target opportunity does not belong to this workspace.");
      }
      const current = person.linked_opportunity_ids || [];
      const updated = current.filter(oid => oid !== targetId);
      await ctx.db.patch(id, { linked_opportunity_ids: updated });
    }
  },
});

export const toggleStar = mutation({
  args: { id: v.id("persons"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { id, workspace_id }) => {
    const person = await ctx.db.get(id);
    if (!person) throw new Error("Person not found");
    await resolveDocumentWorkspace(ctx, person.workspace_id, workspace_id, "editor");
    await ctx.db.patch(id, { is_starred: !person.is_starred });
  },
});

// ─── Remove person completely ──────────────────────────────────────────
export const remove = mutation({
  args: { id: v.id("persons"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { id, workspace_id }) => {
    const person = await ctx.db.get(id);
    if (!person) return;
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      person.workspace_id,
      workspace_id,
      "editor"
    );

    // 1. Remove person from any grad_applications in this workspace where assigned as recommender
    const allGradApps = await ctx.db
      .query("grad_applications")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    for (const app of allGradApps) {
      if (app.lor_status?.some((lor) => lor.recommender_id === id)) {
        await ctx.db.patch(app._id, {
          lor_status: app.lor_status.filter((lor) => lor.recommender_id !== id),
        });
      }
    }

    // 2. Remove from any programs advisor_ids in this workspace
    const allPrograms = await ctx.db
      .query("programs")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    for (const prog of allPrograms) {
      if (prog.advisor_ids?.includes(id)) {
        await ctx.db.patch(prog._id, {
          advisor_ids: prog.advisor_ids.filter((aid) => aid !== id),
        });
      }
    }

    // 3. Remove recommender_messages scoped to workspace
    const messages = await ctx.db
      .query("recommender_messages")
      .withIndex("by_recommender", (q) => q.eq("recommender_id", id))
      .collect();
    for (const msg of messages) {
      if (msg.workspace_id === workspace._id) {
        await ctx.db.delete(msg._id);
      }
    }

    // 4. Remove deadline_events referencing this person scoped to workspace
    const deadlineEvents = await ctx.db
      .query("deadline_events")
      .withIndex("by_entity", (q) =>
        q.eq("linked_entity_type", "person").eq("linked_entity_id", id)
      )
      .collect();
    for (const de of deadlineEvents) {
      if (de.workspace_id === workspace._id) {
        await ctx.db.delete(de._id);
      }
    }

    // 5. Remove any recommender document shares for this recommender
    const docShares = await ctx.db
      .query("recommender_document_shares")
      .withIndex("by_workspace_recommender", (q) =>
        q.eq("workspace_id", workspace._id).eq("recommender_id", id)
      )
      .collect();
    for (const share of docShares) {
      await ctx.db.delete(share._id);
    }

    // 6. Delete the person record
    await ctx.db.delete(id);
  },
});

// ─── Unassign as Recommender Role (keeps contact, changes role) ─────────
export const unassignRecommenderRole = mutation({
  args: {
    id: v.id("persons"),
    workspace_id: v.optional(v.id("workspaces")),
    newRole: v.optional(
      v.union(
        v.literal("professor_pi"),
        v.literal("other"),
        v.literal("alumnus"),
        v.literal("recruiter"),
        v.literal("hr_contact")
      )
    ),
  },
  handler: async (ctx, { id, workspace_id, newRole }) => {
    const person = await ctx.db.get(id);
    if (!person) throw new Error("Person not found");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      person.workspace_id,
      workspace_id,
      "editor"
    );

    // Remove any active LOR assignments across grad applications in this workspace
    const allGradApps = await ctx.db
      .query("grad_applications")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    for (const app of allGradApps) {
      if (app.lor_status?.some((lor) => lor.recommender_id === id)) {
        await ctx.db.patch(app._id, {
          lor_status: app.lor_status.filter((lor) => lor.recommender_id !== id),
        });
      }
    }

    await ctx.db.patch(id, {
      role: newRole || "professor_pi",
      portal_enabled: false,
    });
  },
});
