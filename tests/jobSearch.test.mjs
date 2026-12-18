import assert from "node:assert/strict";
import test from "node:test";
import { jobSearchPayload, searchResults } from "../lib/jobSearch.ts";

test("propulsion internship in Europe matches intern variants and excludes unrelated roles", () => {
  const body = jobSearchPayload("Propulsion Internship", "europe");
  const matches = title => body.job_title_pattern_and.every(p => new RegExp(p, "i").test(title));
  assert.ok(matches("Intern - Electric Propulsion"));
  assert.ok(!matches("Senior Propulsion Engineer"));
  assert.ok(body.job_country_code_or.includes("SE"));
  assert.ok(!body.job_country_code_or.includes("US"));
  assert.equal(body.limit, 10);
});

test("results preserve distinct employers, use destination links, and omit unusable URLs", () => {
  const job = { id: 1, job_title: "Intern", company: "A", url: "https://board.example/1", final_url: "https://a.example/jobs/1" };
  const rows = searchResults({ data: [job, job, { ...job, id: 2, company: "B", final_url: null }, { ...job, url: "javascript:test", final_url: null }] });
  assert.deepEqual(rows.map(x => [x.employer, x.url]), [["A", job.final_url], ["B", job.url]]);
});
