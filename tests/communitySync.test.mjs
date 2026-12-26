import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCsvExportUrl,
  mergeProgramSignals,
  mergeSourceCitations,
  parseAndRouteSheetCsv,
  SHEET_SOURCES,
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

test("routes Engineering sheet rows (blank A1, overwritten B1) into separate discipline + degree boards", () => {
  // Real quirk from Engineering Graduate Admissions 2026-2027: A1 is blank, B1 is "Chemical Engineering".
  const csv = [
    ',Chemical Engineering,Degree Type,Interviews Out?,Acceptances out?,Rejections Out?,International/Domestic,Date of Interview Invitation,Interview Dates,Interview Method,Stipend Details,Acceptance Date,Rejection Date,Notes,Chat',
    'Arizona State University,Mechanical Engineering,Master\'s (M.A.),FALSE,TRUE,FALSE,International,,,Virtual (e.g., Zoom),,1/20/2026,,,',
    'Arizona State University,Material science and Engineering,Doctoral (Ph.D.),TRUE,TRUE,FALSE,International,12/8/25,12/10/25,Virtual (e.g., Zoom),,3/14/2026,,,',
    'Brown University,Chemical Engineering,Doctoral (Ph.D.),TRUE,TRUE,TRUE,Both,,,,,,,"Waitlist note",',
    'MIT,AeroAstro,Doctoral (Ph.D.),TRUE,FALSE,FALSE,Both,12/15/25,1/20/26,In-Person,,,,,',
  ].join("\n");

  const res = parseAndRouteSheetCsv(csv, engSource, [], "2026-12-24");
  assert.equal(res.routed.length, 4);

  assert.equal(res.routed[0].targetCanonicalKey, "graduate/mechanical-engineering/masters/2026-2027");
  assert.equal(res.routed[0].interviewsOut, false); // acceptance-only must NOT count as interview

  assert.equal(res.routed[1].targetCanonicalKey, "graduate/materials-science/phd/2026-2027");
  assert.equal(res.routed[1].interviewsOut, true);
  assert.equal(res.routed[1].interviewInviteDate, "2025-12-08");
  assert.equal(res.routed[1].interviewFormat, "virtual");

  assert.equal(res.routed[2].targetCanonicalKey, "graduate/chemical-engineering/phd/2026-2027");
  assert.equal(res.routed[2].citizenship, "both");

  assert.equal(res.routed[3].targetCanonicalKey, "graduate/aerospace-engineering/phd/2026-2027");
  assert.equal(
    res.routed[3].programCanonicalKey,
    "massachusetts-institute-of-technology::aerospace-engineering"
  );
  assert.equal(res.routed[3].interviewFormat, "in_person");
  assert.equal(res.routed[3].source.sourceUrl, engSource.url);
});

test("routes Psychology 2027-2028 rows by PhD vs PsyD vs Masters and parses prelim invite text", () => {
  const csv = [
    "Academic Institution,Program/Area,Degree Type,Preliminary Interview?,Informal Offers?,Acceptances Out?,Rejections Out?,Additional Interview Info,Official Interview Dates,Interview Method,Acceptance Date,Rejection Date,Notes",
    'Bowling Green State University,Clinical,PhD,"(12/03) I haven\'t heard anything yet.",,,,,,,,,',
    'Chatham University,Counseling,PsyD,"(12/03) I haven\'t heard anything yet.",,,,,,,,,',
    "Chatham University,Psychology (MAP),Masters,,,,,,,,,,",
    'Northeastern,General Psychology,PhD,"(12/11 Received preliminary interview invite) (12/22 Recieved prelm interview invite LBD)",,,,,,,,,',
  ].join("\n");

  const res = parseAndRouteSheetCsv(csv, psychSource, [], "2026-12-24");
  assert.equal(res.routed.length, 4);

  assert.equal(res.routed[0].targetCanonicalKey, "graduate/psychology/phd/2027-2028");
  assert.equal(res.routed[0].interviewsOut, false);

  assert.equal(res.routed[1].targetCanonicalKey, "graduate/psychology/psyd/2027-2028");
  assert.equal(res.routed[2].targetCanonicalKey, "graduate/psychology/masters/2027-2028");

  assert.equal(res.routed[3].targetCanonicalKey, "graduate/psychology/phd/2027-2028");
  assert.equal(res.routed[3].interviewsOut, true);
  assert.equal(res.routed[3].interviewRound, "round_1");
  assert.equal(res.routed[3].interviewInviteDate, "2026-12-11");
  assert.equal(res.routed[3].source.sourceTitle, "Psychology Graduate Admissions 2027-2028");
});

test("routes REU 2026 rows strictly as undergraduate and detects free-text interview timelines", () => {
  const csv = [
    "Filter note,,,,,",
    "Entry instructions,,,,,",
    "Program Name,Update Received,Date of Decision,Discipline/Topic Details,Field/Discipline,Additional Information,Timeline,Reddit Username",
    'WVU SPUR,Accepted,2/27,,Biomedical,,"accepted 2/27, given until 3/21 to decide",',
    'Northwestern SROP,Accepted,1/15,Chemical Engineering,Engineering /Applied Technology,,"No interview, given a week to decide",u1',
    'Yale Bdsy,Accepted,3/5,Behavioral sciences track,Psychology/Cognitive Sciences/Neurobiology,"1 interview round, ~25 spots","Given 48 hours to decide; interviews given from 2/20-3/4",',
  ].join("\n");

  const res = parseAndRouteSheetCsv(csv, reuSource, [], "2026-12-24");
  assert.equal(res.routed.length, 3);

  assert.equal(res.routed[0].targetLevel, "undergraduate");
  assert.equal(res.routed[0].targetDegreeGroup, "internship-reu");
  assert.equal(res.routed[0].interviewsOut, false);

  assert.equal(res.routed[1].targetCanonicalKey, "undergraduate/chemical-engineering/internship-reu/2026");
  assert.equal(res.routed[1].interviewsOut, false);

  assert.equal(res.routed[2].targetCanonicalKey, "undergraduate/psychology/internship-reu/2026");
  assert.equal(res.routed[2].interviewsOut, true);
  assert.equal(res.routed[2].interviewInviteDate, "2026-02-20");
});

