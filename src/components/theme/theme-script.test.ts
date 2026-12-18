import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { ThemeScript } from "./theme-script";

function runTheme(forcedTheme: "dark" | "light" | null, pathname: string, stored: string | null) {
  const props = ThemeScript({ forcedPublicTheme: forcedTheme }).props;
  const attributes = new Map<string, string>();
  const documentElement = { style: {}, setAttribute: (key: string, value: string) => attributes.set(key, value) };
  runInNewContext(props.dangerouslySetInnerHTML.__html, {
    document: { currentScript: { dataset: {
      forcedTheme: props["data-forced-theme"],
      storageKey: props["data-storage-key"],
    } }, documentElement },
    location: { pathname },
    localStorage: { getItem: () => stored },
  });
  return attributes.get("data-theme");
}

describe("early theme bootstrap", () => {
  it("uses a fixed script and reads the forced theme as data", () => {
    const light = ThemeScript({ forcedPublicTheme: "light" }).props;
    const dark = ThemeScript({ forcedPublicTheme: "dark" }).props;
    expect(light.dangerouslySetInnerHTML.__html).toBe(dark.dangerouslySetInnerHTML.__html);
    expect(light["data-forced-theme"]).toBe("light");
    expect(dark["data-forced-theme"]).toBe("dark");
  });

  it("preserves the public forced theme and administrator preference", () => {
    expect(runTheme("dark", "/", "light")).toBe("dark");
    expect(runTheme("dark", "/admin", "light")).toBe("light");
    expect(runTheme(null, "/", "dark")).toBe("dark");
  });
});
