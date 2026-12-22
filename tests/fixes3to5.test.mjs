import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const convexDir = path.resolve(import.meta.dirname, "../convex");
const serverStubSource = `
export const query = (def) => ({ _handler: def.handler, _args: def.args });
export const mutation = (def) => ({ _handler: def.handler, _args: def.args });
export const action = (def) => ({ _handler: def.handler, _args: def.args });
export const internalQuery = (def) => ({ _handler: def.handler, _args: def.args });
export const internalMutation = (def) => ({ _handler: def.handler, _args: def.args });
export const internalAction = (def) => ({ _handler: def.handler, _args: def.args });
export const httpAction = (handler) => ({ _handler: handler });
`;
const apiStubSource = `
function makeNs(prefix) {
  return new Proxy({}, {
    get(_, fnName) {
      return prefix + ":" + String(fnName);
    },
  });
}
export const api = new Proxy({}, { get: (_, ns) => makeNs("api:" + String(ns)) });
export const internal = new Proxy({}, { get: (_, ns) => makeNs("internal:" + String(ns)) });
`;

const serverUrl = pathToFileURL(path.resolve(convexDir, "../node_modules/convex/dist/esm/server/index.js")).href;
const wrappedServerSource = `
export * from ${JSON.stringify(serverUrl)};
import { httpRouter as realHttpRouter } from ${JSON.stringify(serverUrl)};
export const __capturedHttpRoutes = [];
export function httpRouter() {
  const r = realHttpRouter();
  const origRoute = r.route.bind(r);
  r.route = (def) => {
    __capturedHttpRoutes.push(def);
    return origRoute(def);
  };
  return r;
}
`;
const wrappedServerUrl = "data:text/javascript," + encodeURIComponent(wrappedServerSource);

const loaderSource = `
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const CONVEX_DIR = ${JSON.stringify(convexDir)};
const SERVER_STUB_URL = ${JSON.stringify("data:text/javascript," + encodeURIComponent(serverStubSource))};
const API_STUB_URL = ${JSON.stringify("data:text/javascript," + encodeURIComponent(apiStubSource))};
const WRAPPED_CONVEX_SERVER_URL = ${JSON.stringify(wrappedServerUrl)};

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
  if (specifier === "convex/server") {
    return {
      url: WRAPPED_CONVEX_SERVER_URL,
      shortCircuit: true,
    };
  }
  return nextResolve(specifier, context);
}
`;

register(`data:text/javascript,${encodeURIComponent(loaderSource)}`);

const [
  authHelpers,
  documents,
  programs,
  workspaces,
  persons,
  gradApplications,
  opportunities,
  applications,
  sopDrafts,
  testPreps,
  migrations,
  recommenderPortal,
  ingestion,
  _httpMod,
  convexServerMod,
] = await Promise.all([
  import("../convex/authHelpers.ts"),
  import("../convex/documents.ts"),
  import("../convex/programs.ts"),
  import("../convex/workspaces.ts"),
  import("../convex/persons.ts"),
  import("../convex/gradApplications.ts"),
  import("../convex/opportunities.ts"),
  import("../convex/applications.ts"),
  import("../convex/sopDrafts.ts"),
  import("../convex/testPreps.ts"),
  import("../convex/migrations.ts"),
  import("../convex/recommenderPortal.ts"),
  import("../convex/ingestion.ts"),
  import("../convex/http.ts"),
  import("convex/server"),
]);

