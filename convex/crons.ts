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

export default crons;
