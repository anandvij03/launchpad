import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell } from "@/components/legal/LegalPageShell";

export const metadata: Metadata = {
  title: "Terms of Service | Launchpad",
  description:
    "Terms governing use of Launchpad, AI features, user content ownership, liability limits, and governing law.",
};

const CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "technespark@gmail.com";
const GOVERNING_JURISDICTION =
  process.env.NEXT_PUBLIC_LEGAL_JURISDICTION?.trim() || "India";

export default function TermsOfServicePage() {
  return (
    <LegalPageShell
      title="Terms of Service"
      lastUpdated="December 11, 2026 (Version 2026-12-11)"
      activePage="terms"
    >
      <section>
        <h2>1. Acceptance &amp; Eligibility</h2>
        <p>
          By creating an account, clicking to accept, or otherwise accessing
          Launchpad (&ldquo;the Service&rdquo;), you agree to be legally bound
          by these Terms of Service and our{" "}
          <Link
            href="/privacy"
            className="text-primary hover:underline underline-offset-4"
          >
            Privacy Policy
          </Link>
          . You represent and warrant that you are at least{" "}
          <strong>18 years old</strong> (or the minimum legal age required to
          enter into a binding agreement in your jurisdiction). If you do not
          agree to these Terms, you must not use the Service.
        </p>
      </section>

      <section>
        <h2>2. Description of the Service</h2>
        <p>
          Launchpad is a two-track graduate admissions and career application
          CRM designed to help applicants organize graduate school shortlists,
          industry job and internship pipelines, Statements of Purpose and essay
          drafts, recommender tracking, notes, test-preparation records, and
          professional contacts within isolated workspaces.
        </p>
      </section>

      <section>
        <h2>3. Accounts, Collaborators &amp; Recommendation Links</h2>
        <ul>
          <li>
            You are responsible for maintaining the confidentiality and security
            of your login credentials and any linked third-party authentication
            account.
          </li>
          <li>
            As a workspace owner, you are solely responsible for managing your
            collaborator access list (including read-only viewer and editor
            permissions) and any private recommendation portal links you
            generate and distribute to third parties.
          </li>
          <li>
            <strong>Prohibition on Sensitive Credentials:</strong> Launchpad is
            not a password vault or secure document depository for identity
            cards. You agree not to store university or employer portal
            passwords, payment credentials, or government identification numbers
            within the Service.
          </li>
        </ul>
      </section>

      <section>
        <h2>4. Ownership of User Content &amp; AI Outputs</h2>
        <p>
          You retain full ownership of all essays, drafts, application records,
          notes, and files you submit or upload to Launchpad. You grant us only
          the limited, non-exclusive license necessary to host, transmit,
          process, and display that content in order to operate the Service for
          you and your authorized collaborators or recommenders. To the extent
          permitted by applicable law, Launchpad assigns to you any rights it
          may hold in AI-assisted outlines, critiques, or suggestions generated
          from your inputs.
        </p>
      </section>

      <section>
        <h2>5. Acceptable Use</h2>
        <p>You agree not to:</p>
        <ul>
          <li>
            Attempt to circumvent authentication, probe or exploit system
            vulnerabilities, or access another user&apos;s workspace or
            recommendation portal without authorization.
          </li>
          <li>
            Conduct automated scraping, excessive automated traffic, or
            denial-of-service activity against Launchpad or its infrastructure
            providers.
          </li>
          <li>
            Upload unlawful, defamatory, infringing, or malicious material, or
            submit personal information of third parties without a valid legal
            basis.
          </li>
          <li>
            Misuse AI-assisted features for prompt-injection attacks, automated
            abuse, or the generation of unlawful content.
          </li>
        </ul>
      </section>

      <section>
        <h2>6. AI Disclaimers, Deadlines &amp; No Professional Advice</h2>
        <ul>
          <li>
            <strong>Probabilistic Outputs:</strong> Optional AI features rely
            on automated language models that may generate inaccurate,
            incomplete, or biased results. AI outputs are provided strictly as
            informational drafting and sorting aids.
          </li>
          <li>
            <strong>Independent Verification &amp; Academic Integrity:</strong>{" "}
            You are solely responsible for verifying all application deadlines,
            program requirements, and official recommender submissions directly
            with each target institution or employer, and for complying with all
            applicable institutional or employer policies regarding AI
            assistance.
          </li>
          <li>
            <strong>No Professional or Admissions Advice:</strong> Launchpad
            does not render legal, immigration, financial, or career counsel,
            and fit scores or critiques do not predict or guarantee admission or
            employment outcomes.
          </li>
        </ul>
      </section>

      <section>
        <h2>7. Service Availability &amp; Disclaimer of Warranties</h2>
        <p>
          The Service is provided on an <strong>&ldquo;AS IS&rdquo;</strong> and{" "}
          <strong>&ldquo;AS AVAILABLE&rdquo;</strong> basis without warranties
          of any kind, whether express, implied, or statutory, including implied
          warranties of merchantability, fitness for a particular purpose,
          accuracy, or non-infringement. We do not guarantee uninterrupted
          operation, including where functionality depends on third-party
          hosting, authentication, or AI API providers.
        </p>
      </section>

      <section>
        <h2>8. Limitation of Liability &amp; Indemnification</h2>
        <p>
          To the maximum extent permitted by applicable law, Launchpad and its
          operator shall not be liable for any indirect, incidental, special,
          consequential, or punitive damages, or for any loss of data, missed
          application deadlines, or lost academic or employment opportunities
          arising out of or relating to your use of the Service. In no event
          shall total aggregate liability exceed the greater of the fees paid by
          you for the Service in the preceding twelve (12) months or USD &#36;50.
        </p>
        <p className="mt-2">
          You agree to indemnify and hold harmless Launchpad and its operator
          from any third-party claims, liabilities, damages, or costs arising
          from your uploaded content, breach of these Terms, or unauthorized
          sharing of workspace or recommender access links.
        </p>
      </section>

      <section>
        <h2>9. Termination &amp; Account Deletion</h2>
        <p>
          You may cease using the Service and permanently delete your workspace
          and account at any time through{" "}
          <strong>Settings → Data Ownership &amp; Privacy</strong>. We reserve
          the right to suspend or terminate accounts that violate these Terms,
          compromise platform security, or abuse underlying infrastructure.
        </p>
      </section>

      <section>
        <h2>10. Governing Law, Severability &amp; Contact</h2>
        <p>
          These Terms are governed by and construed in accordance with the laws
          of <strong>{GOVERNING_JURISDICTION}</strong>, without regard to
          conflict-of-law principles. If any provision of these Terms is deemed
          invalid or unenforceable, the remaining provisions shall continue in
          full force and effect.
        </p>
        <p className="mt-2">
          We may update these Terms from time to time; continued use after the
          effective date above constitutes acceptance of the updated Terms. For
          legal notices, copyright/takedown inquiries, or general questions,
          contact{" "}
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