function getHttpRoute(routePath, method) {
  const match = convexServerMod.__capturedHttpRoutes.find(
    (r) => r.path === routePath && r.method === method
  );
  if (!match) throw new Error(`HTTP route ${method} ${routePath} not registered`);
  return match.handler._handler;
}
// Direct lightweight test harness with in-memory DB & Blob storage
function createHarness() {
  const tables = new Map();
  const blobs = new Map();
  let seq = 0;
  let blobSeq = 0;

  function ensureTable(name) {
    if (!tables.has(name)) tables.set(name, new Map());
    return tables.get(name);
  }

  function makeQueryChain(rows) {
    let orderDir = null;
    const exec = () => {
      const copy = rows.map((r) => structuredClone(r));
      return orderDir === "desc" ? copy.reverse() : copy;
    };
    return {
      withIndex(_name, cb) {
        if (!cb) return makeQueryChain(rows);
        const eqFilters = [];
        const qBuilder = {
          eq(field, value) {
            eqFilters.push([field, value]);
            return qBuilder;
          },
        };
        cb(qBuilder);
        const filtered = rows.filter((row) =>
          eqFilters.every(([field, val]) => row[field] === val)
        );
        return makeQueryChain(filtered);
      },
      order(dir) {
        orderDir = dir;
        return this;
      },
      async collect() {
        return exec();
      },
      async first() {
        return exec()[0] ?? null;
      },
      async unique() {
        const list = exec();
        if (list.length > 1) throw new Error("Expected unique record");
        return list[0] ?? null;
      },
      async take(n) {
        return exec().slice(0, n);
      },
    };
  }

  const db = {
    query(tableName) {
      const map = ensureTable(tableName);
      return makeQueryChain(Array.from(map.values()));
    },
    async get(id) {
      if (!id) return null;
      for (const map of tables.values()) {
        if (map.has(id)) return structuredClone(map.get(id));
      }
      return null;
    },
    async insert(tableName, doc) {
      const map = ensureTable(tableName);
      const id = `${tableName}:${++seq}`;
      map.set(id, { ...structuredClone(doc), _id: id, _creationTime: Date.now() });
      return id;
    },
    async patch(id, patch) {
      for (const map of tables.values()) {
        if (map.has(id)) {
          const current = map.get(id);
          const next = { ...current };
          for (const [k, v] of Object.entries(patch)) {
            if (v === undefined) delete next[k];
            else next[k] = structuredClone(v);
          }
          map.set(id, next);
          return;
        }
      }
      throw new Error(`Document ${id} not found for patch`);
    },
    async delete(id) {
      for (const map of tables.values()) {
        if (map.delete(id)) return;
      }
    },
    normalizeId(tableName, id) {
      if (typeof id !== "string" || !id.startsWith(`${tableName}:`)) return null;
      return id;
    },
  };

  const storage = {
    async generateUploadUrl() {
      throw new Error("Direct Convex generateUploadUrl must not be used");
    },
    async store(blob) {
      const id = `_storage:${++blobSeq}`;
      const buf = Buffer.from(await blob.arrayBuffer());
      blobs.set(id, { buffer: buf, type: blob.type || "application/octet-stream" });
      return id;
    },
    async get(id) {
      const entry = blobs.get(id);
      if (!entry) return null;
      return new Blob([entry.buffer], { type: entry.type });
    },
    async getUrl(id) {
      return blobs.has(id) ? `https://raw.storage.test/${id}` : null;
    },
    async delete(id) {
      blobs.delete(id);
    },
  };

  function makeCtx(identity = null) {
    const ctx = {
      db,
      storage,
      auth: {
        async getUserIdentity() {
          return identity;
        },
      },
      scheduler: {
        async runAfter() {
          return "sched:1";
        },
        async runAt() {
          return "sched:2";
        },
      },
      async runQuery(fnRef, args) {
        const [, ns, fn] = String(fnRef).split(":");
        const targetMod = {
          documents,
          recommenderPortal,
          workspaces,
        }[ns];
        return await targetMod[fn]._handler(ctx, args);
      },
      async runMutation(fnRef, args) {
        const [, ns, fn] = String(fnRef).split(":");
        const targetMod = {
          documents,
          recommenderPortal,
          workspaces,
        }[ns];
        return await targetMod[fn]._handler(ctx, args);
      },
    };
    return ctx;
  }

  return { db, storage, blobs, tables, makeCtx };
}

async function seedWorkspaceUser(h, subject, email, name = "User") {
  const ctx = h.makeCtx({ subject, email, emailVerified: true, name });
  const result = await workspaces.ensurePersonalWorkspace._handler(ctx, {});
  const workspaceId = typeof result === "string" ? result : result.workspaceId;
  return { ctx, workspaceId, subject, email };
}

