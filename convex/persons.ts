import { query, mutation, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";

export const listWithOrg = query({
  args: {},
  handler: async (ctx) => {
    const persons = await ctx.db.query("persons").order("desc").collect();
    
    return await Promise.all(
      persons.map(async (p) => {
        const org = await ctx.db.get(p.organization_id);
        return { ...p, organization: org };
      })
    );
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    role: v.union(
      v.literal("recruiter"),
      v.literal("professor_pi"),
      v.literal("alumnus"),
      v.literal("hr_contact"),
      v.literal("recommender"),
      v.literal("other")
    ),
    organization_id: v.id("organizations"),
    email: v.string(),
    linkedin_url: v.optional(v.string()),
    relationship_type: v.union(
      v.literal("cold"),
      v.literal("warm_intro"),
      v.literal("met_in_person"),
      v.literal("existing_mentor")
    ),
    notes: v.string(),
    linked_program_ids: v.optional(v.array(v.id("programs"))),
    linked_opportunity_ids: v.optional(v.array(v.id("opportunities"))),
    profile_url: v.optional(v.string()),
    is_starred: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("persons", args);
  },
});

export const triggerFollowUpReminders = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const persons = await ctx.db.query("persons").collect();

    for (const person of persons) {
      if (person.follow_up_at && person.follow_up_at <= now) {
        await ctx.db.insert("deadline_events", {
          linked_entity_type: "person",
          linked_entity_id: person._id,
          date: now,
          label: `Follow up with ${person.name}`,
          track: "industry", // Can be refined to check linked_program_ids
        });
        
        // Unset follow_up_at
        await ctx.db.patch(person._id, { follow_up_at: undefined });
      }
    }
  },
});

// ─── Update person ─────────────────────────────────────────────────────
export const update = mutation({
  args: {
    id: v.id("persons"),
    name: v.optional(v.string()),
    role: v.optional(
      v.union(
        v.literal("recruiter"),
        v.literal("professor_pi"),
        v.literal("alumnus"),
        v.literal("hr_contact"),
        v.literal("recommender"),
        v.literal("other")
      )
    ),
    email: v.optional(v.string()),
    linkedin_url: v.optional(v.string()),
    relationship_type: v.optional(
      v.union(
        v.literal("cold"),
        v.literal("warm_intro"),
        v.literal("met_in_person"),
        v.literal("existing_mentor")
      )
    ),
    notes: v.optional(v.string()),
    research_areas: v.optional(v.array(v.string())),
    organization_id: v.optional(v.id("organizations")),
    profile_url: v.optional(v.string()),
    is_starred: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { id, ...patch } = args;
    await ctx.db.patch(id, patch);
  },
});

// ─── Link to target (Program or Opportunity) ───────────────────────────
export const linkToTarget = mutation({
  args: {
    id: v.id("persons"),
    targetId: v.union(v.id("programs"), v.id("opportunities")),
    targetType: v.union(v.literal("program"), v.literal("opportunity")),
  },
  handler: async (ctx, { id, targetId, targetType }) => {
    const person = await ctx.db.get(id);
    if (!person) throw new Error("Person not found");

    if (targetType === "program") {
      const current = person.linked_program_ids || [];
      if (!current.includes(targetId as Id<"programs">)) {
        await ctx.db.patch(id, { linked_program_ids: [...current, targetId as Id<"programs">] });
      }
    } else {
      const current = person.linked_opportunity_ids || [];
      if (!current.includes(targetId as Id<"opportunities">)) {
        await ctx.db.patch(id, { linked_opportunity_ids: [...current, targetId as Id<"opportunities">] });
      }
    }
  },
});

// ─── Unlink from target ────────────────────────────────────────────────
export const unlinkFromTarget = mutation({
  args: {
    id: v.id("persons"),
    targetId: v.union(v.id("programs"), v.id("opportunities")),
    targetType: v.union(v.literal("program"), v.literal("opportunity")),
  },
  handler: async (ctx, { id, targetId, targetType }) => {
    const person = await ctx.db.get(id);
    if (!person) throw new Error("Person not found");

    if (targetType === "program") {
      const current = person.linked_program_ids || [];
      const updated = current.filter(pid => pid !== targetId);
      await ctx.db.patch(id, { linked_program_ids: updated });
    } else {
      const current = person.linked_opportunity_ids || [];
      const updated = current.filter(oid => oid !== targetId);
      await ctx.db.patch(id, { linked_opportunity_ids: updated });
    }
  },
});

export const toggleStar = mutation({
  args: { id: v.id("persons") },
  handler: async (ctx, { id }) => {
    const person = await ctx.db.get(id);
    if (!person) throw new Error("Person not found");
    await ctx.db.patch(id, { is_starred: !person.is_starred });
  },
});
