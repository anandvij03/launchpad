import { action, mutation, query } from "./_generated/server";
import { api } from "./_generated/api";
import { v } from "convex/values";

// ---------------------------------------------------------------------------
// Settings Queries and Mutations
// ---------------------------------------------------------------------------
export const getUserSettings = query({
  args: {},
  handler: async (ctx) => {
    const settings = await ctx.db.query("userSettings").first();
    return settings;
  },
});

export const saveUserSettings = mutation({
  args: {
    profile_keywords: v.array(v.string()),
    research_interests: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("userSettings").first();
    if (existing) {
      await ctx.db.patch(existing._id, args);
    } else {
      await ctx.db.insert("userSettings", args);
    }
  },
});

// ---------------------------------------------------------------------------
// Score Saving Mutations
// ---------------------------------------------------------------------------
export const saveScoreToOpportunity = mutation({
  args: {
    id: v.id("opportunities"),
    score: v.number(),
    rationale: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      fit_score: args.score,
      fit_rationale: args.rationale,
    });
  },
});

export const saveScoreToPerson = mutation({
  args: {
    id: v.id("persons"),
    score: v.number(),
    rationale: v.string(),
  },
  handler: async (ctx, args) => {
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
    textToScore: v.string(), // JD text or Publication abstracts
    opportunityId: v.optional(v.id("opportunities")),
    personId: v.optional(v.id("persons")),
  },
  handler: async (ctx, args) => {
    // 1. Fetch User Settings
    const settings = await ctx.runQuery(api.ai.getUserSettings, {});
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
        score: result.score,
        rationale: result.rationale,
      });
    }

    if (args.personId) {
      await ctx.runMutation(api.ai.saveScoreToPerson, {
        id: args.personId,
        score: result.score,
        rationale: result.rationale,
      });
    }

    return result;
  },
});
