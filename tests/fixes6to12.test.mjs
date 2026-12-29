import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { register } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const rootDir = path.resolve(import.meta.dirname, "..");
const convexDir = path.join(rootDir, "convex");

const serverStubSource = `
export const query = (def) => ({ _handler: def.handler, _args: def.args });
export const mutation = (def) => ({ _handler: def.handler, _args: def.args });
export const action = (def) => ({ _handler: def.handler, _args: def.args });
export const internalQuery = (def) => ({ _handler: def.handler, _args: def.args });
export const internalMutation = (def) => ({ _handler: def.handler, _args: def.args });
export const internalAction = (def) => ({ _handler: def.handler, _args: def.args });
`;
const apiStubSource = `
function makeNs(prefix) {
  return new Proxy({}, { get: (_, fnName) => prefix + ":" + String(fnName) });
}
export const api = new Proxy({}, { get: (_, ns) => makeNs("api:" + String(ns)) });
export const internal = new Proxy({}, { get: (_, ns) => makeNs("internal:" + String(ns)) });
`;

const loaderSource = `
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const CONVEX_DIR = ${JSON.stringify(convexDir)};
const SERVER_STUB_URL = ${JSON.stringify("data:text/javascript," + encodeURIComponent(serverStubSource))};
const API_STUB_URL = ${JSON.stringify("data:text/javascript," + encodeURIComponent(apiStubSource))};

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "./_generated/server" || specifier.endsWith("/_generated/server")) {
    return { url: SERVER_STUB_URL, shortCircuit: true };
  }
  if (specifier === "./_generated/api" || specifier.endsWith("/_generated/api")) {
    return { url: API_STUB_URL, shortCircuit: true };
  }
  if (specifier === "./_generated/dataModel" || specifier.endsWith("/_generated/dataModel")) {
    return { url: "data:text/javascript,export {};", shortCircuit: true };
  }
  if (specifier.startsWith(".") && context.parentURL?.startsWith("file://")) {
    const parentDir = path.dirname(fileURLToPath(context.parentURL));
    const tsCandidate = path.resolve(parentDir, specifier + ".ts");
    if (fs.existsSync(tsCandidate)) {
      return { url: pathToFileURL(tsCandidate).href, shortCircuit: true };
    }
  }
  if (specifier === "convex/values") {
    return {
      url: pathToFileURL(path.resolve(CONVEX_DIR, "../node_modules/convex/dist/esm/values/index.js")).href,
      shortCircuit: true,
    };
  }
  return nextResolve(specifier, context);
}
`;

register(`data:text/javascript,${encodeURIComponent(loaderSource)}`);

const [
  workspaces,
  aiSettings,
  aiValidation,
  archiveValidation,
  workosAuthServer,
] = await Promise.all([
  import("../convex/workspaces.ts"),
  import("../convex/aiSettings.ts"),
  import("../convex/aiValidation.ts"),
  import("../lib/archiveValidation.ts"),
  import("../lib/workosAuthServer.ts"),
]);

function makeFakeDb() {
  const tables = new Map();
  let seq = 1;
  const ensureTable = (name) => {
    if (!tables.has(name)) tables.set(name, new Map());
    return tables.get(name);
  };
  const deletedBlobs = [];
  const db = {
    async insert(table, doc) {
      const id = `${table}_${seq++}`;
      ensureTable(table).set(id, { _id: id, _creationTime: Date.now(), ...doc });
      return id;
    },
    async get(id) {
      for (const map of tables.values()) {
        if (map.has(id)) return structuredClone(map.get(id));
      }
      return null;
    },
    async patch(id, fields) {
      for (const map of tables.values()) {
        if (map.has(id)) {
          map.set(id, { ...map.get(id), ...fields });
          return;
        }
      }
    },
    async delete(id) {
      for (const map of tables.values()) {
        if (map.delete(id)) return;
      }
    },
    query(table) {
      const filters = [];
      const builder = {
        withIndex(_idx, fn) {
          const q = {
            eq(field, val) {
              filters.push((row) => row[field] === val);
              return q;
            },
          };
          fn(q);
          return builder;
        },
        async collect() {
          const rows = [...ensureTable(table).values()];
          return rows.filter((r) => filters.every((f) => f(r))).map((r) => structuredClone(r));
        },
        async first() {
          const all = await builder.collect();
          return all[0] ?? null;
        },
      };
      return builder;
    },
  };
  const storage = {
    async delete(id) {
      deletedBlobs.push(id);
    },
  };
  return { db, storage, tables, deletedBlobs };
}

