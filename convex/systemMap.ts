import { query } from "./_generated/server";
import { v } from "convex/values";
import { resolveTargetWorkspace } from "./authHelpers";

export interface SystemMapItem {
  id: string;
  track: "academia" | "industry";
  category: "program_deadline" | "scholarship_deadline" | "scholarship_decision" | "scholarship_status" | "test_date" | "test_registration" | "job_deadline" | "job_decision" | "job_status" | "interview" | "follow_up" | "custom";
  title: string;
  subtitle: string;
  date: number;
  daysLeft: number;
  status?: string;
  tier?: "reach" | "match" | "safety";
  linkUrl: string;
  urgency: "critical" | "high" | "medium" | "low";
  horizon: "overdue" | "immediate_7d" | "active_30d" | "medium_90d" | "future";
  details?: Record<string, any>;
}

export interface ReadinessAlert {
  id: string;
  type: "warning" | "danger" | "info";
  title: string;
  description: string;
  linkUrl: string;
  track: "academia" | "industry";
}

export interface PendingDecisionItem {
  id: string;
  title: string;
  subtitle: string;
  track: "academia" | "industry";
  type: "program" | "job" | "scholarship";
  status: string;
  statusDisplay: string;
  decisionDate?: number;
  appliedAt?: number;
  portalUrl?: string;
  linkUrl: string;
  amount?: string;
}

