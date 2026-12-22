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

function normalizeComparableText(raw?: string | null): string {
  return (raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export const checkTrackedUrl = query({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
    url: v.string(),
    title: v.optional(v.string()),
    organizationName: v.optional(v.string()),
  },
  handler: async (ctx, { workspace_id, url, title, organizationName }) => {
    const { workspace, role } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");
    const targetUrl = normalizeComparableUrl(url);
    const targetTitle = normalizeComparableText(title);
    const targetOrg = normalizeComparableText(organizationName);

    if (!targetUrl && !targetTitle) {
      return {
        workspace_id: workspace._id,
        role,
        opportunities: [],
        programs: [],
        persons: [],
      };
    }

    const [opps, programs, persons, orgs] = await Promise.all([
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
      ctx.db
        .query("organizations")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
    ]);

    const orgNameById = new Map(orgs.map((o) => [String(o._id), normalizeComparableText(o.name)]));

    const matchedOpportunities: Array<{
      _id: (typeof opps)[number]["_id"];
      title: string;
      status: string;
      matchType: "url" | "title_org";
    }> = [];

    for (const opp of opps) {
      if (targetUrl && normalizeComparableUrl(opp.website) === targetUrl) {
        matchedOpportunities.push({
          _id: opp._id,
          title: opp.title,
          status: opp.status,
          matchType: "url",
        });
        continue;
      }

      if (targetTitle && targetOrg) {
        const oppTitle = normalizeComparableText(opp.title);
        const oppOrg = orgNameById.get(String(opp.organization_id)) || "";
        if (
          oppTitle === targetTitle &&
          oppOrg &&
          (oppOrg === targetOrg || oppOrg.includes(targetOrg) || targetOrg.includes(oppOrg))
        ) {
          matchedOpportunities.push({
            _id: opp._id,
            title: opp.title,
            status: opp.status,
            matchType: "title_org",
          });
        }
      }
    }

    const matchedPrograms: Array<{
      _id: (typeof programs)[number]["_id"];
      university: string;
      program_name?: string;
      tier: string;
      matchType: "url" | "title_org";
    }> = [];

    for (const prog of programs) {
      if (targetUrl && normalizeComparableUrl(prog.website) === targetUrl) {
        matchedPrograms.push({
          _id: prog._id,
          university: prog.university,
          program_name: prog.program_name,
          tier: prog.tier,
          matchType: "url",
        });
        continue;
      }

      if (targetTitle && targetOrg) {
        const progUni = normalizeComparableText(prog.university);
        const progName = normalizeComparableText(prog.program_name);
        if (
          progUni &&
          (progUni === targetOrg || progUni.includes(targetOrg) || targetOrg.includes(progUni)) &&
          progName &&
          progName === targetTitle
        ) {
          matchedPrograms.push({
            _id: prog._id,
            university: prog.university,
            program_name: prog.program_name,
            tier: prog.tier,
            matchType: "title_org",
          });
        }
      }
    }

    return {
      workspace_id: workspace._id,
      role,
      opportunities: matchedOpportunities,
      programs: matchedPrograms,
      persons: targetUrl
        ? persons
            .filter(
              (p) =>
                normalizeComparableUrl(p.linkedin_url) === targetUrl ||
                normalizeComparableUrl(p.profile_url) === targetUrl
            )
            .map((p) => ({ _id: p._id, name: p.name, role: p.role }))
        : [],
    };
  },
});

export const listLinkTargets = query({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
  },
  handler: async (ctx, { workspace_id }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");
    const [opps, programs, orgs] = await Promise.all([
      ctx.db
        .query("opportunities")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .order("desc")
        .collect(),
      ctx.db
        .query("programs")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .order("desc")
        .collect(),
      ctx.db
        .query("organizations")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect(),
    ]);

    const orgNameById = new Map(orgs.map((o) => [String(o._id), o.name]));

    return {
      opportunities: opps
        .filter((o) => o.status !== "archived")
        .slice(0, 60)
        .map((o) => ({
          _id: o._id,
          title: o.title,
          organizationName: orgNameById.get(String(o.organization_id)),
        })),
      programs: programs.slice(0, 60).map((p) => ({
        _id: p._id,
        university: p.university,
        program_name: p.program_name,
      })),
    };
  },
});