async function serverUploadViaTicket(h, ctx, workspaceId, content = "hello pdf", mime = "application/pdf") {
  process.env.CONVEX_SITE_URL = "https://site.test";
  const uploadUrl = await documents.generateUploadUrl._handler(ctx, { workspace_id: workspaceId });
  const parsed = new URL(uploadUrl);
  assert.equal(parsed.pathname, "/documents/upload");
  const ticket = parsed.searchParams.get("ticket");
  assert.ok(ticket && ticket.length >= 20);

  const sysCtx = h.makeCtx(null);
  const claimed = await documents.claimUploadTicket._handler(sysCtx, { ticket });
  const storageId = await h.storage.store(new Blob([content], { type: mime }));
  await documents.recordUploadOwnership._handler(sysCtx, {
    ticketId: claimed.ticketId,
    workspace_id: claimed.workspace_id,
    uploaded_by: claimed.uploaded_by,
    storage_id: storageId,
  });
  return { storageId, ticket, uploadUrl };
}

test("Fix #3: server-recorded upload ownership, destination validation, and shared blob deletion", async () => {
  const h = createHarness();
  const alice = await seedWorkspaceUser(h, "sub:alice", "alice@example.test", "Alice");
  const bob = await seedWorkspaceUser(h, "sub:bob", "bob@example.test", "Bob");

  // Create Alice's org & program and Bob's org & program
  const aliceOrgId = await h.db.insert("organizations", {
    workspace_id: alice.workspaceId,
    name: "Alice Univ",
    type: "university",
    website: "https://alice.edu",
  });
  const bobOrgId = await h.db.insert("organizations", {
    workspace_id: bob.workspaceId,
    name: "Bob Univ",
    type: "university",
    website: "https://bob.edu",
  });
  const aliceProgId = await programs.create._handler(alice.ctx, {
    workspace_id: alice.workspaceId,
    university: "Alice Univ",
    department: "CS",
    degree_type: "MS",
    organization_id: aliceOrgId,
    funding_type: "funded_assistantship",
    application_deadline: Date.now() + 86400000,
    website: "https://alice.edu/cs",
    tier: "reach",
  });
  const bobProgId = await programs.create._handler(bob.ctx, {
    workspace_id: bob.workspaceId,
    university: "Bob Univ",
    department: "EE",
    degree_type: "PhD",
    organization_id: bobOrgId,
    funding_type: "funded_assistantship",
    application_deadline: Date.now() + 86400000,
    website: "https://bob.edu/ee",
    tier: "match",
  });

  // 1. Ticket reuse fails
  const up1 = await serverUploadViaTicket(h, alice.ctx, alice.workspaceId, "alice-cv");
  await assert.rejects(
    documents.claimUploadTicket._handler(h.makeCtx(null), { ticket: up1.ticket }),
    /already been used/
  );

  // 2. Arbitrary or cross-workspace storage_id cannot be attached via saveDocument, processImage, or importWorkspaceData
  const orphanBlobId = await h.storage.store(new Blob(["rogue"], { type: "application/pdf" }));
  await assert.rejects(
    documents.saveDocument._handler(bob.ctx, {
      workspace_id: bob.workspaceId,
      type: "cv",
      target_type: "master_template",
      storage_id: orphanBlobId,
    }),
    /upload grant not found/
  );
  await assert.rejects(
    documents.saveDocument._handler(bob.ctx, {
      workspace_id: bob.workspaceId,
      type: "cv",
      target_type: "master_template",
      storage_id: up1.storageId,
    }),
    /belongs to a different workspace/
  );
  await assert.rejects(
    documents.verifyWorkspaceStorageAccess._handler(bob.ctx, {
      workspace_id: bob.workspaceId,
      storage_id: up1.storageId,
    }),
    /belongs to a different workspace/
  );
  await assert.rejects(
    workspaces.importWorkspaceData._handler(bob.ctx, {
      workspaceId: bob.workspaceId,
      payload: { documents: [{ _id: "old:1", type: "cv", target_type: "master_template", version: 1, created_at: 1, file_url: "https://x" }] },
      reloadedBlobs: [{ old_doc_id: "old:1", storage_id: up1.storageId }],
    }),
    /belongs to a different workspace/
  );

  // 3. Destination validation in saveDocument and cloneMasterTemplate
  const bobUp = await serverUploadViaTicket(h, bob.ctx, bob.workspaceId, "bob-sop");
  await assert.rejects(
    documents.saveDocument._handler(bob.ctx, {
      workspace_id: bob.workspaceId,
      type: "sop",
      target_type: "program",
      target_id: aliceProgId,
      storage_id: bobUp.storageId,
    }),
    /does not belong to this workspace/
  );
  await assert.rejects(
    documents.saveDocument._handler(bob.ctx, {
      workspace_id: bob.workspaceId,
      type: "sop",
      target_type: "master_template",
      target_id: bobProgId,
      storage_id: bobUp.storageId,
    }),
    /cannot specify a target_id/
  );

  const aliceMasterDocId = await documents.saveDocument._handler(alice.ctx, {
    workspace_id: alice.workspaceId,
    type: "cv",
    target_type: "master_template",
    storage_id: up1.storageId,
  });
  await assert.rejects(
    documents.cloneMasterTemplate._handler(alice.ctx, {
      workspace_id: alice.workspaceId,
      master_document_id: aliceMasterDocId,
      target_type: "program",
      target_id: bobProgId,
    }),
    /does not belong to this workspace/
  );

  // 4. Shared blob deletion preserves blob until the last reference across ANY workspace is removed
  const aliceProgDocId = await documents.cloneMasterTemplate._handler(alice.ctx, {
    workspace_id: alice.workspaceId,
    master_document_id: aliceMasterDocId,
    target_type: "program",
    target_id: aliceProgId,
  });
  await programs.remove._handler(alice.ctx, { id: aliceProgId, workspace_id: alice.workspaceId });
  assert.ok(h.blobs.has(up1.storageId), "Master template still references blob after program deletion");
  assert.equal(await h.db.get(aliceProgDocId), null);

  // Simulate legacy cross-workspace shared storage_id reference and verify purge does NOT delete Bob's blob
  const crossRefDocId = await h.db.insert("documents", {
    workspace_id: bob.workspaceId,
    type: "cv",
    target_type: "master_template",
    storage_id: up1.storageId,
    file_url: "https://raw.storage.test/" + up1.storageId,
    version: 1,
    created_at: Date.now(),
  });
  await documents.deleteDocument._handler(alice.ctx, {
    id: aliceMasterDocId,
    workspace_id: alice.workspaceId,
  });
  assert.ok(h.blobs.has(up1.storageId), "Blob must survive while another workspace references storage_id");

  await documents.deleteDocument._handler(bob.ctx, {
    id: crossRefDocId,
    workspace_id: bob.workspaceId,
  });
  assert.ok(!h.blobs.has(up1.storageId), "Blob should be deleted once globally unreferenced");
});

