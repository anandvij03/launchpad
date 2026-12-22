import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import {
  assertRecordsInWorkspace,
  resolveDocumentWorkspace,
  resolveTargetWorkspace,
} from "./authHelpers";

export const listAll = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, args) => {
    const { workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "viewer");
    return await ctx.db
      .query("test_preps")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
  },
});

export const getByTestType = query({
  args: {
    test_type: v.string(),
    workspace_id: v.optional(v.id("workspaces")),
  },
  handler: async (ctx, args) => {
    const { workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "viewer");
    const preps = await ctx.db
      .query("test_preps")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    return preps.find((tp) => tp.test_type === args.test_type) || null;
  },
});

export const getById = query({
  args: {
    id: v.id("test_preps"),
    workspace_id: v.optional(v.id("workspaces")),
  },
  handler: async (ctx, args) => {
    const tp = await ctx.db.get(args.id);
    if (!tp) return null;
    await resolveDocumentWorkspace(ctx, tp.workspace_id, args.workspace_id, "viewer");
    return tp;
  },
});

export const saveTestPrep = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    test_type: v.string(),
    title: v.optional(v.string()),
    category: v.optional(
      v.union(
        v.literal("general"),
        v.literal("language"),
        v.literal("business_management"),
        v.literal("engineering_technical"),
        v.literal("subject_specific"),
        v.literal("entrance_test")
      )
    ),
    status: v.optional(
      v.union(
        v.literal("planned"),
        v.literal("registered"),
        v.literal("completed")
      )
    ),
    target_date: v.number(),
    score_target: v.string(),
    registration_date: v.optional(v.number()),
    registration_deadline: v.optional(v.number()),
    registration_number: v.optional(v.string()),
    test_center: v.optional(v.string()),
    portal_url: v.optional(v.string()),
    actual_score: v.optional(v.string()),
    score_breakdown: v.optional(v.string()),
    score_valid_until: v.optional(v.number()),
    score_sent_programs: v.optional(v.array(v.id("programs"))),
    cleared_programs: v.optional(v.array(v.id("programs"))),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "editor");
    const preps = await ctx.db
      .query("test_preps")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    const existing = preps.find((tp) => tp.test_type === args.test_type);

    if (existing) {
      await ctx.db.patch(existing._id, {
        title: args.title ?? existing.title,
        category: args.category ?? existing.category,
        status: args.status ?? existing.status,
        target_date: args.target_date,
        score_target: args.score_target,
        registration_date: args.registration_date ?? existing.registration_date,
        registration_deadline: args.registration_deadline ?? existing.registration_deadline,
        registration_number: args.registration_number ?? existing.registration_number,
        test_center: args.test_center ?? existing.test_center,
        portal_url: args.portal_url ?? existing.portal_url,
        actual_score: args.actual_score ?? existing.actual_score,
        score_breakdown: args.score_breakdown ?? existing.score_breakdown,
        score_valid_until: args.score_valid_until ?? existing.score_valid_until,
        notes: args.notes ?? existing.notes,
      });
      return existing._id;
    } else {
      return await ctx.db.insert("test_preps", {
        workspace_id: workspace._id,
        test_type: args.test_type,
        title: args.title,
        category: args.category,
        status: args.status ?? "planned",
        target_date: args.target_date,
        score_target: args.score_target,
        registration_date: args.registration_date,
        registration_deadline: args.registration_deadline,
        registration_number: args.registration_number,
        test_center: args.test_center,
        portal_url: args.portal_url,
        actual_score: args.actual_score,
        score_breakdown: args.score_breakdown,
        score_valid_until: args.score_valid_until,
        score_sent_programs: [],
        notes: args.notes,
        practice_log: [],
      });
    }
  },
});

