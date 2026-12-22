import test from "node:test";
import assert from "node:assert/strict";

import { scrubAiPayload, scrubPrivateInfo } from "../convex/piiScrub.ts";

test("scrubPrivateInfo removes CV header name, email, phone, social links, street address, IDs, and API secrets", () => {
  const rawCv = `# Anand Vijay
anand.personal@gmail.com | +91 98765 43210 | (555) 234-5678
742 Evergreen Terrace Street Apt 4B | DOB: 1999-04-12
https://www.linkedin.com/in/anand-vijay-dev | https://x.com/anand_handle
SSN: 123-45-6789 | PAN: ABCDE1234F | Passport: A1234567
Token: sk-proj-abcdefghijklmnopqrstuvwxyz1234

## Experience
Software Engineer Intern (2024 - 2026) — GPA 3.92/4.0
- Built distributed ingestion in Python 3.12 handling 99.95% uptime across 1,200 req/s.`;

  const res = scrubPrivateInfo(
    rawCv,
    { fullName: "Anand Vijay", email: "anand.personal@gmail.com", phone: "+91 98765 43210" },
    { scrubLeadingCvName: true }
  );

  assert.equal(res.text.includes("Anand Vijay"), false);
  assert.equal(res.text.includes("anand.personal@gmail.com"), false);
  assert.equal(res.text.includes("98765 43210"), false);
  assert.equal(res.text.includes("234-5678"), false);
  assert.equal(res.text.includes("742 Evergreen Terrace Street"), false);
  assert.equal(res.text.includes("1999-04-12"), false);
  assert.equal(res.text.includes("linkedin.com/in/anand-vijay-dev"), false);
  assert.equal(res.text.includes("x.com/anand_handle"), false);
  assert.equal(res.text.includes("123-45-6789"), false);
  assert.equal(res.text.includes("ABCDE1234F"), false);
  assert.equal(res.text.includes("A1234567"), false);
  assert.equal(res.text.includes("sk-proj-abcdefghijklmnopqrstuvwxyz"), false);

  // Technical content & date ranges must remain intact
  assert.ok(res.text.includes("## Experience"));
  assert.ok(res.text.includes("2024 - 2026"));
  assert.ok(res.text.includes("3.92/4.0"));
  assert.ok(res.text.includes("99.95%"));
  assert.ok(res.redactedCount >= 9);
});

test("scrubPrivateInfo strips standalone leading CV name without requiring profile hints and leaves headings untouched", () => {
  const withHeaderName = "Jane Doe\nPlatform Engineer with 4 years of Go & Kubernetes.";
  const scrubbedHeader = scrubPrivateInfo(withHeaderName, undefined, {
    scrubLeadingCvName: true,
  });
  assert.ok(scrubbedHeader.text.startsWith("[REDACTED_NAME]\nPlatform Engineer"));

  const withSectionHeading = "## Experience\nBuilt low-latency trading pipelines (2022 - 2026).";
  const unchangedHeading = scrubPrivateInfo(withSectionHeading, undefined, {
    scrubLeadingCvName: true,
  });
  assert.equal(unchangedHeading.text, withSectionHeading);
  assert.equal(unchangedHeading.redactedCount, 0);
});

test("scrubAiPayload scrubs systemPrompt and multimodal text arrays cleanly", () => {
  const payload = scrubAiPayload(
    "Candidate is Priya Sharma (priya@example.org).",
    [
      {
        type: "text",
        text: "Review resume for Priya Sharma, Mobile: 9876543210, Address: 221B Baker Street, London.",
      },
      { type: "image_url", image_url: { url: "https://example.com/chart.png" } },
    ],
    { fullName: "Priya Sharma", email: "priya@example.org", phone: "9876543210" }
  );

  assert.equal(payload.systemPrompt.includes("Priya Sharma"), false);
  assert.equal(payload.systemPrompt.includes("priya@example.org"), false);
  assert.ok(Array.isArray(payload.userContent));
  assert.equal(payload.userContent[0].type, "text");
  assert.equal(payload.userContent[0].text.includes("Priya Sharma"), false);
  assert.equal(payload.userContent[0].text.includes("9876543210"), false);
  assert.equal(payload.userContent[0].text.includes("221B Baker Street"), false);
  assert.equal(payload.userContent[1].image_url.url, "https://example.com/chart.png");
});
