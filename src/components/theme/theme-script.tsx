import { THEME_STORAGE_KEY } from "@/lib/theme";
import type { ForcedPublicTheme } from "@/lib/env";

export function ThemeScript({
  forcedPublicTheme = null,
  nonce,
}: {
  nonce?: string;
  forcedPublicTheme?: ForcedPublicTheme | null;
}) {
  const script = `(function(){try{var config=document.currentScript;var forced=config.dataset.forcedTheme;var isAdmin=location.pathname.indexOf("/admin")===0;if(forced&&(forced==="light"||forced==="dark")&&!isAdmin){document.documentElement.setAttribute("data-theme",forced);document.documentElement.style.colorScheme=forced;return;}var key=config.dataset.storageKey;var stored=localStorage.getItem(key);var theme=stored==="dark"?"dark":"light";document.documentElement.setAttribute("data-theme",theme);document.documentElement.style.colorScheme=theme;}catch(e){document.documentElement.setAttribute("data-theme","light");document.documentElement.style.colorScheme="light";}})();`;

  return <script nonce={nonce} data-forced-theme={forcedPublicTheme ?? undefined} data-storage-key={THEME_STORAGE_KEY} dangerouslySetInnerHTML={{ __html: script }} />;
}