function makeCtx(db, storage, identity) {
  return {
    db,
    storage,
    auth: {
      async getUserIdentity() {
        return identity;
      },
    },
  };
}

test("Fix #6: shareable export omits names, free text, essays, notes, and sensitive URLs", async () => {
  const { db, storage } = makeFakeDb();
  const identity = { subject: "user_a", email: "alice@example.com", emailVerified: true };
  const ctx = makeCtx(db, storage, identity);

  const wsId = await db.insert("workspaces", {
    name: "SYNTHETIC_WS_SECRET",
    owner_user_id: "user_a",
    owner_email: "alice@example.com",
    created_at: 1000,
  });
  await db.insert("userSettings", {
    workspace_id: wsId,
    full_name: "SYNTHETIC_APPLICANT_NAME",
    email: "alice@example.com",
    phone: "555-0199",
    profile_keywords: ["SYNTHETIC_KEYWORD_SECRET"],
    research_interests: "SYNTHETIC_INTEREST_SECRET",
  });
  const orgId = await db.insert("organizations", {
    workspace_id: wsId,
    name: "SYNTHETIC_ORG_NAME",
    type: "university",
    location: "SYNTHETIC_CITY",
    website: "https://private.example.com?token=SYNTHETIC_URL_SECRET",
    qs_ranking: 10,
  });
  await db.insert("persons", {
    workspace_id: wsId,
    name: "SYNTHETIC_PROF_NAME",
    role: "professor_pi",
    organization_id: orgId,
    email: "prof@example.com",
    relationship_type: "cold",
    notes: "SYNTHETIC_PERSON_NOTE_SECRET",
    profile_url: "https://prof.example.com?secret=URL_SECRET_2",
    recommender_packet_notes: "SYNTHETIC_PACKET_SECRET",
  });
  const progId = await db.insert("programs", {
    workspace_id: wsId,
    organization_id: orgId,
    university: "SYNTHETIC_UNIV_NAME",
    program_name: "SYNTHETIC_PROG_NAME",
    department: "CS",
    degree_type: "PhD",
    tier: "reach",
    funding_type: "funded_assistantship",
    application_deadline: 2000,
    website: "https://program.example.com?key=PROG_SECRET",
    portal_url: "https://portal.example.com?auth=PORTAL_SECRET",
    portal_username: "SYNTHETIC_USER",
    status: "shortlisted",
    requirements_checklist: [{ id: "1", label: "Transcript", done: true }],
    decision_log: [{ date: 1500, decision: "kept", reason: "SYNTHETIC_DECISION_SECRET" }],
  });
  await db.insert("notes", {
    workspace_id: wsId,
    track: "academia",
    type: "general",
    content: "SYNTHETIC_NOTE_BODY_SECRET",
  });
  await db.insert("essay_drafts", {
    workspace_id: wsId,
    program_id: progId,
    title: "SYNTHETIC_ESSAY_TITLE",
    essay_type: "sop",
    prompt_text: "SYNTHETIC_PROMPT_SECRET",
    word_limit: 1000,
    mode: "structured",
    status: "drafting",
    version: 1,
    google_doc_url: "https://docs.google.com/secret?t=DOC_SECRET",
    sections: [{ id: "s1", title: "Intro", notes: "SYNTHETIC_SEC_NOTE", content: "SYNTHETIC_ESSAY_BODY" }],
    content: "SYNTHETIC_FULL_ESSAY_SECRET",
  });
  await db.insert("scholarships", {
    workspace_id: wsId,
    name: "SYNTHETIC_SCHOL_NAME",
    provider: "SYNTHETIC_SCHOL_PROV",
    amount: 5000,
    deadline: 3000,
    link: "https://schol.example.com?id=SCHOL_SECRET",
    status: "tracking",
    requirements: "SYNTHETIC_SCHOL_REQ",
    notes: "SYNTHETIC_SCHOL_NOTE",
  });

  const exported = await workspaces.exportRedactedWorkspaceData._handler(ctx, {
    workspaceId: wsId,
  });
  const serialized = JSON.stringify(exported);

  assert.equal(exported.redacted, true);
  assert.equal(exported.export_kind, "shareable_summary");
  for (const needle of [
    "SYNTHETIC_",
    "URL_SECRET",
    "PROG_SECRET",
    "PORTAL_SECRET",
    "DOC_SECRET",
    "SCHOL_SECRET",
    "alice@example.com",
    "prof@example.com",
    "555-0199",
    "https://",
  ]) {
    assert.ok(!serialized.includes(needle), `Expected ${needle} to be absent from shareable export`);
  }
  assert.equal(exported.notes_summary.total_notes, 1);
  assert.equal(exported.programs[0].checklist_completed, 1);
});

