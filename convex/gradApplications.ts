import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const getPipeline = query({
  args: {},
  handler: async (ctx) => {
    const apps = await ctx.db.query("grad_applications").collect();
    
    // We also need the program and org details to render cards
    const enrichedApps = await Promise.all(
      apps.map(async (app) => {
        const program = await ctx.db.get(app.program_id);
        if (!program) return null;
        const org = await ctx.db.get(program.organization_id);
        
        return {
          ...app,
          program,
          organization: org,
        };
      })
    );
    
    return enrichedApps.filter((a) => a !== null);
  },
});

export const create = mutation({
  args: {
    program_id: v.id("programs"),
  },
  handler: async (ctx, args) => {
    // Check if it already exists
    const existing = await ctx.db
      .query("grad_applications")
      .withIndex("by_program", (q) => q.eq("program_id", args.program_id))
      .first();
      
    if (existing) {
      return existing._id;
    }
    
    return await ctx.db.insert("grad_applications", {
      program_id: args.program_id,
      status: "shortlisted",
      required_docs_checklist: [],
      lor_status: [],
      test_scores_required: [],
    });
  },
});

export const syncPipeline = mutation({
  args: {},
  handler: async (ctx) => {
    const programs = await ctx.db.query("programs").collect();
    for (const program of programs) {
      const existing = await ctx.db
        .query("grad_applications")
        .withIndex("by_program", (q) => q.eq("program_id", program._id))
        .first();
      
      if (!existing) {
        await ctx.db.insert("grad_applications", {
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
    await ctx.db.patch(args.id, {
      status: args.status,
    });
  },
});

export const getByProgram = query({
  args: { program_id: v.id("programs") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("grad_applications")
      .withIndex("by_program", (q) => q.eq("program_id", args.program_id))
      .first();
  },
});

export const update = mutation({
  args: {
    id: v.id("grad_applications"),
    lor_status: v.optional(v.array(v.object({
      recommender_id: v.id("persons"),
      status: v.union(
        v.literal("not_requested"),
        v.literal("requested"),
        v.literal("in_progress"),
        v.literal("submitted")
      ),
      reminder_at: v.optional(v.number()),
    }))),
  },
  handler: async (ctx, args) => {
    const { id, ...patch } = args;
    await ctx.db.patch(id, patch);
  }
});

export const assignRecommender = mutation({
  args: {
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
    const person = await ctx.db.get(args.recommender_id);
    if (person) {
      const linked = person.linked_program_ids || [];
      if (!linked.includes(args.program_id)) {
        await ctx.db.patch(person._id, {
          linked_program_ids: [...linked, args.program_id],
        });
      }
    }

    // Also link in programs table
    const program = await ctx.db.get(args.program_id);
    if (program) {
      const advisors = program.advisor_ids || [];
      if (!advisors.includes(args.recommender_id)) {
        await ctx.db.patch(program._id, {
          advisor_ids: [...advisors, args.recommender_id],
        });
      }
    }
  },
});

export const unassignRecommender = mutation({
  args: {
    program_id: v.id("programs"),
    recommender_id: v.id("persons"),
  },
  handler: async (ctx, args) => {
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
    const program = await ctx.db.get(args.program_id);
    if (program && program.advisor_ids) {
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


