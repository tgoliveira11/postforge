import { RegisterPage } from "@tgoliveira/secure-auth/react";

export default function Registration() {
  if (process.env.POSTFORGE_SHOWCASE_DEPLOYMENT === "1") {
    return <RegisterPage description="Use the invited publisher email. Verify your address before signing in." />;
  }
  return <RegisterPage />;
}
