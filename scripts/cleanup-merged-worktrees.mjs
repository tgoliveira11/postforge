import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const disposable = new Set([
  "node_modules/", ".next/", "coverage/", "next-env.d.ts", "tsconfig.tsbuildinfo",
]);

export function eligible(worktree, merged, status) {
  const branch = worktree.branch?.replace(/^refs\/heads\//, "");
  return Boolean(
    branch && branch !== "main" && !worktree.locked && !worktree.prunable &&
    merged.some((pr) => pr.headRefName === branch && pr.headRefOid === worktree.HEAD &&
      pr.baseRefName === "main" && pr.isCrossRepository === false) &&
    status.split("\0").filter(Boolean).every((entry) =>
      entry.startsWith("!! ") && disposable.has(entry.slice(3))),
  );
}

function run(file, args) {
  return execFileSync(file, args, { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
}

export function main(args) {
  if (args.length && (args.length !== 1 || args[0] !== "--apply")) {
    throw new Error("Usage: node scripts/cleanup-merged-worktrees.mjs [--apply]");
  }
  const [primary, ...linked] = run("git", ["worktree", "list", "--porcelain", "-z"])
    .trimEnd().split("\0\0").filter(Boolean).map((record) =>
      Object.fromEntries(record.split("\0").map((field) => {
        const space = field.indexOf(" ");
        return space < 0 ? [field, true] : [field.slice(0, space), field.slice(space + 1)];
      })),
    );
  const current = run("git", ["rev-parse", "--show-toplevel"]).trimEnd();
  if (current !== primary.worktree) throw new Error("Run from the primary checkout");

  const merged = JSON.parse(run("gh", [
    "pr", "list", "--state", "merged", "--base", "main", "--limit", "1000",
    "--json", "headRefName,headRefOid,baseRefName,isCrossRepository",
  ]));
  let failed = false;
  for (const worktree of linked) {
    const path = worktree.worktree;
    try {
      if (worktree.locked || worktree.prunable) {
        console.log(`Skipped: ${path}`);
        continue;
      }
      const status = run("git", ["-C", path, "status", "--porcelain=v1", "-z",
        "--untracked-files=normal", "--ignored=matching"]);
      if (!eligible(worktree, merged, status)) {
        console.log(`Skipped: ${path}`);
        continue;
      }
      if (args[0] === "--apply") {
        run("git", ["worktree", "remove", "--", path]);
        console.log(`Removed: ${path}`);
      } else {
        console.log(`Would remove: ${path}`);
      }
    } catch (error) {
      console.error(`Could not process ${path}: ${error.message}`);
      failed = true;
    }
  }
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
