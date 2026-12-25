import type { Metadata } from "next";
import { LegalPageShell } from "@/components/legal/LegalPageShell";

export const metadata: Metadata = {
  title: "Privacy Policy | Launchpad",
  description:
    "How Launchpad handles authentication, workspace data, AI processing, cookies, data export, and account deletion.",
};

const CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "technespark@gmail.com";

export default function PrivacyPolicyPage() {
  return (
    <LegalPageShell
      title="Privacy Policy"
      lastUpdated="December 11, 2026 (Version 2026-12-11)"
      activePage="privacy"
    >
      <section>
        <h2>1. Overview &amp; Scope</h2>
        <p>
          Launchpad (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;the
          Service&rdquo;) is an independent two-track graduate admissions and
          career application CRM platform. This Privacy Policy describes what
          personal information we collect, how it is processed, the service
          providers we engage, and your rights to access, export, or delete
          your information.
        </p>
      </section>

      <section>
        <h2>2. Information We Collect</h2>
        <ul>
          <li>
            <strong>Account &amp; Authentication Information:</strong> When you
            register or sign in (via email and password, one-time email
            verification code, or third-party OAuth providers such as Google or
            GitHub), we receive your name, email address, authentication
            identifiers, and optional profile image from our authentication
            provider.
          </li>
          <li>
            <strong>Workspace Content &amp; Uploaded Materials:</strong>{" "}
            Information you voluntarily enter or upload into the Service,
            including graduate school shortlists, industry job and internship
            records, Statements of Purpose and essay drafts, recommender
            tracking details, contact directories, notes, test-preparation logs,
            scholarship records, and reference documents.
          </li>
          <li>
            <strong>Recommendation Portal Activity:</strong> When you generate
            a private, revocable recommendation link for a designated
            recommender, that recipient may view assigned deadlines and shared
            reference documents and submit letter-status updates or brief notes
            without registering an account.
          </li>
          <li>
            <strong>Consent &amp; Technical Logs:</strong> We record the date
            and policy version accepted at workspace creation. Our hosting and
            authentication providers may transiently process standard connection
            metadata (such as IP address and browser user agent) for security,
            abuse prevention, and service delivery.
          </li>
        </ul>
      </section>

      <section>
        <h2>3. Third-Party Sign-In &amp; Google API User Data Policy</h2>
        <p>
          When you authenticate using Google or GitHub, Launchpad requests only
          basic, non-sensitive identity permissions (your verified email address
          and basic profile information). This information is used exclusively
          to:
        </p>
        <ul>
          <li>Verify your identity and provision or access your personal workspace.</li>
          <li>Match your verified email address against collaborator invitations you receive.</li>
          <li>Display your name, avatar, and email address within the application interface.</li>
        </ul>
        <p className="mt-2">
          Launchpad does <strong>not</strong> access your email inbox, cloud
          storage drives, calendars, or private code repositories, and does not
          sell, rent, or use authentication data for advertising or profiling.
          Launchpad&apos;s use and transfer of information received from Google
          APIs adheres to the{" "}
          <strong>Google API Services User Data Policy</strong>, including the
          Limited Use requirements.
        </p>
      </section>

      <section>
        <h2>4. AI-Assisted Features &amp; Language Model Processing</h2>
        <p>
          Launchpad offers optional, user-initiated AI tools, including
          opportunity fit scoring, essay outline generation, draft critique,
          faculty alignment suggestions, and structured field extraction from
          user-provided links, text, or temporary screenshots.
        </p>
        <ul>
          <li>
            <strong>Explicit User Initiation &amp; Temporary Screenshot Cleanup:</strong> Relevant text or uploaded screenshot bytes are
            transmitted for AI processing only when you actively click an AI
            or extraction action within the application—never passively in the background.
            Temporary screenshots uploaded for extraction are deleted from application
            storage immediately after extraction finishes.
          </li>
          <li>
            <strong>Selection-Based Zero-Retention Routing &amp; Bring Your Own Key (BYOK):</strong> Default platform-credit AI requests are
            dispatched through OpenRouter with ZDR routing flags enabled so only
            zero-retention-compliant endpoints are used when selected. If you
            configure your own API key (BYOK) in Settings, requests are routed
            to your chosen provider (OpenRouter, OpenAI, Google Gemini, or a
            custom OpenAI-compatible endpoint) under that provider&apos;s terms.{" "}
            <strong>Not all OpenRouter models support ZDR:</strong> Zero Data
            Retention on OpenRouter applies strictly based on your configuration
            and model selection—you must keep the OpenRouter ZDR routing option
            selected in Settings <em>and</em> choose a model/endpoint that offers
            ZDR (many free-tier or community-hosted models, such as{" "}
            <code>:free</code> variants, do not support ZDR).{" "}
            <strong>Disclaimer:</strong> Please be mindful of your model and
            ZDR toggle selection in Settings if Zero Data Retention is important
            for sensitive essays or application materials.
          </li>
          <li>
            <strong>No Model Training:</strong> Launchpad does not use your
            essays, notes, or application records to train proprietary models.
            You should avoid entering sensitive credentials, financial account
            numbers, or government identification numbers into AI prompts.
          </li>
          <li>
            <strong>Optional Chrome Extension (Launchpad Clipper):</strong> When
            you pair and trigger the optional Launchpad Chrome extension, it
            reads the active tab&apos;s URL, visible text, highlighted selection,
            or (only when you click Vision) a screenshot of the active tab and
            sends that data solely to your connected Launchpad workspace and
            configured AI provider.
          </li>
        </ul>
      </section>

      <section>
        <h2>5. Cookies, Analytics &amp; Local Browser Storage</h2>
        <p>
          Launchpad does <strong>not</strong> deploy third-party advertising
          cookies or cross-site behavioral tracking pixels. We use privacy-focused,
          cookie-free <strong>Vercel Web Analytics</strong> to measure aggregated
          page traffic without storing personal cookies or persistent cross-site
          identifiers. Application fonts are self-hosted with the application so no
          requests are sent to external font servers when pages load. We rely
          solely on strictly necessary cookies and local browser storage:
        </p>
        <ul>
          <li>
            <strong>Authentication Cookies:</strong> Encrypted, HTTP-only
            session and verification state cookies required to maintain a signed-in
            session and complete OAuth authentication securely.
          </li>
          <li>
            <strong>Local Browser Storage:</strong> Strictly functional client
            storage used to remember your selected workspace, recommender portal
            appearance preference, active portal token convenience, and sign-up
            consent confirmation.
          </li>
        </ul>
      </section>

      <section>
        <h2>6. Infrastructure Providers &amp; International Transfers</h2>
        <p>
          To deliver the Service, Launchpad relies on third-party infrastructure
          subprocessors that may store or process data in the United States or
          other jurisdictions where they operate:
        </p>
        <ul>
          <li>
            <strong>WorkOS:</strong> Identity authentication, verification flows,
            and encrypted session management.
          </li>
          <li>
            <strong>Convex:</strong> Real-time database hosting, document file
            storage, and server-side access enforcement.
          </li>
          <li>
            <strong>Vercel:</strong> Web application hosting and network
            delivery.
          </li>
          <li>
            <strong>OpenRouter:</strong> Optional language-model API routing
            when you invoke an AI-assisted feature.
          </li>
        </ul>
      </section>

      <section>
        <h2>7. Workspace Isolation &amp; Access Controls</h2>
        <p>
          All workspace records are logically separated on the server by
          workspace ownership. Only the workspace owner and collaborators whose
          email addresses are explicitly authorized by the owner (with read-only
          viewer or editor permissions) may access that workspace. Workspace
          owners may revoke collaborator access or disable recommendation portal
          links at any time.
        </p>
      </section>

      <section>
        <h2>8. Data Retention, Portability &amp; Privacy Rights</h2>
        <p>
          Subject to applicable privacy laws (including GDPR, UK GDPR,
          CCPA/CPRA, and India&apos;s Digital Personal Data Protection Act), you
          may exercise rights of access, correction, portability, erasure, and
          withdrawal of consent:
        </p>
        <ul>
          <li>
            <strong>Full Data Export:</strong> In{" "}
            <strong>Settings → Data Ownership &amp; Privacy</strong>, you may
            download a complete machine-readable archive of your workspace data
            at any time.
          </li>
          <li>
            <strong>Immediate Account &amp; Data Deletion:</strong> In{" "}
            <strong>Settings → Data Ownership &amp; Privacy</strong>, you may
            permanently erase your owned workspaces, database records, uploaded
            files, shared workspace memberships, and authentication account.
          </li>
          <li>
            <strong>No Sale of Information:</strong> We do not sell, lease, or
            monetize your personal data.
          </li>
        </ul>
      </section>

      <section>
        <h2>9. Minimum Age &amp; Credential Policy</h2>
        <p>
          Launchpad is intended solely for individuals who are at least{" "}
          <strong>18 years of age</strong> (or the age of legal majority in
          their jurisdiction). The Service is not designed to store portal
          passwords, payment card numbers, or government identification records,
          and users must not upload such sensitive credentials.
        </p>
      </section>

      <section>
        <h2>10. Policy Updates &amp; Contact</h2>
        <p>
          We may revise this Privacy Policy from time to time; the effective
          date and version number above reflect the current policy. For privacy
          inquiries or manual data requests, contact{" "}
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
