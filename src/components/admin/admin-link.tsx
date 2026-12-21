import Link from "next/link";
import type { ComponentProps } from "react";

// A single admin table can expose dozens of private, dynamic routes.
export default function AdminLink(props: Omit<ComponentProps<typeof Link>, "prefetch">) {
  return <Link {...props} prefetch={false} />;
}
