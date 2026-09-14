import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

// ─── List programs with joined org ─────────────────────────────────────
export const listWithOrg = query({
  args: {},
  handler: async (ctx) => {
    const programs = await ctx.db.query("programs").order("desc").collect();
    
    return await Promise.all(
      programs.map(async (p) => {
        const org = await ctx.db.get(p.organization_id);
        return { ...p, organization: org };
      })
    );
  },
});

// ─── Get single program with org and contacts ──────────────────────────
export const getWithDetails = query({
  args: { id: v.id("programs") },
  handler: async (ctx, { id }) => {
    const program = await ctx.db.get(id);
    if (!program) return null;
    
    const org = await ctx.db.get(program.organization_id);
    
    // Fetch persons (advisors) linked to this program
    // The schema says `linked_program_ids: v.optional(v.array(v.id("programs")))`
    // We filter persons who have this program ID in their linked array
    const allPersons = await ctx.db.query("persons").collect();
    const advisors = allPersons.filter(p => p.linked_program_ids?.includes(id));
    
    // GradApplication data (if exists) for comparison/pipeline view
    const gradApps = await ctx.db.query("grad_applications")
      .withIndex("by_program", q => q.eq("program_id", id))
      .collect();
    
    const gradApp = gradApps.length > 0 ? gradApps[0] : null;

    return { ...program, organization: org, advisors, gradApp };
  },
});

// ─── Create program ────────────────────────────────────────────────────
export const create = mutation({
  args: {
    university: v.string(),
    program_name: v.optional(v.string()),
    department: v.string(),
    degree_type: v.string(),
    organization_id: v.id("organizations"),
    ranking_note: v.optional(v.string()),
    preference_rank: v.optional(v.number()),
    funding_type: v.union(
      v.literal("funded_assistantship"),
      v.literal("self_funded"),
      v.literal("mixed_unclear")
    ),
    application_deadline: v.number(),
    scholarship_deadline: v.optional(v.number()),
    website: v.string(),
    tier: v.union(v.literal("reach"), v.literal("match"), v.literal("safety")),
    lor_count: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { lor_count, ...restArgs } = args;
    const requirements = lor_count !== undefined ? {
      lor_count,
      gre_required: "no" as const,
      toefl_required: "no" as const,
      personal_statement_required: false,
      writing_sample_required: false,
    } : undefined;

    const programId = await ctx.db.insert("programs", {
      ...restArgs,
      requirements,
      status: "under_consideration",
      advisor_ids: [],
      decision_log: [{
        date: Date.now(),
        action: "added",
        reason: "Initial program import/creation"
      }],
    });
    
    await ctx.db.insert("grad_applications", {
      program_id: programId,
      status: "shortlisted",
      required_docs_checklist: [],
      lor_status: [],
      test_scores_required: [],
    });
    
    return programId;
  },
});

// ─── Update tier ───────────────────────────────────────────────────────
export const updateTier = mutation({
  args: {
    id: v.id("programs"),
    tier: v.union(v.literal("reach"), v.literal("match"), v.literal("safety")),
    reason: v.string(),
  },
  handler: async (ctx, { id, tier, reason }) => {
    const program = await ctx.db.get(id);
    if (!program) throw new Error("Program not found");
    
    await ctx.db.patch(id, {
      tier,
      decision_log: [
        ...program.decision_log,
        {
          date: Date.now(),
          action: "tier_changed",
          reason,
        }
      ]
    });
  },
});

