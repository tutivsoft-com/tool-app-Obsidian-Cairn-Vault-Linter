# Cairn Vault Linter

Inspect vault hygiene and apply supported repairs with recovery records.

## Use

Install or update the plugin through Obsidian Community plugins, then enable it. Open the Cairn view from the ribbon or run **Scan full vault**, **Scan current note**, **Scan current folder**, or **Scan changed notes (incremental)** from the command palette. Review proposed repairs in the report before applying them. Existing preferences and local recovery records are retained.

## Account and billing

Connect your Constance account in plugin settings. If you create an account, confirm the email link and then connect again. Authentication, current offers, free allowance, purchased balance and payment confirmation use the Constance v2 service at https://app.tutivsoft.com.

Current paid names, descriptions, prices, currencies and included units come from the payment provider through Constance. Refresh the displayed offers before buying. If current pricing cannot be verified, buying is unavailable. Only canonical payment fulfillment grants credits. A completed purchase stays saved until the refreshed balance is saved and acknowledged. Pending requests retain their original identity after a retry or restart. Account and Buy credits use separate theme-aware sections with standard Obsidian controls. Balance summaries stay with Account. Purchase progress and elapsed time appear directly below the offers. Automatic checks begin after three seconds, then every five seconds for up to five minutes. Check payment and Cancel current purchase are the only purchase-status actions. Completion requires canonical fulfillment, a saved refreshed balance and acknowledgement of the original purchase. A browser return or timer does not grant credits.

New purchases use Paddle and USD. Existing historical purchases retain their original provider. No payment credentials are bundled in the plugin.

## Privacy and recovery

Account requests send authentication and billing information to Constance. Passwords are not saved. Session credentials and recovery state are kept in local plugin settings. Billing requests do not contain note or image contents. The main processing workflow stays local. Basic app usage events use the existing analytics service without note contents. The local diagnostic buffer is separate from automatic startup and plugin error reports sent to Datadog. Reports include the plugin version, platform, error details and recent action names. Credentials are redacted; details from a failed operation can include file paths or content.

Uncertain older billing records are retained and are never replayed as new v2 charges. Connect the original account and contact support if an earlier operation needs recovery.

## Community release 3.4.80

This release fixes vault scanning, link resolution, and duplicate repair and preserves repair labels.

Requires Obsidian 1.5.0 or later. [Release 3.4.80 on GitHub](https://github.com/tutivsoft-com/tool-app-Obsidian-Cairn-Vault-Linter/releases/tag/3.4.80).

## Support

Select **Open Help** in the plugin settings or run **Open documentation** from the command palette. Use **Copy diagnostic log** to include recent plugin events when reporting a problem. For a billing problem, retain the original purchase or operation identity and use the account portal. Do not share passwords or session tokens.