test("Fix #7: archive schema, origin/redirect checks, byte limits, hash verification, and staged cleanup", async () => {
  assert.throws(
    () => archiveValidation.validateArchiveSchema({ redacted: true, programs: [{}] }),
    /redacted/i
  );
  assert.throws(
    () => archiveValidation.validateArchiveSchema({ schema_version: 99, programs: [{}] }),
    /schema version/i
  );
  const ok = archiveValidation.validateArchiveSchema({ schema_version: 1, notes: [{ content: "hi" }] });
  assert.equal(ok.totalRecords, 1);

  let fetches = 0;
  await assert.rejects(
    () =>
      archiveValidation.fetchValidatedArchiveBlob("https://evil.example.com/a.pdf", {
        approvedOrigins: ["https://approved.convex.cloud"],
        maxBytes: 1024,
        fetchFn: async () => {
          fetches++;
          return new Response("bad");
        },
      }),
    /Unapproved source origin/i
  );
  assert.equal(fetches, 0, "Unapproved source must trigger zero fetches");

  // Redirect to unapproved host must fail without fetching destination
  let hopFetches = 0;
  await assert.rejects(
    () =>
      archiveValidation.fetchValidatedArchiveBlob("https://approved.convex.cloud/start", {
        approvedOrigins: ["https://approved.convex.cloud"],
        maxBytes: 1024,
        fetchFn: async () => {
          hopFetches++;
          return new Response(null, {
            status: 302,
            headers: { location: "https://attacker.example.com/steal" },
          });
        },
      }),
    /Unapproved source origin/i
  );
  assert.equal(hopFetches, 1);

  // Oversized streaming response aborts at limit
  const bigStream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(600));
      controller.enqueue(new Uint8Array(600));
      controller.close();
    },
  });
  await assert.rejects(
    () =>
      archiveValidation.fetchValidatedArchiveBlob("https://approved.convex.cloud/big", {
        approvedOrigins: ["https://approved.convex.cloud"],
        maxBytes: 1000,
        fetchFn: async () => new Response(bigStream, { status: 200 }),
      }),
    /exceeded size limit/i
  );

  // SHA-256 verification
  const payload = new TextEncoder().encode("valid-bytes");
  const expectedHash = await archiveValidation.sha256Hex(payload);
  const okBlob = await archiveValidation.fetchValidatedArchiveBlob(
    "https://approved.convex.cloud/ok",
    {
      approvedOrigins: ["https://approved.convex.cloud"],
      maxBytes: 1000,
      expectedSha256: expectedHash,
      fetchFn: async () => new Response(payload, { status: 200 }),
    }
  );
  assert.equal(okBlob.byteLength, payload.byteLength);

  await assert.rejects(
    () =>
      archiveValidation.fetchValidatedArchiveBlob("https://approved.convex.cloud/badhash", {
        approvedOrigins: ["https://approved.convex.cloud"],
        maxBytes: 1000,
        expectedSha256: "0".repeat(64),
        fetchFn: async () => new Response(payload, { status: 200 }),
      }),
    /SHA-256 mismatch/i
  );

  // deleteStagedUploads deletes unattached blob and preserves referenced blob
  const { db, storage, deletedBlobs } = makeFakeDb();
  const ownerCtx = makeCtx(db, storage, {
    subject: "owner_1",
    email: "owner@example.com",
    emailVerified: true,
  });
  const wsId = await db.insert("workspaces", {
    name: "WS",
    owner_user_id: "owner_1",
    owner_email: "owner@example.com",
    created_at: 1,
  });
  await db.insert("storage_uploads", {
    workspace_id: wsId,
    storage_id: "blob_orphan",
    uploaded_by_user_id: "owner_1",
    created_at: 1,
  });
  await db.insert("storage_uploads", {
    workspace_id: wsId,
    storage_id: "blob_attached",
    uploaded_by_user_id: "owner_1",
    created_at: 1,
  });
  await db.insert("documents", {
    workspace_id: wsId,
    storage_id: "blob_attached",
    type: "cv",
    target_type: "master_template",
    version: 1,
    file_url: "https://approved.convex.cloud/x",
    created_at: 1,
  });

  const cleaned = await workspaces.deleteStagedUploads._handler(ownerCtx, {
    workspaceId: wsId,
    storageIds: ["blob_orphan", "blob_attached"],
  });
  assert.equal(cleaned.deleted, 1);
  assert.deepEqual(deletedBlobs, ["blob_orphan"]);
});

