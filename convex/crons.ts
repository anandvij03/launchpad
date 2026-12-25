import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.daily(
  "Trigger Follow-up Reminders",
  { hourUTC: 9, minuteUTC: 0 },
  internal.persons.triggerFollowUpReminders,
);

crons.interval(
  "Recompute Urgency Scores",
  { hours: 6 },
  internal.deadline_events.recomputeUrgencyScores,
);

crons.interval(
  "Sync Shared Discover Job Index",
  { hours: 4 },
  internal.discoverSync.runScheduledSync,
);

crons.interval(
  "Auto-Source Discover Company Boards",
  { hours: 12 },
  internal.discoverSync.runBoardDiscovery,
);

crons.daily(
  "Daily Sync Community Sheet Sources",
  { hourUTC: 6, minuteUTC: 0 },
  internal.communities.runDailySync,
);

export default crons;
