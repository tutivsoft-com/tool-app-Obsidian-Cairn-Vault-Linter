# Cairn Vault Linter 3.4.80 desktop acceptance

Tested on 24 November 2026 in Obsidian **1.15.1** on Windows x64, build **26300.9974**, with a separate Obsidian profile and a vault of synthetic notes and attachments. The test used the exact published plugin assets. An in-process fixture handled account, balance, checkout and repair-credit responses. A rejecting proxy blocked external network requests during the desktop run. Sixteen case groups passed and six defects reproduced. The ten screenshots are captures of Obsidian’s renderer in that run.

## Release identity

The official Community registry maps `cairn-vault-linter` to this public repository. GitHub identified 3.4.80 as the latest published release during this run. The annotated tag resolves to commit `1cf209150c03b4e6a29a8c548e9b3ef8d4b21d9e`. The public `main` baseline was `73c834b409193d2d81a6bdc57de1cb8f1ef3f3ac`. Downloaded assets matched the published SHA-256 digests and the Git blobs at both commits. `node --check` passed for the installed bundle. [Community registry](https://github.com/obsidianmd/obsidian-releases/blob/master/community-plugins.json) · [GitHub release](https://github.com/tutivsoft-com/tool-app-Obsidian-Cairn-Vault-Linter/releases/tag/3.4.80)

| Installed asset | SHA-256 |
| --- | --- |
| `main.js` | `cb87e989efbc647322372848be83ca29255e3dda8ceb7fe26d2b9ac49b6f5c8f` |
| `manifest.json` | `ca03abfe413d8d6970983d527ab905db96ab5ba9638a0cae41772fca9d0c409c` |
| `styles.css` | `a80a3947a5062d4e8a5bfe1be4f09e8a180060a6b340c9a49b609d0173cae4a3` |

## Reproduced defects

| Case | Observed behavior | Evidence |
| --- | --- | --- |
| Folder filter after a scope change | Select **Research** in a full report and scan `Archive/Stub.md`. Cairn reports one finding, the folder field displays no selection, and **Filters (0 shown)** hides the finding. | [Scoped report](screens/03-folder-filter-after-scope.webp) |
| Folder named `all` | With a finding in that folder, the menu has two **All** entries with the same underlying value. Choosing either applies the all-folders filter. | [Report filter controls](screens/02-vault-scan.webp) |
| Empty report export | Scanning the clean control note displays zero findings and provides no **Export report** control. | [Clean report](screens/04-clean-report.webp) |
| Hidden note setting | After enabling and saving **Scan hidden files**, a full scan still omitted the existing `Research/.hidden.md` fixture. | |
| Stale report after a setting change | Toggling **Broken wikilink** made the current report stale internally. The visible report retained an enabled review control and provided no rescan button when settings closed. | |
| Relative attachment link | Cairn flagged the existing Markdown link `../Attachments/field.pdf` in `Research/Cases.md` with **Scan non-Markdown files** both off and on. Obsidian resolved that link to the fixture PDF. | [Full report](screens/02-vault-scan.webp) |

## Case results

| Case | Result | Observation |
| --- | --- | --- |
| Ribbon and command palette | Pass | The ribbon opened Cairn and its first-run scan prompt. The run exercised all ten Cairn palette commands. |
| Detection and comparison | Pass | The synthetic full scan checked seven notes and showed all eleven finding types. Repeating the same scope showed **No change**. Combining the missing-heading and medium-severity filters showed one expected finding. |
| Scan scope controls | Pass | The dropdown and palette exercised full vault, current note, current folder and changed notes. The incremental scan checked one changed note and preserved the earlier findings. |
| Context and sidebar | Pass | The editor menu scanned its note. The Explorer folder menu included nested notes. A mixed folder-and-note selection deduplicated three files. **Open in tab** moved the sidebar view into one report tab. |
| Progress and cancellation | Pass | A delayed synthetic reader exposed progress. The report button and palette command both canceled; the prior completed scan stayed available. The idle cancel produced a notice. |
| Read failure disclosure | Pass | A full scan exposed the injected reader error under **Unreadable or malformed files** and named the affected note. |
| Finding controls and ignore rules | Pass | Context expanded, **Open note** navigated to the synthetic source, and **Ignore** and **Cancel** were observed. Finding, source-note and folder scopes were saved. **Restore finding** and removal from settings restored visibility. |
| Settings and check options | Pass | Simple and Advanced changed which controls appeared. All eleven detector switches were exercised in both directions. Ignored-file patterns and folders changed scope. The three character limits, three line limits, repair-preview switch and output folder were saved. |
| Attachment setting | Pass | The attachment was present in scan scope only when enabled. The Markdown scan count stayed constant. The relative-link defect is listed above. |
| Help and diagnostics | Pass | Both Help entry points opened documentation. The Help scan control ran a vault scan. Settings and command-palette diagnostic controls wrote to a fixture clipboard. Both debug controls were exercised. All five Help disclosures expanded. |
| Automatic windows | Pass | Opt-in displayed the welcome window when the plugin reloaded and saved the seen state. The preference toggled back off. |
| Report export | Pass | Markdown, CSV and JSON opened previews and saved files in the configured folder. Cancel returned to the report. The JSON contained 14 findings for its tested scope. |
| Account and balance | Pass | Reset request, verification resend, registration, reconnect and balance refresh reached the account fixture. The account showed 20 synthetic paid credits. Sign out cleared the local session and reached the fixture logout endpoint. |
| Checkout | Pass | The two synthetic USD offers became selectable after connect. An invalid price was disabled. Check payment and Cancel current purchase completed one pending flow. Simulated fulfillment and balance readback moved the paid balance to 520. |
| Repair and recovery | Pass | Per-finding and batch buttons opened review. The first preview was canceled before applying from batch review. Apply changed the duplicate link, committed one synthetic repair credit and offered a rescan. Undo restored the original bytes. A repeat rollback declined to overwrite the restored content. |
| Reset and persistence | Pass | Advanced mode, the configured export folder and the enabled hidden-file preference persisted through an Obsidian restart. Reset restored the report folder and scanner defaults while keeping the connected fixture account. |

## Screenshots

| # | Capture |
| --- | --- |
| 1 | [First open](screens/01-first-open.webp) |
| 2 | [Full-vault scan and filters](screens/02-vault-scan.webp) |
| 3 | [Folder filter after switching scope](screens/03-folder-filter-after-scope.webp) |
| 4 | [Zero-finding report](screens/04-clean-report.webp) |
| 5 | [Help and recovery controls](screens/05-help.webp) |
| 6 | [Advanced check settings](screens/06-advanced-checks.webp) |
| 7 | [Ignore-rule dialog](screens/07-ignore-rule.webp) |
| 8 | [JSON export preview](screens/08-export-preview.webp) |
| 9 | [Synthetic account and credit catalog](screens/09-billing-catalog.webp) |
| 10 | [Repair cost and change preview](screens/10-repair-review.webp) |

The installed assets retained the release digests after the test. The isolated Obsidian instance exited. Live authentication, payment-provider handoff, email delivery, production fulfillment and current Community review status remain outside the fixture results. The evidence commit contains this report and the ten screenshots.
