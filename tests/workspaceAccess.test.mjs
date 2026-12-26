import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// Resolve Convex's bundler-style imports when running the handlers directly in Node.
const loader = registerHooks({
  resolve(specifier, context, next) {
    if (["./_generated/server", "./_generated/api"].includes(specifier)) return next(specifier + ".js", context);
    if (
      [
        "./authHelpers",
        "./contactFields",
        "./documentHelpers",
        "./piiScrub",
        "./tokenHelpers",
      ].includes(specifier)
    ) {
      return next(specifier + ".ts", context);
    }
    return next(specifier, context);
  },
});
const ws = await import("../convex/workspaces.ts");
const { resolveTargetWorkspace } = await import("../convex/authHelpers.ts");
const portal = await import("../convex/recommenderPortal.ts");
const contacts = await import("../convex/persons.ts");
loader.deregister();

function fixture() {
  const tables = new Map();
  const rows = new Map();
  let serial = 0;
  const db = {
    get: (id) => rows.get(id) ?? null,
    insert(table, fields) {
      const id = table + ++serial;
      if (!tables.has(table)) tables.set(table, new Set());
      tables.get(table).add(id);
      rows.set(id, { ...fields, _id: id });
      return id;
    },
    patch(id, fields) {
      assert.ok(rows.has(id));
      Object.assign(rows.get(id), fields);
    },
    delete: (id) => rows.delete(id),
    query(table) {
      const predicates = [];
      const query = {
        withIndex(_name, build) {
          const range = { eq(field, value) { predicates.push([field, value]); return range; } };
          build(range);
          return query;
        },
        collect() {
          return Array.from(tables.get(table) ?? [], (id) => rows.get(id))
            .filter(row => row && predicates.every(([field, value]) => row[field] === value));
        },
        order: () => query,
        take: count => query.collect().slice(0, count),
        unique() {
          const matches = query.collect();
          assert.ok(matches.length <= 1);
          return matches[0] ?? null;
        },
        first: () => query.collect()[0] ?? null,
      };
      return query;
    },
  };
  function account(subject, email, emailVerified = true) {
    return { db, auth: { getUserIdentity: () => ({ subject, email, emailVerified }) } };
  }
  return { db, account };
}

const initialize = async (ctx) => (await ws.ensurePersonalWorkspace._handler(ctx, {})).workspaceId;
const access = (ctx, workspaceId) => ws.getWorkspaceAccessDetails._handler(ctx, { workspaceId });

test("reassigned email cannot inherit ownership, including during account deletion", async () => {
  const { db, account } = fixture();
  const original = account("original", "shared@example.test");
  const replacement = account("replacement", "shared@example.test");
  const first = await initialize(original);
  await assert.rejects(resolveTargetWorkspace(replacement, undefined, "owner"), /not initialized/);
  const second = await initialize(replacement);
  assert.notEqual(first, second);
  db.insert("workspace_members", { workspace_id: first, role: "owner", status: "active", user_id: "replacement" });
  assert.deepEqual((await ws.listAccessibleWorkspaces._handler(replacement, {})).map(w => w._id), [second]);
  for (const operation of [ws.getWorkspaceAccessDetails, ws.exportWorkspaceData, ws.deleteOwnedWorkspace]) {
    await assert.rejects(operation._handler(replacement, { workspaceId: first }), /Access denied/);
  }
  const renamed = account("original", "new@example.test");
  assert.equal(await initialize(renamed), first);
  assert.equal((await access(renamed, first)).callerRole, "owner");
  await ws.deleteOwnedWorkspace._handler(replacement, { workspaceId: second, deleteAccount: true });
  assert.ok(db.get(first));
  assert.equal(db.get(second), null);
  assert.equal(db.query("workspace_members").collect().filter(m => m.user_id === "original").length, 1);
});

test("only a verified address can redeem a current invitation, once", async () => {
  const { db, account } = fixture();
  const owner = account("owner", "owner@example.test");
  const workspaceId = await initialize(owner);
  const email = "member@example.test";
  const invite = () => ws.addOrUpdateWhitelistMember._handler(owner, { workspaceId, email, role: "viewer" });
  const memberId = await invite();
  for (const claim of [false, null, "true"]) {
    const unverified = account("member", email, claim);
    await initialize(unverified);
    await assert.rejects(access(unverified, workspaceId), /Access denied/);
  }
  const member = account("member", email);
  for (const expiry of [undefined, Date.now() - 1]) {
    db.patch(memberId, { invite_expires_at: expiry });
    await initialize(member);
    await assert.rejects(access(member, workspaceId), /Access denied/);
  }
  assert.equal(await invite(), memberId);
  await initialize(member);
  assert.equal((await access(member, workspaceId)).callerRole, "viewer");
  assert.equal((await access(account("member", "changed@example.test"), workspaceId)).callerRole, "viewer");
  const other = account("other", email);
  await initialize(other);
  await assert.rejects(access(other, workspaceId), /Access denied/);
  await ws.revokeWhitelistMember._handler(owner, { workspaceId, memberId });
  await initialize(member);
  await assert.rejects(access(member, workspaceId), /Access denied/);
  await invite();
  await initialize(other);
  await assert.rejects(access(other, workspaceId), /Access denied/);
  assert.equal((await access(member, workspaceId)).callerRole, "viewer");
});

