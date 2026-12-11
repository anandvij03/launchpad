import type { Metadata } from "next";
import { LegalPageShell } from "@/components/legal/LegalPageShell";

export const metadata: Metadata = {
  title: "Privacy Policy | Launchpad",
  description:
    "How Launchpad handles authentication, workspace data, AI processing, cookies, data export, and account deletion.",
};

const CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "anandvij03@gmail.com";

export default function PrivacyPolicyPage() {
  return (
    <LegalPageShell
      title="Privacy Policy"
      lastUpdated="December 11, 2026 (Policy v2026-12-11)"
      activePage="privacy"
    >
      <section>
        <h2>1. Overview &amp; Data Controller</h2>
        <p>
          Launchpad (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;the
          Service&rdquo;) is a two-track graduate school and career application
          CRM operated independently by Anand Vijay. This Privacy Policy explains
          what information Launchpad collects, how it is processed, the
          subprocessors we rely on, and how you can export or permanently delete
          your data.
        </p>
      </section>

      <section>
        <h2>2. Information We Collect</h2>
        <ul>
          <li>
            <strong>Account &amp; Authentication Information:</strong> When you
            create an account or sign in (via email/password, 6-digit email code,
            or Google/GitHub OAuth), we receive your name, email address,
            authentication identifiers, and optional profile avatar URL from our
            authentication provider.
          </li>
          <li>
            <strong>Workspace Content &amp; Uploaded Files:</strong> Graduate
            programs, industry opportunities, Statement of Purpose (SOP) and essay
            drafts, recommender/LOR tracking details, contacts, notes, test-prep
            logs, scholarships, and documents you upload to file storage or link
            externally.
          </li>
          <li>
            <strong>Recommender Portal Activity:</strong> When you generate a
            private, revocable recommender link (<code>/portal/recommender/[token]</code>),
            the designated recommender can view assigned deadlines, shared
            reference documents, and update LOR submission status or send short
            notes without creating an account.
          </li>
          <li>
            <strong>Consent &amp; Operational Records:</strong> When you create a
            workspace, we record the timestamp and policy version accepted.
            Standard HTTP request metadata (such as IP address and user agent)
            may be processed transiently by our hosting and auth providers for
            security, rate limiting, and fraud prevention.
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
          <li>Display your name, avatar, and email inside the Launchpad interface.</li>
        </ul>
        <p className="mt-2">
          Launchpad does <strong>not</strong> access your Gmail, Google Drive,
          Google Calendar, or private GitHub repositories, and we never sell,
          rent, or use OAuth data for advertising or profiling. Launchpad&apos;s
          use and transfer of information received from Google APIs adheres to the{" "}
          <strong>Google API Services User Data Policy</strong>, including the
          Limited Use requirements.
        </p>
      </section>

      <section>
        <h2>4. AI Features &amp; Third-Party LLM Processing</h2>
        <p>
          Launchpad includes optional AI-assisted features:{" "}
          <strong>Fit Scoring</strong> (evaluating job descriptions or faculty
          research areas against your profile keywords and interests),{" "}
          <strong>SOP Outline Generation</strong>,{" "}
          <strong>SOP Draft Critique</strong>, and{" "}
          <strong>Faculty Alignment Suggestions</strong>.
        </p>
        <ul>
          <li>
            <strong>Triggered Explicitly:</strong> Data is sent to the AI layer
            only when you click an AI action button—never automatically in the
            background.
          </li>
          <li>
            <strong>Routing &amp; Retention Controls:</strong> Requests are sent
            via <strong>OpenRouter</strong> to configured model endpoints (such as{" "}
            <code>openai/gpt-4o-mini</code>) with OpenRouter&apos;s{" "}
            <code>data_collection: &quot;deny&quot;</code> and Zero Data
            Retention (<code>zdr: true</code>) routing flags enabled to exclude
            providers that retain prompts or use inputs for model training.
          </li>
          <li>
            <strong>No Model Training by Launchpad:</strong> Launchpad does not
            train proprietary models on your essays, notes, or application
            records. Please avoid submitting passwords, government ID numbers,
            or confidential third-party secrets in AI prompts.
          </li>
        </ul>
      </section>

      <section>
        <h2>5. Cookies, Local Storage &amp; Self-Hosted Assets</h2>
        <p>
          Launchpad uses <strong>no third-party advertising cookies or analytics trackers</strong>.
          Application typography (Inter) is self-hosted at build time so no font
          requests are sent to external font CDNs. We use only strictly
          necessary cookies and browser local storage:
        </p>
        <ul>
          <li>
            <strong>Session &amp; Auth Cookies:</strong> Encrypted HTTP-only
            WorkOS session cookie (<code>wos-session</code>) and short-lived
            OAuth PKCE verification cookie (<code>launchpad_oauth_pkce</code>)
            required for secure sign-in.
          </li>
          <li>
            <strong>Browser Local Storage:</strong> Functional state keys for
            active workspace selection (<code>launchpad_active_workspace_id</code>),
            recommender portal theme (<code>launchpad_portal_theme</code>),
            recommender portal link convenience (<code>launchpad_recommender_token</code>),
            and transient sign-up consent handoff (<code>launchpad_pending_consent_v</code>).
          </li>
        </ul>
      </section>

      <section>
        <h2>6. Infrastructure Subprocessors &amp; International Transfers</h2>
        <p>
          To operate the Service, Launchpad processes and stores data on cloud
          infrastructure providers that may operate in the United States or other
          regions:
        </p>
        <ul>
          <li>
            <strong>WorkOS AuthKit:</strong> Authentication, password/magic-code
            verification, OAuth flows, and encrypted session management.
          </li>
          <li>
            <strong>Convex:</strong> Real-time database storage, file storage, and
            server-side tenant-isolated queries, mutations, and actions.
          </li>
          <li>
            <strong>Vercel:</strong> Web application hosting and edge delivery.
          </li>
          <li>
            <strong>OpenRouter:</strong> Optional LLM API routing when you
            explicitly trigger an AI feature.
          </li>
        </ul>
      </section>

      <section>
        <h2>7. Multi-Tenant Isolation &amp; Workspace Sharing</h2>
        <p>
          Each workspace is logically isolated by <code>workspace_id</code> on
          the server. Only you (as workspace owner) and collaborators whose
          verified email you explicitly add to your workspace allowlist (with{" "}
          <code>viewer</code> or <code>editor</code> permissions) can access that
          workspace. You can revoke collaborator access or disable any public
          recommender portal link at any time.
        </p>
      </section>

      <section>
        <h2>8. Data Retention, Export &amp; Your Privacy Rights</h2>
        <p>
          Depending on your jurisdiction (including GDPR / UK GDPR, CCPA/CPRA, and
          India&apos;s Digital Personal Data Protection Act), you may have rights
          to access, correct, export, or erase your personal data and withdraw
          consent:
        </p>
        <ul>
          <li>
            <strong>Self-Serve Data Export:</strong> In{" "}
            <strong>Settings → Data Ownership &amp; Privacy</strong>, you can
            download a full JSON archive of your workspace records at any time.
          </li>
          <li>
            <strong>Self-Serve Account &amp; Workspace Deletion:</strong> In{" "}
            <strong>Settings → Data Ownership &amp; Privacy</strong>, you can
            permanently delete your owned workspace(s), all database records,
            uploaded storage files, shared workspace memberships, and your WorkOS
            authentication account immediately.
          </li>
          <li>
            <strong>No Sale of Personal Data:</strong> Launchpad does not sell,
            rent, or trade personal information to third parties.
          </li>
        </ul>
      </section>

      <section>
        <h2>9. Minimum Age &amp; Security Hygiene</h2>
        <p>
          Launchpad is intended for users aged <strong>16 or older</strong> (or
          the minimum age of digital consent in your jurisdiction). In
          accordance with our design policy, please do not store university
          portal passwords, financial card numbers, or sensitive government IDs
          inside Launchpad fields or uploaded files.
        </p>
      </section>

      <section>
        <h2>10. Updates &amp; Contact</h2>
        <p>
          We may update this Privacy Policy as features evolve. Material changes
          will update the policy version and effective date above. For privacy
          questions or manual deletion/access requests, contact{" "}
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
