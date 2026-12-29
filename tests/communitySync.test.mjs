import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCsvExportUrl,
  evaluateSnapshotAnomalies,
  mergeSourceCitations,
  parseAndRouteSheetCsv,
  parseInterviewSignals,
  projectProgramFromObservations,
  SHEET_SOURCES,
  sourceDocToEntry,
  sourceEntryToDocFields,
} from "../lib/communities/sources.ts";
import { buildCanonicalProgramKey } from "../convex/communityCanonical.ts";

const engSource = SHEET_SOURCES.find((s) => s.id === "engineering-grad-2026-2027");
const psychSource = SHEET_SOURCES.find((s) => s.id === "psychology-grad-2027-2028");
const reuSource = SHEET_SOURCES.find((s) => s.id === "reu-2026");

test("builds lightweight CSV export URLs from gid or tab name", () => {
  assert.equal(
    buildCsvExportUrl({ sheetId: "abc123", gid: "482261588" }),
    "https://docs.google.com/spreadsheets/d/abc123/export?format=csv&gid=482261588"
  );
  assert.equal(
    buildCsvExportUrl({ sheetId: "abc123", tabName: "ALL REUs" }),
    "https://docs.google.com/spreadsheets/d/abc123/gviz/tq?tqx=out:csv&sheet=ALL%20REUs"
  );
});

test("registry -> DB -> parser config round trip preserves full REU field override and fixed level", () => {
  const persisted = sourceEntryToDocFields(reuSource);
  assert.equal(persisted.column_overrides.field, 4);
  assert.equal(persisted.fixed_level, "undergraduate");
  assert.equal(persisted.fixed_degree_group, "internship-reu");
  const restored = sourceDocToEntry(persisted);
  assert.deepEqual(restored.schemaHints.columnOverrides, reuSource.schemaHints.columnOverrides);
  assert.equal(restored.schemaHints.fixedLevel, "undergraduate");
  assert.equal(restored.schemaHints.fixedDegreeGroup, "internship-reu");
  assert.equal(restored.schemaHints.dateSemantics, "explicit_year_only");
  assert.equal(restored.schemaHints.schoolProjectMode, "combined_program_name");
});

test("routes Engineering sheet rows (blank A1, overwritten B1, anchored on C1/D1)", () => {
  const csv = [
    ',Chemical Engineering,Degree Type,Interviews Out?,Acceptances out?,Rejections Out?,International/Domestic,Date of Interview Invitation,Interview Dates,Interview Method,Stipend Details,Acceptance Date,Rejection Date,Notes,Chat',
    'Arizona State University,Mechanical Engineering,Master\'s (M.A.),FALSE,TRUE,FALSE,International,,,Virtual (e.g., Zoom),,1/20/2026,,,',
    'Arizona State University,Material science and Engineering,Doctoral (Ph.D.),TRUE,TRUE,FALSE,International,12/8/25,12/10/25,Virtual (e.g., Zoom),,3/14/2026,,,',
    'Brown University,Chemical Engineering,Doctoral (Ph.D.),TRUE,TRUE,TRUE,Both,,,,,,,"Waitlist note",',
    'MIT,AeroAstro,Doctoral (Ph.D.),TRUE,FALSE,FALSE,Both,12/15/25,1/20/26,In-Person,,,,,',
  ].join("\n");

  const res = parseAndRouteSheetCsv(csv, engSource, [], "2026-12-24");
  assert.equal(res.headerValidation.ok, true);
  assert.equal(res.routed.length, 4);

  assert.equal(res.routed[0].targetCanonicalKey, "graduate/mechanical-engineering/masters/2026-2027");
  assert.equal(res.routed[0].interviewsOut, false);
  assert.equal(res.routed[1].targetCanonicalKey, "graduate/materials-science/phd/2026-2027");
  assert.equal(res.routed[1].firstInviteDate, "2025-12-08");
  assert.equal(res.routed[1].latestInviteDate, "2025-12-08");
  assert.equal(res.routed[1].interviewFormat, "virtual");
  assert.equal(res.routed[1].interviewRound, "unknown"); // bare interview dates != final_single
  assert.equal(res.routed[3].targetCanonicalKey, "graduate/aerospace-engineering/phd/2026-2027");
  assert.equal(
    res.routed[3].programCanonicalKey,
    "massachusetts-institute-of-technology::aerospace-engineering"
  );
  assert.equal(res.routed[3].countryCode, "US");
});

test("header anchor rejects moved Engineering columns even when positional overrides exist", () => {
  const movedCsv = [
    ",Chemical Engineering,Notes,Degree Type,Interviews Out?",
    "MIT,AeroAstro,some note,Doctoral (Ph.D.),TRUE",
  ].join("\n");
  const res = parseAndRouteSheetCsv(movedCsv, engSource, [], "2026-12-24");
  assert.equal(res.headerValidation.ok, false);
  assert.match(res.headerValidation.reason ?? "", /anchor mismatch/i);
});

