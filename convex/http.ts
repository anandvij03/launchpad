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

import { internal } from "./_generated/api";

const UPLOAD_CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

http.route({
  path: "/documents/upload",
  method: "OPTIONS",
  handler: httpAction(async () => {
    return new Response(null, {
      status: 204,
      headers: UPLOAD_CORS_HEADERS,
    });
  }),
});

http.route({
  path: "/documents/upload",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const ticket = url.searchParams.get("ticket");
    if (!ticket) {
      return new Response(JSON.stringify({ error: "Missing upload ticket" }), {
        status: 400,
        headers: { ...UPLOAD_CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    let claimed: { ticketId: any; workspace_id: any; uploaded_by: string };
    try {
      claimed = await ctx.runMutation(internal.documents.claimUploadTicket, {
        ticket,
      });
    } catch (err) {
      return new Response(
        JSON.stringify({ error: err instanceof Error ? err.message : "Invalid upload ticket" }),
        {
          status: 403,
          headers: { ...UPLOAD_CORS_HEADERS, "Content-Type": "application/json" },
        }
      );
    }

    const blob = await request.blob();
    if (blob.size <= 0) {
      return new Response(JSON.stringify({ error: "Cannot upload an empty file" }), {
        status: 400,
        headers: { ...UPLOAD_CORS_HEADERS, "Content-Type": "application/json" },
      });
    }
    if (blob.size > MAX_UPLOAD_BYTES) {
      return new Response(JSON.stringify({ error: "File exceeds 25 MB upload limit" }), {
        status: 413,
        headers: { ...UPLOAD_CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const storageId = await ctx.storage.store(blob);
    try {
      await ctx.runMutation(internal.documents.recordUploadOwnership, {
        ticketId: claimed.ticketId,
        workspace_id: claimed.workspace_id,
        uploaded_by: claimed.uploaded_by,
        storage_id: storageId,
      });
    } catch (err) {
      await ctx.storage.delete(storageId).catch(() => {});
      return new Response(
        JSON.stringify({ error: err instanceof Error ? err.message : "Failed to record upload" }),
        {
          status: 500,
          headers: { ...UPLOAD_CORS_HEADERS, "Content-Type": "application/json" },
        }
      );
    }

    return new Response(JSON.stringify({ storageId }), {
      status: 200,
      headers: {
        ...UPLOAD_CORS_HEADERS,
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  }),
});

http.route({
  path: "/portal/document",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const token = url.searchParams.get("token")?.trim();
    const documentId = url.searchParams.get("documentId")?.trim();

    if (!token || !documentId) {
      return new Response("Missing token or documentId", {
        status: 400,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const auth = await ctx.runQuery(
      internal.recommenderPortal.authorizePortalDocumentDownload,
      { token, documentId }
    );
    if (!auth.authorized) {
      return new Response(auth.reason, {
        status: auth.status,
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (auth.storage_id) {
      const blob = await ctx.storage.get(auth.storage_id);
      if (!blob) {
        return new Response("Stored file not found", {
          status: 404,
          headers: { "Cache-Control": "no-store" },
        });
      }
      return new Response(blob, {
        status: 200,
        headers: {
          "Content-Type": blob.type || "application/octet-stream",
          "Content-Disposition": `inline; filename="${auth.type}-v${auth.version}"`,
          "Cache-Control": "no-store, no-cache, must-revalidate, private",
          "Pragma": "no-cache",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    if (auth.file_url) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: auth.file_url,
          "Cache-Control": "no-store, no-cache, must-revalidate, private",
        },
      });
    }

    return new Response("Document has no downloadable content", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }),
});

export default http;
