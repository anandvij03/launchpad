import { action, internalQuery, mutation, query } from "./_generated/server";
import { api, internal } from "./_generated/api";
import { v } from "convex/values";
import {
  resolveDocumentWorkspace,
  resolveTargetWorkspace,
} from "./authHelpers";
import {
  runWorkspaceAiJson,
  runWorkspaceAiJsonWithPrivacy,
} from "./aiClient";
import { scrubPrivateInfo } from "./piiScrub";
import {
  validateFacultyAlignmentOutput,
  validateFitScoreOutput,
  validateSopCritiqueOutput,
  validateSopOutlineOutput,
} from "./aiValidation";

export const verifyWorkspaceEditor = internalQuery({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "editor");
    return workspace._id;
  },
});

// ---------------------------------------------------------------------------
// Settings Queries and Mutations
// ---------------------------------------------------------------------------
export const getUserSettings = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, args) => {
    const { workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "viewer");
    const settings = await ctx.db
      .query("userSettings")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .first();
    return settings;
  },
});

export const saveUserSettings = mutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    full_name: v.optional(v.string()),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    profile_keywords: v.array(v.string()),
    research_interests: v.optional(v.string()),
  },
  handler: async (ctx, { workspace_id, ...fields }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "editor");
    const existing = await ctx.db
      .query("userSettings")
      .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
      .first();
    if (existing) {
      await ctx.db.patch(existing._id, fields);
    } else {
      await ctx.db.insert("userSettings", {
        ...fields,
        workspace_id: workspace._id,
      });
    }
  },
});

// ---------------------------------------------------------------------------
// Score Saving Mutations
// ---------------------------------------------------------------------------
export const saveScoreToOpportunity = mutation({
  args: {
    id: v.id("opportunities"),
    workspace_id: v.optional(v.id("workspaces")),
    score: v.number(),
    rationale: v.string(),
  },
  handler: async (ctx, args) => {
    const opp = await ctx.db.get(args.id);
    if (!opp) throw new Error("Opportunity not found");
    await resolveDocumentWorkspace(ctx, opp.workspace_id, args.workspace_id, "editor");
    await ctx.db.patch(args.id, {
      fit_score: args.score,
      fit_rationale: args.rationale,
    });
  },
});

export const saveScoreToPerson = mutation({
  args: {
    id: v.id("persons"),
    workspace_id: v.optional(v.id("workspaces")),
    score: v.number(),
    rationale: v.string(),
  },
  handler: async (ctx, args) => {
    const person = await ctx.db.get(args.id);
    if (!person) throw new Error("Person not found");
    await resolveDocumentWorkspace(ctx, person.workspace_id, args.workspace_id, "editor");
    await ctx.db.patch(args.id, {
      fit_score: args.score,
      fit_rationale: args.rationale,
    });
  },
});

export const scoreFit = action({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    textToScore: v.string(), // JD text or Publication abstracts
    opportunityId: v.optional(v.id("opportunities")),
    personId: v.optional(v.id("persons")),
  },
  handler: async (ctx, args): Promise<{ score: number; rationale: string }> => {
    await ctx.runQuery(internal.ai.verifyWorkspaceEditor, {
      workspace_id: args.workspace_id,
    });
    // 1. Fetch User Settings
    const settings = await ctx.runQuery(api.ai.getUserSettings, {
      workspace_id: args.workspace_id,
    });
    const keywords = settings?.profile_keywords || [];
    const interests = settings?.research_interests || "";

    if (keywords.length === 0 && !interests) {
      throw new Error("No profile keywords or research interests set. Please configure them in Settings first.");
    }

    // 2. Prepare Prompt
    const systemPrompt = `You are an expert career and academic advisor evaluating how well an opportunity fits a candidate.
The candidate has the following profile keywords: ${keywords.join(", ")}.
The candidate has the following research/career interests: ${interests}.

Your task is to analyze the provided text (a Job Description or Advisor's Publications) and calculate a Fit Score from 0 to 100 based on how well it aligns with the candidate's profile.
Provide a concise rationale (2-3 sentences) explaining the score.
Respond EXACTLY in this JSON format, with no markdown formatting or backticks around it:
{
  "score": <number>,
  "rationale": "<string>"
}`;

    const userPrompt = `Text to evaluate:\n\n${args.textToScore}`;

    // 3. Call Workspace AI Runner (BYOK or included workspace credits)
    const rawResult = await runWorkspaceAiJson<unknown>(
      ctx,
      {
        workspace_id: args.workspace_id,
        title: "Launchpad Agent",
        systemPrompt,
        userContent: userPrompt,
        creditCost: 1,
      }
    );
    const result = validateFitScoreOutput(rawResult);

    // 4. Save to Database
    if (args.opportunityId) {
      await ctx.runMutation(api.ai.saveScoreToOpportunity, {
        id: args.opportunityId,
        workspace_id: args.workspace_id,
        score: result.score,
        rationale: result.rationale,
      });
    }

    if (args.personId) {
      await ctx.runMutation(api.ai.saveScoreToPerson, {
        id: args.personId,
        workspace_id: args.workspace_id,
        score: result.score,
        rationale: result.rationale,
      });
    }

    return result;
  },
});

