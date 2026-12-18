# Media transfer and billing report

Use an installed, authenticated Vercel CLI in the intended team scope. Run from the repository root after installing dependencies. No deployment, project link, storage mutation or credential argument is needed.

```sh
npx tsx scripts/media-report.ts --project your-project
npx tsx scripts/media-report.ts --project your-project --views 12000
```

Use the exact project name. If omitted, the script reads `VERCEL_PROJECT_NAME`, then the local `.vercel/project.json` project name. Keep credentials in the CLI session. The script writes a JSON report to standard output. It discards raw CLI errors, unrelated projects, project IDs and individual route names.

## How to read the results

- `productionTransfer7d` sums production Fast Origin Transfer from the Vercel function metrics summary requested with `--since 7d` and daily granularity. Inspect the returned effective time range. Rounding can include partial days. Compare equivalent periods and note the 100-route cap. Totals cover returned routes only.
- `originalAssets` covers /api/assets, `derivatives` covers /api/media including original-byte fallbacks, and `editor` covers /admin/posts/{id}/edit. Other buckets separate admin, API, home, blog and remaining routes. Asset requests can include private traffic.
- Supply a positive integer count of page views for the same production project and effective time range to obtain rounded bytes per 1,000 views. This is a site-wide normalization, including admin and API transfer. It does not measure the bytes transferred in a particular browser session.
- `projectBilling30d` sums reported costs across services for the matching project from `vercel billing usage --group-by project --since 30d`. Costs retain the provider's units and can include other environments. They cannot be attributed to individual routes or compared directly with the seven-day transfer total. Confirm charges and credits on the provider invoice.
- Exit code 1 indicates missing configuration, invalid input or unavailable metrics. Exit code 2 preserves the transfer report with billing set to null when access, project matching or the expected billing format is unavailable. Null does not imply zero cost.

Measure cache hits, browser transfer, request counts, layout shift and mobile LCP independently. Record the exact period and compare before and after deployment under similar traffic. The report makes no changes to caching or billing.
