import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCanonicalKey,
  buildCanonicalProgramKey,
  findDuplicateCommunities,
  normalizeCycle,
  normalizeCycleStrict,
  resolveCampusGeography,
  resolveCanonicalDiscipline,
  tokenizePurpose,
} from "../convex/communityCanonical.ts";

const EXISTING = [
  {
    slug: "bioscience-phd",
    name: "Bioscience PhD Admissions",
    level: "graduate",
    categorySlug: "life-sciences",
    degreeGroup: "phd",
    activeCycle: "2027-2028",
    isLive: true,
  },
  {
    slug: "aerospace-engineering-phd",
    name: "Aerospace Engineering PhD",
    level: "graduate",
    categorySlug: "aerospace-engineering",
    degreeGroup: "phd",
    activeCycle: "2027-2028",
    isLive: true,
  },
];

test("normalizes cycle variations deterministically", () => {
  assert.equal(normalizeCycle("2027-2028"), "2027-2028");
  assert.equal(normalizeCycle("2027 / 2028"), "2027-2028");
  assert.equal(normalizeCycle("27-28"), "2027-2028");
});

test("resolves AeroAstro, Aeronautics & Astronautics, and Aerospace Engineering to the same field", () => {
  const a = resolveCanonicalDiscipline("AeroAstro");
  const b = resolveCanonicalDiscipline("Aeronautics and Astronautics");
  const c = resolveCanonicalDiscipline("Aerospace Engineering PhD");
  assert.equal(a?.slug, "aerospace-engineering");
  assert.equal(b?.slug, "aerospace-engineering");
  assert.equal(c?.slug, "aerospace-engineering");
});

test("deduplicates equivalent programs within an institution (MIT AeroAstro == MIT Aerospace Engineering)", () => {
  const k1 = buildCanonicalProgramKey("MIT", "AeroAstro");
  const k2 = buildCanonicalProgramKey("Massachusetts Institute of Technology", "Aerospace Engineering");
  const k3 = buildCanonicalProgramKey("MIT", "Aeronautics & Astronautics");
  assert.equal(k1, "massachusetts-institute-of-technology::aerospace-engineering");
  assert.equal(k1, k2);
  assert.equal(k2, k3);
});

test("supports custom runtime DB aliases without code changes", () => {
  const custom = [
    {
      aliasNormalized: "astrodynamics",
      canonicalSlug: "aerospace-engineering",
      canonicalLabel: "Aerospace Engineering",
      kind: "discipline",
    },
  ];
  const resolved = resolveCanonicalDiscipline("Astrodynamics PhD", custom);
  assert.equal(resolved?.slug, "aerospace-engineering");
});

test("blocks AeroAstro PhD when Aerospace Engineering PhD already exists", () => {
  const matches = findDuplicateCommunities(
    {
      name: "AeroAstro PhD 2027-2028",
      level: "graduate",
      categorySlug: "engineering",
      degreeGroup: "phd",
      cycle: "27-28",
    },
    EXISTING
  );
  assert.equal(matches.length, 1);
  assert.equal(matches[0].kind, "exact_purpose");
  assert.equal(matches[0].community.slug, "aerospace-engineering-phd");
});

test("maps bioscience synonym names to the same purpose tokens", () => {
  const a = tokenizePurpose("Bioscience PhD Admissions 2027-2028");
  const b = tokenizePurpose("Biology Doctoral Tracker 27-28");
  const c = tokenizePurpose("Life Sciences PhD Results");
  assert.deepEqual(a, b);
  assert.deepEqual(a, c);
});

test("ignores non-live trackers so uncreated entries never block creation", () => {
  const withDraft = [
    ...EXISTING,
    {
      slug: "cs-draft",
      name: "CS PhD",
      level: "graduate",
      categorySlug: "computer-science",
      degreeGroup: "phd",
      activeCycle: "2027-2028",
      isLive: false,
    },
  ];
  const matches = findDuplicateCommunities(
    {
      name: "Computer Science PhD",
      level: "graduate",
      categorySlug: "computer-science",
      degreeGroup: "phd",
      cycle: "2027-2028",
    },
    withDraft
  );
  assert.equal(matches.length, 0);
});

test("does not falsely collide undergraduate against graduate", () => {
  const matches = findDuplicateCommunities(
    {
      name: "Undergraduate AeroAstro REU",
      level: "undergraduate",
      categorySlug: "aerospace-engineering",
      degreeGroup: "internship-reu",
      cycle: "2027-2028",
    },
    EXISTING
  );
  assert.equal(matches.length, 0);
});

test("builds stable canonical keys", () => {
  assert.equal(
    buildCanonicalKey({
      level: "graduate",
      categorySlug: "aerospace-engineering",
      degreeGroup: "phd",
      cycle: "2027/2028",
    }),
    "graduate/aerospace-engineering/phd/2027-2028"
  );
});

test("preserves distinct campuses (UC Davis != UC San Diego) and long >80-char names", () => {
  assert.notEqual(
    buildCanonicalProgramKey("University of California (Davis)", "Biophysics"),
    buildCanonicalProgramKey("University of California (San Diego)", "Biophysics")
  );
  assert.equal(
    buildCanonicalProgramKey("Harvard University (USA)", "Clinical Psych"),
    buildCanonicalProgramKey("Harvard University", "Clinical Psychology")
  );
  const prefix =
    "International Joint Graduate Research Institute for Advanced Molecular Systems Track ";
  assert.notEqual(
    buildCanonicalProgramKey("Example University", `${prefix}Alpha`),
    buildCanonicalProgramKey("Example University", `${prefix}Beta`)
  );
  assert.notEqual(
    buildCanonicalProgramKey("MIT", "Aeronautical Engineering"),
    buildCanonicalProgramKey("MIT", "Astronautical Engineering")
  );
  assert.notEqual(
    buildCanonicalProgramKey("UCSD", "BioEng"),
    buildCanonicalProgramKey("UCSD", "Biomedical Engineering")
  );
});

test("strict cycle grammar rejects malformed values and resolves campus geography without Unknown", () => {
  assert.equal(normalizeCycleStrict("2027-2028"), "2027-2028");
  assert.equal(normalizeCycleStrict("26-27"), "2026-2027");
  assert.equal(normalizeCycleStrict("2026"), "2026");
  assert.equal(normalizeCycleStrict("2026-2029"), null);
  assert.equal(normalizeCycleStrict("random-text"), null);

  assert.equal(resolveCampusGeography("university-of-california-davis")?.countryCode, "US");
  assert.equal(resolveCampusGeography("unlisted-mystery-institute"), null);
});
