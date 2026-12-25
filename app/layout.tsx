import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { ConvexClientProvider } from "@/components/providers/ConvexClientProvider";
import { FeedbackProvider } from "@/components/ui/feedback";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#111318",
};

export const metadata: Metadata = {
  title: "Launchpad — Grad School & Career CRM",
  description:
    "Two-track workspace for industry internship/job applications and MS/PhD grad school shortlisting.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
                navigator.serviceWorker.getRegistrations().then(function(regs) {
                  for (var r of regs) { r.unregister(); }
                });
              }
            `,
          }}
        />
      </head>
      <body>
        <ConvexClientProvider>
          <FeedbackProvider>
            {children}
          </FeedbackProvider>
        </ConvexClientProvider>
        <Analytics />
      </body>
    </html>
  );
}
