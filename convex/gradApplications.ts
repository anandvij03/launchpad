import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import {
  assertRecordsInWorkspace,
  resolveDocumentWorkspace,
  resolveTargetWorkspace,
} from "./authHelpers";

export const getPipeline = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");
    const apps = await ctx.db
      .query("grad_applications")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    
    const uniqueProgramIds = Array.from(new Set(apps.map((app) => app.program_id)));
    const programDocs = await Promise.all(uniqueProgramIds.map((id) => ctx.db.get(id)));
    const validPrograms = programDocs.filter(
      (p): p is NonNullable<typeof p> => Boolean(p && p.workspace_id === workspace._id)
    );
    const programById = new Map(validPrograms.map((p) => [String(p._id), p]));

    const uniqueOrgIds = Array.from(new Set(validPrograms.map((p) => p.organization_id)));
    const orgDocs = await Promise.all(uniqueOrgIds.map((id) => ctx.db.get(id)));
    const orgById = new Map(
      orgDocs
        .filter((o): o is NonNullable<typeof o> => Boolean(o && o.workspace_id === workspace._id))
        .map((o) => [String(o._id), o])
    );

    return apps
      .map((app) => {
        const program = programById.get(String(app.program_id));
        if (!program) return null;
        return {
          ...app,
          program,
          organization: orgById.get(String(program.organization_id)) ?? null,
        };
      })
      .filter((a) => a !== null);
  },
});

export const create = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    program_id: v.id("programs"),
  },
  handler: async (ctx, args) => {
    const program = await ctx.db.get(args.program_id);
    if (!program) throw new Error("Program not found");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      program.workspace_id,
      args.workspace_id,
      "editor"
    );

    // Check if it already exists
    const existing = await ctx.db
      .query("grad_applications")
      .withIndex("by_program", (q) => q.eq("program_id", args.program_id))
      .first();
      
    if (existing) {
      return existing._id;
    }
    
    return await ctx.db.insert("grad_applications", {
      workspace_id: workspace._id,
      program_id: args.program_id,
      status: "shortlisted",
      required_docs_checklist: [],
      lor_status: [],
      test_scores_required: [],
    });
  },
});

export const syncPipeline = mutation({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "editor");
    const programs = await ctx.db
      .query("programs")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    for (const program of programs) {
      const existing = await ctx.db
        .query("grad_applications")
        .withIndex("by_program", (q) => q.eq("program_id", program._id))
        .first();
      
      if (!existing) {
        await ctx.db.insert("grad_applications", {
          workspace_id: workspace._id,
          program_id: program._id,
          status: "shortlisted",
          required_docs_checklist: [],
          lor_status: [],
          test_scores_required: [],
        });
      }
    }
  },
});

export const updateStatus = mutation({
  args: {
    id: v.id("grad_applications"),
    workspace_id: v.optional(v.id("workspaces")),
    status: v.union(
      v.literal("shortlisted"),
      v.literal("requirements_mapped"),
      v.literal("application_started"),
      v.literal("materials_complete"),
      v.literal("submitted"),
      v.literal("interview_additional_requested"),
      v.literal("decision_received")
    ),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Grad application not found");
    await resolveDocumentWorkspace(ctx, existing.workspace_id, args.workspace_id, "editor");

    const patch: Record<string, any> = { status: args.status };
    const isSubmittedOrLater =
      args.status === "submitted" ||
      args.status === "interview_additional_requested" ||
      args.status === "decision_received";

    if (isSubmittedOrLater && !existing.submitted_at) {
      patch.submitted_at = Date.now();
    }

    await ctx.db.patch(args.id, patch);

    // Keep linked program status in sync for system map & shortlist views
    const program = await ctx.db.get(existing.program_id);
    if (
      program &&
      program.workspace_id === existing.workspace_id &&
      program.status !== "dropped"
    ) {
      const mappedProgStatus =
        args.status === "application_started" ? "sop_drafting" : args.status;
      await ctx.db.patch(program._id, { status: mappedProgStatus });
    }
  },
});

