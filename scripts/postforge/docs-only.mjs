// Extracted from tgoliveira11-tech's Vercel build rule. Callers own the policy.
export function hasOnlyDocumentationChanges(paths, { files, markdownDirectories }) {
  const exactPaths = new Set(files);
  return paths.length > 0 && paths.every((path) =>
    exactPaths.has(path) ||
    (path.endsWith(".md") && markdownDirectories.some((directory) => path.startsWith(`${directory}/`))),
  );
}
