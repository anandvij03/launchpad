import { mutation } from "./_generated/server";
import { v } from "convex/values";

/**
 * One-time seed script to bulk-import the 86-entry curated list.
 * Run this via the Convex CLI once the data is formatted:
 * `npx convex run seed:importData -d '{"entries": [...]}'`
 */
export const importData = mutation({
  args: {
    entries: v.array(
      v.object({
        orgName: v.string(),
        orgType: v.union(
          v.literal("company"),
          v.literal("university"),
          v.literal("research_lab"),
          v.literal("government"),
        ),
        location: v.string(),
        website: v.string(),
        
        // Opportunity specific (optional, if this is an industry track seed)
        oppTitle: v.optional(v.string()),
        oppType: v.optional(
          v.union(
            v.literal("internship"),
            v.literal("job"),
            v.literal("capstone"),
            v.literal("undergrad_thesis"),
          )
        ),
        
        // Program specific (optional, if this is an academia track seed)
        university: v.optional(v.string()),
        department: v.optional(v.string()),
        degreeType: v.optional(v.union(v.literal("MS"), v.literal("PhD"))),
      })
    ),
  },
  handler: async (ctx, args) => {
    let orgsCreated = 0;
    let oppsCreated = 0;
    let programsCreated = 0;

    for (const entry of args.entries) {
      // 1. Create Organization
      const orgId = await ctx.db.insert("organizations", {
        name: entry.orgName,
        type: entry.orgType,
        location: entry.location,
        website: entry.website || "https://",
      });
      orgsCreated++;

      // 2. Create Opportunity (if applicable)
      if (entry.oppTitle && entry.oppType) {
        await ctx.db.insert("opportunities", {
          title: entry.oppTitle,
          organization_id: orgId,
          type: entry.oppType,
          source: "manual_other",
          jd_text: "Imported from seed list.",
          ingestion_method: "manual_paste",
          status: "draft",
        });
        oppsCreated++;
      }

      // 3. Create Program (if applicable)
      if (entry.university && entry.department && entry.degreeType) {
        await ctx.db.insert("programs", {
          university: entry.university,
          department: entry.department,
          degree_type: entry.degreeType,
          organization_id: orgId,
          funding_type: "mixed_unclear",
          application_deadline: Date.now() + 1000 * 60 * 60 * 24 * 30, // 30 days placeholder
          website: entry.website || "https://",
          tier: "match",
          advisor_ids: [],
          status: "under_consideration",
          decision_log: [{
            date: Date.now(),
            action: "added",
            reason: "Imported from seed list.",
          }],
        });
        programsCreated++;
      }
    }

    return { success: true, orgsCreated, oppsCreated, programsCreated };
  },
});