test("Fix #4: unowned row denial, cross-workspace link validation, and provenance-checked legacy migration", async () => {
  const h = createHarness();
  const alice = await seedWorkspaceUser(h, "sub:alice2", "alice2@example.test", "Alice");
  const bob = await seedWorkspaceUser(h, "sub:bob2", "bob2@example.test", "Bob");

  // Unowned row is denied even if explicit workspace_id is supplied
  const unownedNoteId = await h.db.insert("notes", {
    track: "masters",
    type: "general_log",
    content: "legacy note",
  });
  await assert.rejects(
    authHelpers.resolveDocumentWorkspace(
      alice.ctx,
      undefined,
      alice.workspaceId,
      "viewer"
    ),
    /missing workspace ownership/
  );
  const unownedDoc = await h.db.get(unownedNoteId);
  assert.equal(unownedDoc.workspace_id, undefined);

  // Cross-workspace entity linking rejections
  const aliceOrgId = await h.db.insert("organizations", {
    workspace_id: alice.workspaceId,
    name: "A Corp",
    type: "company",
    website: "https://a.test",
  });
  const bobOrgId = await h.db.insert("organizations", {
    workspace_id: bob.workspaceId,
    name: "B Univ",
    type: "university",
    website: "https://b.test",
  });
  const bobProgId = await programs.create._handler(bob.ctx, {
    workspace_id: bob.workspaceId,
    university: "B Univ",
    department: "CS",
    degree_type: "MS",
    organization_id: bobOrgId,
    funding_type: "self_funded",
    application_deadline: Date.now() + 86400000,
    website: "https://b.test/cs",
    tier: "safety",
  });
  const bobPersonId = await persons.create._handler(bob.ctx, {
    workspace_id: bob.workspaceId,
    name: "Prof Bob",
    role: "recommender",
    organization_id: bobOrgId,
    email: "profbob@b.test",
    relationship_type: "existing_mentor",
    notes: "",
  });

  await assert.rejects(
    persons.create._handler(alice.ctx, {
      workspace_id: alice.workspaceId,
      name: "Alice Contact",
      role: "professor_pi",
      organization_id: aliceOrgId,
      email: "c@a.test",
      relationship_type: "cold",
      notes: "",
      linked_program_ids: [bobProgId],
    }),
    /does not belong to this workspace/
  );
  await assert.rejects(
    opportunities.create._handler(alice.ctx, {
      workspace_id: alice.workspaceId,
      organization_id: aliceOrgId,
      title: "SWE",
      type: "internship",
      url: "https://a.test/swe",
      location: "Remote",
      requirements_summary: "",
      extracted_keywords: [],
      ingestion_method: "manual_paste",
      primary_contact_id: bobPersonId,
    }),
    /does not belong to this workspace/
  );
  await assert.rejects(
    sopDrafts.createDraft._handler(alice.ctx, {
      workspace_id: alice.workspaceId,
      title: "Draft",
      essay_type: "SoP",
      target_faculty_ids: [bobPersonId],
    }),
    /does not belong to this workspace/
  );
  const aliceGradAppId = await h.db.insert("grad_applications", {
    workspace_id: alice.workspaceId,
    program_id: bobProgId, // intentionally mismatched to verify getPipeline skips it and update rejects cross-ws LOR
    status: "shortlisted",
    required_docs_checklist: [],
    lor_status: [],
  });
  assert.equal((await gradApplications.getPipeline._handler(alice.ctx, { workspace_id: alice.workspaceId })).length, 0);
  await assert.rejects(
    gradApplications.update._handler(alice.ctx, {
      id: aliceGradAppId,
      workspace_id: alice.workspaceId,
      lor_status: [{ recommender_id: bobPersonId, status: "requested" }],
    }),
    /does not belong to this workspace/
  );
  const aliceTpId = await testPreps.saveTestPrep._handler(alice.ctx, {
    workspace_id: alice.workspaceId,
    test_type: "GRE",
    target_date: Date.now() + 86400000,
    score_target: "330",
  });
  await assert.rejects(
    testPreps.toggleScoreSent._handler(alice.ctx, {
      testPrepId: aliceTpId,
      programId: bobProgId,
      workspace_id: alice.workspaceId,
    }),
    /does not belong to this workspace/
  );

  // Legacy migration safety checks
  const sysCtx = h.makeCtx(null);
  // Multiple workspaces + unowned ambiguous row -> rejected
  await assert.rejects(
    migrations.assignLegacyData._handler(sysCtx, { ownerEmail: "alice2@example.test" }),
    /Ambiguous legacy ownership/
  );
  // Unowned row referencing Bob's org while assigning to Alice -> rejected
  await h.db.insert("persons", {
    name: "Legacy Linked Person",
    role: "recruiter",
    organization_id: bobOrgId,
    email: "legacy@b.test",
    relationship_type: "cold",
    notes: "",
  });
  await assert.rejects(
    migrations.assignLegacyData._handler(sysCtx, { ownerEmail: "alice2@example.test" }),
    /belongs to workspace/
  );
});