export const update = mutation({
  args: {
    id: v.id("test_preps"),
    workspace_id: v.optional(v.id("workspaces")),
    test_type: v.optional(v.string()),
    title: v.optional(v.string()),
    category: v.optional(
      v.union(
        v.literal("general"),
        v.literal("language"),
        v.literal("business_management"),
        v.literal("engineering_technical"),
        v.literal("subject_specific"),
        v.literal("entrance_test")
      )
    ),
    status: v.optional(
      v.union(
        v.literal("planned"),
        v.literal("registered"),
        v.literal("completed")
      )
    ),
    target_date: v.optional(v.number()),
    score_target: v.optional(v.string()),
    registration_date: v.optional(v.number()),
    registration_deadline: v.optional(v.number()),
    registration_number: v.optional(v.string()),
    test_center: v.optional(v.string()),
    portal_url: v.optional(v.string()),
    actual_score: v.optional(v.string()),
    score_breakdown: v.optional(v.string()),
    score_valid_until: v.optional(v.number()),
    score_sent_programs: v.optional(v.array(v.id("programs"))),
    cleared_programs: v.optional(v.array(v.id("programs"))),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { id, workspace_id, ...fields }) => {
    const existing = await ctx.db.get(id);
    if (!existing) throw new Error("Test prep record not found");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      existing.workspace_id,
      workspace_id,
      "editor"
    );

    await assertRecordsInWorkspace(
      ctx,
      workspace._id,
      fields.score_sent_programs,
      "Program"
    );
    await assertRecordsInWorkspace(
      ctx,
      workspace._id,
      fields.cleared_programs,
      "Program"
    );

    const patch = Object.fromEntries(
      Object.entries(fields).filter(([_, val]) => val !== undefined)
    );
    if (Object.keys(patch).length > 0) {
      await ctx.db.patch(id, patch);
    }
  },
});

export const remove = mutation({
  args: {
    id: v.id("test_preps"),
    workspace_id: v.optional(v.id("workspaces")),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) return;
    await resolveDocumentWorkspace(ctx, existing.workspace_id, args.workspace_id, "editor");
    await ctx.db.delete(args.id);
  },
});

export const toggleScoreSent = mutation({
  args: {
    testPrepId: v.id("test_preps"),
    programId: v.id("programs"),
    workspace_id: v.optional(v.id("workspaces")),
  },
  handler: async (ctx, args) => {
    const testPrep = await ctx.db.get(args.testPrepId);
    if (!testPrep) throw new Error("Test prep record not found");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      testPrep.workspace_id,
      args.workspace_id,
      "editor"
    );
    await assertRecordsInWorkspace(ctx, workspace._id, [args.programId], "Program");

    const currentList = testPrep.score_sent_programs || [];
    const exists = currentList.includes(args.programId);
    const updated = exists
      ? currentList.filter((id) => id !== args.programId)
      : [...currentList, args.programId];

    await ctx.db.patch(args.testPrepId, { score_sent_programs: updated });
    return !exists;
  },
});

export const completeTest = mutation({
  args: {
    id: v.id("test_preps"),
    workspace_id: v.optional(v.id("workspaces")),
    actual_score: v.string(),
    score_breakdown: v.optional(v.string()),
    score_valid_until: v.optional(v.number()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Test prep record not found");
    await resolveDocumentWorkspace(ctx, existing.workspace_id, args.workspace_id, "editor");

    await ctx.db.patch(args.id, {
      status: "completed",
      actual_score: args.actual_score,
      score_breakdown: args.score_breakdown,
      score_valid_until: args.score_valid_until,
      notes: args.notes,
    });
  },
});

export const toggleProgramCleared = mutation({
  args: {
    testPrepId: v.id("test_preps"),
    programId: v.id("programs"),
    workspace_id: v.optional(v.id("workspaces")),
  },
  handler: async (ctx, args) => {
    const testPrep = await ctx.db.get(args.testPrepId);
    if (!testPrep) throw new Error("Test prep record not found");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      testPrep.workspace_id,
      args.workspace_id,
      "editor"
    );
    await assertRecordsInWorkspace(ctx, workspace._id, [args.programId], "Program");

    const currentList = testPrep.cleared_programs || [];
    const exists = currentList.includes(args.programId);
    const updated = exists
      ? currentList.filter((id) => id !== args.programId)
      : [...currentList, args.programId];

    await ctx.db.patch(args.testPrepId, { cleared_programs: updated });
    return !exists;
  },
});

