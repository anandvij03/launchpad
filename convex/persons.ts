import { query, mutation, internalMutation } from "./_generated/server";
import { v } from "convex/values";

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
