import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.daily(
  "Trigger Follow-up Reminders",
  { hourUTC: 9, minuteUTC: 0 },
  internal.persons.triggerFollowUpReminders,
);

crons.hourly(
  "Recompute Urgency Scores",
  { minuteUTC: 0 },
  internal.deadline_events.recomputeUrgencyScores,
);

crons.interval(
  "Sync Shared Discover Job Index",
  { minutes: 30 },
  internal.discoverSync.runScheduledSync,
);

crons.interval(
  "Auto-Source Discover Company Boards",
  { hours: 6 },
  internal.discoverSync.runBoardDiscovery,
);

crons.daily(
  "Daily Sync Community Sheet Sources",
  { hourUTC: 6, minuteUTC: 0 },
  internal.communities.runDailySync,
);

export default crons;