// ---------------------------------------------------------------------------
// SOP Studio AI Actions
// ---------------------------------------------------------------------------

export const generateSopOutline = action({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    prompt: v.string(),
    wordLimit: v.optional(v.union(v.number(), v.string())),
    university: v.string(),
    degreeType: v.string(),
    department: v.string(),
    essayType: v.string(),
    facultyProfiles: v.optional(
      v.array(
        v.object({
          name: v.string(),
          title: v.optional(v.string()),
          research_areas: v.optional(v.string()),
        })
      )
    ),
  },
  handler: async (ctx, args): Promise<any> => {
    await ctx.runQuery(internal.ai.verifyWorkspaceEditor, {
      workspace_id: args.workspace_id,
    });
    const settings = await ctx.runQuery(api.ai.getUserSettings, {
      workspace_id: args.workspace_id,
    });
    const keywords = settings?.profile_keywords || [];
    const interests = settings?.research_interests || "";

    const facultySummary =
      args.facultyProfiles && args.facultyProfiles.length > 0
        ? args.facultyProfiles
            .map(
              (f) =>
                `${f.name} (${f.title || "Faculty"}${f.research_areas ? ": " + f.research_areas : ""})`
            )
            .join(", ")
        : "None explicitly provided";

    const systemPrompt = `You are a world-class graduate admissions advisor specializing in elite Statement of Purpose (SOP) and essay design.
Your task is to deconstruct an essay prompt for ${args.university} (${args.degreeType} in ${args.department}) and generate a structured 4-to-5 section storyboard outline.

Applicant Profile:
- Research / Academic Interests: ${interests || "General academic excellence"}
- Profile Keywords: ${keywords.join(", ") || "Engineering, Research"}
- Shortlisted Faculty: ${facultySummary}

Target Essay Type: ${args.essayType}
Word / Page Limit: ${args.wordLimit || "Approx. 1000 words"}

Guidelines:
1. Divide the essay into 4-5 logical, compelling narrative sections.
2. Allocate realistic target word counts that sum up to the target limit (default to 800-1000 if no limit given).
3. Provide high-impact talking points and specific guidance for each section.
4. Seamlessly incorporate the target professors and university-specific strengths into the alignment section.

Respond strictly in this JSON format, with no markdown code fences or backticks:
{
  "sections": [
    {
      "id": "section_1",
      "title": "<Section Title, e.g. 1. Hook & Foundational Problem>",
      "target_words": <number>,
      "notes": "<Bullet points on what evidence, projects, or thesis to articulate>"
    }
  ],
  "strategic_advice": "<2-3 sentences of overall strategic advice for this specific prompt>"
}`;

    const userPrompt = `Essay Prompt:\n"${args.prompt}"`;

    const rawOutline = await runWorkspaceAiJson<unknown>(ctx, {
      workspace_id: args.workspace_id,
      title: "Launchpad SOP Studio",
      systemPrompt,
      userContent: userPrompt,
      creditCost: 1,
    });
    return validateSopOutlineOutput(rawOutline);
  },
});