test("Fix #8: resumable account deletion requires recent auth, isolates workspaces, and completes idempotently", async () => {
  const { db, storage } = makeFakeDb();
  const nowSec = Math.floor(Date.now() / 1000);
  const staleCtx = makeCtx(db, storage, {
    subject: "user_del",
    email: "del@example.com",
    emailVerified: true,
    auth_time: nowSec - 3600,
  });
  const freshCtx = makeCtx(db, storage, {
    subject: "user_del",
    email: "del@example.com",
    emailVerified: true,
    auth_time: nowSec,
  });

  const ownedWs = await db.insert("workspaces", {
    name: "Owned",
    owner_user_id: "user_del",
    owner_email: "del@example.com",
    created_at: 1,
  });
  const otherWs = await db.insert("workspaces", {
    name: "Other",
    owner_user_id: "user_other",
    owner_email: "other@example.com",
    created_at: 1,
  });
  await db.insert("notes", { workspace_id: ownedWs, track: "academia", type: "general", content: "bye" });
  await db.insert("notes", { workspace_id: otherWs, track: "academia", type: "general", content: "stay" });

  await assert.rejects(
    () => workspaces.startOrResumeAccountDeletion._handler(staleCtx, {}),
    /RECENT_AUTH_REQUIRED/
  );

  // Stage 1 persists job and purges only owned data
  const s1 = await workspaces.startOrResumeAccountDeletion._handler(freshCtx, {});
  assert.equal(s1.status, "convex_deleted");
  assert.equal(await db.get(ownedWs), null);
  assert.ok(await db.get(otherWs), "Unrelated workspace must survive");

  // Simulated WorkOS interruption
  const failed = await workspaces.completeAccountDeletionJob._handler(freshCtx, {
    authProviderDeleted: false,
    errorMessage: "temporary timeout",
  });
  assert.equal(failed.status, "failed");

  // Retry succeeds idempotently to completed
  const retryS1 = await workspaces.startOrResumeAccountDeletion._handler(freshCtx, {});
  assert.equal(retryS1.status, "convex_deleted");
  const done = await workspaces.completeAccountDeletionJob._handler(freshCtx, {
    authProviderDeleted: true,
  });
  assert.equal(done.status, "completed");
});

test("Fix #9: sealed verification cookie and resend cooldowns", () => {
  process.env.WORKOS_COOKIE_PASSWORD = "a".repeat(40);
  workosAuthServer.resetResendCooldownsForTest();

  const token = workosAuthServer.sealPendingVerificationPayload({
    userId: "user_pending_123",
    exp: Date.now() + 60_000,
  });
  const decoded = workosAuthServer.unsealPendingVerificationPayload(token);
  assert.equal(decoded?.userId, "user_pending_123");
  assert.equal(workosAuthServer.unsealPendingVerificationPayload(token + "x"), null);

  const expired = workosAuthServer.sealPendingVerificationPayload({
    userId: "user_pending_123",
    exp: Date.now() - 1000,
  });
  assert.equal(workosAuthServer.unsealPendingVerificationPayload(expired), null);

  // Recipient and client cooldowns block duplicate sends within window
  const now = 1_000_000;
  assert.equal(workosAuthServer.consumeResendCooldown("user_1", "1.2.3.4", 60_000, now), true);
  assert.equal(workosAuthServer.consumeResendCooldown("user_1", "5.6.7.8", 60_000, now + 5_000), false);
  assert.equal(workosAuthServer.consumeResendCooldown("user_2", "1.2.3.4", 60_000, now + 5_000), false);
  assert.equal(workosAuthServer.consumeResendCooldown("user_1", "1.2.3.4", 60_000, now + 61_000), true);
});

