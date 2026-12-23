import { readFileSync } from "node:fs";
import {
  credentialsLoginStartSchema,
  twoFactorLoginVerifySchema,
} from "@tgoliveira/secure-auth/client";
import { describe, expect, it } from "vitest";

it("pins the same Secure Auth release in the manifest, lockfile and installation", () => {
  const name = "@tgoliveira/secure-auth";
  const manifest = JSON.parse(readFileSync("package.json", "utf8"));
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
  const installed = JSON.parse(readFileSync(`node_modules/${name}/package.json`, "utf8"));
  expect(manifest.dependencies[name]).toBe("0.16.3");
  expect(lock.packages[""].dependencies[name]).toBe("0.16.3");
  expect(lock.packages[`node_modules/${name}`].version).toBe("0.16.3");
  expect(installed.version).toBe("0.16.3");
});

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