test("Fix #5: explicit per-recipient document sharing and immediate revocation of served files", async () => {
  const h = createHarness();
  const alice = await seedWorkspaceUser(h, "sub:alice3", "alice3@example.test", "Alice");

  const orgId = await h.db.insert("organizations", {
    workspace_id: alice.workspaceId,
    name: "MIT",
    type: "university",
    website: "https://mit.edu",
  });
  const profA = await persons.create._handler(alice.ctx, {
    workspace_id: alice.workspaceId,
    name: "Prof Alpha",
    role: "recommender",
    organization_id: orgId,
    email: "alpha@mit.edu",
    relationship_type: "existing_mentor",
    notes: "",
  });
  const profB = await persons.create._handler(alice.ctx, {
    workspace_id: alice.workspaceId,
    name: "Prof Beta",
    role: "recommender",
    organization_id: orgId,
    email: "beta@mit.edu",
    relationship_type: "existing_mentor",
    notes: "",
  });

  // Upload two master templates (v1 CV, v2 CV) & a master SOP — none shared by default!
  const cv1Up = await serverUploadViaTicket(h, alice.ctx, alice.workspaceId, "cv-v1-bytes");
  const cv2Up = await serverUploadViaTicket(h, alice.ctx, alice.workspaceId, "cv-v2-bytes");
  const sopUp = await serverUploadViaTicket(h, alice.ctx, alice.workspaceId, "sop-v1-bytes");

  const cv1Id = await documents.saveDocument._handler(alice.ctx, {
    workspace_id: alice.workspaceId,
    type: "cv",
    target_type: "master_template",
    storage_id: cv1Up.storageId,
  });
  const cv2Id = await documents.saveDocument._handler(alice.ctx, {
    workspace_id: alice.workspaceId,
    type: "cv",
    target_type: "master_template",
    storage_id: cv2Up.storageId,
  });
  await documents.saveDocument._handler(alice.ctx, {
    workspace_id: alice.workspaceId,
    type: "sop",
    target_type: "master_template",
    storage_id: sopUp.storageId,
  });

  const tokenA = await recommenderPortal.generatePortalToken._handler(alice.ctx, {
    person_id: profA,
    workspace_id: alice.workspaceId,
  });
  const tokenB = await recommenderPortal.generatePortalToken._handler(alice.ctx, {
    person_id: profB,
    workspace_id: alice.workspaceId,
  });

  // 1. Default portal must expose ZERO documents
  const pubCtx = h.makeCtx(null);
  const initialPortalA = await recommenderPortal.getPortalData._handler(pubCtx, { token: tokenA });
  assert.equal(initialPortalA.valid, true);
  assert.equal(initialPortalA.documents.length, 0);

  // 2. Explicit share of ONLY cv1Id to profA
  await recommenderPortal.toggleDocumentSharing._handler(alice.ctx, {
    document_id: cv1Id,
    recommender_id: profA,
    workspace_id: alice.workspaceId,
    shared: true,
  });

  const afterShareA = await recommenderPortal.getPortalData._handler(pubCtx, { token: tokenA });
  const afterShareB = await recommenderPortal.getPortalData._handler(pubCtx, { token: tokenB });
  assert.equal(afterShareA.documents.length, 1);
  assert.equal(afterShareA.documents[0]._id, cv1Id);
  assert.equal(afterShareB.documents.length, 0, "Sharing with Prof A must not expose docs to Prof B");

  // Shared URL must route through revocable /portal/document endpoint, NOT raw storage URL
  const sharedUrl = new URL(afterShareA.documents[0].file_url);
  assert.equal(sharedUrl.pathname, "/portal/document");
  assert.ok(!afterShareA.documents[0].file_url.includes("raw.storage.test"));
  const savedDocId = sharedUrl.searchParams.get("documentId");
  const savedToken = sharedUrl.searchParams.get("token");

  // 3. Saved URL works while shared and unauthorized for unshared v2 or profB
  const authOk = await recommenderPortal.authorizePortalDocumentDownload._handler(pubCtx, {
    token: savedToken,
    documentId: savedDocId,
  });
  assert.equal(authOk.authorized, true);
  assert.equal(authOk.storage_id, cv1Up.storageId);

  const authUnsharedV2 = await recommenderPortal.authorizePortalDocumentDownload._handler(pubCtx, {
    token: savedToken,
    documentId: cv2Id,
  });
  assert.equal(authUnsharedV2.authorized, false);
  assert.equal(authUnsharedV2.status, 403);

  const authProfBAttempt = await recommenderPortal.authorizePortalDocumentDownload._handler(pubCtx, {
    token: tokenB,
    documentId: savedDocId,
  });
  assert.equal(authProfBAttempt.authorized, false);
  assert.equal(authProfBAttempt.status, 403);

  // 4. Revoke sharing -> saved URL immediately returns 403
  await recommenderPortal.toggleDocumentSharing._handler(alice.ctx, {
    document_id: cv1Id,
    recommender_id: profA,
    workspace_id: alice.workspaceId,
    shared: false,
  });
  const authAfterRevoke = await recommenderPortal.authorizePortalDocumentDownload._handler(pubCtx, {
    token: savedToken,
    documentId: savedDocId,
  });
  assert.equal(authAfterRevoke.authorized, false);
  assert.equal(authAfterRevoke.status, 403);

  // Re-share then test HTTP /portal/document & /documents/upload end-to-end
  await recommenderPortal.toggleDocumentSharing._handler(alice.ctx, {
    document_id: cv1Id,
    recommender_id: profA,
    workspace_id: alice.workspaceId,
    shared: true,
  });

  const uploadHandler = getHttpRoute("/documents/upload", "POST");
  const portalDocHandler = getHttpRoute("/portal/document", "GET");

  const uploadUrlRes = await documents.generateUploadUrl._handler(alice.ctx, {
    workspace_id: alice.workspaceId,
  });
  const httpUploadOk = await uploadHandler(
    pubCtx,
    new Request(uploadUrlRes, { method: "POST", body: new Blob(["pdf-http-bytes"], { type: "application/pdf" }) })
  );
  assert.equal(httpUploadOk.status, 200);
  const { storageId: httpStorageId } = await httpUploadOk.json();
  assert.ok(httpStorageId);
  const httpUploadReplay = await uploadHandler(
    pubCtx,
    new Request(uploadUrlRes, { method: "POST", body: new Blob(["replay"], { type: "application/pdf" }) })
  );
  assert.equal(httpUploadReplay.status, 403);

  const portalDownloadOk = await portalDocHandler(
    pubCtx,
    new Request(afterShareA.documents[0].file_url, { method: "GET" })
  );
  assert.equal(portalDownloadOk.status, 200);
  assert.equal(await portalDownloadOk.text(), "cv-v1-bytes");
  assert.ok((portalDownloadOk.headers.get("Cache-Control") || "").includes("no-store"));

  await recommenderPortal.toggleDocumentSharing._handler(alice.ctx, {
    document_id: cv1Id,
    recommender_id: profA,
    workspace_id: alice.workspaceId,
    shared: false,
  });
  const portalDownloadRevoked = await portalDocHandler(
    pubCtx,
    new Request(afterShareA.documents[0].file_url, { method: "GET" })
  );
  assert.equal(portalDownloadRevoked.status, 403);

  await recommenderPortal.toggleDocumentSharing._handler(alice.ctx, {
    document_id: cv1Id,
    recommender_id: profA,
    workspace_id: alice.workspaceId,
    shared: true,
  });
  await recommenderPortal.togglePortalAccess._handler(alice.ctx, {
    person_id: profA,
    workspace_id: alice.workspaceId,
    enabled: false,
  });
  const authAfterPortalOff = await recommenderPortal.authorizePortalDocumentDownload._handler(pubCtx, {
    token: savedToken,
    documentId: savedDocId,
  });
  assert.equal(authAfterPortalOff.authorized, false);
  assert.equal(authAfterPortalOff.status, 401);
  const portalDownloadDisabled = await portalDocHandler(
    pubCtx,
    new Request(afterShareA.documents[0].file_url, { method: "GET" })
  );
  assert.equal(portalDownloadDisabled.status, 401);
});
