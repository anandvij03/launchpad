import { contactFields } from "./contactFields";
import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { resolveDocumentWorkspace, resolveTargetWorkspace } from "./authHelpers";
import { deleteDocumentsAndUnreferencedBlobs } from "./documentHelpers";

// ─── List programs with joined org ─────────────────────────────────────
export const listWithOrg = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");
    const programs = await ctx.db
      .query("programs")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .order("desc")
      .collect();
    
    const uniqueOrgIds = Array.from(new Set(programs.map((p) => p.organization_id)));
    const orgDocs = await Promise.all(uniqueOrgIds.map((orgId) => ctx.db.get(orgId)));
    const orgById = new Map(
      orgDocs
        .filter((o): o is NonNullable<typeof o> => Boolean(o && o.workspace_id === workspace._id))
        .map((o) => [String(o._id), o])
    );

    return programs.map((p) => ({
      ...p,
      organization: orgById.get(String(p.organization_id)) ?? null,
    }));
  },
});

// ─── Get single program with org and contacts ──────────────────────────
export const getWithDetails = query({
  args: { id: v.id("programs"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { id, workspace_id }) => {
    const program = await ctx.db.get(id);
    if (!program) return null;
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      program.workspace_id,
      workspace_id,
      "viewer"
    );
    
    const orgDoc = await ctx.db.get(program.organization_id);
    const org = orgDoc && orgDoc.workspace_id === workspace._id ? orgDoc : null;
    
    // Fetch persons (advisors) linked to this program within the same workspace
    const allPersons = await ctx.db
      .query("persons")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    const advisors = allPersons.filter(p => p.linked_program_ids?.includes(id)).map(contactFields);
    
    // GradApplication data (if exists) for comparison/pipeline view
    const gradApps = (await ctx.db.query("grad_applications")
      .withIndex("by_program", q => q.eq("program_id", id))
      .collect()).filter((ga) => ga.workspace_id === workspace._id);
    
    const gradApp = gradApps.length > 0 ? gradApps[0] : null;

    return { ...program, organization: org, advisors, gradApp };
  },
});

