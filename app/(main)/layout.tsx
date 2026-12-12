import { withAuth } from "@workos-inc/authkit-nextjs";
import { MainLayoutClient } from "@/components/layout/MainLayoutClient";

export default async function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let initialAuthenticated = false;
  try {
    const auth = await withAuth();
    initialAuthenticated = Boolean(auth.user);
  } catch {
    initialAuthenticated = false;
  }

  return (
    <MainLayoutClient initialAuthenticated={initialAuthenticated}>
      {children}
    </MainLayoutClient>
  );
}
