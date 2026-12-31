"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";

const NAV_LINKS = [
  { href: "/blog", label: "Blog" },
  { href: "/tags", label: "Tags" },
  { href: "/categories", label: "Categories" },
  { href: "/search", label: "Search" },
] as const;

type Policy = { disableLinks?: boolean; disableTopics?: boolean };

function NavigationLinks({ pathname, onNavigate, disableLinks, disableTopics }: Policy & {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <ul className="flex flex-col gap-1 md:flex-row md:gap-2">
      {NAV_LINKS.map(({ href, label }) => {
        const currentPage = pathname === href;
        const activeSection = currentPage || pathname.startsWith(href + "/");
        return (
          <li key={href}>
            <Link
              href={href}
              prefetch={disableLinks || (disableTopics && (href === "/tags" || href === "/categories")) ? false : undefined}
              onNavigate={onNavigate}
              aria-current={currentPage ? "page" : undefined}
              className={`flex min-h-11 items-center whitespace-nowrap rounded-md px-3 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)] ${
                activeSection
                  ? "bg-[var(--accent-muted)] text-[var(--primary)]"
                  : "text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)]"
              }`}
            >
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function SiteNav(policy: Policy = {}) {
  const pathname = usePathname();
  const disclosure = useRef<HTMLDetailsElement>(null);
  const menuToggle = useRef<HTMLElement>(null);

  function closeMenu() {
    if (disclosure.current) disclosure.current.open = false;
  }

  return (
    <nav aria-label="Main navigation">
      <div className="hidden md:block">
        <NavigationLinks {...policy} pathname={pathname} />
      </div>
      <details
        key={pathname}
        ref={disclosure}
        className="relative md:hidden"
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !event.currentTarget.open) return;
          event.preventDefault();
          closeMenu();
          menuToggle.current?.focus();
        }}
      >
        <summary
          ref={menuToggle}
          className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-3 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]"
        >
          Menu <span aria-hidden="true">▾</span>
        </summary>
        <div className="absolute left-0 top-full z-10 mt-2 min-w-40 rounded-lg border border-[var(--border)] bg-[var(--card)] p-2 shadow-[var(--shadow-sm)]">
          <NavigationLinks {...policy} pathname={pathname} onNavigate={closeMenu} />
        </div>
      </details>
    </nav>
  );
}