export const critiqueSopDraft = action({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    prompt: v.string(),
    wordLimit: v.optional(v.union(v.number(), v.string())),
    draftText: v.string(),
    essayType: v.string(),
    university: v.string(),
    department: v.string(),
  },
  handler: async (ctx, args): Promise<any> => {
    await ctx.runQuery(internal.ai.verifyWorkspaceEditor, {
      workspace_id: args.workspace_id,
    });
    const wordCount = args.draftText.trim().split(/\s+/).filter(Boolean).length;

    const systemPrompt = `You are a senior faculty member on an admissions committee evaluating a graduate application essay.
Evaluate the draft text against the official prompt, academic standards, clarity, and word count.

Context:
- University: ${args.university}
- Program: ${args.department}
- Essay Type: ${args.essayType}
- Word Limit: ${args.wordLimit || "N/A"} (Current word count: ${wordCount})
- Prompt: "${args.prompt}"

Assess the draft across:
1. Prompt Alignment (Did the applicant directly answer all parts?)
2. Technical Specificity (Is it vague or grounded in tangible methodologies/outcomes?)
3. University & Faculty Fit (Is it customized or generic boilerplate?)
4. Academic Tone & Conciseness (Passive voice, cliches, flow)

Respond strictly in this JSON format, with no markdown code fences or backticks:
{
  "overall_score": <number from 0 to 100>,
  "verdict": "<Strong | Competitive | Needs Revisions | Substantially Underdeveloped>",
  "strengths": ["<string>", "<string>"],
  "weaknesses": ["<string>", "<string>"],
  "actionable_suggestions": ["<concrete edit advice 1>", "<concrete edit advice 2>", "<concrete edit advice 3>"]
}`;

    const rawCritique = await runWorkspaceAiJson<unknown>(ctx, {
      workspace_id: args.workspace_id,
      title: "Launchpad SOP Studio",
      systemPrompt,
      userContent: `Draft to evaluate:\n\n${args.draftText}`,
      creditCost: 1,
    });
    return validateSopCritiqueOutput(rawCritique);
  },
});

export const suggestFacultyAlignment = action({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    facultyName: v.string(),
    facultyTitle: v.optional(v.string()),
    researchAreas: v.optional(v.string()),
    studentInterests: v.optional(v.string()),
    currentSectionDraft: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<any> => {
    await ctx.runQuery(internal.ai.verifyWorkspaceEditor, {
      workspace_id: args.workspace_id,
    });

    const systemPrompt = `You are an academic writing coach helping a student write the "Why Professor / Lab Fit" paragraph of their SOP.
Given a professor's research areas and the student's background, generate 2 high-level sentence options demonstrating genuine scholarly synergy.
Do NOT use generic praise like "Professor X is a pioneer". Focus on specific research intersection and shared technical curiosities.

Respond strictly in this JSON format:
{
  "suggestions": [
    "<Option 1: Focused on shared research questions>",
    "<Option 2: Focused on applying student's specific methodology to lab's domain>"
  ],
  "talking_points": ["<Key talking point to mention>"]
}`;

    const userPrompt = `Professor: ${args.facultyName} (${args.facultyTitle || "Faculty"})
Research Areas: ${args.researchAreas || "N/A"}
Student Background / Interests: ${args.studentInterests || "Engineering & Applied Research"}
Current Section Context: ${args.currentSectionDraft || "None"}`;

    const rawAlignment = await runWorkspaceAiJson<unknown>(ctx, {
      workspace_id: args.workspace_id,
      title: "Launchpad SOP Studio",
      systemPrompt,
      userContent: userPrompt,
      creditCost: 1,
    });
    return validateFacultyAlignmentOutput(rawAlignment);
  },
});

// ---------------------------------------------------------------------------
// CV Intelligence & Tailoring Actions (AI Cred System)
// ---------------------------------------------------------------------------

const CV_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

function bufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export const analyzeCvDocument = action({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    documentId: v.id("documents"),
    cvTextOverride: v.optional(v.string()),
    allowUnredactedImage: v.optional(v.boolean()),
  },
  handler: async (
    ctx,
    args
  ): Promise<{
    recommended_title: string;
    summary: string;
    skills: string[];
    highlights: string[];
    cleaned_text?: string;
    piiScrubbedCount: number;
  }> => {
    const { doc, workspaceId } = await ctx.runQuery(
      internal.documents.getDocumentForAi,
      {
        id: args.documentId,
        workspace_id: args.workspace_id,
      }
    );

    let cvText = args.cvTextOverride?.trim() || doc.extracted_text?.trim() || "";
    let visionDataUrl: string | null = null;

    if (!cvText && doc.storage_id) {
      const blobUrl = await ctx.storage.getUrl(doc.storage_id);
      if (blobUrl) {
        const res = await fetch(blobUrl);
        if (res.ok) {
          const mime = (res.headers.get("content-type") || doc.mime_type || "")
            .split(";")[0]
            .trim()
            .toLowerCase();
          if (CV_IMAGE_MIMES.has(mime)) {
            const bytes = await res.arrayBuffer();
            if (bytes.byteLength <= 8 * 1024 * 1024) {
              visionDataUrl = `data:${mime};base64,${bufferToBase64(bytes)}`;
            }
          } else if (
            mime.startsWith("text/") ||
            mime.includes("json") ||
            /\.(txt|md|tex|csv)$/i.test(doc.file_name || "")
          ) {
            cvText = (await res.text()).slice(0, 32_000).trim();
          }
        }
      }
    }

    if (!cvText && !visionDataUrl) {
      throw new Error(
        "No readable text found for this CV yet. Paste your CV text (or upload a TXT/Markdown/LaTeX file or PNG/JPG export) and run AI Analyze again."
      );
    }

    if (visionDataUrl && !cvText && !args.allowUnredactedImage) {
      throw new Error(
        "UNREDACTED_IMAGE_CONFIRM_REQUIRED: Image-based CVs cannot have private contact details automatically stripped. Paste CV text for automatic redaction, or confirm to analyze the image."
      );
    }

    const systemPrompt = `You are a principal technical recruiter and graduate admissions advisor.
Analyze the candidate's CV and extract clean, accurate metadata strictly from what is present in the CV (never invent experience or skills).
Any [REDACTED_*] tokens are intentional privacy placeholders; never attempt to guess or invent personal names, emails, phones, or addresses.

Respond strictly in valid JSON with no markdown code fences:
{
  "recommended_title": "<concise 3-6 word label for this CV version, e.g. 'ML Systems Engineer CV'>",
  "summary": "<2-3 crisp sentences summarizing the candidate's level, core technical strengths, and domain focus without repeating redacted PII>",
  "skills": ["<up to 15 concrete skills, languages, frameworks, or research areas found in the CV>"],
  "highlights": ["<3-5 concrete strengths or high-impact bullet improvement tips grounded in the CV>"],
  "cleaned_text": "<clean structured Markdown version of the CV text>"
}`;

    const userContent = visionDataUrl
      ? [
          {
            type: "text" as const,
            text: "Extract the CV content, skills, summary, and actionable review highlights from this CV image without copying personal contact details like email, phone, or street address.",
          },
          { type: "image_url" as const, image_url: { url: visionDataUrl } },
        ]
      : `CV Text:\n\n${cvText.slice(0, 28_000)}`;

    const aiRes = await runWorkspaceAiJsonWithPrivacy<{
      recommended_title?: string;
      summary?: string;
      skills?: unknown[];
      highlights?: unknown[];
      cleaned_text?: string;
    }>(ctx, {
      workspace_id: workspaceId,
      title: "Launchpad CV Intelligence",
      systemPrompt,
      userContent,
      creditCost: 1,
      scrubLeadingCvName: !visionDataUrl,
    });

    const parsed = aiRes.data;
    const skills = Array.isArray(parsed.skills)
      ? parsed.skills.filter((s): s is string => typeof s === "string").slice(0, 20)
      : [];
    const highlights = Array.isArray(parsed.highlights)
      ? parsed.highlights.filter((s): s is string => typeof s === "string").slice(0, 8)
      : [];
    const summary = typeof parsed.summary === "string" ? parsed.summary.trim() : "";
    const recommendedTitle =
      typeof parsed.recommended_title === "string" && parsed.recommended_title.trim()
        ? parsed.recommended_title.trim()
        : doc.title || "Master CV";
    const cleanedText =
      cvText || (typeof parsed.cleaned_text === "string" ? parsed.cleaned_text.trim() : "");

    await ctx.runMutation(internal.documents.applyAiCvAnalysis, {
      id: doc._id,
      title: recommendedTitle,
      extracted_text: cleanedText || undefined,
      ai_summary: summary,
      ai_skills: skills,
      ai_highlights: highlights,
    });

    return {
      recommended_title: recommendedTitle,
      summary,
      skills,
      highlights,
      cleaned_text: cleanedText || undefined,
      piiScrubbedCount: aiRes.piiScrubbedCount,
    };
  },
});

