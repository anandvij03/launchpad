import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireAuthenticatedIdentity } from "./authHelpers";

export const useCaseValidator = v.union(
  v.literal("personal"),
  v.literal("admissions_counselor"),
  v.literal("job_agent"),
  v.literal("career_counselor")
);

export const enabledTracksValidator = v.union(
  v.literal("both"),
  v.literal("academia"),
  v.literal("industry")
);

export const viewScopeValidator = v.union(
  v.literal("cohort"),
  v.literal("workspace")
);

/**
 * Returns the authenticated caller's user-level profile & use case.
 * Returns null if the user has not explicitly configured a use case yet
 * (callers should treat null as `"personal"` with both tracks enabled).
 */
export const getMyProfile = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireAuthenticatedIdentity(ctx);
    return await ctx.db
      .query("user_profiles")
      .withIndex("by_user_id", (q) => q.eq("user_id", user.subject))
      .first();
  },
});

/**
 * Updates the authenticated caller's use case, optional personal track selection,
 * and default view scope.
 */
export const setUseCase = mutation({
  args: {
    use_case: useCaseValidator,
    enabled_tracks: v.optional(enabledTracksValidator),
    default_view_scope: v.optional(viewScopeValidator),
  },
  handler: async (ctx, { use_case, enabled_tracks, default_view_scope }) => {
    const user = await requireAuthenticatedIdentity(ctx);
    const now = Date.now();
    const resolvedScope =
      use_case === "personal"
        ? "workspace"
        : default_view_scope ?? "cohort";
    const resolvedTracks =
      use_case === "personal"
        ? enabled_tracks ?? "both"
        : use_case === "admissions_counselor"
        ? "academia"
        : use_case === "job_agent"
        ? "industry"
        : "both";

    const existing = await ctx.db
      .query("user_profiles")
      .withIndex("by_user_id", (q) => q.eq("user_id", user.subject))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        use_case,
        enabled_tracks: resolvedTracks,
        default_view_scope: resolvedScope,
        onboarding_completed_at: existing.onboarding_completed_at ?? now,
        updated_at: now,
      });
      return existing._id;
    }

    return await ctx.db.insert("user_profiles", {
      user_id: user.subject,
      use_case,
      enabled_tracks: resolvedTracks,
      default_view_scope: resolvedScope,
      onboarding_completed_at: now,
      updated_at: now,
    });
  },
});