test("portal credentials stay private through issuance, rotation, revocation, expiry and restore", async () => {
  const { db, account } = fixture();
  const owner = account("owner", "owner@example.test");
  const workspaceId = await initialize(owner);
  const viewer = account("viewer", "viewer@example.test");
  db.insert("workspace_members", { workspace_id: workspaceId, role: "viewer", user_id: "viewer", status: "active" });
  const org = db.insert("organizations", { workspace_id: workspaceId, name: "University", type: "university" });
  const person_id = db.insert("persons", {
    workspace_id: workspaceId, organization_id: org, name: "Professor", email: "prof@example.test",
    role: "recommender", portal_enabled: true, portal_token: "rec_" + "a".repeat(32),
  });
  const target = { person_id, workspace_id: workspaceId };
  const scheduled = [];
  const issue = (ctx) => portal.generatePortalToken._handler({
    runMutation: (_fn, args) => portal.installPortalLink._handler({
      ...ctx, scheduler: { runAt: (_time, _ref, job) => scheduled.push(job) },
    }, args),
  }, target);
  const read = token => portal.getPortalData._handler({ db }, { token });
  const send = token => portal.sendRecommenderMessage._handler({ db }, { token, message: "Update" });
  const status = (token, program_id) => portal.updateLorStatusByToken._handler({ db }, {
    token, program_id, status: "submitted",
  });
  async function assertClosed(token) {
    assert.equal((await read(token)).valid, false);
    await assert.rejects(send(token), /Unauthorized/);
    await assert.rejects(status(token, "unassigned"), /Unauthorized/);
  }
  const legacy = db.get(person_id).portal_token;
  assert.equal((await contacts.listWithOrg._handler(viewer, { workspace_id: workspaceId }))[0].portal_token, undefined);
  await assertClosed(legacy);
  await assert.rejects(issue(viewer), /Insufficient permissions/);
  const first = await issue(owner);
  assert.equal((await read(first)).recommender.id, person_id);
  assert.equal(db.get(person_id).portal_token, undefined);
  assert.equal((await send(first)).success, true);
  for (const id of [person_id, "other-person"]) {
    db.insert("grad_applications", { workspace_id: workspaceId, program_id: id, lor_status: [{ recommender_id: id }] });
  }
  assert.equal((await status(first, person_id)).success, true);
  await assert.rejects(status(first, "other-person"), /not assigned/);
  const archive = await ws.exportWorkspaceData._handler(owner, { workspaceId });
  const listed = await contacts.listWithOrg._handler(viewer, { workspace_id: workspaceId });
  for (const record of [archive.persons[0], listed[0]]) {
    assert.equal(record.portal_enabled, true);
    assert.ok(!("portal_token" in record) && !("portal_digest" in record));
  }
  const second = await issue(owner);
  await assertClosed(first);
  await portal.expirePortalLink._handler(owner, scheduled[0]);
  assert.equal((await read(second)).valid, true);
  await portal.togglePortalAccess._handler(owner, { ...target, enabled: false });
  await assertClosed(second);
  const last = await issue(owner);
  const digest = db.get(person_id).portal_digest;
  db.patch(person_id, { portal_expires_at: Date.now() - 1 });
  await assertClosed(last);
  await portal.expirePortalLink._handler(owner, scheduled.at(-1));
  assert.equal(db.get(person_id).portal_digest, undefined);
  const destination = account("new-owner", "new@example.test");
  const destinationId = await initialize(destination);
  await ws.importWorkspaceData._handler(destination, {
    workspaceId: destinationId, payload: {
      organizations: archive.organizations,
      persons: [{ ...archive.persons[0], portal_token: last, portal_digest: digest, portal_expires_at: Date.now() + 60000 }],
    },
  });
  const restored = db.query("persons").collect().find(row => row.workspace_id === destinationId);
  assert.equal(restored.portal_enabled, false);
  assert.equal(restored.portal_digest, undefined);
  assert.equal(restored.portal_token, undefined);
  await assertClosed(last);
});
