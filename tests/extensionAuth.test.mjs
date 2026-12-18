import test from "node:test";
import assert from "node:assert/strict";
import {
  buildExtensionCorsHeaders,
  isAllowedExtensionReferer,
  isValidChromeExtensionId,
  parseChromeExtensionOrigin,
  sealExtensionPairingToken,
  unsealExtensionPairingToken,
} from "../lib/extensionAuth.ts";

test("extension pairing tokens bind to userId and extensionId", () => {
  process.env.WORKOS_COOKIE_PASSWORD = "test-secret-key-with-at-least-32-chars";
  const extId = "abcdefghijklmnopabcdefghijklmnop";

  assert.equal(isValidChromeExtensionId(extId), true);
  assert.equal(isValidChromeExtensionId("invalid-id"), false);

  const token = sealExtensionPairingToken({
    userId: "user_123",
    extensionId: extId,
  });
  const unsealed = unsealExtensionPairingToken(token);
  assert.ok(unsealed);
  assert.equal(unsealed.userId, "user_123");
  assert.equal(unsealed.extensionId, extId);
  assert.ok(unsealed.expiresAt > Date.now());

  // Tampering invalidates the GCM tag
  const tampered = `${token.slice(0, -2)}aa`;
  assert.equal(unsealExtensionPairingToken(tampered), null);
});

test("chrome-extension origin parsing and CORS headers only allow valid extension origins", () => {
  const valid = parseChromeExtensionOrigin("chrome-extension://abcdefghijklmnopabcdefghijklmnop");
  assert.deepEqual(valid, {
    origin: "chrome-extension://abcdefghijklmnopabcdefghijklmnop",
    extensionId: "abcdefghijklmnopabcdefghijklmnop",
  });

  assert.equal(parseChromeExtensionOrigin("https://evil.example.com"), null);
  assert.equal(parseChromeExtensionOrigin("chrome-extension://too-short"), null);

  const cors = buildExtensionCorsHeaders(valid.origin);
  assert.equal(cors["Access-Control-Allow-Origin"], valid.origin);
  assert.equal(cors["Access-Control-Allow-Credentials"], "true");

  assert.equal(
    isAllowedExtensionReferer(
      "chrome-extension://abcdefghijklmnopabcdefghijklmnop/sidepanel.html",
      "abcdefghijklmnopabcdefghijklmnop"
    ),
    true
  );
  assert.equal(
    isAllowedExtensionReferer("https://evil.example.com/", "abcdefghijklmnopabcdefghijklmnop"),
    false
  );
  assert.equal(isAllowedExtensionReferer(null, "abcdefghijklmnopabcdefghijklmnop"), true);
});
