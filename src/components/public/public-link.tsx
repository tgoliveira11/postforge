import Link from "next/link";
import type { ComponentProps } from "react";
import { idlePilot } from "@/lib/showcase-idle";

type Props = ComponentProps<typeof Link> & { secondary?: boolean };

// Evaluate server flags before crossing the client boundary. Never force prefetch on.
export function disablePrefetch(href: Props["href"], secondary = false) {
  const path = typeof href === "string" ? href : (href.pathname ?? "");
  return (
    idlePilot() ||
    process.env.READER_LINK_PREFETCH === "off" ||
    (process.env.READER_TOPIC_PREFETCH === "off" && /^\/(tags|categories)(?:[/?#]|$)/.test(path)) ||
    (secondary && process.env.READER_SECONDARY_PREFETCH === "off")
  );
}

export default function PublicLink({ secondary, ...props }: Props) {
  return <Link {...props} prefetch={disablePrefetch(props.href, secondary) ? false : props.prefetch} />;
}
