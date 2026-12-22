import { contactFields } from "./contactFields";
import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import {
  assertRecordsInWorkspace,
  filterIdsInWorkspace,
  resolveDocumentWorkspace,
  resolveTargetWorkspace,
} from "./authHelpers";

export const DEFAULT_SOP_SECTIONS = [
  {
    id: "hook_motivation",
    title: "1. Hook & Academic Spark",
    target_words: 150,
    notes: "Define the specific problem, research question, or project that solidified your academic direction. Avoid childhood cliches.",
    content: "",
    completed: false,
  },
  {
    id: "research_track_record",
    title: "2. Academic & Technical Track Record",
    target_words: 350,
    notes: "Detail 1-2 major technical/research experiences. Highlight methodology, quantitative results, publications, and technical problem-solving.",
    content: "",
    completed: false,
  },
  {
    id: "faculty_program_fit",
    title: "3. Institutional & Faculty Alignment",
    target_words: 300,
    notes: "Name specific shortlisted professors, their active labs, and current papers. Explain how your skills directly connect to their ongoing research.",
    content: "",
    completed: false,
  },
  {
    id: "future_vision",
    title: "4. Career Vision & Long-Term Goals",
    target_words: 200,
    notes: "Outline your immediate post-degree trajectory (PhD or industry R&D) and your 5-10 year contribution to the field.",
    content: "",
    completed: false,
  },
];

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export const listByProgram = query({
  args: {
    program_id: v.id("programs"),
    workspace_id: v.optional(v.id("workspaces")),
  },
  handler: async (ctx, args) => {
    const program = await ctx.db.get(args.program_id);
    if (!program) return [];
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      program.workspace_id,
      args.workspace_id,
      "viewer"
    );
    const drafts = await ctx.db
      .query("essay_drafts")
      .withIndex("by_program", (q) => q.eq("program_id", args.program_id))
      .collect();
    return drafts.filter((d) => d.workspace_id === workspace._id);
  },
});

export const listMasterTemplates = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, args) => {
    const { workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "viewer");
    const drafts = await ctx.db
      .query("essay_drafts")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .collect();
    // Master templates have no program_id
    return drafts.filter((d) => !d.program_id);
  },
});

export const getDraft = query({
  args: {
    id: v.id("essay_drafts"),
    workspace_id: v.optional(v.id("workspaces")),
  },
  handler: async (ctx, args) => {
    const draft = await ctx.db.get(args.id);
    if (!draft) return null;
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      draft.workspace_id,
      args.workspace_id,
      "viewer"
    );

    // Enrich with program details if program_id exists
    let program = null;
    const faculty = [];
    if (draft.program_id) {
      const candidateProgram = await ctx.db.get(draft.program_id);
      if (candidateProgram && candidateProgram.workspace_id === workspace._id) {
        program = candidateProgram;
        const seenIds = new Set<string>();
        for (const advisorId of program.advisor_ids || []) {
          const person = await ctx.db.get(advisorId);
          if (person?.workspace_id === workspace._id && !seenIds.has(String(person._id))) {
            seenIds.add(String(person._id));
            faculty.push(contactFields(person));
          }
        }
        // Also include professors linked via persons.linked_program_ids even if advisor_ids wasn't synced yet
        const allPersons = await ctx.db
          .query("persons")
          .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
          .collect();
        for (const person of allPersons) {
          if (
            person.role === "professor_pi" &&
            person.linked_program_ids?.includes(draft.program_id) &&
            !seenIds.has(String(person._id))
          ) {
            seenIds.add(String(person._id));
            faculty.push(contactFields(person));
          }
        }
      }
    }

    return {
      ...draft,
      program,
      faculty,
    };
  },
});

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