export const getSystemMapData = query({
  args: { workspace_id: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspace_id }) => {
    const { workspace } = await resolveTargetWorkspace(ctx, workspace_id, "viewer");
    const now = Date.now();
    const timelineItems: SystemMapItem[] = [];
    const alerts: ReadinessAlert[] = [];

    // 1. Fetch All Relevant Tables scoped to the active workspace
    const [
      programs,
      organizations,
      testPreps,
      scholarships,
      opportunities,
      applications,
      persons,
      customEvents,
      gradApps,
    ] = await Promise.all([
      ctx.db.query("programs").withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id)).collect(),
      ctx.db.query("organizations").withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id)).collect(),
      ctx.db.query("test_preps").withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id)).collect(),
      ctx.db.query("scholarships").withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id)).collect(),
      ctx.db.query("opportunities").withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id)).collect(),
      ctx.db.query("applications").withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id)).collect(),
      ctx.db.query("persons").withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id)).collect(),
      ctx.db.query("deadline_events").withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id)).collect(),
      ctx.db.query("grad_applications").withIndex("by_workspace", (q) => q.eq("workspace_id", workspace._id)).collect(),
    ]);

    const orgMap = new Map(organizations.map((org) => [org._id, org]));
    const programMap = new Map(programs.map((p) => [p._id, p]));
    const oppMap = new Map(opportunities.map((o) => [o._id, o]));
    const appMap = new Map(applications.map((a) => [a._id, a]));

    const oppAppMap = new Map<string, typeof applications[0]>();
    for (const app of applications) {
      oppAppMap.set(app.opportunity_id, app);
    }

    const gradAppByProgMap = new Map<string, typeof gradApps[0]>();
    for (const g of gradApps) {
      gradAppByProgMap.set(g.program_id, g);
    }

    const getEffectiveProgStatus = (prog: typeof programs[0]) => {
      if (prog.status === "dropped") return "dropped";
      const g = gradAppByProgMap.get(prog._id);
      if (
        g &&
        (g.status === "submitted" ||
          g.status === "interview_additional_requested" ||
          g.status === "decision_received")
      ) {
        return g.status;
      }
      if (
        prog.status === "submitted" ||
        prog.status === "interview_additional_requested" ||
        prog.status === "decision_received"
      ) {
        return prog.status;
      }
      return g?.status || prog.status;
    };

    // Helper: Horizon determination
    const getHorizon = (days: number): SystemMapItem["horizon"] => {
      if (days < 0) return "overdue";
      if (days <= 7) return "immediate_7d";
      if (days <= 30) return "active_30d";
      if (days <= 90) return "medium_90d";
      return "future";
    };

    // Helper: Urgency determination
    const getUrgency = (days: number): SystemMapItem["urgency"] => {
      if (days <= 3) return "critical";
      if (days <= 10) return "high";
      if (days <= 30) return "medium";
      return "low";
    };

    // ─── A. Process Academia Programs ─────────────────────────────────────────
    for (const prog of programs) {
      if (prog.status === "dropped") continue;

      const org = orgMap.get(prog.organization_id);
      const univName = prog.university || org?.name || "University";
      const progName = prog.program_name || prog.department;

      const effStatus = getEffectiveProgStatus(prog);
      const isAcademiaSubmitted = 
        effStatus === "submitted" || 
        effStatus === "interview_additional_requested" || 
        effStatus === "decision_received";

      const hasBiyearly = Boolean(prog.has_biyearly_intake);
      const targetIntake = prog.target_intake || "primary";
      const primaryTerm = prog.primary_intake_term || "Fall";
      const secondaryTerm = prog.secondary_intake_term || "Spring";

      // 1. Primary Application Deadline
      if (prog.application_deadline) {
        const days = Math.ceil((prog.application_deadline - now) / (1000 * 60 * 60 * 24));
        const isTarget = !hasBiyearly || targetIntake === "primary" || targetIntake === "both";
        
        // Once submitted, application submission deadline is complete — do not show as upcoming/overdue
        if (isAcademiaSubmitted) {
          // Already submitted
        } else {
          timelineItems.push({
            id: `prog_app_${prog._id}`,
            track: "academia",
            category: "program_deadline",
            title: univName,
            subtitle: hasBiyearly 
              ? `${progName} (${primaryTerm} ${isTarget ? "Target" : "Alternate"} Deadline)`
              : `${progName} (Application Deadline)`,
            date: prog.application_deadline,
            daysLeft: days,
            status: effStatus,
            tier: prog.tier,
            linkUrl: `/academia/${prog._id}`,
            urgency: isTarget ? getUrgency(days) : "low",
            horizon: getHorizon(days),
            details: {
              portal_url: prog.portal_url,
              degree_type: prog.degree_type,
              term: primaryTerm,
              is_target_intake: isTarget,
            },
          });

          // Readiness Check: Deadline approaching but status early (only if active target and unsubmitted)
          if (isTarget && days >= 0 && days <= 14 && (effStatus === "shortlisted" || effStatus === "under_consideration")) {
            alerts.push({
              id: `alert_prog_urgent_${prog._id}`,
              type: "danger",
              title: `Imminent Deadline: ${univName} (${primaryTerm})`,
              description: `${progName} ${primaryTerm} deadline is in ${days} days, but application status is still '${effStatus.replace('_', ' ')}'.`,
              linkUrl: `/academia/${prog._id}`,
              track: "academia",
            });
          }
        }
      }

      // 2. Secondary Application Deadline (if biyearly)
      if (hasBiyearly && prog.secondary_intake_deadline) {
        const days = Math.ceil((prog.secondary_intake_deadline - now) / (1000 * 60 * 60 * 24));
        const isTarget = targetIntake === "secondary" || targetIntake === "both";

        if (isAcademiaSubmitted) {
          // Already submitted
        } else {
          timelineItems.push({
            id: `prog_sec_${prog._id}`,
            track: "academia",
            category: "program_deadline",
            title: univName,
            subtitle: `${progName} (${secondaryTerm} ${isTarget ? "Target" : "Alternate"} Deadline)`,
            date: prog.secondary_intake_deadline,
            daysLeft: days,
            status: effStatus,
            tier: prog.tier,
            linkUrl: `/academia/${prog._id}`,
            urgency: isTarget ? getUrgency(days) : "low",
            horizon: getHorizon(days),
            details: {
              portal_url: prog.portal_url,
              degree_type: prog.degree_type,
              term: secondaryTerm,
              is_target_intake: isTarget,
            },
          });

          // Readiness Check for Secondary target
          if (isTarget && days >= 0 && days <= 14 && (effStatus === "shortlisted" || effStatus === "under_consideration")) {
            alerts.push({
              id: `alert_prog_sec_urgent_${prog._id}`,
              type: "danger",
              title: `Imminent Deadline: ${univName} (${secondaryTerm})`,
              description: `${progName} ${secondaryTerm} deadline is in ${days} days, but application status is still '${effStatus.replace('_', ' ')}'.`,
              linkUrl: `/academia/${prog._id}`,
              track: "academia",
            });
          }
        }
      }

      // 3. Scholarship Deadlines
      // Primary Scholarship Deadline (only relevant as deadline if application not yet submitted)
      if (!isAcademiaSubmitted && prog.scholarship_deadline && (!hasBiyearly || targetIntake === "primary" || targetIntake === "both")) {
        const days = Math.ceil((prog.scholarship_deadline - now) / (1000 * 60 * 60 * 24));
        if (days >= 0) {
          timelineItems.push({
            id: `prog_sch_${prog._id}`,
            track: "academia",
            category: "scholarship_deadline",
            title: univName,
            subtitle: `${progName} (${primaryTerm} Priority Scholarship Deadline)`,
            date: prog.scholarship_deadline,
            daysLeft: days,
            status: prog.status,
            tier: prog.tier,
            linkUrl: `/academia/${prog._id}`,
            urgency: getUrgency(days),
            horizon: getHorizon(days),
            details: {
              term: primaryTerm,
            },
          });
        }
      }

      // Secondary Scholarship Deadline (only relevant as deadline if application not yet submitted)
      if (!isAcademiaSubmitted && hasBiyearly && prog.secondary_scholarship_deadline && (targetIntake === "secondary" || targetIntake === "both")) {
        const days = Math.ceil((prog.secondary_scholarship_deadline - now) / (1000 * 60 * 60 * 24));
        if (days >= 0) {
          timelineItems.push({
            id: `prog_sec_sch_${prog._id}`,
            track: "academia",
            category: "scholarship_deadline",
            title: univName,
            subtitle: `${progName} (${secondaryTerm} Priority Scholarship Deadline)`,
            date: prog.secondary_scholarship_deadline,
            daysLeft: days,
            status: prog.status,
            tier: prog.tier,
            linkUrl: `/academia/${prog._id}`,
            urgency: getUrgency(days),
            horizon: getHorizon(days),
            details: {
              term: secondaryTerm,
            },
          });
        }
      }
    }

    // ─── B. Process Test Preps ────────────────────────────────────────────────
    for (const test of testPreps) {
      const displayName = test.title || test.test_type;

      // 1. Target Exam Date
      if (test.target_date && test.status !== "completed") {
        const days = Math.ceil((test.target_date - now) / (1000 * 60 * 60 * 24));
        timelineItems.push({
          id: `test_target_${test._id}`,
          track: "academia",
          category: "test_date",
          title: `${displayName} Examination`,
          subtitle: `Target Score: ${test.score_target} (${test.status})`,
          date: test.target_date,
          daysLeft: days,
          status: test.status,
          linkUrl: `/academia/tests`,
          urgency: getUrgency(days),
          horizon: getHorizon(days),
          details: {
            test_center: test.test_center,
            portal_url: test.portal_url,
            mock_count: test.practice_log?.length || 0,
          },
        });

        // Test Readiness Alert: within 21 days but no practice mocks logged
        if (days >= 0 && days <= 21 && (!test.practice_log || test.practice_log.length === 0)) {
          alerts.push({
            id: `alert_test_nomocks_${test._id}`,
            type: "warning",
            title: `No Practice Mocks: ${displayName}`,
            description: `Exam is in ${days} days, but no diagnostic or practice scores have been logged yet.`,
            linkUrl: `/academia/tests`,
            track: "academia",
          });
        }
      }

      // 2. Registration Deadline
      if (test.registration_deadline && test.status === "planned") {
        const days = Math.ceil((test.registration_deadline - now) / (1000 * 60 * 60 * 24));
        timelineItems.push({
          id: `test_reg_${test._id}`,
          track: "academia",
          category: "test_registration",
          title: `${displayName} Registration Closes`,
          subtitle: `Slot Booking Deadline`,
          date: test.registration_deadline,
          daysLeft: days,
          status: "planned",
          linkUrl: `/academia/tests`,
          urgency: getUrgency(days),
          horizon: getHorizon(days),
          details: {
            portal_url: test.portal_url,
          },
        });
      }
    }

    // ─── C. Process Independent Scholarships ──────────────────────────────────
    for (const sch of scholarships) {
      if (sch.status === "rejected" || sch.status === "awarded") continue;

      const linkedProg = sch.program_id ? programMap.get(sch.program_id) : undefined;
      const subtitleBase = linkedProg ? `For: ${linkedProg.university} (${sch.provider})` : `${sch.provider} Scholarship`;

      // CASE 1: Pre-application ("exploring") — Active submission deadline to meet
      if (sch.status === "exploring") {
        if (sch.deadline) {
          const days = Math.ceil((sch.deadline - now) / (1000 * 60 * 60 * 24));
          timelineItems.push({
            id: `sch_dl_${sch._id}`,
            track: "academia",
            category: "scholarship_deadline",
            title: sch.name,
            subtitle: subtitleBase,
            date: sch.deadline,
            daysLeft: days,
            status: "exploring",
            linkUrl: `/academia/scholarships`,
            urgency: getUrgency(days),
            horizon: getHorizon(days),
            details: {
              amount: sch.amount,
              portal: sch.application_portal || sch.link,
              is_post_application: false,
            },
          });

          // Alert for imminent scholarship deadline (< 7 days) still in exploring
          if (days >= 0 && days <= 7) {
            alerts.push({
              id: `alert_sch_urgent_${sch._id}`,
              type: "warning",
              title: `Upcoming Scholarship Deadline: ${sch.name}`,
              description: `Application deadline is in ${days} day(s), but status is still 'exploring'.`,
              linkUrl: `/academia/scholarships`,
              track: "academia",
            });
          }
        }
      } 
      // CASE 2: Post-Application ("applied")
      // Crucial: The original submission deadline is fulfilled! It must NOT show as an active submission deadline with "X days remaining".
      // Instead, show salient post-application information & follow-ups ONLY if relevant/scheduled.
      else if (sch.status === "applied") {
        const hasFollowUp = Boolean(sch.follow_up_date);
        const hasDecisionDate = Boolean(sch.decision_date);

        // Sub-case 2a: Scheduled Follow-up (e.g. status check, interview call, document confirmation)
        if (hasFollowUp && sch.follow_up_date) {
          const days = Math.ceil((sch.follow_up_date - now) / (1000 * 60 * 60 * 24));
          timelineItems.push({
            id: `sch_fu_${sch._id}`,
            track: "academia",
            category: "follow_up",
            title: `Follow-up: ${sch.name}`,
            subtitle: sch.follow_up_notes ? `Check-in: ${sch.follow_up_notes}` : "Post-application check-in & portal review",
            date: sch.follow_up_date,
            daysLeft: days,
            status: "applied",
            linkUrl: `/academia/scholarships`,
            urgency: getUrgency(days),
            horizon: getHorizon(days),
            details: {
              is_post_application: true,
              post_status: "applied",
              applied_at: sch.applied_at,
              decision_date: sch.decision_date,
              follow_up_notes: sch.follow_up_notes,
              amount: sch.amount,
              portal: sch.application_portal || sch.link,
            },
          });

          if (days < 0) {
            alerts.push({
              id: `alert_sch_fu_overdue_${sch._id}`,
              type: "info",
              title: `Follow-up Due: ${sch.name}`,
              description: `Scheduled check-in was due ${Math.abs(days)} day(s) ago. Check portal for status update.`,
              linkUrl: `/academia/scholarships`,
              track: "academia",
            });
          }
        }

        // Sub-case 2b: Expected Decision Date
        if (hasDecisionDate && sch.decision_date) {
          const days = Math.ceil((sch.decision_date - now) / (1000 * 60 * 60 * 24));
          timelineItems.push({
            id: `sch_dec_${sch._id}`,
            track: "academia",
            category: "scholarship_decision",
            title: `Result Expected: ${sch.name}`,
            subtitle: `Application Submitted • Awaiting Results`,
            date: sch.decision_date,
            daysLeft: days,
            status: "applied",
            linkUrl: `/academia/scholarships`,
            urgency: days <= 7 ? "medium" : "low",
            horizon: getHorizon(days),
            details: {
              is_post_application: true,
              post_status: "applied",
              applied_at: sch.applied_at,
              decision_date: sch.decision_date,
              amount: sch.amount,
              portal: sch.application_portal || sch.link,
            },
          });
        }

        // Sub-case 2c: If neither follow-up nor decision date is set:
        // "If relevant, and needed only":
        // It does NOT clutter the urgent submission deadline queue.
        // It is retained so it can be viewed when the user filters by "scholarships" or monitors their portfolio.
        if (!hasFollowUp && !hasDecisionDate) {
          timelineItems.push({
            id: `sch_app_${sch._id}`,
            track: "academia",
            category: "scholarship_status",
            title: sch.name,
            subtitle: `Application Submitted • Under Review`,
            date: sch.applied_at || sch.deadline || now,
            daysLeft: 0,
            status: "applied",
            linkUrl: `/academia/scholarships`,
            urgency: "low",
            horizon: "active_30d",
            details: {
              is_post_application: true,
              post_status: "applied",
              applied_at: sch.applied_at,
              amount: sch.amount,
              portal: sch.application_portal || sch.link,
              no_imminent_deadline: true,
            },
          });
        }
      }
    }

    // ─── D. Process Industry Opportunities & Applications ─────────────────────
    for (const opp of opportunities) {
      if (opp.status === "archived") continue;
      const org = orgMap.get(opp.organization_id);
      const companyName = org?.name || "Company";

      const app = (opp.application_id ? appMap.get(opp.application_id) : null) || oppAppMap.get(opp._id);
      const appStatus = app?.status;

      // Determine if application is already submitted or advanced past initial preparation
      const isIndustrySubmitted = app ? (
        app.status !== "preparing_materials" &&
        app.status !== "identified" &&
        app.status !== "researching"
      ) : false;

      // CASE 1: Pre-application ("preparing_materials" / draft) — Active submission deadline to meet
      if (!isIndustrySubmitted) {
        if (opp.application_deadline) {
          const days = Math.ceil((opp.application_deadline - now) / (1000 * 60 * 60 * 24));
          timelineItems.push({
            id: `opp_deadline_${opp._id}`,
            track: "industry",
            category: "job_deadline",
            title: companyName,
            subtitle: `${opp.title} (${opp.type})`,
            date: opp.application_deadline,
            daysLeft: days,
            status: appStatus || opp.status,
            linkUrl: `/8thsemapplications/${opp._id}`,
            urgency: getUrgency(days),
            horizon: getHorizon(days),
            details: {
              type: opp.type,
              department: opp.department,
              portal: opp.website,
              is_post_application: false,
            },
          });

          // Bottleneck Alert for Industry: deadline approaching (< 7 days) and still unsubmitted
          if (days >= 0 && days <= 7) {
            alerts.push({
              id: `alert_opp_urgent_${opp._id}`,
              type: "danger",
              title: `Imminent Deadline: ${companyName}`,
              description: `${opp.title} deadline is in ${days} days, but application has not been submitted yet.`,
              linkUrl: `/8thsemapplications/${opp._id}`,
              track: "industry",
            });
          }
        }
      }
      // CASE 2: Post-application ("submitted_or_outreach", "oa_or_initial_chat", "interview_or_proposal", "offer_or_accepted")
      // Crucial: Original submission deadline is fulfilled! It must NOT show as an active submission deadline with "X days remaining".
      // Instead, show salient post-application information & follow-ups ONLY if relevant/scheduled.
      else if (app) {
        let hasActiveMilestone = false;

        // Sub-case 2a: Online Assessment (OA) Deadline
        if (app.oa_date) {
          const days = Math.ceil((app.oa_date - now) / (1000 * 60 * 60 * 24));
          hasActiveMilestone = true;
          timelineItems.push({
            id: `app_oa_${app._id}`,
            track: "industry",
            category: "job_deadline",
            title: `OA Due: ${companyName}`,
            subtitle: `${opp.title} Online Assessment`,
            date: app.oa_date,
            daysLeft: days,
            status: app.status,
            linkUrl: `/8thsemapplications/${opp._id}`,
            urgency: getUrgency(days),
            horizon: getHorizon(days),
            details: {
              is_post_application: true,
              is_oa: true,
              applied_at: app.applied_at || app.submitted_at,
              portal: app.portal_url || opp.website,
            },
          });

          if (days >= 0 && days <= 3) {
            alerts.push({
              id: `alert_oa_urgent_${app._id}`,
              type: "warning",
              title: `OA Deadline Approaching: ${companyName}`,
              description: `Online assessment for ${opp.title} is due in ${days} day(s).`,
              linkUrl: `/8thsemapplications/${opp._id}`,
              track: "industry",
            });
          }
        }

        // Sub-case 2b: Scheduled Follow-up (Direct check-in date or outreach follow-up)
        const effectiveFollowUpDate = app.follow_up_date || (
          app.outreach_log?.find(o => o.follow_up_due && o.follow_up_due >= now - (7 * 86400000))?.follow_up_due
        );
        if (effectiveFollowUpDate) {
          const days = Math.ceil((effectiveFollowUpDate - now) / (1000 * 60 * 60 * 24));
          hasActiveMilestone = true;
          timelineItems.push({
            id: `app_fu_${app._id}`,
            track: "industry",
            category: "follow_up",
            title: `Follow-up: ${companyName}`,
            subtitle: app.follow_up_notes ? `Check-in: ${app.follow_up_notes}` : `${opp.title} recruiter & application follow-up`,
            date: effectiveFollowUpDate,
            daysLeft: days,
            status: app.status,
            linkUrl: `/8thsemapplications/${opp._id}`,
            urgency: getUrgency(days),
            horizon: getHorizon(days),
            details: {
              is_post_application: true,
              post_status: app.status,
              applied_at: app.applied_at || app.submitted_at,
              decision_date: app.decision_date,
              follow_up_notes: app.follow_up_notes,
              portal: app.portal_url || opp.website,
            },
          });

          if (days < 0) {
            alerts.push({
              id: `alert_app_fu_overdue_${app._id}`,
              type: "info",
              title: `Follow-up Due: ${companyName}`,
              description: `Scheduled check-in was due ${Math.abs(days)} day(s) ago. Check portal or follow up with recruiter.`,
              linkUrl: `/8thsemapplications/${opp._id}`,
              track: "industry",
            });
          }
        }

        // Sub-case 2c: Scheduled Interviews
        if (app.interview_dates && app.interview_dates.length > 0) {
          for (let i = 0; i < app.interview_dates.length; i++) {
            const intDate = app.interview_dates[i];
            const days = Math.ceil((intDate - now) / (1000 * 60 * 60 * 24));
            if (days >= 0) {
              hasActiveMilestone = true;
              timelineItems.push({
                id: `int_${app._id}_${i}`,
                track: "industry",
                category: "interview",
                title: companyName,
                subtitle: `${opp.title} - Round ${i + 1} Interview`,
                date: intDate,
                daysLeft: days,
                status: app.status,
                linkUrl: `/8thsemapplications/${opp._id}`,
                urgency: getUrgency(days),
                horizon: getHorizon(days),
                details: {
                  round: i + 1,
                  is_post_application: true,
                  portal: app.portal_url || opp.website,
                },
              });
            }
          }
        }

        // Sub-case 2d: Expected Decision / Offer Date
        if (app.decision_date) {
          const days = Math.ceil((app.decision_date - now) / (1000 * 60 * 60 * 24));
          hasActiveMilestone = true;
          timelineItems.push({
            id: `app_dec_${app._id}`,
            track: "industry",
            category: "job_decision",
            title: `Result Expected: ${companyName}`,
            subtitle: `${opp.title} (${app.status.replace(/_/g, ' ')})`,
            date: app.decision_date,
            daysLeft: days,
            status: app.status,
            linkUrl: `/8thsemapplications/${opp._id}`,
            urgency: days <= 7 ? "medium" : "low",
            horizon: getHorizon(days),
            details: {
              is_post_application: true,
              post_status: app.status,
              applied_at: app.applied_at || app.submitted_at,
              decision_date: app.decision_date,
              portal: app.portal_url || opp.website,
            },
          });
        }

        // Sub-case 2e: If no active milestone is scheduled
        // It does NOT clutter the urgent submission deadline queue.
        if (!hasActiveMilestone) {
          timelineItems.push({
            id: `app_stat_${app._id}`,
            track: "industry",
            category: "job_status",
            title: companyName,
            subtitle: `${opp.title} • ${app.status.replace(/_/g, ' ')}`,
            date: app.applied_at || app.submitted_at || opp.application_deadline || now,
            daysLeft: 0,
            status: app.status,
            linkUrl: `/8thsemapplications/${opp._id}`,
            urgency: "low",
            horizon: "active_30d",
            details: {
              is_post_application: true,
              post_status: app.status,
              applied_at: app.applied_at || app.submitted_at,
              portal: app.portal_url || opp.website,
              no_imminent_deadline: true,
            },
          });
        }
      }
    }

    // ─── E. Process Recruiter & Contact Follow-Ups ─────────────────────────────
    for (const p of persons) {
      if (p.follow_up_at) {
        const org = p.organization_id ? orgMap.get(p.organization_id) : undefined;
        const days = Math.ceil((p.follow_up_at - now) / (1000 * 60 * 60 * 24));
        timelineItems.push({
          id: `person_fu_${p._id}`,
          track: p.role === "professor_pi" || p.role === "recommender" ? "academia" : "industry",
          category: "follow_up",
          title: `Follow Up: ${p.name}`,
          subtitle: `${p.role.replace(/_/g, ' ')}${org ? ` @ ${org.name}` : ''}`,
          date: p.follow_up_at,
          daysLeft: days,
          linkUrl: `/contacts`,
          urgency: getUrgency(days),
          horizon: getHorizon(days),
          details: {
            email: p.email,
          },
        });

        if (days < 0) {
          alerts.push({
            id: `alert_person_overdue_${p._id}`,
            type: "info",
            title: `Overdue Follow-Up: ${p.name}`,
            description: `Scheduled check-in was due ${Math.abs(days)} day(s) ago.`,
            linkUrl: `/contacts`,
            track: p.role === "professor_pi" || p.role === "recommender" ? "academia" : "industry",
          });
        }
      }
    }

    // ─── F. Process Custom Deadline Events ────────────────────────────────────
    for (const ev of customEvents) {
      const days = Math.ceil((ev.date - now) / (1000 * 60 * 60 * 24));
      timelineItems.push({
        id: `event_${ev._id}`,
        track: ev.track,
        category: "custom",
        title: ev.label,
        subtitle: `Custom milestone (${ev.linked_entity_type.replace(/_/g, ' ')})`,
        date: ev.date,
        daysLeft: days,
        linkUrl: ev.track === "academia" ? "/academia" : "/8thsemapplications",
        urgency: getUrgency(days),
        horizon: getHorizon(days),
      });
    }

    // Sort timeline ascending by date (earliest upcoming first)
    timelineItems.sort((a, b) => a.date - b.date);

    // ─── G. Compute Decision Funnels & Decision Forks ──────────────────────────
    const nonDroppedPrograms = programs.filter(p => p.status !== "dropped");
    const academiaFunnel = {
      total: nonDroppedPrograms.length,
      byTier: {
        reach: nonDroppedPrograms.filter(p => p.tier === "reach").length,
        match: nonDroppedPrograms.filter(p => p.tier === "match").length,
        safety: nonDroppedPrograms.filter(p => p.tier === "safety").length,
      },
      byStatus: {
        shortlisted: nonDroppedPrograms.filter(p => {
          const s = getEffectiveProgStatus(p);
          return s === "shortlisted" || s === "under_consideration";
        }).length,
        prepAndChecklist: nonDroppedPrograms.filter(p => {
          const s = getEffectiveProgStatus(p);
          return (
            s === "requirements_mapped" || 
            s === "test_prep_in_progress" || 
            s === "sop_drafting" || 
            s === "lors_requested" || 
            s === "application_started" ||
            s === "materials_complete"
          );
        }).length,
        submitted: nonDroppedPrograms.filter(p => {
          const s = getEffectiveProgStatus(p);
          return s === "submitted" || s === "interview_additional_requested";
        }).length,
        decisionReceived: nonDroppedPrograms.filter(p => getEffectiveProgStatus(p) === "decision_received").length,
      },
    };

    const activeOpps = opportunities.filter(o => o.status !== "archived");
    const industryFunnel = {
      total: activeOpps.length,
      byStatus: {
        draft: activeOpps.filter(o => o.status === "draft").length,
        active: activeOpps.filter(o => o.status === "active").length,
        interviews: applications.filter(a => a.status === "oa_or_initial_chat" || a.status === "interview_or_proposal").length,
        offers: applications.filter(a => a.status === "offer_or_accepted").length,
      },
    };

    // Scholarships Funnel
    const scholarshipFunnel = {
      total: scholarships.length,
      byStatus: {
        exploring: scholarships.filter(s => s.status === "exploring").length,
        applied: scholarships.filter(s => s.status === "applied").length,
        awarded: scholarships.filter(s => s.status === "awarded").length,
        rejected: scholarships.filter(s => s.status === "rejected").length,
      },
    };

    // Decision Forks (active decision forks: admitted programs, job offers, or awarded scholarships)
    const admittedPrograms = nonDroppedPrograms.filter(p => getEffectiveProgStatus(p) === "decision_received");
    const offersReceived = applications.filter(a => a.status === "offer_or_accepted" || a.status === "offer");
    const awardedScholarships = scholarships.filter(s => s.status === "awarded");

    const decisionForks = {
      hasForks: admittedPrograms.length > 0 || offersReceived.length > 0 || awardedScholarships.length > 0,
      admittedProgramsCount: admittedPrograms.length,
      offersCount: offersReceived.length,
      awardedScholarshipsCount: awardedScholarships.length,
      items: [
        ...admittedPrograms.map(p => ({
          id: p._id,
          type: "academia_admit",
          title: p.university,
          subtitle: `${p.program_name || p.department} (${p.tier.toUpperCase()})`,
          linkUrl: `/academia/${p._id}`,
        })),
        ...offersReceived.map(a => {
          const opp = oppMap.get(a.opportunity_id);
          const org = opp ? orgMap.get(opp.organization_id) : undefined;
          return {
            id: a._id,
            type: "industry_offer",
            title: org?.name || "Company Offer",
            subtitle: opp?.title || "Role Offer",
            linkUrl: opp ? `/8thsemapplications/${opp._id}` : "/8thsemapplications",
          };
        }),
        ...awardedScholarships.map(s => ({
          id: s._id,
          type: "scholarship_award",
          title: s.name,
          subtitle: `${s.provider} • ${s.amount || "Funding Awarded"}`,
          linkUrl: "/academia/scholarships",
        })),
      ],
    };

    // ─── H. Summary Stats & Next Milestone ────────────────────────────────────
    const upcomingFutureItems = timelineItems.filter(
      item => item.daysLeft >= 0 && !item.details?.no_imminent_deadline
    );
    const nextMilestone = upcomingFutureItems.length > 0 ? upcomingFutureItems[0] : null;
    const upcoming30dCount = timelineItems.filter(
      i => i.daysLeft >= 0 && i.daysLeft <= 30 && !i.details?.no_imminent_deadline
    ).length;
    // Build comprehensive list of in-review applications awaiting decision
    const pendingDecisionsList: PendingDecisionItem[] = [];

    // 1. Academia Programs
    for (const prog of nonDroppedPrograms) {
      const effStatus = getEffectiveProgStatus(prog);
      if (
        effStatus === "submitted" || 
        effStatus === "interview_additional_requested" || 
        effStatus === "decision_received"
      ) {
        const univ = orgMap.get(prog.organization_id);
        const univName = prog.university || univ?.name || "University";
        const gradApp = gradAppByProgMap.get(prog._id);

        let statusDisplay = "Submitted & In Review";
        if (effStatus === "interview_additional_requested") statusDisplay = "Interview / Info Requested";
        if (effStatus === "decision_received") {
          statusDisplay = gradApp?.outcome 
            ? gradApp.outcome.replace(/_/g, " ").toUpperCase() 
            : "Decision Received";
        }

        pendingDecisionsList.push({
          id: `dec_prog_${prog._id}`,
          title: univName,
          subtitle: `${prog.program_name || prog.department} (${prog.degree_type.toUpperCase()})`,
          track: "academia",
          type: "program",
          status: effStatus,
          statusDisplay,
          decisionDate: gradApp?.decision_at,
          appliedAt: gradApp?.submitted_at,
          portalUrl: prog.portal_url,
          linkUrl: `/academia/${prog._id}`,
        });
      }
    }

    // 2. Applied Scholarships
    for (const sch of scholarships) {
      if (sch.status === "applied") {
        pendingDecisionsList.push({
          id: `dec_sch_${sch._id}`,
          title: sch.name,
          subtitle: `${sch.provider} • ${sch.amount || "Funding"}`,
          track: "academia",
          type: "scholarship",
          status: sch.status,
          statusDisplay: "Applied & Awaiting Result",
          decisionDate: sch.decision_date,
          appliedAt: sch.applied_at,
          portalUrl: sch.application_portal || sch.link,
          linkUrl: `/academia/scholarships`,
          amount: sch.amount,
        });
      }
    }

    // 3. Industry Applications
    for (const app of applications) {
      if (
        app.status === "submitted_or_outreach" || 
        app.status === "applied_outreach_sent" || 
        app.status === "oa_or_initial_chat" || 
        app.status === "awaiting_response" || 
        app.status === "interview_scheduled" || 
        app.status === "interview_or_proposal" || 
        app.status === "interview_complete" || 
        app.status === "offer" || 
        app.status === "offer_or_accepted"
      ) {
        const opp = oppMap.get(app.opportunity_id);
        const org = opp ? orgMap.get(opp.organization_id) : null;
        const companyName = org ? org.name : (opp?.title || "Industry Opportunity");

        let statusDisplay = "Submitted & In Review";
        if (app.status === "oa_or_initial_chat") statusDisplay = "OA / Initial Assessment";
        if (app.status === "interview_scheduled" || app.status === "interview_or_proposal" || app.status === "interview_complete") statusDisplay = "Interview Stage";
        if (app.status === "offer" || app.status === "offer_or_accepted") statusDisplay = "Offer Extended";
        if (app.status === "awaiting_response") statusDisplay = "Awaiting Response";

        pendingDecisionsList.push({
          id: `dec_app_${app._id}`,
          title: companyName,
          subtitle: opp?.title || "8th Sem Internship",
          track: "industry",
          type: "job",
          status: app.status,
          statusDisplay,
          decisionDate: app.decision_date,
          appliedAt: app.applied_at || app.submitted_at,
          portalUrl: app.portal_url || opp?.website,
          linkUrl: opp ? `/8thsemapplications/${opp._id}` : `/8thsemapplications`,
        });
      }
    }

    const pendingDecisionsCount = pendingDecisionsList.length;

    return {
      timeline: timelineItems,
      funnel: {
        academia: academiaFunnel,
        industry: industryFunnel,
        scholarships: scholarshipFunnel,
      },
      decisionForks,
      alerts,
      pendingDecisions: pendingDecisionsList,
      stats: {
        nextMilestone,
        upcoming30dCount,
        pendingDecisionsCount,
        alertsCount: alerts.length,
        totalTrackedAcademia: nonDroppedPrograms.length,
        totalTrackedIndustry: activeOpps.length,
      },
    };
  },
});
