import { describe, expect, it } from "vitest";
import { articleMilestones, isEntryArticle, recordArticleEntry } from "./article-engagement";

describe("article engagement", () => {
  it("distinguishes direct and external entries from internal navigation", () => {
    const origin = "https://blog.example";
    expect(isEntryArticle("/blog/post", origin, "")).toBe(true);
    expect(isEntryArticle("/blog/post", origin, "https://elsewhere.example/private?q=secret")).toBe(true);
    expect(isEntryArticle("/blog/post", origin, origin + "/blog")).toBe(false);
    expect(isEntryArticle("/tags", origin, undefined)).toBe(false);
  });

  it("records entry once per session and tolerates blocked storage", () => {
    const data = new Map<string, string>();
    const storage = () => ({
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value); },
    });
    expect(recordArticleEntry(storage, "measurement")).toBe(true);
    expect(recordArticleEntry(storage, "measurement")).toBe(false);
    expect(recordArticleEntry(() => { throw new Error("disabled"); }, "measurement")).toBe(true);
  });

  it("records only newly reached milestones and ignores content out of view", () => {
    const recorded = new Set<number>();
    expect(articleMilestones(800, 900, 1000, recorded)).toEqual([]);
    expect(articleMilestones(800, 0, 0, recorded)).toEqual([]);
    expect(articleMilestones(800, 510, 1000, recorded)).toEqual([25]);
    expect(articleMilestones(800, -101, 1000, recorded)).toEqual([50, 75, 90]);
    expect(articleMilestones(800, -101, 1000, recorded)).toEqual([]);
  });
});
