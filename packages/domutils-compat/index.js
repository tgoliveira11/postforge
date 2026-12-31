// Cheerio Select 2 and CSS Select 5 expect the former DomUtils.isTag export.
// Keep traversal in the patched upstream library and restore only that predicate.
export * from "domutils-fixed";
export { isTag } from "domhandler";
