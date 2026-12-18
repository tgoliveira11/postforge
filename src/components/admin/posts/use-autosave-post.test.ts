import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { autosavePostAction } from "@/modules/posts/admin-posts.actions";
import { useAutosavePost } from "./use-autosave-post";

vi.mock("@/modules/posts/admin-posts.actions", () => ({ autosavePostAction: vi.fn() }));

// Mount the hook's listeners in the Node test environment for a single save cycle.
vi.mock("react", () => ({
  useRef: (current: unknown) => ({ current }),
  useState: (initial: unknown) => [initial, vi.fn()],
  useCallback: (callback: unknown) => callback,
  useEffect: (effect: () => void) => effect(),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("resaves newer input received while the previous snapshot is being saved", async () => {
  vi.useFakeTimers();
  const form = new EventTarget();
  let markdown = "Initial";
  vi.stubGlobal("HTMLFormElement", EventTarget);
  vi.stubGlobal("document", Object.assign(new EventTarget(), { getElementById: () => form }));
  vi.stubGlobal("FormData", class extends FormData {
    constructor() {
      super();
      this.set("contentMarkdown", markdown);
    }
  });
  let finishFirst!: (result: { ok: boolean }) => void;
  const first = new Promise<{ ok: boolean }>(resolve => { finishFirst = resolve; });
  const save = vi.mocked(autosavePostAction).mockResolvedValue({ ok: true }).mockReturnValueOnce(first);
  useAutosavePost({ postId: "post", postStatus: "draft", formId: "form", debounceMs: 100 });
  await vi.advanceTimersByTimeAsync(0);

  markdown = "First";
  form.dispatchEvent(new Event("input"));
  await vi.advanceTimersByTimeAsync(100);
  expect(save).toHaveBeenCalledOnce();

  markdown = "Second";
  form.dispatchEvent(new Event("input"));
  finishFirst({ ok: true });
  await vi.advanceTimersByTimeAsync(500);
  expect(save.mock.calls.map(([, data]) => data.get("contentMarkdown"))).toEqual(["First", "Second"]);
});

it("relies on server revalidation and only resets the baseline for a new action result", () => {
  const form = readFileSync("src/components/admin/posts/post-editor-form.tsx", "utf8");
  expect(form).not.toContain("router.refresh(");
  expect(form).toContain("[state, syncBaseline]");
  expect(form).not.toContain("post.updatedAt.toISOString()");
});
