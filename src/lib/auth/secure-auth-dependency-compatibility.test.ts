import {
  credentialsLoginStartSchema,
  twoFactorLoginVerifySchema,
} from "@tgoliveira/secure-auth/client";
import { describe, expect, it } from "vitest";

describe("Secure Auth schemas with the installed Zod version", () => {
  it("preserves the credential schema validation contract", () => {
    const password = "example-password";
    expect(credentialsLoginStartSchema.safeParse({ email: "reader@example.com", password }).success).toBe(true);
    expect(credentialsLoginStartSchema.safeParse({ email: "invalid", password }).success).toBe(false);
  });

  it("still requires a code or backup code for second-factor input", () => {
    expect(twoFactorLoginVerifySchema.safeParse({ code: "123456" }).success).toBe(true);
    expect(twoFactorLoginVerifySchema.safeParse({}).success).toBe(false);
  });
});
