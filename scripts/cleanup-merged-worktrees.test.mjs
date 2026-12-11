import { afterEach, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { eligible, main } from "./cleanup-merged-worktrees.mjs";

const worktree = { branch: "refs/heads/feature/email", HEAD: "abc" };
const merged = [{
  headRefName: "feature/email", headRefOid: "abc", baseRefName: "main", isCrossRepository: false,
}];

describe("merged worktree cleanup", () => {
  it("only allows a matching clean checkout and known build artifacts", () => {
    expect(eligible(worktree, merged, "")).toBe(true);
    expect(eligible(worktree, merged, "!! node_modules/\0!! .next/\0")).toBe(true);
  });

  it.each([" M src/file.ts\0", "?? notes.md\0", "!! .env.local\0"])(
    "preserves local data %j", (status) => expect(eligible(worktree, merged, status)).toBe(false),
  );

  it("skips open, advanced, locked, detached, fork, and main worktrees", () => {
    expect(eligible(worktree, [], "")).toBe(false);
    expect(eligible({ ...worktree, HEAD: "new" }, merged, "")).toBe(false);
    expect(eligible({ ...worktree, locked: true }, merged, "")).toBe(false);
    expect(eligible({ HEAD: "abc" }, merged, "")).toBe(false);
    expect(eligible(worktree, [{ ...merged[0], isCrossRepository: true }], "")).toBe(false);
    expect(eligible({ ...worktree, branch: "refs/heads/main" }, merged, "")).toBe(false);
  });
});

vi.mock("node:child_process", () => ({ execFileSync: vi.fn() }));

describe("cleanup command", () => {
  afterEach(() => {
    vi.resetAllMocks();
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  function setup({ current = "/repo", fail = false } = {}) {
    const output = [
      "worktree /repo", "HEAD main-commit", "branch refs/heads/main", "",
      "worktree /matched", "HEAD abc", "branch refs/heads/feature/email", "",
      "worktree /locked", "HEAD abc", "locked active task", "",
      "worktree /open", "HEAD other", "branch refs/heads/feature/open", "", "",
    ].join("\0");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(execFileSync).mockImplementation((file, args) => {
      if (file === "gh") return JSON.stringify(merged);
      if (args[0] === "rev-parse") return current + "\n";
      if (args[1] === "list") return output;
      if (args[1] === "remove" && fail) throw new Error("busy");
      return "";
    });
    return log;
  }

  it("previews only matched worktrees", () => {
    const log = setup();
    main([]);
    expect(log.mock.calls.flat()).toEqual([
      "Would remove: /matched", "Skipped: /locked", "Skipped: /open",
    ]);
    expect(execFileSync.mock.calls.some(([, args]) => args.includes("remove"))).toBe(false);
  });

  it("removes only matched worktrees with --apply, without forcing", () => {
    const log = setup();
    main(["--apply"]);
    expect(execFileSync).toHaveBeenCalledWith("git", ["worktree", "remove", "--", "/matched"], expect.any(Object));
    expect(log.mock.calls.flat()).toContain("Removed: /matched");
  });

  it("requires a valid invocation from the primary checkout", () => {
    setup({ current: "/open" });
    expect(() => main(["--force"])).toThrow("Usage");
    expect(() => main([])).toThrow("primary checkout");
  });

  it("reports failed removal and continues checking other worktrees", () => {
    const log = setup({ fail: true });
    main(["--apply"]);
    expect(process.exitCode).toBe(1);
    expect(log.mock.calls.flat()).toContain("Skipped: /open");
  });
});
