import { AuthWelcomePage } from "@/components/auth/AuthWelcomePage";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect_url?: string }>;
}) {
  const params = await searchParams;
  return <AuthWelcomePage mode="sign-in" redirectUrl={params.redirect_url} />;
}