test("Fix #10: AI concurrency/budget caps, input limits, output validation, and sanitized logs", async () => {
  process.env.OPENROUTER_API_KEY = "sk-or-test-key";
  const { db, storage } = makeFakeDb();
  const ctx = makeCtx(db, storage, {
    subject: "user_ai",
    email: "ai@example.com",
    emailVerified: true,
  });
  const wsId = await db.insert("workspaces", {
    name: "AI WS",
    owner_user_id: "user_ai",
    owner_email: "ai@example.com",
    created_at: 1,
  });

  // Two concurrent slots allowed; third rejected
  const slot1 = await aiSettings.resolveAndConsumeAiExecution._handler(ctx, {
    workspace_id: wsId,
    creditCost: 1,
  });
  const slot2 = await aiSettings.resolveAndConsumeAiExecution._handler(ctx, {
    workspace_id: wsId,
    creditCost: 1,
  });
  await assert.rejects(
    () =>
      aiSettings.resolveAndConsumeAiExecution._handler(ctx, {
        workspace_id: wsId,
        creditCost: 1,
      }),
    /concurrent/i
  );

  // Release restores capacity
  await aiSettings.releaseAiExecutionSlot._handler(ctx, {
    userScopeKey: slot1.userScopeKey,
    releaseGlobal: slot1.globalSlotAcquired,
  });
  const slot3 = await aiSettings.resolveAndConsumeAiExecution._handler(ctx, {
    workspace_id: wsId,
    creditCost: 1,
  });
  await aiSettings.releaseAiExecutionSlot._handler(ctx, {
    userScopeKey: slot2.userScopeKey,
    releaseGlobal: slot2.globalSlotAcquired,
  });
  await aiSettings.releaseAiExecutionSlot._handler(ctx, {
    userScopeKey: slot3.userScopeKey,
    releaseGlobal: slot3.globalSlotAcquired,
  });

  assert.throws(() => aiValidation.assertAiInputWithinLimit("Prompt", "a".repeat(40_000)));
  assert.throws(() => aiValidation.validateFitScoreOutput({ score: 150, rationale: "bad" }));
  assert.throws(() => aiValidation.validateSopOutlineOutput({ sections: [] }));
  assert.throws(() => aiValidation.validateSopCritiqueOutput({ overall_score: -5 }));
  assert.throws(() => aiValidation.validateFacultyAlignmentOutput({ suggestions: [] }));
  assert.equal(aiValidation.sanitizeProviderErrorClass(429), "rate_limit");
  assert.deepEqual(aiValidation.validateFitScoreOutput({ score: 88.4, rationale: "Strong match" }), {
    score: 88,
    rationale: "Strong match",
  });
});

test("Fix #11 & #12: catalog crawl caps and read-only CI / pinned promotion contracts", () => {
  const catalogRoute = fs.readFileSync(
    path.join(rootDir, "app/api/university-catalogs/route.ts"),
    "utf8"
  );
  assert.match(catalogRoute, /withAuth\(\)/);
  assert.match(catalogRoute, /MAX_GLOBAL_CRAWLS/);
  assert.match(catalogRoute, /MAX_USER_CRAWLS/);
  assert.match(catalogRoute, /catalogInFlight/);
  assert.match(catalogRoute, /subjectInFlight/);
  assert.match(catalogRoute, /async function getSubjectCoalesced[\s\S]*acquireCrawlSlot\(userId\)/);

  const ciYml = fs.readFileSync(path.join(rootDir, ".github/workflows/ci.yml"), "utf8");
  assert.match(ciYml, /contents:\s*read/);
  assert.match(ciYml, /persist-credentials:\s*false/);
  assert.match(ciYml, /fixes6to12\.test\.mjs/);

  const promoteYml = fs.readFileSync(path.join(rootDir, ".github/workflows/promote.yml"), "utf8");
  assert.match(promoteYml, /verify:[\s\S]*permissions:\s*\n\s*contents:\s*read/);
  assert.match(promoteYml, /persist-credentials:\s*false/);
  assert.match(promoteYml, /CURRENT_DEV_SHA.*!=.*VERIFIED_SHA/);
  const promoteJobSection = promoteYml.slice(promoteYml.indexOf("  promote:"));
  assert.ok(!promoteJobSection.includes("actions/checkout"), "Privileged promote job must not checkout branch code");
});
