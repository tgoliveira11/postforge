// Offline comparison of committed blobs only. Inventory paths never become filesystem paths.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const version = /^\d+\.\d+\.\d+$/;
const hash = /^[a-f0-9]{64}$/;
const sha = /^[a-f0-9]{40}$/;
const git = (cwd, ...args) => execFileSync("git", args, { cwd, maxBuffer: 64 * 1024 * 1024 });
const ref = (cwd, name) =>
  git(cwd, "rev-parse", "--verify", name + "^{commit}")
    .toString()
    .trim();
function files(cwd, commit) {
  const rows = git(cwd, "ls-tree", "-rz", commit).toString().split("\0").filter(Boolean);
  return new Map(
    rows.map((row) => {
      const i = row.indexOf("\t");
      const [mode, , id] = row.slice(0, i).split(" ");
      return [row.slice(i + 1), { mode, id }];
    }),
  );
}
function digest(cwd, file) {
  if (!/^100(644|755)$/.test(file.mode)) throw Error("Expected a regular tracked file");
  return createHash("sha256")
    .update(git(cwd, "cat-file", "blob", file.id))
    .digest("hex");
}
export function surface(path) {
  if (/^(docs\/|.*\.md$)/.test(path)) return "documentation";
  if (/^(package(-lock)?\.json|packages\/|VERSION$)/.test(path)) return "dependencies";
  if (/^(drizzle\/|src\/db\/)|\.schema\.ts$/.test(path)) return "database";
  if (/^(\.github\/|scripts\/)/.test(path)) return "automation";
  if (/^e2e\/|\.test\./.test(path)) return "tests";
  if (/article-mcp|\/mcp\//.test(path)) return "mcp";
  if (/\/auth\/|\/login\/|passkey/.test(path)) return "auth";
  if (/\/admin\//.test(path)) return "admin";
  if (/\/assets\/|media|image-viewer/.test(path)) return "media";
  if (/^src\/modules\/public\//.test(path)) return "reader";
  if (/^src\/(themes|components\/public|app\/\(public\))\//.test(path)) return "public";
  return "other";
}
export function inventory(cwd) {
  const commit = ref(cwd, "HEAD");
  const current = git(cwd, "show", commit + ":VERSION")
    .toString()
    .trim();
  const baseTag = git(
    cwd,
    "describe",
    "--tags",
    "--first-parent",
    "--abbrev=0",
    "--match",
    "v[0-9]*",
    commit + "^",
  )
    .toString()
    .trim();
  if (!version.test(current) || !/^v\d+\.\d+\.\d+$/.test(baseTag) || baseTag === "v" + current)
    throw Error("Expected a new version and a previous stable tag");
  const baseCommit = ref(cwd, baseTag);
  const before = files(cwd, baseCommit),
    after = files(cwd, commit);
  const changes = [];
  for (const path of [...new Set([...before.keys(), ...after.keys()])].sort()) {
    const a = before.get(path),
      b = after.get(path);
    if (a?.id === b?.id && a?.mode === b?.mode) continue;
    changes.push({
      path,
      surface: surface(path),
      status: !b ? "D" : a ? "M" : "A",
      sha256: b ? digest(cwd, b) : null,
      mode: b?.mode ?? null,
    });
  }
  return { schemaVersion: 1, version: current, commit, baseTag, baseCommit, changes };
}
export function compare(input, cwd) {
  if (
    input.schemaVersion !== 1 ||
    !version.test(input.version) ||
    !sha.test(input.commit) ||
    !sha.test(input.baseCommit) ||
    !/^v\d+\.\d+\.\d+$/.test(input.baseTag) ||
    !Array.isArray(input.changes)
  )
    throw Error("Invalid inventory");
  const consumer = ref(cwd, "HEAD");
  const tree = files(cwd, consumer),
    seen = new Set(),
    review = [];
  for (const entry of input.changes) {
    const { path, status, mode, sha256 } = entry;
    if (
      typeof path !== "string" ||
      path.split("/").some((p) => !p || p === "." || p === ".." || p === ".git") ||
      /[\\\x00-\x1f]/.test(path) ||
      seen.has(path) ||
      entry.surface !== surface(path) ||
      !["A", "M", "D"].includes(status) ||
      (status === "D"
        ? mode !== null || sha256 !== null
        : !["100644", "100755"].includes(mode) || !hash.test(sha256))
    )
      throw Error("Invalid change");
    seen.add(path);
    const local = tree.get(path);
    const reason =
      status === "D"
        ? local && "removed-upstream"
        : !local
          ? "missing"
          : local.mode !== mode || digest(cwd, local) !== sha256
            ? "different"
            : null;
    if (reason) review.push({ path, surface: entry.surface, reason });
  }
  return { consumer, upstream: input.commit, checked: seen.size, review };
}

export function run(source, root) {
  if (source === "--generate") {
    const data = inventory(root);
    if (compare(data, root).review.length) throw Error("Self-check failed");
    return data;
  }
  if (!source || !root) throw Error("Expected inventory JSON and consumer checkout");
  return compare(JSON.parse(readFileSync(source, "utf8")), root);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = run(process.argv[2], process.argv[2] === "--generate" ? "." : process.argv[3]);
  console.log(JSON.stringify(result, null, 2));
  if (result.review?.length) process.exitCode = 2;
}