export const addPracticeEntry = mutation({
  args: {
    testPrepId: v.optional(v.id("test_preps")),
    workspace_id: v.optional(v.id("workspaces")),
    test_type: v.optional(v.string()),
    date: v.number(),
    score: v.string(),
    verbal: v.optional(v.string()),
    quant: v.optional(v.string()),
    writing: v.optional(v.string()),
    sections: v.optional(v.string()),
    source: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let testPrep = null;
    if (args.testPrepId) {
      testPrep = await ctx.db.get(args.testPrepId);
      if (testPrep) {
        await resolveDocumentWorkspace(ctx, testPrep.workspace_id, args.workspace_id, "editor");
      }
    } else if (args.test_type) {
      const { workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "editor");
      const preps = await ctx.db
        .query("test_preps")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect();
      testPrep = preps.find((tp) => tp.test_type === args.test_type) || null;
    }

    if (!testPrep) {
      throw new Error(`Test preparation record not found. Please create it first.`);
    }

    const practiceEntry = {
      date: args.date,
      practice_score: args.score,
      verbal: args.verbal,
      quant: args.quant,
      writing: args.writing,
      sections: args.sections,
      source: args.source,
      notes: args.notes,
    };

    await ctx.db.patch(testPrep._id, {
      practice_log: [...(testPrep.practice_log || []), practiceEntry],
    });
  },
});

export const removePracticeEntry = mutation({
  args: {
    testPrepId: v.id("test_preps"),
    workspace_id: v.optional(v.id("workspaces")),
    entryIndex: v.number(),
  },
  handler: async (ctx, args) => {
    const testPrep = await ctx.db.get(args.testPrepId);
    if (!testPrep) throw new Error("Test prep record not found");
    await resolveDocumentWorkspace(ctx, testPrep.workspace_id, args.workspace_id, "editor");

    const currentLog = [...(testPrep.practice_log || [])];
    if (args.entryIndex < 0 || args.entryIndex >= currentLog.length) {
      throw new Error("Invalid practice log entry index");
    }

    currentLog.splice(args.entryIndex, 1);
    await ctx.db.patch(args.testPrepId, { practice_log: currentLog });
  },
});

export const getTestRequirementsMatrix = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, args) => {
    const { workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "viewer");
    const [programs, testPreps] = await Promise.all([
      ctx.db
        .query("programs")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
      ctx.db
        .query("test_preps")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
    ]);

    // Map test types to preps
    const prepMap = new Map(testPreps.map((tp) => [tp.test_type.toUpperCase(), tp]));

    // Extract all exams mentioned across programs
    const matrix = programs.map((p) => {
      const req = p.requirements;
      const additionalExams = req?.additional_exams || [];

      return {
        programId: p._id,
        university: p.university,
        programName: p.program_name || p.department,
        degreeType: p.degree_type,
        tier: p.tier,
        status: p.status,
        deadline: p.application_deadline,
        tests: {
          gre: {
            required: req?.gre_required || "no",
            verbal: req?.min_gre_verbal || null,
            quant: req?.min_gre_quant || null,
            writing: req?.min_gre_writing || null,
            prep: prepMap.get("GRE") || null,
            scoreSent: prepMap.get("GRE")?.score_sent_programs?.includes(p._id) || false,
          },
          toefl: {
            required: req?.toefl_required || "no",
            minScore: req?.min_toefl_score || null,
            minIelts: req?.min_ielts_score || null,
            prep: prepMap.get("TOEFL") || prepMap.get("IELTS") || null,
            scoreSent: (prepMap.get("TOEFL")?.score_sent_programs?.includes(p._id) || 
                        prepMap.get("IELTS")?.score_sent_programs?.includes(p._id)) || false,
          },
          gmat: {
            required: req?.gmat_required || "no",
            minScore: req?.min_gmat_score || null,
            prep: prepMap.get("GMAT") || null,
            scoreSent: prepMap.get("GMAT")?.score_sent_programs?.includes(p._id) || false,
          },
          gate: {
            required: req?.gate_required || "no",
            minScore: req?.min_gate_score || null,
            prep: prepMap.get("GATE") || null,
            scoreSent: prepMap.get("GATE")?.score_sent_programs?.includes(p._id) || false,
          },
          additional: additionalExams.map((ae) => {
            const prep = prepMap.get(ae.name.toUpperCase()) || null;
            return {
              name: ae.name,
              required: ae.required,
              minScore: ae.min_score || null,
              notes: ae.notes || null,
              prep,
              scoreSent: prep?.score_sent_programs?.includes(p._id) || false,
            };
          }),
        },
      };
    });

    return {
      matrix,
      testPreps,
    };
  },
});

