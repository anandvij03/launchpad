import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell } from "@/components/legal/LegalPageShell";

export const metadata: Metadata = {
  title: "Terms of Service | Launchpad",
  description: "Terms governing use of the Launchpad application tracking workspace.",
};

const CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "anandvij03@gmail.com";

export default function TermsOfServicePage() {
  return (
    <LegalPageShell
      title="Terms of Service"
      lastUpdated="December 10, 2026"
      activePage="terms"
    >
      <section>
        <h2>1. Acceptance of Terms</h2>
        <p>
          By accessing or using Launchpad (&ldquo;the Service&rdquo;), you agree
          to these Terms of Service and our{" "}
          <Link
            href="/privacy"
            className="text-primary hover:underline underline-offset-4"
          >
            Privacy Policy
          </Link>
          . If you do not agree, do not use the Service.
        </p>
      </section>

      <section>
        <h2>2. Description of the Service</h2>
        <p>
          Launchpad is a productivity CRM designed to help individuals organize
          graduate school applications, industry job applications, essays/SOP
          drafts, recommender tracking, notes, and contacts within isolated
          user workspaces.
        </p>
      </section>

      <section>
        <h2>3. Accounts, Workspaces &amp; Collaborators</h2>
        <ul>
          <li>
            You are responsible for maintaining the security of your login
            credentials and any OAuth account linked to Launchpad.
          </li>
          <li>
            As a workspace owner, you are responsible for managing your
            collaborator allowlist (including granting or revoking{" "}
            <code>viewer</code> or <code>editor</code> access) and any private
            recommender portal links you share externally.
          </li>
        </ul>
      </section>

      <section>
        <h2>4. Ownership of Your Content</h2>
        <p>
          You retain full ownership of all essays, SOP drafts, application notes,
          and other records you create or upload in Launchpad. You grant us only
          the technical right to store, display, and process that data as needed
          to operate the Service for you and your invited collaborators.
        </p>
      </section>

      <section>
        <h2>5. Acceptable Use</h2>
        <p>You agree not to:</p>
        <ul>
          <li>
            Attempt to bypass authentication, access another user&apos;s
            workspace without authorization, or probe system vulnerabilities.
          </li>
          <li>
            Use automated scraping, flooding, or denial-of-service behavior
            against Launchpad infrastructure or third-party endpoints.
          </li>
          <li>
            Store unlawful content or misuse optional AI features in violation
            of applicable law.
          </li>
        </ul>
      </section>

      <section>
        <h2>6. No Warranty &amp; Deadlines Disclaimer</h2>
        <p>
          Launchpad is provided &ldquo;as is&rdquo; and &ldquo;as
          available&rdquo; without warranties of any kind. Optional AI feedback
          or extracted checklist helpers are informational only—you remain
          solely responsible for verifying application deadlines, essay
          requirements, and official recommender submissions with each target
          institution or employer.
        </p>
      </section>

      <section>
        <h2>7. Limitation of Liability</h2>
        <p>
          To the maximum extent permitted by applicable law, Launchpad and its
          operator shall not be liable for any indirect, incidental, special,
          consequential, or data-loss damages resulting from your use of or
          inability to use the Service.
        </p>
      </section>

      <section>
        <h2>8. Changes &amp; Contact</h2>
        <p>
          We may update these Terms or modify features of the Service from time
          to time. Continued use after updates constitutes acceptance of the
          revised Terms. Questions may be sent to{" "}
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