test("routes Psychology 2027-2028 by PhD vs PsyD vs Masters and accepts date-only prelim cell", () => {
  const csv = [
    "Academic Institution,Program/Area,Degree Type,Preliminary Interview?,Informal Offers?,Acceptances Out?,Rejections Out?,Additional Interview Info,Official Interview Dates,Interview Method,Acceptance Date,Rejection Date,Notes",
    'Bowling Green State University,Clinical,PhD,"(12/03) I haven\'t heard anything yet.",,,,,,,,,',
    'Chatham University,Counseling,PsyD,"12/03",,,,,,,,,',
    "Chatham University,Psychology (MAP),Masters,,,,,,,,,,",
    'Northeastern,General Psychology,PhD,"(12/11 Received preliminary interview invite) (12/22 Recieved prelm interview invite LBD)",,,,,,,,,',
  ].join("\n");

  const res = parseAndRouteSheetCsv(csv, psychSource, [], "2026-12-24");
  assert.equal(res.routed.length, 4);
  assert.equal(res.routed[0].interviewsOut, false);
  assert.equal(res.routed[1].targetCanonicalKey, "graduate/psychology/psyd/2027-2028");
  assert.equal(res.routed[1].interviewsOut, true);
  assert.equal(res.routed[1].firstInviteDate, "2026-12-03");
  assert.equal(res.routed[1].interviewRound, "round_1");
  assert.equal(res.routed[2].targetCanonicalKey, "graduate/psychology/masters/2027-2028");
  assert.equal(res.routed[3].firstInviteDate, "2026-12-11");
  assert.equal(res.routed[3].latestInviteDate, "2026-12-22");
});

test("REU fixed level prevents PhD text from misrouting to graduate and leaves ambiguous dates unresolved", () => {
  const csv = [
    "Filter note,,,,,",
    "Entry instructions,,,,,",
    "Program Name,Update Received,Date of Decision,Discipline/Topic Details,Field/Discipline,Additional Information,Timeline,Reddit Username",
    'Example SURF,Accepted,2/27,PhD Prep in Bio,Biomedical,,"Applied 1/2. Interview scheduled 2/5.",',
    'Yale Bdsy,Accepted,3/5,Behavioral sciences track,Psychology/Cognitive Sciences/Neurobiology,"1 interview round","Accepted 3/5; interview invite 2/20",',
  ].join("\n");

  const res = parseAndRouteSheetCsv(csv, reuSource, [], "2026-12-24");
  assert.equal(res.headerValidation.ok, true);
  assert.equal(res.routed.length, 1); // Example row rejected cleanly
  assert.equal(res.rejectedRowCount, 1);
  assert.equal(res.routed[0].targetLevel, "undergraduate");
  assert.equal(res.routed[0].targetDegreeGroup, "internship-reu");
  assert.equal(res.routed[0].needsReview, true);
  assert.equal(res.routed[0].firstInviteDate, undefined); // explicit_year_only leaves yearless 2/20 unresolved
  assert.equal(res.routed[0].interviewExcerpt, "interview invite 2/20"); // acceptance wording stripped, interview clause kept
  assert.doesNotMatch(res.routed[0].interviewExcerpt ?? "", /accept|reject|waitlist/i);
});

test("parseInterviewSignals rejects application/appointment dates as invite dates and rejects invalid calendar dates", () => {
  const sig = parseInterviewSignals(
    { timeline: "Applied 1/2. Interview scheduled 2/5." },
    "2026",
    "application_season"
  );
  assert.equal(sig.interviewsOut, true);
  assert.equal(sig.firstInviteDate, undefined);
  assert.equal(sig.latestInviteDate, undefined);
  assert.equal(sig.round, "unknown");

  const invalid = parseInterviewSignals(
    { inviteDate: "2/30/2026", interviewsOut: "Yes" },
    "2026",
    "application_season"
  );
  assert.equal(invalid.firstInviteDate, undefined);
});

