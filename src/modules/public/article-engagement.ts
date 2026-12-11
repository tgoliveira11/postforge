import { parsePublicHttpUrl } from "./site-origin";

const depthMilestones = [25, 50, 75, 90] as const;

export function isEntryArticle(path: string, origin: string, previous: string | undefined) {
  return path.startsWith("/blog/") && (!previous || parsePublicHttpUrl(previous)?.origin !== origin);
}

export function recordArticleEntry(
  storage: () => Pick<Storage, "getItem" | "setItem">,
  key: string,
) {
  try {
    const session = storage();
    if (session.getItem(key)) return false;
    session.setItem(key, "1");
  } catch {
    // In-memory navigation tracking still prevents duplicates in this document.
  }
  return true;
}

export function articleMilestones(
  viewportHeight: number,
  top: number,
  height: number,
  recorded: Set<number>,
) {
  if (height <= 0 || top >= viewportHeight) return [];
  const depth = ((viewportHeight - top) / height) * 100;
  return depthMilestones.filter((threshold) => {
    if (depth < threshold || recorded.has(threshold)) return false;
    recorded.add(threshold);
    return true;
  });
}
