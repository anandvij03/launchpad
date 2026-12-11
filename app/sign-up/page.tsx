import { AuthWelcomePage } from "@/components/auth/AuthWelcomePage";

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect_url?: string; error?: string }>;
}) {
  const params = await searchParams;
  return (
    <AuthWelcomePage
      mode="sign-up"
      redirectUrl={params.redirect_url}
      initialError={params.error}
    />
  );
}
