import { load } from "cheerio";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import RootLayout from "../layout";
import Login from "./page";
import Challenge from "./2fa/page";

const mocks = vi.hoisted(() => ({
  cookies: vi.fn(),
  session: vi.fn(),
  email: vi.fn(),
  provider: vi.fn(),
}));
vi.mock("@/components/providers", async (original) => {
  const { Providers } = await original<typeof import("@/components/providers")>();
  return {
    Providers(props: Parameters<typeof Providers>[0]) {
      mocks.provider(props.initialSession);
      return <Providers {...props} />;
    },
  };
});
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: mocks.cookies }) }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/login",
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next-auth", () => ({ getServerSession: mocks.session }));
vi.mock("@tgoliveira/secure-auth/next", async (original) => ({
  ...await original<typeof import("@tgoliveira/secure-auth/next")>(),
  getLoginTwoFactorInitialUsernameEmail: mocks.email,
}));
vi.mock("@/lib/auth/secure-auth", async () => {
  const { secureAuth } = await vi.importActual<typeof import("@/lib/auth/secure-auth")>("@/lib/auth/secure-auth");
  return {
    secureAuth: {
      uiConfig: secureAuth.uiConfig,
      getServices: async () => ({ getAuthOptions: () => ({}) }),
    },
  };
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.cookies.mockReturnValue([]);
});

async function render(children: React.ReactNode) {
  return load(renderToStaticMarkup(await RootLayout({ children })));
}

it("renders the guest and password steps in separate documents", async () => {
  const page = await Login({ searchParams: Promise.resolve({}) });
  expect(page.props).toMatchObject({ twoStep: true, autoSubmitSavedLogin: true, initialPasswordStep: false });
  const guest = await render(page);
  expect(guest('input[autocomplete="username"]')).toHaveLength(1);
  expect(guest('#login-password-block:not([hidden])')).toHaveLength(0);
  expect(guest("body").text()).toMatch(/passkey/i);
  const password = await render(await Login({ searchParams: Promise.resolve({ step: "password" }) }));
  expect(password('#login-password-block:not([hidden]) input[autocomplete="current-password"]')).toHaveLength(1);
  for (const screen of [guest, password]) {
    const passkeys = screen("button").filter((_, button) =>
      /passkey/i.test(screen(button).text()) && !screen(button).closest("[hidden]").length
    );
    expect(passkeys).toHaveLength(1);
  }
  expect(mocks.session).not.toHaveBeenCalled();
});

it.each(["credentials", "oauth"])("renders the %s challenge before hydration", async mode => {
  const email = "reader@example.test";
  if (mode === "credentials") mocks.email.mockResolvedValue(email);
  else {
    mocks.cookies.mockReturnValue([{ name: "__Secure-next-auth.session-token.0" }]);
    mocks.session.mockResolvedValue({ user: { email }, twoFactorPending: true, privateToken: "omit-me" });
  }
  const challenge = await Challenge({ searchParams: Promise.resolve({ mode }) });
  const root = await RootLayout({ children: challenge });
  const $ = load(renderToStaticMarkup(root));
  expect(mocks.provider).toHaveBeenCalledWith(mode === "credentials" ? null : {
    user: { email },
    twoFactorPending: true,
    twoFactorVerified: false,
    emailVerificationRequired: false,
    expires: undefined,
  });
  expect($('input[type="email"][readonly][name="username"][autocomplete="username"]').val()).toBe(email);
  expect($('input[name="mode"]').val()).toBe(mode);
  expect($('details input[name="backupCode"]')).toHaveLength(1);
  expect($('input[autocomplete="one-time-code"][maxlength="6"]')).toHaveLength(1);
  expect(mocks.email).toHaveBeenCalledTimes(mode === "credentials" ? 1 : 0);
});
