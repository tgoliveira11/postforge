import Link from "next/link";
import type { ComponentProps } from "react";
import { idlePilot } from "@/lib/showcase-idle";

// Rendering a visible card must not schedule a database read for its target.
export default function PublicLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} prefetch={idlePilot() ? false : props.prefetch} />;
}