export const tailorCvForTarget = action({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    documentId: v.id("documents"),
    target_type: v.union(v.literal("opportunity"), v.literal("program")),
    target_id: v.string(),
    customInstructions: v.optional(v.string()),
  },
  handler: async (
    ctx,
    args
  ): Promise<{
    createdDocumentId: string;
    title: string;
    diff_summary: string;
    matched_keywords: string[];
    missing_keywords: string[];
    tailored_bullets: string[];
    tailored_cv_markdown: string;
    piiScrubbedCount: number;
  }> => {
    const { doc, workspaceId } = await ctx.runQuery(
      internal.documents.getDocumentForAi,
      {
        id: args.documentId,
        workspace_id: args.workspace_id,
      }
    );
    const target = await ctx.runQuery(internal.documents.getTargetForAiTailor, {
      workspace_id: workspaceId,
      target_type: args.target_type,
      target_id: args.target_id,
    });

    const sourceCvText = [
      doc.extracted_text?.trim(),
      doc.ai_summary ? `Profile Summary: ${doc.ai_summary}` : "",
      doc.ai_skills?.length ? `Skills: ${doc.ai_skills.join(", ")}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    if (!sourceCvText) {
      throw new Error(
        "This CV has no text or AI summary yet. Paste the CV text or run AI Analyze first before tailoring."
      );
    }

    const preScrubCv = scrubPrivateInfo(sourceCvText.slice(0, 20_000), undefined, {
      scrubLeadingCvName: true,
    });

    const systemPrompt = `You are a precision CV strategist helping a candidate tailor an existing CV for a specific target application.
Strict honesty & privacy rules:
- ONLY reorder, emphasize, and sharpen experience, metrics, projects, and skills that already exist in the candidate's CV. NEVER fabricate employers, degrees, titles, or fake metrics.
- Any [REDACTED_*] tokens (like [REDACTED_NAME], [REDACTED_EMAIL], [REDACTED_PHONE], [REDACTED_ADDRESS], [REDACTED_LINKEDIN]) are intentional privacy placeholders. Preserve them as placeholders; NEVER invent personal names, emails, or contact info.

Respond strictly in valid JSON with no markdown code fences:
{
  "title": "<short tailored CV title, e.g. 'Tailored CV — Role @ Company'>",
  "diff_summary": "<1-2 concise sentences summarizing what was tailored or emphasized>",
  "matched_keywords": ["<skills/terms present in both the CV and target>"],
  "missing_keywords": ["<important target requirements missing from the CV so the candidate knows the gaps>"],
  "tailored_bullets": ["<3-5 rewritten high-impact bullets tailored to this target>"],
  "tailored_cv_markdown": "<complete tailored CV in clean Markdown>"
}`;

    const userContent = [
      `Target Application (${target.label}):\n${target.context.slice(0, 12_000)}`,
      args.customInstructions?.trim()
        ? `User Tailoring Instructions:\n${args.customInstructions.trim()}`
        : null,
      `Candidate Master CV:\n${preScrubCv.text}`,
    ]
      .filter(Boolean)
      .join("\n\n---\n\n");

    const aiRes = await runWorkspaceAiJsonWithPrivacy<{
      title?: string;
      diff_summary?: string;
      matched_keywords?: unknown[];
      missing_keywords?: unknown[];
      tailored_bullets?: unknown[];
      tailored_cv_markdown?: string;
    }>(ctx, {
      workspace_id: workspaceId,
      title: "Launchpad CV Tailor",
      systemPrompt,
      userContent,
      creditCost: 1,
    });

    const result = aiRes.data;
    const totalScrubbed = preScrubCv.redactedCount + aiRes.piiScrubbedCount;
    const title =
      typeof result.title === "string" && result.title.trim()
        ? result.title.trim()
        : `Tailored CV — ${target.label}`;
    const diffSummary =
      typeof result.diff_summary === "string" && result.diff_summary.trim()
        ? result.diff_summary.trim()
        : `AI-tailored from master CV for ${target.label}.`;
    const matchedKeywords = Array.isArray(result.matched_keywords)
      ? result.matched_keywords.filter((s): s is string => typeof s === "string").slice(0, 20)
      : [];
    const missingKeywords = Array.isArray(result.missing_keywords)
      ? result.missing_keywords.filter((s): s is string => typeof s === "string").slice(0, 15)
      : [];
    const tailoredBullets = Array.isArray(result.tailored_bullets)
      ? result.tailored_bullets.filter((s): s is string => typeof s === "string").slice(0, 8)
      : [];
    const tailoredMarkdown =
      typeof result.tailored_cv_markdown === "string" && result.tailored_cv_markdown.trim()
        ? result.tailored_cv_markdown.trim()
        : preScrubCv.text;

    const createdDocumentId = await ctx.runMutation(
      internal.documents.saveTailoredCvVersion,
      {
        workspace_id: workspaceId,
        source_doc_id: doc._id,
        target_type: args.target_type,
        target_id: args.target_id,
        title,
        diff_summary: diffSummary,
        extracted_text: tailoredMarkdown,
        ai_summary: diffSummary,
        ai_skills: matchedKeywords,
        ai_highlights: tailoredBullets,
      }
    );

    return {
      createdDocumentId: String(createdDocumentId),
      title,
      diff_summary: diffSummary,
      matched_keywords: matchedKeywords,
      missing_keywords: missingKeywords,
      tailored_bullets: tailoredBullets,
      tailored_cv_markdown: tailoredMarkdown,
      piiScrubbedCount: totalScrubbed,
    };
  },
});
