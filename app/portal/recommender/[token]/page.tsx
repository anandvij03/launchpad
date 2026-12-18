"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useParams } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { 
  GraduationCap, 
  Calendar, 
  Clock, 
  CheckCircle2, 
  FileText, 
  Download, 
  Printer, 
  CalendarPlus, 
  MessageSquare, 
  Send, 
  AlertCircle, 
  Building, 
  ChevronRight, 
  Info,
  Globe,
  CalendarCheck,
  Check,
  FileDown
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog } from "@/components/ui/dialog";
import { cn, formatDate, toSafeExternalUrl } from "@/lib/utils";
import { useNow } from "@/lib/hooks";
import { useFeedback } from "@/components/ui/feedback";

// ─── Web Calendar URL Helpers ────────────────────────────────────────────────
function formatCalendarDates(timestamp: number) {
  const d = new Date(timestamp);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");

  const startGoogle = `${y}${m}${day}`;
  // For all-day events in Google Calendar, the end date is non-inclusive (next day)
  const nextDay = new Date(Date.UTC(y, d.getUTCMonth(), d.getUTCDate() + 1));
  const ny = nextDay.getUTCFullYear();
  const nm = String(nextDay.getUTCMonth() + 1).padStart(2, "0");
  const nd = String(nextDay.getUTCDate()).padStart(2, "0");
  const endGoogle = `${ny}${nm}${nd}`;

  const isoDate = `${y}-${m}-${day}`;

  return { startGoogle, endGoogle, isoDate };
}

function getGoogleCalendarUrl(prog: any) {
  const deadline = prog.scholarship_deadline || prog.application_deadline;
  if (!deadline) return "#";
  const { startGoogle, endGoogle } = formatCalendarDates(deadline);

  const title = `Letter Due: ${prog.university} (${prog.degree_type})`;
  const methodLabel = 
    prog.submission_channel === "portal_link" ? "University portal invitation sent to your email" :
    prog.submission_channel === "email_invitation" ? "Email invitation sent to your inbox" :
    "Department instructions";

  const details = [
    `Recommendation letter for ${prog.university} - ${prog.program_name}`,
    `Target Deadline: ${formatDate(deadline)}`,
    `Submission Channel: ${methodLabel}`,
    prog.added_to_portal_at ? `Invitation Status: Dispatched on ${formatDate(prog.added_to_portal_at)}` : `Invitation Status: Pending from applicant`,
    prog.letter_focus_points ? `Focus Points: ${prog.letter_focus_points}` : null,
  ].filter(Boolean).join("\n\n");

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${startGoogle}/${endGoogle}`,
    details,
    location: prog.university || "",
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function getOutlookCalendarUrl(prog: any) {
  const deadline = prog.scholarship_deadline || prog.application_deadline;
  if (!deadline) return "#";
  const { isoDate } = formatCalendarDates(deadline);

  const title = `Letter Due: ${prog.university} (${prog.degree_type})`;
  const methodLabel = 
    prog.submission_channel === "portal_link" ? "University portal invitation sent to your email" :
    prog.submission_channel === "email_invitation" ? "Email invitation sent to your inbox" :
    "Department instructions";

  const details = [
    `Recommendation letter for ${prog.university} - ${prog.program_name}`,
    `Target Deadline: ${formatDate(deadline)}`,
    `Submission Channel: ${methodLabel}`,
    prog.added_to_portal_at ? `Invitation Status: Dispatched on ${formatDate(prog.added_to_portal_at)}` : `Invitation Status: Pending from applicant`,
    prog.letter_focus_points ? `Focus Points: ${prog.letter_focus_points}` : null,
  ].filter(Boolean).join("\n\n");

  const params = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: title,
    body: details,
    startdt: isoDate,
    enddt: isoDate,
    allday: "true",
    location: prog.university || "",
  });

  return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString()}`;
}

function getDocLabel(type: string) {
  switch (type) {
    case "cv":
      return "Curriculum Vitae / Resume";
    case "sop":
      return "Statement of Purpose";
    case "transcript":
      return "Academic Transcript";
    case "test_score_report":
      return "Test Score Report";
    default:
      return "Reference Document";
  }
}