test("merges citations across multiple spreadsheets without duplicating sources", () => {
  const merged = mergeSourceCitations(
    [
      {
        sourceId: "bioscience-phd-2027-2028",
        sourceTitle: "Bioscience PhD Admissions 2027-2028",
        sourceUrl: "https://docs.google.com/spreadsheets/d/1",
        cycle: "2027-2028",
        lastSyncedAt: "2026-12-22",
      },
    ],
    {
      sourceId: "grad-master-2027-2028",
      sourceTitle: "Graduate Admissions 2027-2028 (Master)",
      sourceUrl: "https://docs.google.com/spreadsheets/d/2",
      cycle: "2027-2028",
      lastSyncedAt: "2026-12-24",
    }
  );
  assert.equal(merged.length, 2);
  const deduped = mergeSourceCitations(merged, {
    sourceId: "bioscience-phd-2027-2028",
    sourceTitle: "Bioscience PhD Admissions 2027-2028",
    sourceUrl: "https://docs.google.com/spreadsheets/d/1",
    cycle: "2027-2028",
    lastSyncedAt: "2026-12-24",
  });
  assert.equal(deduped.length, 2);
  assert.equal(
    deduped.find((c) => c.sourceId === "bioscience-phd-2027-2028")?.lastSyncedAt,
    "2026-12-24"
  );
});

test("keeps distinct sub-tracks separate while collapsing true synonyms and institution aliases", () => {
  // Distinct sub-tracks in the SAME board must NOT collapse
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

  // True synonyms + institution aliases MUST collapse
  assert.equal(
    buildCanonicalProgramKey("Harvard", "Clinical Psych"),
    buildCanonicalProgramKey("Harvard University", "Clinical Psychology")
  );
  assert.equal(
    buildCanonicalProgramKey("UCSD", "BioEng"),
    buildCanonicalProgramKey("University of California, San Diego", "Biomedical Engineering")
  );
  assert.equal(
    buildCanonicalProgramKey("WashU", "Comp Bio"),
    buildCanonicalProgramKey("Washington University in St. Louis", "Computational Biology")
  );
  assert.equal(
    buildCanonicalProgramKey("MIT", "AeroAstro"),
    buildCanonicalProgramKey("Massachusetts Institute of Technology", "Aeronautics & Astronautics")
  );
});

test("deduplicates duplicate rows within a single CSV and unions citizenship/signals", () => {
  const csv = [
    ",Chemical Engineering,Degree Type,Interviews Out?,Acceptances out?,Rejections Out?,International/Domestic,Date of Interview Invitation,Interview Dates,Interview Method,Stipend Details,Acceptance Date,Rejection Date,Notes,Chat",
    "MIT,AeroAstro,Doctoral (Ph.D.),FALSE,FALSE,FALSE,Domestic,,,Virtual,,,,,",
    "Massachusetts Institute of Technology,Aerospace Engineering,Doctoral (Ph.D.),TRUE,FALSE,FALSE,International,12/15/25,1/20/26,In-Person,,,,,",
  ].join("\n");

  const res = parseAndRouteSheetCsv(csv, engSource, [], "2026-12-24");
  assert.equal(res.rawRowCount, 2);
  assert.equal(res.dedupedWithinSourceCount, 1);
  assert.equal(res.routed.length, 1);
  assert.equal(res.routed[0].interviewsOut, true);
  assert.equal(res.routed[0].citizenship, "both");
  assert.equal(res.routed[0].interviewInviteDate, "2025-12-15");
});

test("external sheets cannot self-verify unless trustVerifiedColumn is enabled, and mod-verified fields win", () => {
  const untrustedSource = {
    ...psychSource,
    schemaHints: { ...psychSource.schemaHints, trustVerifiedColumn: false },
  };
  const csv = [
    "Academic Institution,Program/Area,Degree Type,Interviews Out?,Interview Verified,Invite Date",
    "Northeastern,Clinical Psychology,PhD,Yes,Yes,12/11/2026",
  ].join("\n");
  const res = parseAndRouteSheetCsv(csv, untrustedSource, [], "2026-12-24");
  assert.equal(res.routed[0].interviewsOut, true);
  assert.equal(res.routed[0].interviewVerified, false);

  const merged = mergeProgramSignals(
    {
      interviewsOut: true,
      interviewVerified: true,
      interviewInviteDate: "2026-12-10",
      interviewFormat: "virtual",
      interviewRound: "round_1",
      citizenship: "domestic_only",
      verificationSource: "community_mod",
    },
    {
      interviewsOut: false,
      interviewVerified: false,
      interviewInviteDate: "2026-12-20",
      interviewFormat: "in_person",
      interviewRound: "final_single",
      citizenship: "international_only",
    }
  );
  // Moderator verification, date, format, and round stay protected; citizenship unions to "both"
  assert.equal(merged.interviewsOut, true);
  assert.equal(merged.interviewVerified, true);
  assert.equal(merged.interviewInviteDate, "2026-12-10");
  assert.equal(merged.interviewFormat, "virtual");
  assert.equal(merged.interviewRound, "round_1");
  assert.equal(merged.citizenship, "both");
  assert.equal(merged.verificationSource, "community_mod");
});
