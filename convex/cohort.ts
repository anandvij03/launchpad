import { query } from "./_generated/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import {
  getWorkspaceMembership,
  requireAuthenticatedIdentity,
  resolveWorkspaceOwnerName,
  type WorkspaceRole,
} from "./authHelpers";

const ACADEMIA_SUBMITTED = new Set([
  "submitted",
  "interview_additional_requested",
  "decision_received",
]);

const INDUSTRY_DRAFT = new Set([
  "preparing_materials",
  "identified",
  "researching",
]);

const INDUSTRY_INTERVIEW = new Set([
  "interview_scheduled",
  "interview_complete",
  "interview_or_proposal",
  "oa_or_initial_chat",
]);

const INDUSTRY_OFFER = new Set(["offer", "offer_or_accepted"]);

const INDUSTRY_TERMINAL = new Set([
  "rejected",
  "withdrawn",
  "ghosted",
  "declined",
  "refused",
  "not_proceeded",
]);

export interface CohortDeadlineItem {
  id: string;
  workspaceId: Id<"workspaces">;
  workspaceName: string;
  track: "academia" | "industry";
  category:
    | "program_deadline"
    | "scholarship_deadline"
    | "test_date"
    | "job_deadline"
    | "interview"
    | "oa"
    | "follow_up";
  title: string;
  subtitle: string;
  date: number;
  daysLeft: number;
  linkUrl: string;
  urgency: "critical" | "high" | "medium" | "low";
}

function computeUrgency(daysLeft: number): CohortDeadlineItem["urgency"] {
  if (daysLeft <= 3) return "critical";
  if (daysLeft <= 10) return "high";
  if (daysLeft <= 30) return "medium";
  return "low";
}

async function listAuthorizedWorkspaces(
  ctx: Parameters<typeof getWorkspaceMembership>[0],
  filterIds?: Id<"workspaces">[]
) {
  const user = await requireAuthenticatedIdentity(ctx);
  const owned = await ctx.db
    .query("workspaces")
    .withIndex("by_owner_user", (q) => q.eq("owner_user_id", user.subject))
    .collect();

  const memberRows = await ctx.db
    .query("workspace_members")
    .withIndex("by_user", (q) => q.eq("user_id", user.subject))
    .collect();

  const candidateIds = new Map<string, Id<"workspaces">>();
  for (const ws of owned) candidateIds.set(String(ws._id), ws._id);
  for (const row of memberRows) {
    if (row.status !== "active" || row.role === "owner") continue;
    candidateIds.set(String(row.workspace_id), row.workspace_id);
  }

  const filterSet =
    filterIds && filterIds.length > 0
      ? new Set(filterIds.map((id) => String(id)))
      : null;

  const authorized: Array<{
    _id: Id<"workspaces">;
    name: string;
    owner_email: string;
    role: WorkspaceRole;
    isPersonal: boolean;
  }> = [];

  for (const wsId of candidateIds.values()) {
    if (filterSet && !filterSet.has(String(wsId))) continue;
    const access = await getWorkspaceMembership(ctx, wsId, user);
    if (!access) continue;
    const ownerDisplayName = await resolveWorkspaceOwnerName(
      ctx,
      access.workspace
    );
    authorized.push({
      _id: access.workspace._id,
      name: ownerDisplayName,
      owner_email: access.workspace.owner_email,
      role: access.role,
      isPersonal: access.workspace.owner_user_id === user.subject,
    });
  }

  authorized.sort((a, b) => {
    if (a.isPersonal !== b.isPersonal) return a.isPersonal ? 1 : -1;
    return a.name.localeCompare(b.name);
  });

  return authorized;
}

/**
 * Multi-student / multi-candidate / multi-client cohort aggregation.
 * Strictly enforces per-workspace membership on every workspace returned.
 */
