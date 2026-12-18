import { query } from "./_generated/server";
import { v } from "convex/values";
import { resolveTargetWorkspace } from "./authHelpers";

const TRACKING_PARAM_PREFIXES = ["utm_", "trk", "ref", "gh_src", "source", "fbclid", "gclid"];

/**
 * Normalizes a URL for duplicate matching across clipped pages and saved records.
 */
function normalizeComparableUrl(raw?: string | null): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }
    parsed.hash = "";
    for (const key of Array.from(parsed.searchParams.keys())) {
      const lower = key.toLowerCase();
      if (TRACKING_PARAM_PREFIXES.some((prefix) => lower === prefix || lower.startsWith(prefix))) {
        parsed.searchParams.delete(key);
      }
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, "") || "/";
    const search = parsed.searchParams.toString();
    return `${parsed.hostname.toLowerCase().replace(/^www\./, "")}${cleanPath}${search ? `?${search}` : ""}`;
  } catch {
    return trimmed.toLowerCase().replace(/\/+$/, "");
  }
}

export const checkTrackedUrl = query({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    url: v.string(),
  },
  handler: async (ctx, { workspace_id, url }) => {
    const { workspace, role } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");
    const target = normalizeComparableUrl(url);
    if (!target) {
      return {
        workspace_id: workspace._id,
        role,
        opportunities: [],
        programs: [],
        persons: [],
      };
    }

    const [opps, programs, persons] = await Promise.all([
      ctx.db
        .query("opportunities")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
      ctx.db
        .query("programs")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
      ctx.db
        .query("persons")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
    ]);

    return {
      workspace_id: workspace._id,
      role,
      opportunities: opps
        .filter((o) => normalizeComparableUrl(o.website) === target)
        .map((o) => ({ _id: o._id, title: o.title, status: o.status })),
      programs: programs
        .filter((p) => normalizeComparableUrl(p.website) === target)
        .map((p) => ({
          _id: p._id,
          university: p.university,
          program_name: p.program_name,
          tier: p.tier,
        })),
      persons: persons
        .filter(
          (p) =>
            normalizeComparableUrl(p.linkedin_url) === target ||
            normalizeComparableUrl(p.profile_url) === target
        )
        .map((p) => ({ _id: p._id, name: p.name, role: p.role })),
    };
  },
});
