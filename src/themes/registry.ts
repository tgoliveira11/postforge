import "server-only";
import { defaultTheme } from "./default";
import type { PublicTheme } from "./types";

const themes = new Map<string, PublicTheme>([
  ["default", defaultTheme],
]);

export function getPublicTheme(): PublicTheme {
  const name = process.env.POSTFORGE_THEME?.trim();
  return (name && themes.get(name)) || defaultTheme;
}
