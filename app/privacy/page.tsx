import type { Metadata } from "next";
import { LegalPageShell } from "@/components/legal/LegalPageShell";

export const metadata: Metadata = {
  title: "Privacy Policy | Launchpad",
  description: "How Launchpad handles authentication, workspace data, and user privacy.",
};

const CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "anandvij03@gmail.com";

export default function PrivacyPolicyPage() {
  return (
    <LegalPageShell
      title="Privacy Policy"
      lastUpdated="December 10, 2026"
      activePage="privacy"
    >
      <section>
        <h2>1. Overview</h2>
        <p>
          Launchpad (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;the
          Service&rdquo;) is a personal application-tracking and career CRM web
          application operated independently by Anand Vijay. This Privacy Policy
          explains what information Launchpad collects, how it is used, and how
          your workspace data is protected.
        </p>
      </section>

      <section>
        <h2>2. Information We Collect</h2>
        <ul>
          <li>
            <strong>Account &amp; Authentication Information:</strong> When you
            sign up or sign in (via email/password, magic link, or OAuth such as
            Google or GitHub), we receive your name, email address,
            authentication identifiers, and optional profile avatar URL from our
            authentication provider.
          </li>
          <li>
            <strong>Workspace Content You Provide:</strong> Application records
            for graduate programs and industry roles, Statement of Purpose (SOP)
            drafts, recommender/LOR tracking details, contacts, notes, test
            scores, deadlines, and document links you add to your workspace.
          </li>
          <li>
            <strong>Recommender Portal Activity:</strong> When you generate a
            private recommender link, individuals you share that link with may
            view requested LOR submission details and update submission status
            without creating an account.
          </li>
        </ul>
      </section>

      <section>
        <h2>3. Google &amp; GitHub OAuth Data Usage</h2>
        <p>
          When you sign in with Google or GitHub, Launchpad requests only basic
          non-sensitive identity scopes (<code>openid</code>,{" "}
          <code>userinfo.email</code>, and <code>userinfo.profile</code> for
          Google; basic profile and verified email for GitHub). This data is
          used strictly to:
        </p>
        <ul>
          <li>Authenticate your session and create or locate your personal workspace.</li>
          <li>Check collaborator allowlists for workspaces explicitly shared with your email.</li>
          <li>Display your name and email inside the Launchpad interface.</li>
        </ul>
        <p className="mt-2">
          Launchpad does <strong>not</strong> access your Gmail, Google Drive,
          Google Calendar, or private GitHub repositories, and we do not use
          OAuth data for advertising, profiling, or resale.
        </p>
      </section>

      <section>
        <h2>4. Infrastructure &amp; Third-Party Processors</h2>
        <p>
          Launchpad relies on the following infrastructure providers solely to
          operate the application:
        </p>
        <ul>
          <li>
            <strong>WorkOS AuthKit:</strong> Authentication, login flows, and
            encrypted HTTP-only session management.
          </li>
          <li>
            <strong>Convex:</strong> Real-time database storage and server-side
            tenant-isolated queries and mutations.
          </li>
          <li>
            <strong>Vercel:</strong> Application hosting and delivery.
          </li>
          <li>
            <strong>OpenRouter (Optional AI Features):</strong> Only when you
            explicitly trigger an in-app AI review feature (such as SOP
            feedback), the relevant text prompt is sent to the configured LLM
            API to return feedback to you.
          </li>
        </ul>
      </section>

      <section>
        <h2>5. Multi-Tenant Isolation &amp; Sharing</h2>
        <p>
          Every user&apos;s workspace data is logically isolated by workspace ID on
          the server. Only you (as workspace owner) and collaborators you
          explicitly add to your workspace allowlist (with either{" "}
          <code>viewer</code> or <code>editor</code> permissions) can access your
          workspace data.
        </p>
      </section>

      <section>
        <h2>6. Data Retention &amp; Deletion</h2>
        <p>
          Your data stays in your workspace until you delete individual records,
          revoke collaborator access, or request full account and workspace
          deletion. Launchpad does not sell or rent user information to third
          parties.
        </p>
      </section>

      <section>
        <h2>7. Contact</h2>
        <p>
          If you have privacy questions or want to request deletion of your
          account or workspace data, contact{" "}
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="text-primary hover:underline underline-offset-4"
          >
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </section>
    </LegalPageShell>
  );
}