export const updatePostSubmission = mutation({
  args: {
    id: v.id("grad_applications"),
    workspace_id: v.optional(v.id("workspaces")),
    status: v.optional(
      v.union(
        v.literal("shortlisted"),
        v.literal("requirements_mapped"),
        v.literal("application_started"),
        v.literal("materials_complete"),
        v.literal("submitted"),
        v.literal("interview_additional_requested"),
        v.literal("decision_received")
      )
    ),
    submitted_at: v.optional(v.union(v.number(), v.null())),
    decision_at: v.optional(v.union(v.number(), v.null())),
    outcome: v.optional(
      v.union(
        v.literal("admit_funded"),
        v.literal("admit_unfunded"),
        v.literal("waitlist"),
        v.literal("reject"),
        v.null()
      )
    ),
    funding_offer_notes: v.optional(v.union(v.string(), v.null())),
    status_portal_url: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, { id, workspace_id, ...updates }) => {
    const existing = await ctx.db.get(id);
    if (!existing) throw new Error("Grad application not found");
    await resolveDocumentWorkspace(ctx, existing.workspace_id, workspace_id, "editor");

    const patch: Record<string, any> = {};
    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined) {
        patch[key] = value === null ? undefined : value;
      }
    }

    const nextStatus = patch.status ?? existing.status;
    const isSubmittedOrLater =
      nextStatus === "submitted" ||
      nextStatus === "interview_additional_requested" ||
      nextStatus === "decision_received";

    if (isSubmittedOrLater && !patch.submitted_at && !existing.submitted_at) {
      patch.submitted_at = Date.now();
    }

    if (Object.keys(patch).length > 0) {
      await ctx.db.patch(id, patch);
    }

    if (patch.status) {
      const program = await ctx.db.get(existing.program_id);
      if (
        program &&
        program.workspace_id === existing.workspace_id &&
        program.status !== "dropped"
      ) {
        const mappedProgStatus =
          patch.status === "application_started" ? "sop_drafting" : patch.status;
        await ctx.db.patch(program._id, { status: mappedProgStatus });
      }
    }
  },
});

export const getByProgram = query({
  args: { program_id: v.id("programs"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, args) => {
    const program = await ctx.db.get(args.program_id);
    if (!program) return null;
    await resolveDocumentWorkspace(ctx, program.workspace_id, args.workspace_id, "viewer");
    return await ctx.db
      .query("grad_applications")
      .withIndex("by_program", (q) => q.eq("program_id", args.program_id))
      .first();
  },
});

export const update = mutation({
  args: {
    id: v.id("grad_applications"),
    workspace_id: v.optional(v.id("workspaces")),
    lor_status: v.optional(v.array(v.object({
      recommender_id: v.id("persons"),
      status: v.union(
        v.literal("not_requested"),
        v.literal("requested"),
        v.literal("in_progress"),
        v.literal("submitted")
      ),
      reminder_at: v.optional(v.number()),
      letter_focus_points: v.optional(v.string()),
      submission_channel: v.optional(
        v.union(
          v.literal("email_invitation"),
          v.literal("portal_link"),
          v.literal("postal_or_other")
        )
      ),
      submitted_at: v.optional(v.number()),
      added_to_portal_at: v.optional(v.number()),
      recommender_note: v.optional(v.string()),
    }))),
  },
  handler: async (ctx, args) => {
    const { id, workspace_id, ...patch } = args;
    const existing = await ctx.db.get(id);
    if (!existing) throw new Error("Grad application not found");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      existing.workspace_id,
      workspace_id,
      "editor"
    );
    if (patch.lor_status) {
      await assertRecordsInWorkspace(
        ctx,
        workspace._id,
        patch.lor_status.map((lor) => lor.recommender_id),
        "Recommender"
      );
    }
    await ctx.db.patch(id, patch);
  }
});