export const seedFromRequirements = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    extraTestTypes: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const { workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "editor");
    const [programs, gradApps, existingTests] = await Promise.all([
      ctx.db
        .query("programs")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
      ctx.db
        .query("grad_applications")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
      ctx.db
        .query("test_preps")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
    ]);

    const existingTypes = new Set(
      existingTests.map((t) => t.test_type.trim().toUpperCase())
    );

    const discovered = new Map<
      string,
      {
        test_type: string;
        category:
          | "general"
          | "language"
          | "business_management"
          | "engineering_technical"
          | "subject_specific"
          | "entrance_test";
        score_target: string;
      }
    >();

    for (const p of programs) {
      if (p.status === "dropped") continue;
      const req = p.requirements;
      if (!req) continue;

      if (req.gre_required === "yes" || req.gre_required === true) {
        discovered.set("GRE", {
          test_type: "GRE",
          category: "general",
          score_target: req.min_gre_quant && req.min_gre_verbal
            ? `${parseInt(req.min_gre_quant, 10) + parseInt(req.min_gre_verbal, 10) || 320}+`
            : "320+",
        });
      }
      if (req.toefl_required === "yes" || req.toefl_required === true) {
        if (req.min_ielts_score && !req.min_toefl_score) {
          discovered.set("IELTS", {
            test_type: "IELTS",
            category: "language",
            score_target: `${req.min_ielts_score}+`,
          });
        } else {
          discovered.set("TOEFL", {
            test_type: "TOEFL",
            category: "language",
            score_target: req.min_toefl_score ? `${req.min_toefl_score}+` : "100+",
          });
        }
      }
      if (req.gmat_required === "yes" || req.gmat_required === true) {
        discovered.set("GMAT", {
          test_type: "GMAT",
          category: "business_management",
          score_target: req.min_gmat_score ? `${req.min_gmat_score}+` : "700+",
        });
      }
      if (req.gate_required === "yes" || req.gate_required === true) {
        discovered.set("GATE", {
          test_type: "GATE",
          category: "engineering_technical",
          score_target: req.min_gate_score ? `${req.min_gate_score}+` : "700+",
        });
      }
      if (req.additional_exams && Array.isArray(req.additional_exams)) {
        for (const ae of req.additional_exams) {
          if (ae.required !== "no" && ae.name?.trim()) {
            const key = ae.name.trim().toUpperCase();
            if (!discovered.has(key)) {
              discovered.set(key, {
                test_type: ae.name.trim(),
                category: "subject_specific",
                score_target: ae.min_score || "Target",
              });
            }
          }
        }
      }
    }

    for (const ga of gradApps) {
      for (const t of ga.test_scores_required || []) {
        if (t !== "none") {
          const key = t.toUpperCase();
          if (!discovered.has(key)) {
            discovered.set(key, {
              test_type: t,
              category: key === "TOEFL" || key === "IELTS" ? "language" : "general",
              score_target: key === "GRE" ? "320+" : key === "TOEFL" ? "100+" : "7.5+",
            });
          }
        }
      }
    }

    for (const extra of args.extraTestTypes || []) {
      const key = extra.trim().toUpperCase();
      if (key && !discovered.has(key)) {
        discovered.set(key, {
          test_type: extra.trim(),
          category: "general",
          score_target: "TBD",
        });
      }
    }

    let created = 0;
    const defaultTargetDate = Date.now() + 1000 * 60 * 60 * 24 * 60;
    for (const [key, item] of discovered.entries()) {
      if (!existingTypes.has(key)) {
        await ctx.db.insert("test_preps", {
          workspace_id: workspace._id,
          test_type: item.test_type,
          category: item.category,
          status: "planned",
          target_date: defaultTargetDate,
          score_target: item.score_target,
          score_sent_programs: [],
          cleared_programs: [],
          practice_log: [],
        });
        existingTypes.add(key);
        created++;
      }
    }

    return { created };
  },
});
