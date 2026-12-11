import assert from "node:assert/strict";
import { test } from "node:test";
import { hasOnlyDocumentationChanges } from "./docs-only.mjs";

const policy = { files: ["GUIDE.md"], markdownDirectories: ["handbook"] };

test("accepts only the caller's internal documentation paths", () => {
  assert.equal(hasOnlyDocumentationChanges(["GUIDE.md", "handbook/team/process.md"], policy), true);
  assert.equal(hasOnlyDocumentationChanges(["AGENTS.md"], policy), false);
  assert.equal(hasOnlyDocumentationChanges(["handbook-public/guide.md"], policy), false);
});

test("rejects mixed changes and empty diffs", () => {
  assert.equal(hasOnlyDocumentationChanges(["GUIDE.md", "src/page.ts"], policy), false);
  assert.equal(hasOnlyDocumentationChanges(["handbook/diagram.png"], policy), false);
  assert.equal(hasOnlyDocumentationChanges([], policy), false);
});
