import "server-only";

import type { EmailProvider } from "@tgoliveira/secure-auth/email";
import { createCentralEmailProvider } from "./central-email-provider";
import { devEmailProvider } from "@/lib/email/dev-email-provider";
import { createOutpostEmailProvider } from "@/lib/email/outpost-email-provider";
import { createResendEmailProvider } from "@/lib/email/resend-email-provider";
import {
  readAdminEmail,
  readEmailFrom,
  readEmailProvider,
  readEmailReplyTo,
  readResendApiKey,
  type EmailProviderName,
} from "@/lib/env";

export function resolveEmailProviderName(raw = readEmailProvider()): EmailProviderName {
  const value = (raw ?? "console").toLowerCase();
  if (value === "outpost-server" || value === "console" || value === "resend" || value === "outpost") {
    return value;
  }

  throw new Error(
    `Unsupported EMAIL_PROVIDER "${raw}". Expected "outpost-server", "console", "resend", or "outpost".`
  );
}

export function createEmailProvider(providerName?: EmailProviderName): EmailProvider {
  const name = providerName ?? resolveEmailProviderName();

  const cohort = process.env.OUTPOST_ACCOUNT_CANARY;
  if (process.env.POSTFORGE_SHOWCASE_DEPLOYMENT === "1") {
    if (name !== "outpost-server" || readEmailProvider() !== name || cohort || process.env.OUTPOST_LEGACY_DRAIN === "1") {
      throw new Error("Central mail profile required");
    }
    return createCentralEmailProvider();
  }
  if (!cohort) return createTransport(name);
  const admin = readAdminEmail();
  if (cohort !== "admin" || name !== "outpost" || process.env.VERCEL_ENV !== "production" ||
      !admin || !/^[^@\s,;<>]+@[^@\s,;<>]+$/.test(admin)) {
    throw new Error("Invalid central account cohort");
  }
  const central = createCentralEmailProvider();
  const legacy = createTransport(name);
  return {
    send(input) {
      const target = input.to.toLowerCase() === admin ? central : legacy;
      return target.send(input);
    },
  };
}

function createTransport(name: EmailProviderName): EmailProvider {
  if (name === "outpost-server") return createCentralEmailProvider();

  if (name === "console") {
    return devEmailProvider;
  }

  if (name === "outpost") {
    return createOutpostEmailProvider();
  }

  const apiKey = readResendApiKey();
  if (!apiKey) {
    throw new Error("RESEND_API_KEY is required when EMAIL_PROVIDER=resend");
  }

  const from = readEmailFrom();
  if (!from) {
    throw new Error("EMAIL_FROM is required when EMAIL_PROVIDER=resend");
  }

  return createResendEmailProvider({
    apiKey,
    from,
    replyTo: readEmailReplyTo(),
  });
}
