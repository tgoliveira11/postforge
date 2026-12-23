import { getLoginTwoFactorInitialUsernameEmail } from "@tgoliveira/secure-auth/next";
import { LoginTwoFactorPage } from "@tgoliveira/secure-auth/react";
import { secureAuth } from "@/lib/auth/secure-auth";

type Props = { searchParams: Promise<{ mode?: string | string[] }> };

export default async function Page({ searchParams }: Props) {
  const params = await searchParams;
  const mode = params.mode === "credentials" ? "credentials" : "oauth";
  const initialUsernameEmail = mode === "credentials"
    ? await getLoginTwoFactorInitialUsernameEmail(secureAuth.getServices)
    : undefined;

  return <LoginTwoFactorPage mode={mode} initialUsernameEmail={initialUsernameEmail} />;
}