test("projectProgramFromObservations allows retractions, detects conflicts, and enforces per-field mod lock", () => {
  // Retraction: sheet flipped TRUE -> FALSE (only FALSE remains accepted)
  const retracted = projectProgramFromObservations([
    {
      sourceId: "s1",
      interviewsOut: false,
      interviewVerified: false,
      inviteDates: [],
      interviewFormat: "unknown",
      interviewRound: "unknown",
      citizenship: "unknown",
      active: true,
    },
  ]);
  assert.equal(retracted.interviewsOut, false);
  assert.equal(retracted.interviewVerified, false);

  // Order-independent conflict preservation across two sources
  const aFirst = projectProgramFromObservations([
    {
      sourceId: "s1",
      interviewsOut: true,
      interviewVerified: false,
      inviteDates: ["2026-12-05"],
      interviewFormat: "virtual",
      interviewRound: "round_1",
      citizenship: "domestic_only",
      active: true,
    },
    {
      sourceId: "s2",
      interviewsOut: true,
      interviewVerified: false,
      inviteDates: ["2026-12-18"],
      interviewFormat: "in_person",
      interviewRound: "final_single",
      citizenship: "international_only",
      active: true,
    },
  ]);
  const bFirst = projectProgramFromObservations([
    {
      sourceId: "s2",
      interviewsOut: true,
      interviewVerified: false,
      inviteDates: ["2026-12-18"],
      interviewFormat: "in_person",
      interviewRound: "final_single",
      citizenship: "international_only",
      active: true,
    },
    {
      sourceId: "s1",
      interviewsOut: true,
      interviewVerified: false,
      inviteDates: ["2026-12-05"],
      interviewFormat: "virtual",
      interviewRound: "round_1",
      citizenship: "domestic_only",
      active: true,
    },
  ]);
  assert.deepEqual(aFirst, bFirst);
  assert.deepEqual(aFirst.conflictingFormats, ["in_person", "virtual"]);
  assert.deepEqual(aFirst.conflictingRounds, ["final_single", "round_1"]);
  assert.equal(aFirst.firstInviteDate, "2026-12-05");
  assert.equal(aFirst.latestInviteDate, "2026-12-18");
  assert.equal(aFirst.citizenship, "both");

  // Per-field moderator lock: mod confirmed format only -> does NOT promote sheet date
  const modFormatOnly = projectProgramFromObservations(
    [
      {
        sourceId: "s1",
        interviewsOut: true,
        interviewVerified: false,
        inviteDates: ["2026-12-18"],
        interviewFormat: "in_person",
        interviewRound: "unknown",
        citizenship: "unknown",
        active: true,
      },
    ],
    { format: "virtual" }
  );
  assert.equal(modFormatOnly.interviewFormat, "virtual");
  assert.equal(modFormatOnly.conflictingFormats, undefined);
  assert.equal(modFormatOnly.interviewVerified, false); // format confirmation never promotes verification
});

test("anomaly gate quarantines header-only, mass disappearance, mass board move, and duplicate inflation", () => {
  assert.equal(
    evaluateSnapshotAnomalies(
      { rawRowCount: 0, routedRowCount: 0, uniqueKeyCount: 0, dedupedWithinSourceCount: 0, missingCount: 0, boardMoveCount: 0 },
      0
    ).ok,
    false
  );
  assert.equal(
    evaluateSnapshotAnomalies(
      { rawRowCount: 50, routedRowCount: 50, uniqueKeyCount: 50, dedupedWithinSourceCount: 0, missingCount: 30, boardMoveCount: 0 },
      80
    ).ok,
    false
  );
  assert.equal(
    evaluateSnapshotAnomalies(
      { rawRowCount: 80, routedRowCount: 80, uniqueKeyCount: 80, dedupedWithinSourceCount: 0, missingCount: 0, boardMoveCount: 30 },
      80
    ).ok,
    false
  );
  assert.equal(
    evaluateSnapshotAnomalies(
      { rawRowCount: 100, routedRowCount: 100, uniqueKeyCount: 60, dedupedWithinSourceCount: 40, missingCount: 0, boardMoveCount: 0 },
      60
    ).ok,
    false
  );
  assert.equal(
    evaluateSnapshotAnomalies(
      { rawRowCount: 80, routedRowCount: 80, uniqueKeyCount: 80, dedupedWithinSourceCount: 2, missingCount: 3, boardMoveCount: 1 },
      80
    ).ok,
    true
  );
});

test("keeps distinct sub-tracks separate and merges source citations cleanly", () => {
  assert.notEqual(
    buildCanonicalProgramKey("Harvard University", "Clinical Psychology"),
    buildCanonicalProgramKey("Harvard University", "Developmental Psychology")
  );
  assert.notEqual(
    buildCanonicalProgramKey("Stanford", "Biochemistry"),
    buildCanonicalProgramKey("Stanford", "Biophysics")
  );
  assert.notEqual(
    buildCanonicalProgramKey("Georgia Tech", "Electrical Engineering"),
    buildCanonicalProgramKey("Georgia Tech", "Electrical and Computer Engineering")
  );
  const merged = mergeSourceCitations(
    [
      {
        sourceId: "s1",
        sourceTitle: "Sheet 1",
        sourceUrl: "https://docs.google.com/spreadsheets/d/1",
        cycle: "2027-2028",
      },
    ],
    {
      sourceId: "s2",
      sourceTitle: "Sheet 2",
      sourceUrl: "https://docs.google.com/spreadsheets/d/2",
      cycle: "2027-2028",
    }
  );
  assert.equal(merged.length, 2);
});
