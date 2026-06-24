import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";

const http = httpRouter();

/**
 * Phase 2.3: Calendar Sync (ICS Feed)
 * This endpoint provides a read-only one-way calendar feed that can be 
 * subscribed to from Proton Calendar, Fossify, Google Calendar, or Apple Calendar.
 * 
 * Future Implementation:
 * - Validate a secret query token (e.g., ?token=xyz)
 * - Fetch `deadline_events` from the database
 * - Map them to VEVENT blocks
 */
http.route({
  path: "/feed/calendar.ics",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    // Scaffolded ICS content
    const icsContent = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Launchpad//Calendar Sync//EN",
      "CALSCALE:GREGORIAN",
      "X-WR-CALNAME:Launchpad Deadlines",
      "END:VCALENDAR"
    ].join("\r\n");

    return new Response(icsContent, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'attachment; filename="launchpad.ics"',
      },
    });
  }),
});

export default http;