export default function RecommenderPortalPage() {
  const { toast } = useFeedback();
  const now = useNow();
  const params = useParams();
  const token = (params?.token as string) || "";

  useEffect(() => {
    localStorage.removeItem("launchpad_recommender_token");
  }, []);

  const portalData = useQuery(
    api.recommenderPortal.getPortalData,
    token ? { token } : "skip"
  );

  // Dynamic Metadata Title for Recommender
  useEffect(() => {
    if (portalData && portalData.valid && "student" in portalData && portalData.student?.name) {
      document.title = `Recommendation Schedule: ${portalData.student.name} | Launchpad`;
    }
  }, [portalData]);
  const updateStatus = useMutation(api.recommenderPortal.updateLorStatusByToken);
  const sendMessage = useMutation(api.recommenderPortal.sendRecommenderMessage);

  // Local state
  const [updatingProgId, setUpdatingProgId] = useState<string | null>(null);
  const [calendarModalOpen, setCalendarModalOpen] = useState(false);
  const [messageModalOpen, setMessageModalOpen] = useState(false);
  const [messageText, setMessageText] = useState("");
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [messageSentSuccess, setMessageSentSuccess] = useState(false);
  const [localSentNotes, setLocalSentNotes] = useState<{ _id?: string; message: string; created_at: number }[]>([]);

  // Loading skeleton
  if (portalData === undefined) {
    return (
      <div className="space-y-6 animate-pulse py-8">
        <div className="h-10 bg-secondary/50 rounded-lg w-3/4" />
        <div className="h-28 bg-card border border-border/50 rounded-xl" />
        <div className="h-64 bg-card border border-border/50 rounded-xl" />
      </div>
    );
  }

  // Invalid or expired token screen
  if (!portalData || !portalData.valid || !("recommender" in portalData) || !portalData.recommender) {
    return (
      <div className="py-16 text-center max-w-lg mx-auto px-4">
        <div className="w-14 h-14 rounded-full bg-red-500/10 text-red-500 border border-red-500/20 flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          Portal Access Unavailable
        </h2>
        <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
          {"error" in (portalData || {}) ? (portalData as any).error : "This recommendation link is invalid, expired, or has been updated by the applicant."}
        </p>
        <div className="mt-6 p-4 rounded-xl bg-secondary/30 border border-border/50 text-xs text-muted-foreground">
          Please contact the applicant directly to request a refreshed recommendation link.
        </div>
      </div>
    );
  }

  const recommender = portalData.recommender;
  const student = portalData.student;
  const programs = portalData.programs || [];
  const documents = portalData.documents || [];
  const serverMessages = (portalData as any).recent_messages || [];

  // Combine server messages with any sent in current session
  const allRecentMessages = [...localSentNotes, ...serverMessages].filter(
    (msg, index, self) => index === self.findIndex((m) => m.created_at === msg.created_at)
  );

  // Status Metrics
  const totalSubmitted = programs.filter((p: any) => p.lor_status === "submitted").length;
  const progressPercent = programs.length > 0 ? Math.round((totalSubmitted / programs.length) * 100) : 0;
  
  // Upcoming deadline program
  const upcomingPrograms = programs
    .filter((p: any) => p.lor_status !== "submitted")
    .sort((a: any, b: any) => {
      const da = a.scholarship_deadline || a.application_deadline;
      const db = b.scholarship_deadline || b.application_deadline;
      return da - db;
    });
  const nextDueProgram = upcomingPrograms[0];

  // Handle Status Update
  const handleToggleStatus = async (programId: string, currentStatus: string) => {
    setUpdatingProgId(programId);
    try {
      const nextStatus = currentStatus === "submitted" ? "in_progress" : "submitted";
      await updateStatus({
        token,
        program_id: programId as Id<"programs">,
        status: nextStatus as any,
      });
    } catch (err: any) {
      toast.error("Failed to update status: " + (err?.message || "Unknown error"));
    } finally {
      setUpdatingProgId(null);
    }
  };

  // Handle Sending Quick Note to Student
  const handleSendMessage = async () => {
    if (!messageText.trim()) return;
    setIsSendingMessage(true);
    const content = messageText.trim();
    try {
      await sendMessage({
        token,
        message: content,
      });
      setLocalSentNotes((prev) => [
        { message: content, created_at: Date.now() },
        ...prev,
      ]);
      setMessageSentSuccess(true);
      setMessageText("");
      setTimeout(() => {
        setMessageModalOpen(false);
        setMessageSentSuccess(false);
      }, 1500);
    } catch (err: any) {
      toast.error("Failed to send note: " + (err?.message || "Unknown error"));
    } finally {
      setIsSendingMessage(false);
    }
  };

  // Generate & Download iCal (.ics) file
  const handleExportICS = () => {
    if (!programs || programs.length === 0) return;

    let icsContent = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Launchpad//Recommender Schedule//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
    ];

    programs.forEach((prog: any) => {
      const deadlineMs = prog.scholarship_deadline || prog.application_deadline;
      if (!deadlineMs) return;

      const dateObj = new Date(deadlineMs);
      const y = dateObj.getUTCFullYear();
      const m = String(dateObj.getUTCMonth() + 1).padStart(2, "0");
      const d = String(dateObj.getUTCDate()).padStart(2, "0");
      const dtString = `${y}${m}${d}`;

      const title = `Letter Due: ${prog.university} (${prog.degree_type})`;
      const description = `Recommendation letter for ${prog.university} - ${prog.program_name}\\nDeadline: ${formatDate(deadlineMs)}`;

      icsContent.push(
        "BEGIN:VEVENT",
        `UID:${prog.program_id}-lor@launchpad`,
        `DTSTAMP:${dtString}T000000Z`,
        `DTSTART;VALUE=DATE:${dtString}`,
        `SUMMARY:${title}`,
        `DESCRIPTION:${description}`,
        "STATUS:CONFIRMED",
        "END:VEVENT"
      );
    });

    icsContent.push("END:VCALENDAR");

    const blob = new Blob([icsContent.join("\r\n")], { type: "text/calendar;charset=utf-8" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `LOR_Deadlines_${recommender.name.replace(/\s+/g, "_")}.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* ─── DEDICATED PRINT & PDF VIEW (Card-free, structured document) ─── */}
      <div className="hidden print:block text-neutral-900 font-sans">
        {/* Document Header */}
        <header className="border-b-2 border-neutral-900 pb-4 mb-5">
          <div className="flex justify-between items-start">
            <div>
              <div className="text-[9pt] font-mono uppercase tracking-widest text-neutral-500 mb-1">
                LAUNCHPAD • RECOMMENDATION SCHEDULE
              </div>
              <h1 className="text-[17pt] font-bold tracking-tight text-neutral-900 leading-tight">
                Letters of Recommendation Submission Schedule
              </h1>
            </div>
            <div className="text-right text-[9pt] text-neutral-600 shrink-0">
              <div>Date: <strong>{new Date().toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}</strong></div>
              <div className="mt-1 font-semibold text-neutral-900">
                Status: {totalSubmitted} of {programs.length} Submitted ({progressPercent}%)
              </div>
            </div>
          </div>

          {/* Metadata Grid */}
          <div className="mt-3.5 pt-3 border-t border-neutral-200 grid grid-cols-2 gap-x-6 gap-y-1.5 text-[9.5pt]">
            <div>
              <span className="font-semibold text-neutral-900">Recommender: </span>
              <span className="font-medium">{recommender.name}</span>
              {recommender.organization && (
                <span className="text-neutral-600"> ({recommender.organization})</span>
              )}
              {recommender.email && (
                <div className="text-[9pt] text-neutral-600 font-mono mt-0.5">{recommender.email}</div>
              )}
            </div>

            <div>
              <span className="font-semibold text-neutral-900">Applicant: </span>
              <span className="font-medium text-neutral-900">{student.name || "Applicant"}</span>
              {student.email && (
                <span className="text-neutral-600 font-mono text-[9pt]"> ({student.email})</span>
              )}
              {student.phone && (
                <div className="text-[9pt] text-neutral-600 mt-0.5">{student.phone}</div>
              )}
              {student.research_interests && (
                <div className="text-[9pt] text-neutral-700 mt-0.5">
                  <span className="font-semibold">Research Focus: </span>
                  {student.research_interests}
                </div>
              )}
            </div>
          </div>

          {/* Personal Note from Student (if present) */}
          {recommender.notes_from_student && (
            <div className="mt-3 pt-2.5 border-t border-neutral-200">
              <div className="text-[8.5pt] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                Personal Note from Applicant:
              </div>
              <div className="text-[9.5pt] text-neutral-800 italic leading-relaxed pl-3 border-l-2 border-neutral-400 bg-neutral-50 py-1.5 pr-2 rounded-r">
                "{recommender.notes_from_student}"
              </div>
            </div>
          )}
        </header>

        {/* Programs & Deadlines List - NO CARDS, Clean Horizontal Dividers */}
        <section className="space-y-3">
          <div className="flex items-baseline justify-between border-b border-neutral-800 pb-1.5">
            <h2 className="text-[11pt] font-bold uppercase tracking-wider text-neutral-900">
              Assigned Programs & Deadlines ({programs.length})
            </h2>
            <span className="text-[8.5pt] text-neutral-600 italic">
              Sorted chronologically by nearest deadline
            </span>
          </div>

          {programs.length === 0 ? (
            <p className="text-[9.5pt] text-neutral-600 italic py-4">No programs currently assigned.</p>
          ) : (
            <div className="divide-y divide-neutral-300">
              {programs.map((prog: any, idx: number) => {
                const targetDeadline = prog.scholarship_deadline || prog.application_deadline;
                const isSubmitted = prog.lor_status === "submitted";
                const methodLabel = 
                  prog.submission_channel === "portal_link" ? "University portal invitation sent to your email" :
                  prog.submission_channel === "email_invitation" ? "Email invitation sent to your inbox" :
                  "Department instructions";

                return (
                  <div key={prog.program_id} className="py-3.5 break-inside-avoid">
                    {/* Row Header: Number, University, Degree, Intake, Checkbox */}
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="font-bold text-[11.5pt] text-neutral-900">
                          {idx + 1}. {prog.university}
                        </span>
                        <span className="text-[9.5pt] font-medium text-neutral-700">
                          : {prog.program_name}
                        </span>
                        <span className="text-[8pt] font-semibold uppercase px-1.5 py-0.5 rounded border border-neutral-300 bg-neutral-100 text-neutral-800">
                          {prog.degree_type}
                        </span>
                        {prog.has_biyearly_intake && prog.target_intake === "secondary" && (
                          <span className="text-[8pt] font-semibold px-1.5 py-0.5 rounded border border-neutral-300 bg-neutral-100 text-neutral-800">
                            {prog.secondary_intake_term || "Spring"} Intake
                          </span>
                        )}
                      </div>

                      {/* Desk Checkbox */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={cn(
                          "inline-flex items-center justify-center w-4 h-4 border border-neutral-800 rounded-xs text-[9pt] font-bold",
                          isSubmitted && "bg-neutral-200"
                        )}>
                          {isSubmitted ? "✓" : ""}
                        </span>
                        <span className="text-[9pt] font-semibold text-neutral-900">
                          {isSubmitted ? (prog.submitted_at ? `Submitted on ${formatDate(prog.submitted_at)}` : "Submitted") : "[  ] Needs Submission"}
                        </span>
                      </div>
                    </div>

                    {/* Structured Key-Value Details */}
                    <div className="mt-2 grid grid-cols-12 gap-x-4 gap-y-1.5 text-[9.5pt] text-neutral-800">
                      <div className="col-span-4">
                        <span className="font-semibold text-neutral-900">Deadline: </span>
                        <span className="font-medium">{formatDate(targetDeadline)}</span>
                      </div>

                      <div className="col-span-8">
                        <div>
                          <span className="font-semibold text-neutral-900">Submission Method: </span>
                          <span>{methodLabel}</span>
                        </div>
                        {prog.added_to_portal_at ? (
                          <div className="text-[8.5pt] text-neutral-800 font-medium mt-0.5">
                            • Link Dispatched: Added to application on {formatDate(prog.added_to_portal_at)}
                          </div>
                        ) : (
                          <div className="text-[8.5pt] text-neutral-500 italic mt-0.5">
                            • Link Pending: Applicant has not yet added to university portal
                          </div>
                        )}
                        {prog.department && (
                          <span className="block text-[8.5pt] text-neutral-600">
                            Department: {prog.department}
                          </span>
                        )}
                      </div>


                      {/* Notes / Focus points */}
                      {prog.letter_focus_points && (
                        <div className="col-span-12 text-[9pt] text-neutral-700 bg-neutral-50 p-2 rounded border border-neutral-200">
                          <span className="font-semibold text-neutral-900">Applicant Notes / Focus: </span>
                          <span>{prog.letter_focus_points}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Reference Documents Summary (Table Format, Card-free) */}
        {documents.length > 0 && (
          <section className="mt-6 pt-4 border-t-2 border-neutral-900 break-inside-avoid">
            <h3 className="text-[11pt] font-bold uppercase tracking-wider text-neutral-900 mb-2">
              Attached Reference Documents ({documents.length})
            </h3>
            <table className="w-full text-left text-[9pt] border-collapse">
              <thead>
                <tr className="border-b border-neutral-300 text-neutral-600 font-semibold uppercase text-[8pt]">
                  <th className="py-1">Document</th>
                  <th className="py-1">Version</th>
                  <th className="py-1">Uploaded Date</th>
                  <th className="py-1 text-right">Reference Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {documents.map((doc: any) => (
                  <tr key={doc._id}>
                    <td className="py-1.5 font-medium text-neutral-900">{getDocLabel(doc.type)}</td>
                    <td className="py-1.5 text-neutral-700">v{doc.version}</td>
                    <td className="py-1.5 text-neutral-700">{formatDate(doc.created_at)}</td>
                    <td className="py-1.5 text-right font-mono text-[8pt] text-neutral-600">
                      {doc.file_url
                        ? doc.is_external_link
                          ? doc.file_url
                          : "Shared electronically (portal link)"
                        : "Shared electronically"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* Footer */}
        <footer className="mt-8 pt-3 border-t border-neutral-300 flex justify-between items-center text-[8.5pt] text-neutral-500">
          <span>CONFIDENTIAL • Letters of Recommendation Tracking Document</span>
          <span>Generated via Launchpad</span>
        </footer>
      </div>

      {/* ─── MAIN RESPONSIVE CONTAINER (Desktop: 2 Columns / Mobile: Stack) (Screen Only) ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start print:hidden">
        
        {/* ─── LEFT COLUMN: Programs & Academic Context (8 cols on lg) ───── */}
        <div className="lg:col-span-8 space-y-5 sm:space-y-6">
          
          {/* 1. Recipient & Greeting Card */}
          <section className="bg-card border border-border/70 rounded-2xl p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground font-mono">
                  Academic Recommendation Packet
                </div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground leading-snug">
                  Recommendation Schedule: {recommender.name}
                </h1>
                <p className="text-xs text-muted-foreground flex items-center gap-1.5 flex-wrap pt-0.5">
                  <span>{recommender.organization}</span>
                  {recommender.email && (
                    <>
                      <span className="text-border">•</span>
                      <span>{recommender.email}</span>
                    </>
                  )}
                </p>
              </div>

              {/* Applicant Profile Badge */}
              <div className="p-3.5 rounded-xl bg-secondary/60 border border-border/80 text-xs shrink-0 space-y-1 min-w-[220px]">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                  <span>Applicant</span>
                  <span className="text-[10px] text-muted-foreground font-mono">Graduate Studies</span>
                </div>
                <div className="font-semibold text-foreground text-sm tracking-tight">
                  {student.name || "Applicant"}
                </div>
                {student.email && (
                  <a href={`mailto:${student.email}`} className="text-foreground hover:underline font-medium block text-[11px]">
                    {student.email}
                  </a>
                )}
                {student.phone && (
                  <div className="text-muted-foreground text-[11px]">{student.phone}</div>
                )}
                {student.research_interests && (
                  <div className="text-[11px] text-muted-foreground pt-1.5 border-t border-border/60 mt-1 leading-snug">
                    <span className="font-medium text-foreground">Focus: </span>
                    <span>{student.research_interests}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Message from Applicant */}
            {recommender.notes_from_student ? (
              <div className="p-3.5 sm:p-4 rounded-xl bg-secondary/40 border border-border/60 text-sm leading-relaxed text-foreground whitespace-pre-wrap">
                {recommender.notes_from_student}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground leading-relaxed pt-1">
                Thank you for supporting my applications. All programs, deadlines, and submission details are provided below.
              </p>
            )}
          </section>

          {/* ─── MOBILE-ONLY QUICK ACTION & PROGRESS BAR (< lg) ────────────── */}
          <div className="lg:hidden bg-card border border-border/70 rounded-2xl p-4 shadow-xs space-y-3.5 print:hidden">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Status: {totalSubmitted} of {programs.length} submitted
                </span>
                {nextDueProgram && totalSubmitted < programs.length && (
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Next due: <strong className="text-foreground">{formatDate(nextDueProgram.scholarship_deadline || nextDueProgram.application_deadline)}</strong> ({nextDueProgram.university})
                  </p>
                )}
              </div>
              <span className="text-xs font-semibold text-foreground bg-secondary px-2.5 py-0.5 rounded-full border border-border/80 font-mono">
                {progressPercent}%
              </span>
            </div>

            {/* Progress bar */}
            <div className="w-full bg-secondary/80 h-2 rounded-full overflow-hidden">
              <div
                className="bg-foreground h-full rounded-full transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            {/* 3 Touch-Friendly Full-Height Buttons on Mobile */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              <Button
                variant="outline"
                onClick={() => setCalendarModalOpen(true)}
                className="min-h-[44px] text-xs font-medium flex items-center justify-center gap-2 border-border/80 hover:bg-secondary active:scale-[0.98]"
              >
                <CalendarPlus className="w-4 h-4 text-foreground shrink-0" />
                <span>Add to Calendar</span>
              </Button>

              <Button
                variant="outline"
                onClick={() => window.print()}
                className="min-h-[44px] text-xs font-medium flex items-center justify-center gap-2 border-border/80 hover:bg-secondary active:scale-[0.98]"
              >
                <Printer className="w-4 h-4 text-foreground shrink-0" />
                <span>Save as PDF / Print</span>
              </Button>

              <Button
                variant="outline"
                onClick={() => setMessageModalOpen(true)}
                className="min-h-[44px] text-xs font-medium flex items-center justify-center gap-2 border-border/80 hover:bg-secondary active:scale-[0.98]"
              >
                <Send className="w-4 h-4 text-foreground shrink-0" />
                <span>Write Note</span>
              </Button>
            </div>
          </div>

          {/* 2. Programs & Deadlines List */}
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-semibold tracking-tight text-foreground print:text-neutral-900">
                Programs & Deadlines ({programs.length})
              </h2>
              <span className="text-xs text-muted-foreground print:text-neutral-700 font-medium">
                {totalSubmitted} of {programs.length} submitted
              </span>
            </div>

            {programs.length === 0 ? (
              <div className="p-8 text-center bg-card border border-border/50 rounded-xl text-muted-foreground text-sm">
                No graduate programs are currently assigned.
              </div>
            ) : (
              <div className="space-y-3.5">
                {programs.map((prog: any) => {
                  const targetDeadline = prog.scholarship_deadline || prog.application_deadline;
                  const daysLeft = Math.ceil((targetDeadline - now) / (1000 * 60 * 60 * 24));
                  const isSubmitted = prog.lor_status === "submitted";

                  let urgencyBadgeClass = "bg-secondary text-foreground border-border/80 font-mono";
                  let urgencyText = `${daysLeft}d left`;
                  if (daysLeft < 0) {
                    urgencyBadgeClass = "bg-muted text-muted-foreground border-border/60 font-mono";
                    urgencyText = "Passed";
                  } else if (daysLeft <= 14) {
                    urgencyBadgeClass = "bg-foreground text-background border-foreground font-mono font-medium";
                    urgencyText = `Due in ${daysLeft}d`;
                  } else if (daysLeft <= 30) {
                    urgencyBadgeClass = "bg-secondary text-foreground border-border/80 font-mono font-medium";
                    urgencyText = `Due in ${daysLeft}d`;
                  }

                  return (
                    <div
                      key={prog.program_id}
                      className={cn(
                        "bg-card border rounded-2xl p-4 sm:p-5 transition-all shadow-xs",
                        isSubmitted 
                          ? "border-slate-300/80 bg-secondary/30" 
                          : "border-border/80 hover:border-foreground/30"
                      )}
                    >
                      {/* Top Header Row: University, Badges, & Deadline */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-base sm:text-lg font-semibold text-foreground leading-snug">
                              {prog.university}
                            </h3>

                            <span className="text-[11px] font-mono px-2 py-0.5 rounded border border-border/80 bg-secondary/50 text-foreground">
                              {prog.degree_type}
                            </span>

                            {prog.has_biyearly_intake && prog.target_intake === "secondary" && (
                              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-secondary text-foreground border border-border/80">
                                {prog.secondary_intake_term || "Spring"} Intake
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-muted-foreground">
                            {prog.program_name} {prog.department && `• ${prog.department}`}
                          </p>
                        </div>

                        {/* Deadline block */}
                        <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-border/40 sm:border-none">
                          <div className="text-left sm:text-right space-y-0.5">
                            <div className="flex items-center gap-1.5 sm:justify-end">
                              <span className={cn("text-[11px] px-2 py-0.5 rounded border font-medium", urgencyBadgeClass)}>
                                {urgencyText}
                              </span>
                              <span className="text-xs font-semibold text-foreground">
                                {formatDate(targetDeadline)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Notes for this Program */}
                      {prog.letter_focus_points && (
                        <div className="mt-3 p-3 rounded-xl bg-secondary/40 border border-border/60 text-xs leading-relaxed">
                          <span className="font-semibold text-foreground">Notes for this program: </span>
                          <span className="text-muted-foreground">{prog.letter_focus_points}</span>
                        </div>
                      )}

                      {/* Interactive Actions on Mobile & Desktop (Screen only) */}
                      <div className="mt-4 pt-3.5 border-t border-border/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div className="space-y-1">
                          <div className="text-muted-foreground flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-foreground">Submission method:</span>
                            <span>
                              {prog.submission_channel === "portal_link" ? "University portal invitation sent to your email" :
                               prog.submission_channel === "email_invitation" ? "Email invitation sent to your inbox" :
                               "Department instructions"}
                            </span>
                          </div>

                          {/* Link Dispatched or Pending Indicator */}
                          <div className="text-xs pt-0.5">
                            {prog.added_to_portal_at ? (
                              <span className="text-foreground font-medium flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-foreground" />
                                <span>Link dispatched: Added to university application on {formatDate(prog.added_to_portal_at)}</span>
                              </span>
                            ) : (
                              <span className="text-muted-foreground italic flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
                                <span>Invitation pending: Applicant has not yet added your details into the university application system</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center shrink-0">
                          <Button
                            variant={isSubmitted ? "outline" : "default"}
                            disabled={updatingProgId === prog.program_id}
                            onClick={() => handleToggleStatus(prog.program_id, prog.lor_status)}
                            className={cn(
                              "w-full sm:w-auto min-h-[44px] sm:min-h-[34px] px-4 text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98] shadow-xs",
                              isSubmitted 
                                ? "bg-secondary text-foreground border border-border/80 hover:bg-muted" 
                                : "bg-foreground text-background hover:bg-foreground/90 font-medium"
                            )}
                          >
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>{isSubmitted ? "Submitted (Click to Undo)" : "Mark as Submitted"}</span>
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. Reference Documents */}
          {documents.length > 0 && (
            <section className="space-y-3 pt-2">
              <h2 className="text-sm font-semibold tracking-tight text-foreground px-1">
                Reference Documents ({documents.length})
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {documents.map((doc: any) => {
                  const label = 
                    doc.type === "cv" ? "Curriculum Vitae / Resume" :
                    doc.type === "sop" ? "Statement of Purpose" :
                    doc.type === "transcript" ? "Academic Transcript" :
                    doc.type === "test_score_report" ? "Test Score Report" :
                    "Reference Document";

                  return (
                    <div
                      key={doc._id}
                      className="bg-card border border-border/70 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs shadow-xs"
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <FileText className="w-4 h-4 text-foreground shrink-0" />
                        <div className="truncate">
                          <div className="font-medium text-foreground truncate">
                            {label}
                          </div>
                          <div className="text-[11px] text-muted-foreground font-mono">
                            v{doc.version} • {formatDate(doc.created_at)}
                          </div>
                        </div>
                      </div>

                      {toSafeExternalUrl(doc.file_url) ? (
                        <a
                          href={toSafeExternalUrl(doc.file_url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[34px] px-3.5 py-1.5 rounded-lg border border-border/80 bg-card hover:bg-secondary text-foreground text-xs font-medium transition-colors shrink-0 flex items-center justify-center shadow-xs"
                        >
                          View
                        </a>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Mobile-Only Delivered Notes History Card (< lg) */}
          {allRecentMessages.length > 0 && (
            <div className="lg:hidden bg-card border border-border/70 rounded-2xl p-4 shadow-xs space-y-3 print:hidden">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-foreground" />
                <h3 className="text-sm font-semibold text-foreground">
                  Delivered Notes to Applicant ({allRecentMessages.length})
                </h3>
              </div>
              <div className="space-y-2">
                {allRecentMessages.map((m: any, idx: number) => (
                  <div
                    key={m._id || idx}
                    className="p-3 rounded-xl bg-secondary/40 border border-border/60 text-xs space-y-1"
                  >
                    <span className="text-foreground italic">"{m.message}"</span>
                    <div className="text-[10px] text-muted-foreground font-mono">
                      {formatDate(m.created_at)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ─── RIGHT COLUMN: STICKY SIDEBAR (Visible on lg desktop) ───────── */}
        <aside className="hidden lg:block lg:col-span-4 space-y-5 lg:sticky lg:top-20 self-start print:hidden">
          
          {/* Sidebar Card 1: Overview & Quick Actions */}
          <div className="bg-card border border-border/70 rounded-2xl p-5 shadow-xs space-y-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Submission Progress
              </div>
              <div className="flex items-baseline justify-between mt-1.5">
                <span className="text-2xl font-bold tracking-tight text-foreground font-mono">
                  {totalSubmitted} <span className="text-sm font-normal text-muted-foreground font-sans">of {programs.length}</span>
                </span>
                <span className="text-xs font-semibold text-foreground bg-secondary px-2.5 py-0.5 rounded-full border border-border/80 font-mono">
                  {progressPercent}% completed
                </span>
              </div>

              {/* Visual Progress Bar */}
              <div className="w-full bg-secondary/80 h-2 rounded-full mt-2.5 overflow-hidden">
                <div
                  className="bg-foreground h-full rounded-full transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              {nextDueProgram && totalSubmitted < programs.length && (
                <p className="text-[11px] text-muted-foreground mt-3 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <span>Next due: <strong className="text-foreground">{formatDate(nextDueProgram.scholarship_deadline || nextDueProgram.application_deadline)}</strong> ({nextDueProgram.university})</span>
                </p>
              )}
            </div>

            {/* Unified Top Actions */}
            <div className="pt-3 border-t border-border/60 space-y-2">
              <Button
                variant="outline"
                onClick={() => setCalendarModalOpen(true)}
                className="w-full min-h-[40px] text-xs font-medium flex items-center justify-center gap-2 border-border/80 hover:bg-secondary active:scale-[0.98]"
              >
                <CalendarPlus className="w-4 h-4 text-foreground" />
                <span>Add to Calendar</span>
              </Button>
              <Button
                variant="outline"
                onClick={() => window.print()}
                className="w-full min-h-[40px] text-xs font-medium flex items-center justify-center gap-2 border-border/80 hover:bg-secondary active:scale-[0.98]"
              >
                <Printer className="w-4 h-4 text-foreground" />
                <span>Save as PDF / Print</span>
              </Button>
            </div>
          </div>

          {/* Sidebar Card 2: Note to Applicant ("Write Note" right at sidebar) */}
          <div className="bg-card border border-border/70 rounded-2xl p-5 shadow-xs space-y-3.5">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-foreground" />
              <h3 className="text-sm font-semibold text-foreground">
                Note to Applicant
              </h3>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Need to confirm an offline submission, request additional materials, or send a quick message?
            </p>
            <Button
              variant="default"
              onClick={() => setMessageModalOpen(true)}
              className="w-full min-h-[40px] text-xs font-medium bg-foreground text-background hover:bg-foreground/90 flex items-center justify-center gap-2 active:scale-[0.98] shadow-xs"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Write Note to Applicant</span>
            </Button>

            {/* Sent Notes History in Sidebar */}
            {allRecentMessages.length > 0 && (
              <div className="pt-3 border-t border-border/40 space-y-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Delivered notes ({allRecentMessages.length}):
                </div>
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {allRecentMessages.map((m: any, idx: number) => (
                    <div
                      key={m._id || idx}
                      className="p-2.5 rounded-xl bg-secondary/40 border border-border/40 text-xs space-y-1"
                    >
                      <div className="text-foreground italic leading-snug">"{m.message}"</div>
                      <div className="text-[10px] text-muted-foreground">
                        {formatDate(m.created_at)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* ─── UNIFIED ADD TO CALENDAR MODAL ──────────────────────────────────── */}
      <Dialog
        open={calendarModalOpen}
        onClose={() => setCalendarModalOpen(false)}
        title="Add Deadlines to Calendar"
        description="Choose how you prefer to track these recommendation deadlines."
        className="max-w-lg"
      >
        <div className="space-y-5">
          {/* Option A: Web Calendar (Direct in Browser) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-foreground" /> Direct in Browser (Web Calendar)
              </span>
              <span className="text-[11px] text-muted-foreground">No download required</span>
            </div>

            <div className="divide-y divide-border/40 border border-border/50 rounded-xl bg-secondary/20 overflow-hidden max-h-60 overflow-y-auto">
              {programs.map((prog: any) => {
                const targetDeadline = prog.scholarship_deadline || prog.application_deadline;
                return (
                  <div
                    key={prog.program_id}
                    className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-secondary/40 transition-colors text-xs"
                  >
                    <div>
                      <div className="font-semibold text-foreground">{prog.university}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {prog.degree_type} • Due {formatDate(targetDeadline)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={getGoogleCalendarUrl(prog)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-secondary text-foreground text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <CalendarPlus className="w-3.5 h-3.5 text-foreground" /> Google
                      </a>
                      <a
                        href={getOutlookCalendarUrl(prog)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-secondary text-foreground text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <CalendarPlus className="w-3.5 h-3.5 text-foreground" /> Outlook
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Option B: All-in-One .ics Calendar File */}
          <div className="pt-3 border-t border-border/40 space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5 text-muted-foreground" /> All-in-One Calendar File (.ics)
            </span>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Export all {programs.length} deadlines simultaneously into a single file for Apple Calendar, desktop Outlook, or mobile apps.
            </p>
            <Button
              variant="outline"
              onClick={handleExportICS}
              className="w-full min-h-[44px] text-xs font-medium flex items-center justify-center gap-2 border-border hover:bg-secondary/60 active:scale-[0.98]"
            >
              <Download className="w-4 h-4" /> Download .ics Calendar File
            </Button>
          </div>

          <div className="flex justify-end pt-1">
            <Button
              variant="ghost"
              onClick={() => setCalendarModalOpen(false)}
              className="min-h-[44px] sm:min-h-[36px]"
            >
              Done
            </Button>
          </div>
        </div>
      </Dialog>

      {/* ─── LEAVE NOTE FOR APPLICANT MODAL ─────────────────────────────────── */}
      <Dialog
        open={messageModalOpen}
        onClose={() => setMessageModalOpen(false)}
        title="Leave a Note for the Applicant"
        description="This message will be delivered directly to the applicant's private dashboard."
      >
        <div className="space-y-4">
          {messageSentSuccess ? (
            <div className="p-4 rounded-xl bg-secondary border border-border text-foreground text-sm font-medium flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0 text-foreground" />
              Your note has been delivered to the applicant's dashboard.
            </div>
          ) : (
            <>
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block mb-2">
                  Your Message or Status Update
                </label>
                <Textarea
                  rows={4}
                  placeholder="e.g. Submitted your recommendation for Delft and MIT today. Best of luck!"
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  className="text-base sm:text-sm bg-background p-3"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2">
                <Button
                  variant="ghost"
                  onClick={() => setMessageModalOpen(false)}
                  className="min-h-[44px] sm:min-h-[36px]"
                >
                  Cancel
                </Button>
                <Button
                  disabled={isSendingMessage || !messageText.trim()}
                  onClick={handleSendMessage}
                  className="bg-foreground hover:bg-foreground/90 text-background min-h-[44px] sm:min-h-[36px] flex items-center justify-center gap-2 font-medium"
                >
                  <Send className="w-4 h-4" />
                  {isSendingMessage ? "Sending..." : "Send Note to Applicant"}
                </Button>
              </div>
            </>
          )}
        </div>
      </Dialog>
    </div>
  );
}