export const createDraft = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    program_id: v.optional(v.id("programs")),
    title: v.string(),
    essay_type: v.string(),
    prompt_index: v.optional(v.number()),
    prompt_text: v.optional(v.string()),
    word_limit: v.optional(v.union(v.number(), v.string())),
    target_word_count: v.optional(v.number()),
    mode: v.optional(v.union(v.literal("structured"), v.literal("freeform"))),
    sections: v.optional(
      v.array(
        v.object({
          id: v.string(),
          title: v.string(),
          target_words: v.optional(v.number()),
          notes: v.optional(v.string()),
          content: v.string(),
          completed: v.optional(v.boolean()),
        })
      )
    ),
    content: v.optional(v.string()),
    target_faculty_ids: v.optional(v.array(v.id("persons"))),
    google_doc_url: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let workspace;
    if (args.program_id) {
      const program = await ctx.db.get(args.program_id);
      if (!program) throw new Error("Program not found");
      ({ workspace } = await resolveDocumentWorkspace(
        ctx,
        program.workspace_id,
        args.workspace_id,
        "editor"
      ));
    } else {
      ({ workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "editor"));
    }

    await assertRecordsInWorkspace(
      ctx,
      workspace._id,
      args.target_faculty_ids,
      "Target faculty member"
    );

    // Calculate total target words if limit is numeric
    let numericLimit: number | undefined = undefined;
    if (typeof args.word_limit === "number") {
      numericLimit = args.word_limit;
    } else if (typeof args.word_limit === "string") {
      const parsed = parseInt(args.word_limit.replace(/[^\d]/g, ""), 10);
      if (!isNaN(parsed)) numericLimit = parsed;
    }

    // Determine initial sections
    let initialSections = args.sections;
    if (!initialSections || initialSections.length === 0) {
      if (numericLimit) {
        // Distribute word budget proportionally
        initialSections = [
          {
            ...DEFAULT_SOP_SECTIONS[0],
            target_words: Math.round(numericLimit * 0.15),
          },
          {
            ...DEFAULT_SOP_SECTIONS[1],
            target_words: Math.round(numericLimit * 0.40),
          },
          {
            ...DEFAULT_SOP_SECTIONS[2],
            target_words: Math.round(numericLimit * 0.30),
          },
          {
            ...DEFAULT_SOP_SECTIONS[3],
            target_words: Math.round(numericLimit * 0.15),
          },
        ];
      } else {
        initialSections = DEFAULT_SOP_SECTIONS;
      }
    }

    // Count existing drafts for this program/master to determine version for this specific essay
    let version = 1;
    if (args.program_id) {
      const existing = await ctx.db
        .query("essay_drafts")
        .withIndex("by_program", (q) => q.eq("program_id", args.program_id))
        .collect();
      const matchingTypeDrafts = existing.filter(
        (e) =>
          (args.prompt_index !== undefined && e.prompt_index === args.prompt_index) ||
          e.essay_type.toLowerCase() === args.essay_type.toLowerCase()
      );
      if (matchingTypeDrafts.length > 0) {
        version = Math.max(...matchingTypeDrafts.map((e) => e.version || 1)) + 1;
      }
    }

    const now = Date.now();
    return await ctx.db.insert("essay_drafts", {
      workspace_id: workspace._id,
      program_id: args.program_id,
      title: args.title,
      essay_type: args.essay_type,
      prompt_index: args.prompt_index,
      prompt_text: args.prompt_text,
      word_limit: args.word_limit,
      target_word_count: numericLimit || args.target_word_count || 1000,
      mode: args.mode || "structured",
      sections: initialSections,
      content: args.content || "",
      version,
      status: "outlining",
      target_faculty_ids: args.target_faculty_ids,
      google_doc_url: args.google_doc_url,
      created_at: now,
      updated_at: now,
    });
  },
});

export const saveDraft = mutation({
  args: {
    id: v.id("essay_drafts"),
    workspace_id: v.optional(v.id("workspaces")),
    title: v.optional(v.string()),
    mode: v.optional(v.union(v.literal("structured"), v.literal("freeform"))),
    sections: v.optional(
      v.array(
        v.object({
          id: v.string(),
          title: v.string(),
          target_words: v.optional(v.number()),
          notes: v.optional(v.string()),
          content: v.string(),
          completed: v.optional(v.boolean()),
        })
      )
    ),
    content: v.optional(v.string()),
    status: v.optional(
      v.union(
        v.literal("brainstorming"),
        v.literal("outlining"),
        v.literal("drafting"),
        v.literal("reviewing"),
        v.literal("final")
      )
    ),
    target_word_count: v.optional(v.number()),
    target_faculty_ids: v.optional(v.array(v.id("persons"))),
    google_doc_url: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Draft not found");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      existing.workspace_id,
      args.workspace_id,
      "editor"
    );

    if (args.target_faculty_ids !== undefined) {
      await assertRecordsInWorkspace(
        ctx,
        workspace._id,
        args.target_faculty_ids,
        "Target faculty member"
      );
    }

    const patch: any = {
      updated_at: Date.now(),
    };

    if (args.title !== undefined) patch.title = args.title;
    if (args.mode !== undefined) patch.mode = args.mode;
    if (args.sections !== undefined) patch.sections = args.sections;
    if (args.content !== undefined) patch.content = args.content;
    if (args.status !== undefined) patch.status = args.status;
    if (args.target_word_count !== undefined) patch.target_word_count = args.target_word_count;
    if (args.target_faculty_ids !== undefined) patch.target_faculty_ids = args.target_faculty_ids;
    if (args.google_doc_url !== undefined) patch.google_doc_url = args.google_doc_url;

    // If saving in structured mode and composite content wasn't explicitly passed,
    // auto-assemble the continuous prose from non-empty sections!
    if (args.sections && args.content === undefined && (args.mode === "structured" || existing.mode === "structured")) {
      patch.content = args.sections
        .map((s) => s.content.trim())
        .filter(Boolean)
        .join("\n\n");
    }

    await ctx.db.patch(args.id, patch);
    return args.id;
  },
});

