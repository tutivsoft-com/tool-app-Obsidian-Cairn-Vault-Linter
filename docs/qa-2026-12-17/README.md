# Cairn offline checks, 17 December 2026

Tested the [public bundle](../../main.js) and [stylesheet](../../styles.css) at `99e7193` (manifest 3.4.89). These observations apply to that checkout. The published 3.4.88 JavaScript and manifest have different hashes.

## Check payment needs a fix

1. In an isolated test host, supply a linked synthetic account with a saved version 2 purchase, matching owner, checkout ID, retry key and four credits. Stub persistence and all requests.
2. Make the status request return HTTP 503. Press **Check payment** once and verify that the host received one request.
3. Expect a retry message, unchanged pending purchase and unchanged balance. Both layouts showed “Purchase status checked” despite the failure. The saved state stayed intact.
4. Repeat with HTTP 200 and an empty object. The misleading message recurred. A thrown network error correctly showed a retry message. A matching pending response correctly showed the checked message. The original key and four credits survived each case.

In [billing-checkout.ts](../../src/billing-checkout.ts), the recovery function can return early without validating a response. The button treats a normal return with a pending purchase as a successful lookup. A regression test should require an explicit verified result before showing that message. This issue concerns the status text. No credits were granted in the test.

## Coverage

Node syntax checking passed. An isolated Node VM exercised the bundled scanner with broken links, an absent heading, a missing embed, a duplicate link, ignored templates and a simulated unreadable file. Scope, cancellation and overlapping or stale edit checks passed.

Playwright ran the bundle in offline headless Chromium with synthetic notes, in-memory exports and a minimal Obsidian API and theme substitute. The two layouts used 840 × 800 and 390 × 800 viewports. The captures show plugin-rendered controls inside that harness.

- Exercised all four scan scopes, missing active note and folder, cancellation, stale report rescan, comparisons, context, filters, planned notes, ignore and restore, note navigation and repair preview.
- Created Markdown, CSV and JSON reports in memory. Also opened a clean report export, cancelled the preview and checked that a folder named `all` has a distinct filter value.
- Exercised simple and advanced settings, scan rules and thresholds, reset, Help, account validation, unavailable pricing, balance refresh while disconnected and AI controls with external requests blocked.
- Native Obsidian desktop and mobile, real filesystem and editor behavior, successful AI responses, live accounts, payment fulfillment, paid repair writes and rollback remain unverified.

## Screenshots

| View | 840 px | 390 px |
| --- | --- | --- |
| First open and version | [Wide](wide/01-home.webp) | [Narrow](narrow/01-home.webp) |
| Scan details and context | [Wide](wide/02-report.webp) | [Narrow](narrow/02-report.webp) |
| Filters | [Wide](wide/03-filters.webp) | [Narrow](narrow/03-filters.webp) |
| Repair selection | [Wide](wide/04-review.webp) | [Narrow](narrow/04-review.webp) |
| Ignore rule | [Wide](wide/05-ignore.webp) | [Narrow](narrow/05-ignore.webp) |
| Markdown preview | [Wide](wide/06-export.webp) | [Narrow](narrow/06-export.webp) |
| Account and unavailable pricing | [Wide](wide/07-account.webp) | [Narrow](narrow/07-account.webp) |
| AI options | [Wide](wide/08-tools.webp) | [Narrow](narrow/08-tools.webp) |
| Help | [Wide](wide/09-help.webp) | [Narrow](narrow/09-help.webp) |
| Check payment after HTTP 503 | [Wide](wide/10-check.webp) | [Narrow](narrow/10-check.webp) |
