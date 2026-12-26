import { expect, it, vi } from "vitest";
import { lookupPublished } from "./reader-contract";

const readSnapshot = vi.hoisted(() => vi.fn());
vi.mock("./catalog", () => ({ readSnapshot }));

it("distinguishes published, absent and unavailable across generations", async () => {
  const card = { post: { slug: "one" } };
  readSnapshot
    .mockResolvedValueOnce({ data: { cards: [card] } })
    .mockResolvedValueOnce({ data: { cards: [] } })
    .mockResolvedValueOnce(undefined);
  expect(await lookupPublished("one")).toEqual({ state: "hit", card });
  expect(await lookupPublished("one")).toEqual({ state: "absent" });
  expect(await lookupPublished("one")).toEqual({ state: "fallback" });
});
