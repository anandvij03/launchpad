import { unstable_rethrow } from "next/navigation";
import { withAuth } from "@workos-inc/authkit-nextjs";
import { MainLayoutClient } from "@/components/layout/MainLayoutClient";

export const dynamic = "force-dynamic";

export default async function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let initialAuthenticated = false;
  try {
    const auth = await withAuth();
    initialAuthenticated = Boolean(auth.user);
  } catch (err) {
    unstable_rethrow(err);
    initialAuthenticated = false;
  }

  return (
    <MainLayoutClient initialAuthenticated={initialAuthenticated}>
      {children}
    </MainLayoutClient>
  );
}
