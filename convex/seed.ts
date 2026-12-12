import { internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { resolveTargetWorkspace } from "./authHelpers";

/**
 * One-time seed script to bulk-import the 86-entry curated list.
 * Run this via the Convex CLI once the data is formatted:
 * `npx convex run seed:importData -d '{"entries": [...]}'`
 */
export const importData = internalMutation({
  args: {
    workspace_id: v.optional(v.id("workspaces")),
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
    testPreps: v.optional(
      v.array(
        v.object({
          test_type: v.string(),
          title: v.optional(v.string()),
          category: v.optional(
            v.union(
              v.literal("general"),
              v.literal("language"),
              v.literal("business_management"),
              v.literal("engineering_technical"),
              v.literal("subject_specific"),
              v.literal("entrance_test")
            )
          ),
          status: v.optional(
            v.union(
              v.literal("planned"),
              v.literal("registered"),
              v.literal("completed")
            )
          ),
          target_date: v.optional(v.number()),
          score_target: v.string(),
        })
      )
    ),
  },
  handler: async (ctx, args) => {
    const { workspace } = await resolveTargetWorkspace(ctx, args.workspace_id, "editor");
    let orgsCreated = 0;
    let oppsCreated = 0;
    let programsCreated = 0;
    let testsCreated = 0;

    for (const entry of args.entries) {
      // 1. Create Organization
      const orgId = await ctx.db.insert("organizations", {
        workspace_id: workspace._id,
        name: entry.orgName,
        type: entry.orgType,
        location: entry.location,
        website: entry.website || "https://",
      });
      orgsCreated++;

      // 2. Create Opportunity (if applicable)
      if (entry.oppTitle && entry.oppType) {
        await ctx.db.insert("opportunities", {
          workspace_id: workspace._id,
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
          workspace_id: workspace._id,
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

    if (args.testPreps && args.testPreps.length > 0) {
      const existingTests = await ctx.db
        .query("test_preps")
        .withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id))
        .collect();
      const existingTypes = new Set(
        existingTests.map((t) => t.test_type.trim().toUpperCase())
      );

      for (const tp of args.testPreps) {
        if (!existingTypes.has(tp.test_type.trim().toUpperCase())) {
          await ctx.db.insert("test_preps", {
            workspace_id: workspace._id,
            test_type: tp.test_type,
            title: tp.title,
            category: tp.category,
            status: tp.status ?? "planned",
            target_date: tp.target_date ?? Date.now() + 1000 * 60 * 60 * 24 * 60,
            score_target: tp.score_target,
            score_sent_programs: [],
            cleared_programs: [],
            practice_log: [],
          });
          testsCreated++;
        }
      }
    }

    return { success: true, orgsCreated, oppsCreated, programsCreated, testsCreated };
  },
});