export const getCohortOverview = query({
  args: {
    includeAcademia: v.boolean(),
    includeIndustry: v.boolean(),
    workspaceIds: v.optional(v.array(v.id("workspaces"))),
  },
  handler: async (ctx, { includeAcademia, includeIndustry, workspaceIds }) => {
    const authorizedWorkspaces = await listAuthorizedWorkspaces(
      ctx,
      workspaceIds
    );
    const now = Date.now();
    const DAY_MS = 1000 * 60 * 60 * 24;

    const members = [];
    const timeline: CohortDeadlineItem[] = [];

    let totalPrograms = 0;
    let totalProgramsSubmitted = 0;
    let totalDecisions = 0;
    let totalAdmits = 0;
    let totalLorsPending = 0;
    let totalOpportunities = 0;
    let totalIndustrySubmitted = 0;
    let totalInterviews = 0;
    let totalOffers = 0;
    let totalUpcoming30d = 0;
    let totalAlerts = 0;

    for (const ws of authorizedWorkspaces) {
      const wsTimeline: CohortDeadlineItem[] = [];

      let programsTotal = 0;
      let programsShortlisted = 0;
      let programsSubmitted = 0;
      let decisionsReceived = 0;
      let admitsCount = 0;
      let lorsPendingCount = 0;
      let testsUpcomingCount = 0;
      let scholarshipsCount = 0;

      let oppsActive = 0;
      let appsSubmitted = 0;
      let interviewsCount = 0;
      let offersCount = 0;

      let alertsCount = 0;
      let overdueCount = 0;

      if (includeAcademia) {
        const [programs, gradApps, testPreps, scholarships] = await Promise.all(
          [
            ctx.db
              .query("programs")
              .withIndex("by_workspace", (q) => q.eq("workspace_id", ws._id))
              .collect(),
            ctx.db
              .query("grad_applications")
              .withIndex("by_workspace", (q) => q.eq("workspace_id", ws._id))
              .collect(),
            ctx.db
              .query("test_preps")
              .withIndex("by_workspace", (q) => q.eq("workspace_id", ws._id))
              .collect(),
            ctx.db
              .query("scholarships")
              .withIndex("by_workspace", (q) => q.eq("workspace_id", ws._id))
              .collect(),
          ]
        );

        const gradByProg = new Map(
          gradApps.map((g) => [String(g.program_id), g])
        );

        for (const prog of programs) {
          if (prog.status === "dropped") continue;
          programsTotal++;
          const g = gradByProg.get(String(prog._id));
          const effStatus =
            g && ACADEMIA_SUBMITTED.has(g.status)
              ? g.status
              : ACADEMIA_SUBMITTED.has(prog.status)
              ? prog.status
              : g?.status || prog.status;

          const isSubmitted = ACADEMIA_SUBMITTED.has(effStatus);
          if (isSubmitted) {
            programsSubmitted++;
          } else if (
            effStatus === "shortlisted" ||
            effStatus === "under_consideration"
          ) {
            programsShortlisted++;
          }

          if (effStatus === "decision_received") {
            decisionsReceived++;
            if (
              g?.outcome === "admit_funded" ||
              g?.outcome === "admit_unfunded"
            ) {
              admitsCount++;
            }
          }

          if (g?.lor_status) {
            for (const lor of g.lor_status) {
              if (lor.status !== "submitted") lorsPendingCount++;
            }
          }

          if (!isSubmitted && prog.application_deadline) {
            const daysLeft = Math.ceil((prog.application_deadline - now) / DAY_MS);
            wsTimeline.push({
              id: `prog_${prog._id}`,
              workspaceId: ws._id,
              workspaceName: ws.name,
              track: "academia",
              category: "program_deadline",
              title: prog.university,
              subtitle: prog.program_name || prog.department,
              date: prog.application_deadline,
              daysLeft,
              linkUrl: `/academia/${prog._id}`,
              urgency: computeUrgency(daysLeft),
            });
            if (daysLeft < 0) {
              overdueCount++;
              alertsCount++;
            } else if (
              daysLeft <= 14 &&
              (effStatus === "shortlisted" ||
                effStatus === "under_consideration")
            ) {
              alertsCount++;
            }
          }
        }

        for (const test of testPreps) {
          if (test.status !== "completed" && test.target_date) {
            testsUpcomingCount++;
            const daysLeft = Math.ceil((test.target_date - now) / DAY_MS);
            wsTimeline.push({
              id: `test_${test._id}`,
              workspaceId: ws._id,
              workspaceName: ws.name,
              track: "academia",
              category: "test_date",
              title: `${test.title || test.test_type} Exam`,
              subtitle: `Target: ${test.score_target}`,
              date: test.target_date,
              daysLeft,
              linkUrl: "/academia/tests",
              urgency: computeUrgency(daysLeft),
            });
            if (
              daysLeft >= 0 &&
              daysLeft <= 21 &&
              (!test.practice_log || test.practice_log.length === 0)
            ) {
              alertsCount++;
            }
          }
        }

        for (const sch of scholarships) {
          if (sch.status === "rejected" || sch.status === "awarded") continue;
          scholarshipsCount++;
          if (sch.status === "exploring" && sch.deadline) {
            const daysLeft = Math.ceil((sch.deadline - now) / DAY_MS);
            wsTimeline.push({
              id: `sch_${sch._id}`,
              workspaceId: ws._id,
              workspaceName: ws.name,
              track: "academia",
              category: "scholarship_deadline",
              title: sch.name,
              subtitle: sch.provider,
              date: sch.deadline,
              daysLeft,
              linkUrl: "/academia/scholarships",
              urgency: computeUrgency(daysLeft),
            });
            if (daysLeft >= 0 && daysLeft <= 7) alertsCount++;
          }
        }
      }

      if (includeIndustry) {
        const [organizations, opportunities, applications] = await Promise.all([
          ctx.db
            .query("organizations")
            .withIndex("by_workspace", (q) => q.eq("workspace_id", ws._id))
            .collect(),
          ctx.db
            .query("opportunities")
            .withIndex("by_workspace", (q) => q.eq("workspace_id", ws._id))
            .collect(),
          ctx.db
            .query("applications")
            .withIndex("by_workspace", (q) => q.eq("workspace_id", ws._id))
            .collect(),
        ]);

        const orgMap = new Map(organizations.map((o) => [String(o._id), o]));
        const appByOpp = new Map(
          applications.map((a) => [String(a.opportunity_id), a])
        );

        for (const opp of opportunities) {
          if (opp.status === "archived") continue;
          oppsActive++;
          const orgName = orgMap.get(String(opp.organization_id))?.name || "Company";
          const app = appByOpp.get(String(opp._id));
          const isSubmitted = app ? !INDUSTRY_DRAFT.has(app.status) : false;

          if (isSubmitted && app) {
            appsSubmitted++;
            if (INDUSTRY_INTERVIEW.has(app.status)) interviewsCount++;
            if (INDUSTRY_OFFER.has(app.status)) offersCount++;

            if (app.oa_date) {
              const daysLeft = Math.ceil((app.oa_date - now) / DAY_MS);
              if (daysLeft >= -1) {
                wsTimeline.push({
                  id: `oa_${app._id}`,
                  workspaceId: ws._id,
                  workspaceName: ws.name,
                  track: "industry",
                  category: "oa",
                  title: `OA: ${orgName}`,
                  subtitle: opp.title,
                  date: app.oa_date,
                  daysLeft,
                  linkUrl: `/industry/${opp._id}`,
                  urgency: computeUrgency(daysLeft),
                });
                if (daysLeft >= 0 && daysLeft <= 3) alertsCount++;
              }
            }

            if (app.interview_dates) {
              for (let i = 0; i < app.interview_dates.length; i++) {
                const intDate = app.interview_dates[i];
                const daysLeft = Math.ceil((intDate - now) / DAY_MS);
                if (daysLeft >= 0) {
                  wsTimeline.push({
                    id: `int_${app._id}_${i}`,
                    workspaceId: ws._id,
                    workspaceName: ws.name,
                    track: "industry",
                    category: "interview",
                    title: `Interview: ${orgName}`,
                    subtitle: `${opp.title} (Round ${i + 1})`,
                    date: intDate,
                    daysLeft,
                    linkUrl: `/industry/${opp._id}`,
                    urgency: computeUrgency(daysLeft),
                  });
                }
              }
            }

            if (
              !INDUSTRY_TERMINAL.has(app.status) &&
              app.follow_up_date
            ) {
              const daysLeft = Math.ceil((app.follow_up_date - now) / DAY_MS);
              wsTimeline.push({
                id: `fu_${app._id}`,
                workspaceId: ws._id,
                workspaceName: ws.name,
                track: "industry",
                category: "follow_up",
                title: `Follow-up: ${orgName}`,
                subtitle: opp.title,
                date: app.follow_up_date,
                daysLeft,
                linkUrl: `/industry/${opp._id}`,
                urgency: computeUrgency(daysLeft),
              });
              if (daysLeft < 0) overdueCount++;
            }
          } else if (opp.application_deadline) {
            const daysLeft = Math.ceil((opp.application_deadline - now) / DAY_MS);
            wsTimeline.push({
              id: `opp_${opp._id}`,
              workspaceId: ws._id,
              workspaceName: ws.name,
              track: "industry",
              category: "job_deadline",
              title: orgName,
              subtitle: `${opp.title} (${opp.type})`,
              date: opp.application_deadline,
              daysLeft,
              linkUrl: `/industry/${opp._id}`,
              urgency: computeUrgency(daysLeft),
            });
            if (daysLeft < 0) {
              overdueCount++;
              alertsCount++;
            } else if (daysLeft <= 7) {
              alertsCount++;
            }
          }
        }
      }

      wsTimeline.sort((a, b) => a.date - b.date);
      const nextUpcoming =
        wsTimeline.find((item) => item.daysLeft >= 0) ?? wsTimeline[0] ?? null;

      const upcoming30d = wsTimeline.filter(
        (item) => item.daysLeft >= 0 && item.daysLeft <= 30
      ).length;

      totalPrograms += programsTotal;
      totalProgramsSubmitted += programsSubmitted;
      totalDecisions += decisionsReceived;
      totalAdmits += admitsCount;
      totalLorsPending += lorsPendingCount;
      totalOpportunities += oppsActive;
      totalIndustrySubmitted += appsSubmitted;
      totalInterviews += interviewsCount;
      totalOffers += offersCount;
      totalUpcoming30d += upcoming30d;
      totalAlerts += alertsCount;

      timeline.push(...wsTimeline);

      members.push({
        workspaceId: ws._id,
        name: ws.name,
        ownerEmail: ws.owner_email,
        role: ws.role,
        isPersonal: ws.isPersonal,
        academia: {
          programsTotal,
          programsShortlisted,
          programsSubmitted,
          decisionsReceived,
          admitsCount,
          lorsPendingCount,
          testsUpcomingCount,
          scholarshipsCount,
        },
        industry: {
          oppsActive,
          appsSubmitted,
          interviewsCount,
          offersCount,
        },
        upcoming30dCount: upcoming30d,
        overdueCount,
        alertsCount,
        nextDeadline: nextUpcoming,
        topItems: wsTimeline.slice(0, 3),
      });
    }

    timeline.sort((a, b) => a.date - b.date);

    return {
      members,
      timeline,
      totals: {
        clientCount: members.length,
        sharedCount: members.filter((m) => !m.isPersonal).length,
        upcoming30dCount: totalUpcoming30d,
        alertsCount: totalAlerts,
        academia: {
          programsTotal: totalPrograms,
          programsSubmitted: totalProgramsSubmitted,
          decisionsReceived: totalDecisions,
          admitsCount: totalAdmits,
          lorsPendingCount: totalLorsPending,
        },
        industry: {
          oppsActive: totalOpportunities,
          appsSubmitted: totalIndustrySubmitted,
          interviewsCount: totalInterviews,
          offersCount: totalOffers,
        },
      },
    };
  },
});
