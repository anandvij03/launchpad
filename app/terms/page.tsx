import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell } from "@/components/legal/LegalPageShell";

export const metadata: Metadata = {
  title: "Terms of Service | Launchpad",
  description:
    "Terms governing use of Launchpad, AI features, user content ownership, liability limits, and governing law.",
};

const CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "anandvij03@gmail.com";
const GOVERNING_JURISDICTION =
  process.env.NEXT_PUBLIC_LEGAL_JURISDICTION?.trim() || "India";

export default function TermsOfServicePage() {
  return (
    <LegalPageShell
      title="Terms of Service"
      lastUpdated="December 11, 2026 (Policy v2026-12-11)"
      activePage="terms"
    >
      <section>
        <h2>1. Acceptance &amp; Eligibility</h2>
        <p>
          By creating an account, clicking to agree, or accessing Launchpad
          (&ldquo;the Service&rdquo;), you agree to be bound by these Terms of
          Service and our{" "}
          <Link
            href="/privacy"
            className="text-primary hover:underline underline-offset-4"
          >
            Privacy Policy
          </Link>
          . You represent that you are at least <strong>16 years old</strong>{" "}
          (or the minimum legal age to consent to online services in your
          jurisdiction). If you do not agree, do not use the Service.
        </p>
      </section>

      <section>
        <h2>2. Description of the Service</h2>
        <p>
          Launchpad is a productivity CRM operated independently by Anand Vijay
          to help applicants organize graduate school applications, industry job
          and internship pipelines, Statements of Purpose (SOPs), recommender
          tracking, notes, test-prep records, and contacts inside isolated
          workspaces.
        </p>
      </section>

      <section>
        <h2>3. Accounts, Collaborators &amp; Recommender Links</h2>
        <ul>
          <li>
            You are responsible for safeguarding your login credentials and any
            linked OAuth account.
          </li>
          <li>
            As a workspace owner, you are solely responsible for managing your
            collaborator allowlist (granting or revoking <code>viewer</code> or{" "}
            <code>editor</code> roles) and any private recommender portal links
            (<code>/portal/recommender/[token]</code>) you generate and share.
          </li>
          <li>
            <strong>No Sensitive Credentials:</strong> Launchpad is not a
            password manager or vault. Do not store university/employer portal
            passwords, payment details, or sensitive government identification
            documents in Launchpad.
          </li>
        </ul>
      </section>

      <section>
        <h2>4. Ownership of Inputs &amp; AI-Assisted Outputs</h2>
        <p>
          You retain full ownership of all essays, SOP drafts, application
          records, notes, and files you create or upload in Launchpad. You grant
          us only the limited technical right to host, process, and display that
          content as necessary to operate the Service for you and your invited
          collaborators or recommenders. To the extent permitted by applicable
          law, we assign to you any rights we may hold in AI-generated outlines,
          critiques, or suggestions produced for your workspace inputs.
        </p>
      </section>

      <section>
        <h2>5. Acceptable Use</h2>
        <p>You agree not to:</p>
        <ul>
          <li>
            Attempt to bypass authentication, probe system vulnerabilities, or
            access another user&apos;s workspace or recommender link without
            authorization.
          </li>
          <li>
            Use automated scraping, flooding, or denial-of-service traffic
            against Launchpad or upstream infrastructure.
          </li>
          <li>
            Upload unlawful, infringing, defamatory, or malicious content, or
            upload personal data of third parties without a lawful basis.
          </li>
          <li>
            Abuse optional AI endpoints (such as prompt-injection attacks or
            generating harmful or illegal material).
          </li>
        </ul>
      </section>

      <section>
        <h2>6. AI Disclaimers, Deadlines &amp; No Professional Advice</h2>
        <ul>
          <li>
            <strong>AI Accuracy &amp; Hallucinations:</strong> Optional AI
            features (Fit Scoring, SOP Outliner, Draft Critique, Faculty
            Alignment) rely on probabilistic third-party models and may produce
            inaccurate, incomplete, or biased outputs. They are provided solely as
            informational drafting and sorting aids.
          </li>
          <li>
            <strong>Academic Integrity &amp; Verification:</strong> You are
            solely responsible for reviewing all outputs, verifying official
            admissions/employer deadlines, requirements, and recommender
            submissions directly with each target institution or employer, and
            complying with any applicable university or employer AI-disclosure
            rules.
          </li>
          <li>
            <strong>No Professional Advice:</strong> Launchpad does not provide
            legal, immigration, admissions-guarantee, financial, or career
            counseling advice, and fit scores do not represent admission or
            hiring probabilities.
          </li>
        </ul>
      </section>

      <section>
        <h2>7. Service Availability &amp; &ldquo;As-Is&rdquo; Disclaimer</h2>
        <p>
          Launchpad is provided <strong>&ldquo;AS IS&rdquo;</strong> and{" "}
          <strong>&ldquo;AS AVAILABLE&rdquo;</strong> without warranties of any
          kind, whether express, implied, or statutory (including implied
          warranties of merchantability, fitness for a particular purpose,
          accuracy, or non-infringement). We do not warrant uninterrupted
          availability, particularly where features depend on third-party hosting,
          authentication, or AI API providers.
        </p>
      </section>

      <section>
        <h2>8. Limitation of Liability &amp; Indemnification</h2>
        <p>
          To the maximum extent permitted by applicable law, Launchpad and its
          operator shall not be liable for any indirect, incidental, special,
          consequential, or punitive damages, or for loss of data, missed
          deadlines, or lost admission/employment opportunities arising from your
          use of or inability to use the Service. In no event shall aggregate
          liability exceed the greater of the amounts you paid to use Launchpad
          in the 12 months preceding the claim or USD &#36;50.
        </p>
        <p className="mt-2">
          You agree to indemnify and hold harmless Launchpad and its operator
          from any third-party claims, damages, or expenses arising out of your
          uploaded content, violation of these Terms, or misuse of collaborator
          or recommender sharing features.
        </p>
      </section>

      <section>
        <h2>9. Termination &amp; Account Deletion</h2>
        <p>
          You may stop using Launchpad and permanently delete your workspace and
          account at any time via{" "}
          <strong>Settings → Data Ownership &amp; Privacy</strong>. We reserve
          the right to suspend or terminate accounts that violate these Terms,
          threaten platform security, or abuse third-party APIs.
        </p>
      </section>

      <section>
        <h2>10. Governing Law, Severability &amp; Contact</h2>
        <p>
          These Terms are governed by the laws of{" "}
          <strong>{GOVERNING_JURISDICTION}</strong>, without regard to conflict
          of law principles. If any provision of these Terms is held invalid or
          unenforceable, the remaining provisions will remain in full force.
        </p>
        <p className="mt-2">
          We may update these Terms from time to time; continued use after the
          effective date above constitutes acceptance of the revised Terms. For
          questions, legal notices, or copyright/takedown requests, contact{" "}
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
