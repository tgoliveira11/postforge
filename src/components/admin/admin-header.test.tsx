import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import { expect, it, vi } from "vitest";
import { AdminHeader } from "./admin-header";
import { secureAuthAdminPageProps } from "./secure-auth-admin-page-props";

vi.mock("@/components/theme/theme-toggle", () => ({ ThemeToggle: () => null }));
vi.mock("./admin-sign-out-button", () => ({ AdminSignOutButton: () => null }));

it("links mobile admins to Security and inherits the login provider's app slug", () => {
  const $ = load(renderToStaticMarkup(<AdminHeader adminEmail="admin@example.test" />));
  expect($('nav[aria-label="Admin quick links"] a[href="/admin/security"]').text()).toBe("Security");
  expect(secureAuthAdminPageProps).not.toHaveProperty("appSlug");
});
