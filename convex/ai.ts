import { action, mutation, query } from "./_generated/server";
import { api } from "./_generated/api";
import { v } from "convex/values";
import {
  requireAuthenticatedIdentity,
  resolveDocumentWorkspace,
  resolveTargetWorkspace,
} from "./authHelpers";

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

// ---------------------------------------------------------------------------
// OpenRouter AI Action
// ---------------------------------------------------------------------------
export const scoreFit = action({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    textToScore: v.string(), // JD text or Publication abstracts
    opportunityId: v.optional(v.id("opportunities")),
    personId: v.optional(v.id("persons")),
  },
  handler: async (ctx, args) => {
    await requireAuthenticatedIdentity(ctx);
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

    // 3. Call OpenRouter
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      throw new Error("OPENROUTER_API_KEY environment variable not set.");
    }

    // Standard fallback model that reliably supports JSON format
    const modelId = "openai/gpt-4o-mini"; 

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
        "HTTP-Referer": "http://localhost:3000", // Required by OpenRouter
        "X-Title": "Launchpad Agent", // Required by OpenRouter
      },
      body: JSON.stringify({
        model: modelId,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        response_format: { type: "json_object" }
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("OpenRouter API Error:", errorText);
      throw new Error("Failed to fetch score from OpenRouter.");
    }

    const data = await response.json();
    let result;
    try {
      const content = data.choices[0].message.content.trim();
      // Remove any trailing/leading markdown code blocks if the model ignored instructions
      const cleaned = content.replace(/^```json/g, "").replace(/```$/g, "");
      result = JSON.parse(cleaned);
    } catch (e) {
      console.error("Failed to parse JSON from LLM", data.choices[0].message.content);
      throw new Error("LLM did not return valid JSON.");
    }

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
    await requireAuthenticatedIdentity(ctx);
    const settings = await ctx.runQuery(api.ai.getUserSettings, {
      workspace_id: args.workspace_id,
    });
    const keywords = settings?.profile_keywords || [];
    const interests = settings?.research_interests || "";

    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      throw new Error("OPENROUTER_API_KEY environment variable not set.");
    }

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

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "http://localhost:3000",
        "X-Title": "Launchpad SOP Studio",
      },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error("OpenRouter SOP Outline Error:", err);
      throw new Error("Failed to generate outline from OpenRouter.");
    }

    const data = await response.json();
    try {
      const content = data.choices[0].message.content.trim();
      const cleaned = content.replace(/^```json/g, "").replace(/```$/g, "");
      return JSON.parse(cleaned);
    } catch (e) {
      console.error("Failed to parse outline JSON", e);
      throw new Error("LLM did not return valid JSON for outline.");
    }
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
    await requireAuthenticatedIdentity(ctx);
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      throw new Error("OPENROUTER_API_KEY environment variable not set.");
    }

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

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "http://localhost:3000",
        "X-Title": "Launchpad SOP Studio",
      },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Draft to evaluate:\n\n${args.draftText}` },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      throw new Error("Failed to fetch critique from OpenRouter.");
    }

    const data = await response.json();
    try {
      const content = data.choices[0].message.content.trim();
      const cleaned = content.replace(/^```json/g, "").replace(/```$/g, "");
      return JSON.parse(cleaned);
    } catch (e) {
      throw new Error("LLM did not return valid JSON for critique.");
    }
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
    await requireAuthenticatedIdentity(ctx);
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      throw new Error("OPENROUTER_API_KEY environment variable not set.");
    }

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

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "http://localhost:3000",
        "X-Title": "Launchpad SOP Studio",
      },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      throw new Error("Failed to get suggestions from OpenRouter.");
    }

    const data = await response.json();
    try {
      const content = data.choices[0].message.content.trim();
      const cleaned = content.replace(/^```json/g, "").replace(/```$/g, "");
      return JSON.parse(cleaned);
    } catch (e) {
      throw new Error("LLM did not return valid JSON for faculty alignment.");
    }
  },
});
