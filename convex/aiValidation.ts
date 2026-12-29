export const MAX_AI_INPUT_CHARS = 32_000;
export const MAX_AI_OUTPUT_TOKENS = 2_048;

export function assertAiInputWithinLimit(
  label: string,
  value: string,
  maxChars = MAX_AI_INPUT_CHARS
): void {
  if (value.length > maxChars) {
    throw new Error(
      `${label} exceeds maximum length (${value.length} > ${maxChars} characters). Shorten the input and try again.`
    );
  }
}

export function validateFitScoreOutput(raw: unknown): {
  score: number;
  rationale: string;
} {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("AI returned invalid fit score output (expected object).");
  }
  const obj = raw as Record<string, unknown>;
  const score = Number(obj.score);
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    throw new Error("AI returned an invalid fit score (must be a number from 0 to 100).");
  }
  const rationale = typeof obj.rationale === "string" ? obj.rationale.trim() : "";
  if (!rationale) {
    throw new Error("AI returned an empty fit score rationale.");
  }
  return {
    score: Math.round(score),
    rationale: rationale.slice(0, 1200),
  };
}

export function validateSopOutlineOutput(raw: unknown): {
  sections: Array<{ id: string; title: string; target_words: number; notes: string }>;
  strategic_advice?: string;
} {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("AI returned invalid outline output (expected object).");
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.sections) || obj.sections.length === 0) {
    throw new Error("AI outline output is missing sections.");
  }
  const sections = obj.sections.slice(0, 20).map((item, idx) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(`AI outline section ${idx + 1} is invalid.`);
    }
    const s = item as Record<string, unknown>;
    const title = typeof s.title === "string" ? s.title.trim() : "";
    const notes = typeof s.notes === "string" ? s.notes.trim() : "";
    const targetWords = Number(s.target_words);
    if (!title) {
      throw new Error(`AI outline section ${idx + 1} is missing a title.`);
    }
    return {
      id:
        typeof s.id === "string" && s.id.trim()
          ? s.id.trim().slice(0, 64)
          : `section_${idx + 1}`,
      title: title.slice(0, 200),
      target_words:
        Number.isFinite(targetWords) && targetWords > 0
          ? Math.min(5000, Math.round(targetWords))
          : 150,
      notes: notes.slice(0, 2000),
    };
  });
  const strategicAdvice =
    typeof obj.strategic_advice === "string" && obj.strategic_advice.trim()
      ? obj.strategic_advice.trim().slice(0, 1500)
      : undefined;
  return { sections, strategic_advice: strategicAdvice };
}

const VALID_VERDICTS = new Set([
  "Strong",
  "Competitive",
  "Needs Revisions",
  "Substantially Underdeveloped",
]);

function normalizeStringArray(raw: unknown, maxItems = 10, maxLen = 500): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .slice(0, maxItems)
    .map((v) => v.trim().slice(0, maxLen));
}

export function validateSopCritiqueOutput(raw: unknown): {
  overall_score: number;
  verdict: string;
  strengths: string[];
  weaknesses: string[];
  actionable_suggestions: string[];
} {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("AI returned invalid critique output (expected object).");
  }
  const obj = raw as Record<string, unknown>;
  const score = Number(obj.overall_score);
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    throw new Error("AI returned an invalid overall score (must be 0 to 100).");
  }
  const rawVerdict = typeof obj.verdict === "string" ? obj.verdict.trim() : "";
  const verdict = VALID_VERDICTS.has(rawVerdict)
    ? rawVerdict
    : score >= 80
      ? "Strong"
      : score >= 65
        ? "Competitive"
        : score >= 45
          ? "Needs Revisions"
          : "Substantially Underdeveloped";
  return {
    overall_score: Math.round(score),
    verdict,
    strengths: normalizeStringArray(obj.strengths),
    weaknesses: normalizeStringArray(obj.weaknesses),
    actionable_suggestions: normalizeStringArray(obj.actionable_suggestions),
  };
}

export function validateFacultyAlignmentOutput(raw: unknown): {
  suggestions: string[];
  talking_points: string[];
} {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("AI returned invalid faculty alignment output.");
  }
  const obj = raw as Record<string, unknown>;
  const suggestions = normalizeStringArray(obj.suggestions, 6, 800);
  if (suggestions.length === 0) {
    throw new Error("AI returned no usable faculty alignment suggestions.");
  }
  return {
    suggestions,
    talking_points: normalizeStringArray(obj.talking_points, 8, 400),
  };
}

export function sanitizeProviderErrorClass(status?: number, code?: string): string {
  if (code) return code;
  if (!status) return "network_or_timeout";
  if (status === 401 || status === 403) return "auth_error";
  if (status === 404) return "not_found_or_zdr";
  if (status === 429) return "rate_limit";
  if (status >= 500) return "upstream_5xx";
  return `http_${status}`;
}
