# Public themes

Existing sites can leave `POSTFORGE_THEME` unset. Bundled themes are
`default` and `showcase`. The server trims the setting and looks up a case-sensitive name
in `src/themes/registry.ts`. Blank or unknown names use the original design.
The setting never selects a file path or URL.

`PUBLIC_SITE_THEME` still controls light and dark mode. Admin pages, authentication,
feeds and APIs do not use the public theme registry.

## Run the official Showcase

Set `POSTFORGE_THEME=showcase` in the target environment and restart or redeploy.
The English home page promotes PostForge and links to its GitHub template.
It reads the release version from the package and shows the site's own published
articles. An empty archive is supported. There is no seed, database migration
or dependency on a specific domain, article slug or analytics account.

The Showcase layout supplies the header, local fonts, colors and full-width
home page. The other views reuse the default components. The workshop renders
sanitized Markdown locally, disables links and replaces images with alt text.
It never saves or submits drafts. The Publisher guide is public, but enabling
this theme does not enable the MCP write endpoint.

For optional analytics, use your own measurement ID and follow the
[Showcase event map](analytics-events.md#showcase-event-map). To return to the
original blog, unset `POSTFORGE_THEME` and redeploy.

See the [hosted Showcase runbook](showcase-vercel.md) for the official deployment only.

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

Run `npm ci` to install the bundled fonts from the lockfile. No database migration or environment change is required.
The shared components in `src/components/public` and global styles remain in
place. The consumer sync manifest does not distribute the new views.

If your site edited JSX in `src/app/(public)`, compare those changes with
`src/themes/default` before merging upstream. Move local presentation into
overrides and preserve any route-specific logic. Preview with your own data,
including an empty home page, paginated archives, search and article navigation.
Run `npm run validate` with a disposable database and follow the
[public smoke test instructions](contributing.md) before deploying.
