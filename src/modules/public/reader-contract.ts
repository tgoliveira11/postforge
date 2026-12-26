import { readSnapshot } from "./catalog";

// PF-reader-v1. Only a complete, verified primary can prove a negative.
// Missing article companions never prove absence. Resolve redirects separately.
export async function lookupPublished(slug: string) {
  const snapshot = await readSnapshot();
  if (!snapshot) return { state: "fallback" } as const;
  const card = snapshot.data.cards.find((item) => item.post.slug === slug);
  return card ? ({ state: "hit", card } as const) : ({ state: "absent" } as const);
}
