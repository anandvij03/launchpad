import assert from "node:assert/strict";
import test from "node:test";
import { loadOpenings, filterOpenings } from "../lib/greenhouse.ts";

const board = "https://job-boards.greenhouse.io/example";
const signal = new AbortController().signal;

test("a location narrows same-title roles and clearing it preserves the search", () => {
  const london = { title: "Sales Engineer", location: "London, United Kingdom" };
  const us = { title: "Sales Engineer", location: "Anywhere in the United States" };
  const jobs = [london, us, { title: "Account Manager", location: london.location }];
  assert.deepEqual(filterOpenings(jobs, "sales engineer", london.location), [london]);
  assert.deepEqual(filterOpenings(jobs, "sales engineer", ""), [london, us]);
  assert.deepEqual(filterOpenings(jobs, "United Kingdom", us.location), []);
});

test("an EU posting URL loads the company board from the standard Greenhouse API", async () => {
  await loadOpenings("https://job-boards.eu.greenhouse.io/isaraerospace/jobs/123?source=test", signal, async url => {
    assert.equal(url, "https://boards-api.greenhouse.io/v1/boards/isaraerospace/jobs");
    return Response.json({ jobs: [] });
  });
});

test("a board supplies the original title, location and posting link", async () => {
  const link = "https://careers.example.com/roles/81";
  const jobs = await loadOpenings(board + "/jobs/81?utm_source=test", signal, async url => {
    assert.equal(url, "https://boards-api.greenhouse.io/v1/boards/example/jobs");
    return Response.json({ jobs: [{ id: 81, company_name: "Example Space", first_published: "2026-10-09", title: "Flight Engineer", location: { name: "Bengaluru" }, absolute_url: link }] });
  });
  assert.deepEqual(jobs, [{ id: 81, title: "Flight Engineer", location: "Bengaluru", url: link, employer: "Example Space", published: "2026-10-09" }]);
  for (const term of ["flight", " bENGa "]) assert.deepEqual(filterOpenings(jobs, term), jobs);
  assert.deepEqual(filterOpenings(jobs, "London"), []);
});

test("an empty board succeeds while missing and unavailable boards report an error", async () => {
  assert.deepEqual(await loadOpenings(board, signal, async () => Response.json({ jobs: [] })), []);
  for (const [status, message] of [[404, /not found/], [503, /could not load/]]) {
    await assert.rejects(loadOpenings(board, signal, async () => new Response(null, { status })), message);
  }
  await assert.rejects(loadOpenings(board, signal, async () => Response.json({})), /unreadable/);
  await assert.rejects(loadOpenings("https://example.org/board", signal, assert.fail), /Enter a Greenhouse board URL/);
});