// ─── Update program ────────────────────────────────────────────────────
export const update = mutation({
  args: {
    id: v.id("programs"),
    program_name: v.optional(v.string()),
    department: v.optional(v.string()),
    degree_type: v.optional(v.string()),
    funding_type: v.optional(v.union(
      v.literal("funded_assistantship"),
      v.literal("self_funded"),
      v.literal("mixed_unclear")
    )),
    application_deadline: v.optional(v.number()),
    scholarship_deadline: v.optional(v.number()),
    application_opening_date: v.optional(v.number()),
    rolling_admissions: v.optional(v.boolean()),
    preference_rank: v.optional(v.number()),
    website: v.optional(v.string()),
    portal_url: v.optional(v.string()),
    portal_username: v.optional(v.string()),
    requirements: v.optional(v.object({
      gre_required: v.union(v.literal("yes"), v.literal("no"), v.literal("maybe"), v.boolean()),
      toefl_required: v.union(v.literal("yes"), v.literal("no"), v.literal("maybe"), v.boolean()),
      min_gre_verbal: v.optional(v.string()),
      min_gre_quant: v.optional(v.string()),
      min_gre_writing: v.optional(v.string()),
      min_toefl_score: v.optional(v.string()),
      min_ielts_score: v.optional(v.string()),
      lor_count: v.number(),
      personal_statement_required: v.boolean(),
      writing_sample_required: v.boolean(),
      foreign_language_required: v.optional(v.boolean()),
    })),
    sop_prompts: v.optional(v.array(v.object({
      type: v.string(),
      prompt: v.string(),
      word_limit: v.optional(v.union(v.number(), v.string())),
    }))),
    application_fee: v.optional(v.object({
      amount: v.number(),
      currency: v.string(),
    })),
    course_fee: v.optional(v.object({
      amount: v.number(),
      currency: v.string(),
    })),
  },
  handler: async (ctx, { id, ...fields }) => {
    const patch = Object.fromEntries(
      Object.entries(fields).filter(([_, val]) => val !== undefined)
    );
    if (Object.keys(patch).length > 0) {
      await ctx.db.patch(id, patch);
    }
  },
});

// ─── Add decision log entry ────────────────────────────────────────────
export const addDecisionLogEntry = mutation({
  args: {
    id: v.id("programs"),
    action: v.union(
      v.literal("added"),
      v.literal("tier_changed"),
      v.literal("dropped"),
      v.literal("note")
    ),
    reason: v.string(),
  },
  handler: async (ctx, { id, action, reason }) => {
    const program = await ctx.db.get(id);
    if (!program) throw new Error("Program not found");
    
    await ctx.db.patch(id, {
      decision_log: [
        ...program.decision_log,
        {
          date: Date.now(),
          action,
          reason,
        }
      ]
    });
  },
});

// ─── Update Requirements Checklist ─────────────────────────────────────
export const updateRequirements = mutation({
  args: {
    id: v.id("programs"),
    requirements_checklist: v.array(v.object({
      label: v.string(),
      done: v.boolean(),
      notes: v.optional(v.string()),
    })),
  },
  handler: async (ctx, { id, requirements_checklist }) => {
    await ctx.db.patch(id, { requirements_checklist });
  },
});

// ─── Remove Program ────────────────────────────────────────────────────
export const remove = mutation({
  args: { id: v.id("programs") },
  handler: async (ctx, { id }) => {
    // Delete associated grad application if any
    const gradApps = await ctx.db.query("grad_applications")
      .withIndex("by_program", q => q.eq("program_id", id))
      .collect();
    for (const app of gradApps) {
      await ctx.db.delete(app._id);
    }
    // Delete the program
    await ctx.db.delete(id);
  },
});

// ─── Edit decision log entry ───────────────────────────────────────────
export const editDecisionLogEntry = mutation({
  args: {
    id: v.id("programs"),
    logIndex: v.number(),
    action: v.union(
      v.literal("added"),
      v.literal("tier_changed"),
      v.literal("dropped"),
      v.literal("note")
    ),
    reason: v.string(),
  },
  handler: async (ctx, { id, logIndex, action, reason }) => {
    const program = await ctx.db.get(id);
    if (!program) throw new Error("Program not found");
    const log = [...program.decision_log];
    if (logIndex < 0 || logIndex >= log.length) throw new Error("Invalid log index");
    log[logIndex] = { ...log[logIndex], action, reason };
    await ctx.db.patch(id, { decision_log: log });
  },
});

// ─── Delete decision log entry ─────────────────────────────────────────
export const deleteDecisionLogEntry = mutation({
  args: {
    id: v.id("programs"),
    logIndex: v.number(),
  },
  handler: async (ctx, { id, logIndex }) => {
    const program = await ctx.db.get(id);
    if (!program) throw new Error("Program not found");
    const log = [...program.decision_log];
    if (logIndex < 0 || logIndex >= log.length) throw new Error("Invalid log index");
    log.splice(logIndex, 1);
    await ctx.db.patch(id, { decision_log: log });
  },
});