export const assignRecommender = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    program_id: v.id("programs"),
    recommender_id: v.id("persons"),
    status: v.optional(
      v.union(
        v.literal("not_requested"),
        v.literal("requested"),
        v.literal("in_progress"),
        v.literal("submitted")
      )
    ),
  },
  handler: async (ctx, args) => {
    const program = await ctx.db.get(args.program_id);
    if (!program) throw new Error("Program not found");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      program.workspace_id,
      args.workspace_id,
      "editor"
    );
    const person = await ctx.db.get(args.recommender_id);
    if (!person || person.workspace_id !== workspace._id) {
      throw new Error("Recommender does not belong to this workspace.");
    }

    let app = await ctx.db
      .query("grad_applications")
      .withIndex("by_program", (q) => q.eq("program_id", args.program_id))
      .first();

    const newEntry = {
      recommender_id: args.recommender_id,
      status: args.status ?? "not_requested",
    };

    if (!app) {
      await ctx.db.insert("grad_applications", {
        workspace_id: workspace._id,
        program_id: args.program_id,
        status: "shortlisted",
        required_docs_checklist: [],
        lor_status: [newEntry],
        test_scores_required: [],
      });
    } else {
      const currentLor = app.lor_status || [];
      const existingIndex = currentLor.findIndex(
        (l) => l.recommender_id === args.recommender_id
      );

      if (existingIndex === -1) {
        await ctx.db.patch(app._id, {
          lor_status: [...currentLor, newEntry],
        });
      } else if (args.status) {
        const updated = [...currentLor];
        updated[existingIndex] = { ...updated[existingIndex], status: args.status };
        await ctx.db.patch(app._id, { lor_status: updated });
      }
    }

    // Also link in persons table
    const linked = person.linked_program_ids || [];
    if (!linked.includes(args.program_id)) {
      await ctx.db.patch(person._id, {
        linked_program_ids: [...linked, args.program_id],
      });
    }

    // Also link in programs table
    const advisors = program.advisor_ids || [];
    if (!advisors.includes(args.recommender_id)) {
      await ctx.db.patch(program._id, {
        advisor_ids: [...advisors, args.recommender_id],
      });
    }
  },
});

export const unassignRecommender = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    program_id: v.id("programs"),
    recommender_id: v.id("persons"),
  },
  handler: async (ctx, args) => {
    const program = await ctx.db.get(args.program_id);
    if (!program) throw new Error("Program not found");
    await resolveDocumentWorkspace(ctx, program.workspace_id, args.workspace_id, "editor");

    const app = await ctx.db
      .query("grad_applications")
      .withIndex("by_program", (q) => q.eq("program_id", args.program_id))
      .first();

    if (app && app.lor_status) {
      await ctx.db.patch(app._id, {
        lor_status: app.lor_status.filter(
          (l) => l.recommender_id !== args.recommender_id
        ),
      });
    }

    // Also remove from persons linked_program_ids
    const person = await ctx.db.get(args.recommender_id);
    if (person && person.linked_program_ids) {
      await ctx.db.patch(person._id, {
        linked_program_ids: person.linked_program_ids.filter(
          (id) => id !== args.program_id
        ),
      });
    }

    // Also remove from programs advisor_ids
    if (program.advisor_ids) {
      await ctx.db.patch(program._id, {
        advisor_ids: program.advisor_ids.filter(
          (id) => id !== args.recommender_id
        ),
      });
    }
  },
});

export const updateLorStatus = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    program_id: v.id("programs"),
    recommender_id: v.id("persons"),
    status: v.optional(
      v.union(
        v.literal("not_requested"),
        v.literal("requested"),
        v.literal("in_progress"),
        v.literal("submitted")
      )
    ),
    added_to_portal_at: v.optional(v.union(v.number(), v.null())),
    submitted_at: v.optional(v.union(v.number(), v.null())),
  },
  handler: async (ctx, args) => {
    const program = await ctx.db.get(args.program_id);
    if (!program) throw new Error("Program not found");
    await resolveDocumentWorkspace(ctx, program.workspace_id, args.workspace_id, "editor");

    const app = await ctx.db
      .query("grad_applications")
      .withIndex("by_program", (q) => q.eq("program_id", args.program_id))
      .first();

    if (!app || !app.lor_status) return;

    await ctx.db.patch(app._id, {
      lor_status: app.lor_status.map((l) => {
        if (l.recommender_id !== args.recommender_id) return l;
        const newStatus = args.status !== undefined ? args.status : l.status;
        let submittedAt = l.submitted_at;
        if (args.submitted_at !== undefined) {
          submittedAt = args.submitted_at === null ? undefined : args.submitted_at;
        } else if (args.status === "submitted" && !l.submitted_at) {
          submittedAt = Date.now();
        } else if (args.status && args.status !== "submitted") {
          submittedAt = undefined;
        }

        return {
          ...l,
          status: newStatus,
          submitted_at: submittedAt,
          added_to_portal_at:
            args.added_to_portal_at === null
              ? undefined
              : (args.added_to_portal_at !== undefined
                ? args.added_to_portal_at
                : l.added_to_portal_at),
        };
      }),
    });
  },
});


