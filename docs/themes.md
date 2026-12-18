# Public themes

Existing sites can leave `POSTFORGE_THEME` unset. The only bundled theme is
`default`. The server trims the setting and looks up a case-sensitive name
in `src/themes/registry.ts`. Blank or unknown names use the original design.
The setting never selects a file path or URL.

`PUBLIC_SITE_THEME` still controls light and dark mode. Admin pages, authentication,
feeds and APIs do not use the public theme registry.

## Customize one view

Create `src/themes/journal/index.tsx` with a small home page override.

```tsx
import { defaultTheme } from "../default";
import type { PublicTheme } from "../types";

export const journalTheme = {
  ...defaultTheme,
  Home(props) {
    return (
      <>
        <p>From the editor’s desk</p>
        <defaultTheme.Home {...props} />
      </>
    );
  },
} satisfies PublicTheme;
```

Import `journalTheme` from `"./journal"` in `src/themes/registry.ts` and add
`["journal", journalTheme],` alongside the default entry. Set
`POSTFORGE_THEME=journal` in the target environment and rebuild. To revert,
remove the variable and redeploy.

- Override `Layout` for a different header or footer. Render its children once,
  inside a main landmark. Use CSS Modules for styles specific to a theme.
- See `src/themes/types.ts` for the data supplied to each view. Routes own data
  loading, redirects, metadata, article tracking and structured data. Keep
  article HTML and the `data-article-content` marker when customizing `Article`.
- Keep views on the server and isolate interactive elements in client components.
  Import defaults directly from `../default` to avoid a cycle with the registry.

## Updating a customized site

No database migration, new dependency or environment change is required.
The shared components in `src/components/public` and global styles remain in
place. The consumer sync manifest does not distribute the new views.

If your site edited JSX in `src/app/(public)`, compare those changes with
`src/themes/default` before merging upstream. Move local presentation into
overrides and preserve any route-specific logic. Preview with your own data,
including an empty home page, paginated archives, search and article navigation.
Run `npm run validate` with a disposable database and follow the
[public smoke test instructions](contributing.md) before deploying.
