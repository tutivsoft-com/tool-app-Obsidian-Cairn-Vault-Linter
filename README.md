# Cairn Vault Linter

Inspect vault hygiene and apply supported repairs with recovery records.

## Version and availability

The source on this branch identifies itself as 3.4.89. The latest [published release](https://github.com/tutivsoft-com/tool-app-Obsidian-Cairn-Vault-Linter/releases/latest) on 17 December 2026 was 3.4.88. The [Community registry snapshot](https://github.com/obsidianmd/obsidian-releases/blob/8e1dd1caaedb665f0172a8e5452e52fb33267193/community-plugins.json) checked that day did not list `cairn-vault-linter`. See the [offline checks and screenshots](docs/qa-2026-12-17/README.md) for details.

## Release 3.4.88

Adds optional AI review tools, selectable repairs, repair recovery and scan comparisons. Local build and tests passed. [Published on GitHub](https://github.com/tutivsoft-com/tool-app-Obsidian-Cairn-Vault-Linter/releases/tag/3.4.88) and confirmed in Obsidian Community on 4 December 2026.

## Use

If Cairn is already installed, enable it and open its settings. For manual installation, use the matching `main.js`, `manifest.json` and `styles.css` from a single published release in your vault's `.obsidian/plugins/cairn-vault-linter/` folder. Restart Obsidian and enable Cairn under Community plugins. Open the report and choose a vault, note, folder or changed-note scan. Existing preferences and local recovery records are retained.

## Account and billing

Connect your Constance account in plugin settings. If you create an account, confirm the email link and then connect again. Authentication, current offers, free allowance, purchased balance and payment confirmation use the Constance v2 service at https://app.tutivsoft.com.

Current paid names, descriptions, prices, currencies and included units come from the payment provider through Constance. Refresh the displayed offers before buying. If current pricing cannot be verified, buying is unavailable. Only canonical payment fulfillment grants credits. A completed purchase stays saved until the refreshed balance is saved and acknowledged. Pending requests retain their original identity after a retry or restart. Account and Buy credits use separate theme-aware sections with standard Obsidian controls. Balance summaries stay with Account. Purchase progress and elapsed time appear directly below the offers. Automatic checks begin after three seconds, then every five seconds for up to five minutes. Check payment and Cancel current purchase are the only purchase-status actions. Completion requires canonical fulfillment, a saved refreshed balance and acknowledgement of the original purchase. A browser return or timer does not grant credits.

**Known issue in the 3.4.89 source** — Check payment can say the status was checked when the service returned an error. Keep the pending purchase and retry later. Avoid paying a second time.

New purchases use Paddle and USD. Existing historical purchases retain their original provider. No payment credentials are bundled in the plugin.

## Privacy and recovery

Account requests send authentication and billing information to Constance. Passwords are not saved. Session credentials and recovery state are kept in local plugin settings. Billing requests do not contain note or image contents. Scans and deterministic repairs stay local. Seven optional AI review tools send relevant paths, short excerpts or report details to OpenRouter only when requested, using the shared app connection. Basic app usage events use the existing analytics service without note contents. The local diagnostic buffer is separate from automatic startup and plugin error reports sent to Datadog. Reports include the plugin version, platform, error details and recent action names. Credentials are redacted; details from a failed operation can include file paths or content.

Uncertain older billing records are retained and are never replayed as new v2 charges. Connect the original account and contact support if an earlier operation needs recovery.

## Earlier release 3.4.82

Improves scan and report controls, resolves attachment links more reliably, and recovers incremental scans after interruptions. [Release on GitHub](https://github.com/tutivsoft-com/tool-app-Obsidian-Cairn-Vault-Linter/releases/tag/3.4.82).

## Version 3.4.80

Fix vault scanning, link resolution, and duplicate repair. Preserve repair labels.

Requires Obsidian 1.5.0 or later. [GitHub releases](https://github.com/tutivsoft-com/tool-app-Obsidian-Cairn-Vault-Linter/releases).

## Support

Use the plugin's Help or Open documentation command. For a billing problem, retain the original purchase or operation identity and use the account portal. Do not share passwords or session tokens.