// ─── Create program ────────────────────────────────────────────────────
export const create = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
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
    application_opening_date: v.optional(v.number()),
    application_deadline: v.number(),
    scholarship_deadline: v.optional(v.number()),
    website: v.string(),
    tier: v.union(v.literal("reach"), v.literal("match"), v.literal("safety")),
    lor_count: v.optional(v.number()),
    has_biyearly_intake: v.optional(v.boolean()),
    primary_intake_term: v.optional(v.string()),
    secondary_intake_term: v.optional(v.string()),
    secondary_intake_deadline: v.optional(v.number()),
    secondary_scholarship_deadline: v.optional(v.number()),
    secondary_opening_date: v.optional(v.number()),
    target_intake: v.optional(
      v.union(v.literal("primary"), v.literal("secondary"), v.literal("both"))
    ),
  },
  handler: async (ctx, { workspace_id, ...args }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "editor");
    const org = await ctx.db.get(args.organization_id);
    if (!org || org.workspace_id !== workspace._id) {
      throw new Error("Organization does not belong to this workspace.");
    }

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
      workspace_id: workspace._id,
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
      workspace_id: workspace._id,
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
    workspace_id: v.optional(v.id("workspaces")),
    tier: v.union(v.literal("reach"), v.literal("match"), v.literal("safety")),
    reason: v.string(),
  },
  handler: async (ctx, { id, workspace_id, tier, reason }) => {
    const program = await ctx.db.get(id);
    if (!program) throw new Error("Program not found");
    await resolveDocumentWorkspace(ctx, program.workspace_id, workspace_id, "editor");
    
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
    workspace_id: v.optional(v.id("workspaces")),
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
    has_biyearly_intake: v.optional(v.boolean()),
    primary_intake_term: v.optional(v.string()),
    secondary_intake_term: v.optional(v.string()),
    secondary_intake_deadline: v.optional(v.number()),
    secondary_scholarship_deadline: v.optional(v.number()),
    secondary_opening_date: v.optional(v.number()),
    target_intake: v.optional(
      v.union(v.literal("primary"), v.literal("secondary"), v.literal("both"))
    ),
    preference_rank: v.optional(v.number()),
    website: v.optional(v.string()),
    portal_url: v.optional(v.string()),
    status_portal_url: v.optional(v.union(v.string(), v.null())),
    portal_username: v.optional(v.string()),
    requirements: v.optional(v.object({
      gre_required: v.union(v.literal("yes"), v.literal("no"), v.literal("maybe"), v.literal("optional"), v.boolean()),
      toefl_required: v.union(v.literal("yes"), v.literal("no"), v.literal("maybe"), v.literal("optional"), v.boolean()),
      gmat_required: v.optional(v.union(v.literal("yes"), v.literal("no"), v.literal("maybe"), v.literal("optional"), v.boolean())),
      min_gmat_score: v.optional(v.string()),
      gate_required: v.optional(v.union(v.literal("yes"), v.literal("no"), v.literal("maybe"), v.literal("optional"), v.boolean())),
      min_gate_score: v.optional(v.string()),
      additional_exams: v.optional(v.array(v.object({
        id: v.optional(v.string()),
        name: v.string(),
        required: v.union(v.literal("yes"), v.literal("no"), v.literal("maybe"), v.literal("optional"), v.literal("recommended")),
        min_score: v.optional(v.string()),
        notes: v.optional(v.string()),
      }))),
      min_gre_verbal: v.optional(v.string()),
      min_gre_quant: v.optional(v.string()),
      min_gre_writing: v.optional(v.string()),
      min_toefl_score: v.optional(v.string()),
      min_ielts_score: v.optional(v.string()),
      lor_count: v.number(),
      sop_required: v.optional(v.boolean()),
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
  handler: async (ctx, { id, workspace_id, ...fields }) => {
    const program = await ctx.db.get(id);
    if (!program) throw new Error("Program not found");
    await resolveDocumentWorkspace(ctx, program.workspace_id, workspace_id, "editor");
    const patch: Record<string, any> = {};
    for (const [key, val] of Object.entries(fields)) {
      if (val !== undefined) {
        patch[key] = val === null ? undefined : val;
      }
    }
    if (Object.keys(patch).length > 0) {
      await ctx.db.patch(id, patch);
    }
  },
});

// ─── Add decision log entry ────────────────────────────────────────────
export const addDecisionLogEntry = mutation({
  args: {
    id: v.id("programs"),
    workspace_id: v.optional(v.id("workspaces")),
    action: v.union(
      v.literal("added"),
      v.literal("tier_changed"),
      v.literal("dropped"),
      v.literal("note")
    ),
    reason: v.string(),
  },
  handler: async (ctx, { id, workspace_id, action, reason }) => {
    const program = await ctx.db.get(id);
    if (!program) throw new Error("Program not found");
    await resolveDocumentWorkspace(ctx, program.workspace_id, workspace_id, "editor");
    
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
    workspace_id: v.optional(v.id("workspaces")),
    requirements_checklist: v.array(v.object({
      label: v.string(),
      done: v.boolean(),
      notes: v.optional(v.string()),
    })),
  },
  handler: async (ctx, { id, workspace_id, requirements_checklist }) => {
    const program = await ctx.db.get(id);
    if (!program) throw new Error("Program not found");
    await resolveDocumentWorkspace(ctx, program.workspace_id, workspace_id, "editor");
    await ctx.db.patch(id, { requirements_checklist });
  },
});

// ─── Remove Program ────────────────────────────────────────────────────
export const remove = mutation({
  args: { id: v.id("programs"), workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { id, workspace_id }) => {
    const program = await ctx.db.get(id);
    if (!program) return;
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      program.workspace_id,
      workspace_id,
      "editor"
    );
    // 1. Delete associated grad applications and their deadline events within this workspace
    const gradApps = await ctx.db
      .query("grad_applications")
      .withIndex("by_program", (q) => q.eq("program_id", id))
      .collect();
    for (const app of gradApps) {
      if (app.workspace_id !== workspace._id) continue;
      const appDeadlines = await ctx.db
        .query("deadline_events")
        .withIndex("by_entity", (q) =>
          q.eq("linked_entity_type", "grad_application").eq("linked_entity_id", app._id)
        )
        .collect();
      for (const de of appDeadlines) {
        if (de.workspace_id === workspace._id) {
          await ctx.db.delete(de._id);
        }
      }
      await ctx.db.delete(app._id);
    }

    // 2. Delete associated essay/SOP drafts within this workspace
    const drafts = await ctx.db
      .query("essay_drafts")
      .withIndex("by_program", (q) => q.eq("program_id", id))
      .collect();
    for (const draft of drafts) {
      if (draft.workspace_id === workspace._id) {
        await ctx.db.delete(draft._id);
      }
    }

    // 3. Delete program-scoped documents via shared deletion routine
    const progDocs = await ctx.db
      .query("documents")
      .withIndex("by_workspace_target", (q) =>
        q.eq("workspace_id", workspace._id).eq("target_type", "program").eq("target_id", id)
      )
      .collect();
    await deleteDocumentsAndUnreferencedBlobs(ctx, {
      workspaceId: workspace._id,
      documents: progDocs,
    });

    // 4. Unlink scholarships and notes rather than destroying user records
    const linkedScholarships = await ctx.db
      .query("scholarships")
      .withIndex("by_program", (q) => q.eq("program_id", id))
      .collect();
    for (const sch of linkedScholarships) {
      if (sch.workspace_id === workspace._id) {
        await ctx.db.patch(sch._id, { program_id: undefined });
      }
    }

    const mastersNotes = await ctx.db
      .query("notes")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    for (const note of mastersNotes) {
      if (note.track === "masters" && note.program_id === id) {
        await ctx.db.patch(note._id, { program_id: undefined });
      }
    }

    // 5. Unlink from persons.linked_program_ids and test_preps program arrays
    const persons = await ctx.db
      .query("persons")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    for (const person of persons) {
      if (person.linked_program_ids?.includes(id)) {
        await ctx.db.patch(person._id, {
          linked_program_ids: person.linked_program_ids.filter((pid) => pid !== id),
        });
      }
    }

    const testPreps = await ctx.db
      .query("test_preps")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    for (const tp of testPreps) {
      const hasSent = tp.score_sent_programs?.includes(id);
      const hasCleared = tp.cleared_programs?.includes(id);
      if (hasSent || hasCleared) {
        await ctx.db.patch(tp._id, {
          score_sent_programs: hasSent
            ? tp.score_sent_programs!.filter((pid) => pid !== id)
            : tp.score_sent_programs,
          cleared_programs: hasCleared
            ? tp.cleared_programs!.filter((pid) => pid !== id)
            : tp.cleared_programs,
        });
      }
    }

    // 6. Delete the program itself
    await ctx.db.delete(id);
  },
});

// ─── Edit decision log entry ───────────────────────────────────────────
export const editDecisionLogEntry = mutation({
  args: {
    id: v.id("programs"),
    workspace_id: v.optional(v.id("workspaces")),
    logIndex: v.number(),
    action: v.union(
      v.literal("added"),
      v.literal("tier_changed"),
      v.literal("dropped"),
      v.literal("note")
    ),
    reason: v.string(),
  },
  handler: async (ctx, { id, workspace_id, logIndex, action, reason }) => {
    const program = await ctx.db.get(id);
    if (!program) throw new Error("Program not found");
    await resolveDocumentWorkspace(ctx, program.workspace_id, workspace_id, "editor");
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
    workspace_id: v.optional(v.id("workspaces")),
    logIndex: v.number(),
  },
  handler: async (ctx, { id, workspace_id, logIndex }) => {
    const program = await ctx.db.get(id);
    if (!program) throw new Error("Program not found");
    await resolveDocumentWorkspace(ctx, program.workspace_id, workspace_id, "editor");
    const log = [...program.decision_log];
    if (logIndex < 0 || logIndex >= log.length) throw new Error("Invalid log index");
    log.splice(logIndex, 1);
    await ctx.db.patch(id, { decision_log: log });
  },
});

// ─── Get Salient Export Data (Sanitized for Context Distribution) ───────
export const getSalientExportData = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");
    // Concurrent retrieval of programs and candidate advisors graph scoped to workspace
    const [programs, allPersons] = await Promise.all([
      ctx.db.query("programs").withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id)).collect(),
      ctx.db.query("persons").withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id)).collect(),
    ]);
    
    const exportItems = await Promise.all(
      programs.map(async (p) => {
        // Concurrently fetch organization metadata and grad application pipeline state
        const [org, gradApp] = await Promise.all([
          ctx.db.get(p.organization_id),
          ctx.db
            .query("grad_applications")
            .withIndex("by_program", (q) => q.eq("program_id", p._id))
            .first(),
        ]);

        // Resolve prospective faculty PIs & research advisors (public-facing only: name, research areas, profile link)
        const directAdvisorIds = new Set(p.advisor_ids || []);
        const matchedAdvisors = allPersons
          .filter(
            (person) =>
              directAdvisorIds.has(person._id) ||
              (person.linked_program_ids && person.linked_program_ids.includes(p._id))
          )
          .map((a) => ({
            id: a._id,
            name: a.name,
            role: a.role,
            research_areas: a.research_areas || [],
            profile_url: a.profile_url || a.linkedin_url || null,
          }));

        // Resolve official document checklist addenda
        const rawChecklist =
          (p.requirements_checklist && p.requirements_checklist.length > 0)
            ? p.requirements_checklist
            : (gradApp?.required_docs_checklist || []);

        const checklist = rawChecklist.map((c) => ({
          label: c.label,
          done: Boolean(c.done),
          notes: c.notes || null,
        }));

        // Resolve official SOP & essay prompts addenda
        const sopPrompts = (p.sop_prompts || []).map((sp) => ({
          type: sp.type,
          prompt: sp.prompt,
          word_limit: sp.word_limit ? String(sp.word_limit) : null,
        }));

        return {
          id: p._id,
          university: p.university,
          organization_name: org?.name || p.university,
          location: org?.location || "Unknown",
          qs_ranking: org?.qs_ranking ?? null,
          ranking_note: p.ranking_note || null,
          website: p.website || org?.website || "",
          portal_url: p.portal_url || null,
          program_name: p.program_name || p.department,
          department: p.department,
          degree_type: p.degree_type,
          tier: p.tier,
          preference_rank: p.preference_rank ?? null,
          funding_type: p.funding_type,
          application_deadline: p.application_deadline,
          scholarship_deadline: p.scholarship_deadline ?? null,
          application_opening_date: p.application_opening_date ?? null,
          rolling_admissions: Boolean(p.rolling_admissions),
          has_biyearly_intake: Boolean(p.has_biyearly_intake),
          primary_intake_term: p.primary_intake_term || "Fall",
          secondary_intake_term: p.secondary_intake_term || (p.has_biyearly_intake ? "Spring" : null),
          secondary_intake_deadline: p.secondary_intake_deadline ?? null,
          secondary_scholarship_deadline: p.secondary_scholarship_deadline ?? null,
          secondary_opening_date: p.secondary_opening_date ?? null,
          target_intake: p.target_intake || (p.has_biyearly_intake ? "primary" : null),
          pipeline_status: gradApp?.status || p.status,
          decision_timeline: gradApp?.decision_at ?? null,
          outcome: gradApp?.outcome ?? null,
          test_scores_required: gradApp?.test_scores_required || [],
          requirements: {
            gre_required: p.requirements?.gre_required ?? "no",
            min_gre_verbal: p.requirements?.min_gre_verbal || null,
            min_gre_quant: p.requirements?.min_gre_quant || null,
            min_gre_writing: p.requirements?.min_gre_writing || null,
            toefl_required: p.requirements?.toefl_required ?? "no",
            min_toefl_score: p.requirements?.min_toefl_score || null,
            min_ielts_score: p.requirements?.min_ielts_score || null,
            gmat_required: p.requirements?.gmat_required ?? "no",
            min_gmat_score: p.requirements?.min_gmat_score || null,
            gate_required: p.requirements?.gate_required ?? "no",
            min_gate_score: p.requirements?.min_gate_score || null,
            additional_exams: p.requirements?.additional_exams || [],
            lor_count: p.requirements?.lor_count ?? 0,
            sop_required: p.requirements?.sop_required ?? Boolean(p.requirements?.writing_sample_required),
            personal_statement_required: Boolean(p.requirements?.personal_statement_required),
            writing_sample_required: p.requirements?.sop_required !== undefined
              ? Boolean(p.requirements?.writing_sample_required)
              : false,
            foreign_language_required: Boolean(p.requirements?.foreign_language_required),
          },
          requirements_checklist: checklist,
          sop_prompts: sopPrompts,
          advisors: matchedAdvisors,
          application_fee: p.application_fee
            ? { amount: p.application_fee.amount, currency: p.application_fee.currency }
            : null,
          course_fee: p.course_fee
            ? { amount: p.course_fee.amount, currency: p.course_fee.currency }
            : null,
        };
      })
    );

    // Sort by preference rank if available, otherwise tier (reach -> match -> safety), then deadline
    const tierOrder: Record<string, number> = { reach: 1, match: 2, safety: 3 };
    return exportItems.sort((a, b) => {
      if (a.preference_rank !== null && b.preference_rank !== null) {
        return a.preference_rank - b.preference_rank;
      }
      if (a.preference_rank !== null) return -1;
      if (b.preference_rank !== null) return 1;

      const tierA = tierOrder[a.tier] || 99;
      const tierB = tierOrder[b.tier] || 99;
      if (tierA !== tierB) return tierA - tierB;

      return (a.application_deadline || 0) - (b.application_deadline || 0);
    });
  },
});