export const deleteDraft = mutation({
  args: {
    id: v.id("essay_drafts"),
    workspace_id: v.optional(v.id("workspaces")),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) return;
    await resolveDocumentWorkspace(ctx, existing.workspace_id, args.workspace_id, "editor");
    await ctx.db.delete(args.id);
  },
});

export const duplicateDraft = mutation({
  args: {
    id: v.id("essay_drafts"),
    workspace_id: v.optional(v.id("workspaces")),
    new_title: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Draft not found");
    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      existing.workspace_id,
      args.workspace_id,
      "editor"
    );

    let nextVersion = (existing.version || 1) + 1;
    if (existing.program_id) {
      const allProgramDrafts = await ctx.db
        .query("essay_drafts")
        .withIndex("by_program", (q) => q.eq("program_id", existing.program_id))
        .collect();
      const samePromptDrafts = allProgramDrafts.filter(
        (d) =>
          (existing.prompt_index !== undefined && d.prompt_index === existing.prompt_index) ||
          d.essay_type.toLowerCase() === existing.essay_type.toLowerCase()
      );
      if (samePromptDrafts.length > 0) {
        nextVersion = Math.max(...samePromptDrafts.map((d) => d.version || 1)) + 1;
      }
    } else {
      const allMasters = await ctx.db
        .query("essay_drafts")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect();
      const matching = allMasters.filter((d) => !d.program_id);
      if (matching.length > 0) {
        nextVersion = Math.max(...matching.map((d) => d.version || 1)) + 1;
      }
    }

    const now = Date.now();
    const clonedSections = existing.sections ? existing.sections.map((s) => ({ ...s })) : [];

    return await ctx.db.insert("essay_drafts", {
      workspace_id: workspace._id,
      program_id: existing.program_id,
      title: args.new_title || `${existing.title} (Rev ${nextVersion})`,
      essay_type: existing.essay_type,
      prompt_index: existing.prompt_index,
      prompt_text: existing.prompt_text,
      word_limit: existing.word_limit,
      target_word_count: existing.target_word_count,
      mode: existing.mode,
      sections: clonedSections,
      content: existing.content,
      version: nextVersion,
      status: existing.status,
      target_faculty_ids: await filterIdsInWorkspace(
        ctx,
        workspace._id,
        existing.target_faculty_ids
      ),
      google_doc_url: existing.google_doc_url,
      created_at: now,
      updated_at: now,
    });
  },
});

export const updateDraftMeta = mutation({
  args: {
    id: v.id("essay_drafts"),
    workspace_id: v.optional(v.id("workspaces")),
    title: v.optional(v.string()),
    essay_type: v.optional(v.string()),
    target_word_count: v.optional(v.number()),
    status: v.optional(
      v.union(
        v.literal("brainstorming"),
        v.literal("outlining"),
        v.literal("drafting"),
        v.literal("reviewing"),
        v.literal("final")
      )
    ),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error("Draft not found");
    await resolveDocumentWorkspace(
      ctx,
      existing.workspace_id,
      args.workspace_id,
      "editor"
    );

    const patch: any = { updated_at: Date.now() };
    if (args.title !== undefined) patch.title = args.title;
    if (args.essay_type !== undefined) patch.essay_type = args.essay_type;
    if (args.target_word_count !== undefined) patch.target_word_count = args.target_word_count;
    if (args.status !== undefined) patch.status = args.status;

    await ctx.db.patch(args.id, patch);
    return args.id;
  },
});

export const cloneFromMaster = mutation({
  args: {
    master_draft_id: v.id("essay_drafts"),
    program_id: v.id("programs"),
    workspace_id: v.optional(v.id("workspaces")),
    title: v.string(),
    prompt_text: v.optional(v.string()),
    word_limit: v.optional(v.union(v.number(), v.string())),
  },
  handler: async (ctx, args) => {
    const master = await ctx.db.get(args.master_draft_id);
    if (!master) throw new Error("Master draft not found");

    const program = await ctx.db.get(args.program_id);
    if (!program) throw new Error("Target program not found");

    const { workspace } = await resolveDocumentWorkspace(
      ctx,
      master.workspace_id,
      args.workspace_id,
      "editor"
    );
    await resolveDocumentWorkspace(ctx, program.workspace_id, workspace._id, "editor");

    const now = Date.now();
    return await ctx.db.insert("essay_drafts", {
      workspace_id: workspace._id,
      program_id: args.program_id,
      title: args.title,
      essay_type: master.essay_type,
      prompt_text: args.prompt_text,
      word_limit: args.word_limit || master.word_limit,
      target_word_count: master.target_word_count,
      mode: master.mode,
      sections: master.sections.map((s) => ({ ...s })),
      content: master.content,
      version: 1,
      status: "drafting",
      target_faculty_ids: await filterIdsInWorkspace(
        ctx,
        workspace._id,
        program.advisor_ids
      ),
      created_at: now,
      updated_at: now,
    });
  },
});
