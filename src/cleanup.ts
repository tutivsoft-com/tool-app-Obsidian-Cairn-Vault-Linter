import type { App } from "obsidian";
import { normalizePath, sourceFolder } from "./core";
import type { Finding, RepairProposal } from "./types";

export type RepairPlan = { path: string; before: string; after: string; proposals: RepairProposal[] };
export type SavedPlan = { path: string; hash: string; proposals: RepairProposal[]; checked: number[] };
export type PlannedNote = { key: string; path: string; source: string; wiki: boolean };
export type ScanItem = Pick<Finding, "sourcePath" | "target" | "line" | "type"> & { plannedKey?: string };
export type Baseline = { scope: string; items: ScanItem[] };
export type ScanChanges = { added: Set<string>; open: Set<string>; fixed: ScanItem[] };
export type Receipt = {
  id: string;
  time: string;
  files: { path: string; edits: number; undone?: boolean }[];
  skipped: string[];
  failed: string[];
  credits: number;
  paid: boolean;
  status: "pending" | "committed" | "released";
  finished: boolean;
};
export const reasons = {
  moved_notes: "Moved notes",
  attachments: "Broken images or PDFs",
  import_cleanup: "Cleanup after an import",
  other: "Something else",
};
export type Reason = keyof typeof reasons;

function decodedPath(f: Finding) {
  const raw = f.link?.path || "";
  if (!f.link?.markdown) return raw;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
export function destinationKey(f: Finding) {
  const path = decodedPath(f);
  const relative = !path.startsWith("/") && (f.link?.markdown || /^\.\.?\//.test(path));
  const name = normalizePath(relative ? sourceFolder(f.sourcePath) + "/" + path : path);
  return (!relative && !path.includes("/") ? "name:" : "path:") + name.replace(/\.md$/i, "");
}
export function plannedNote(f: Finding): PlannedNote | undefined {
  if (
    !f.link ||
    !["broken-wikilink", "missing-alias", "broken-markdown-link", "broken-embed"].includes(f.type)
  )
    return;
  const path = decodedPath(f);
  if (!path || /\.[a-z0-9]{1,8}$/i.test(path.replace(/\.md$/i, ""))) return;
  return { key: destinationKey(f), path, source: f.sourcePath, wiki: !f.link.markdown };
}
export function resolvedPlans(app: App, plans: PlannedNote[]) {
  const paths = plans.some((p) => !p.wiki)
    ? new Set(app.vault.getMarkdownFiles().map((f) => normalizePath(f.path)))
    : new Set<string>();
  return new Set(
    plans
      .filter((p) => {
        if (p.wiki)
          return app.metadataCache.getFirstLinkpathDest(p.path, p.source)?.extension.toLowerCase() === "md";
        const path = normalizePath(p.path.startsWith("/") ? p.path : sourceFolder(p.source) + "/" + p.path);
        return paths.has(path) || paths.has(path + ".md");
      })
      .map((p) => p.key),
  );
}
export function attachment(f: Finding) {
  if (
    !f.link ||
    !["broken-embed", "broken-markdown-link", "broken-wikilink", "missing-alias"].includes(f.type)
  )
    return "";
  const name = decodedPath(f).split("/").pop() || "";
  return /\.(?:avif|bmp|gif|jpe?g|png|svg|webp|pdf)$/i.test(name) ? name : "";
}
export function compareFindings(previous: ScanItem[], current: Finding[]): ScanChanges {
  const key = (f: ScanItem) => JSON.stringify([f.sourcePath, f.type, f.target]);
  const remaining = new Map<string, ScanItem[]>();
  for (const f of previous) {
    const k = key(f),
      group = remaining.get(k);
    if (group) group.push(f);
    else remaining.set(k, [f]);
  }
  // Consume occurrences in line order. Inserting text above a link keeps it open.
  for (const group of remaining.values()) group.sort((a, b) => b.line - a.line);
  const added = new Set<string>(),
    open = new Set<string>();
  for (const f of current) (remaining.get(key(f))?.pop() ? open : added).add(f.id);
  return { added, open, fixed: [...remaining.values()].flat() };
}
export function balance(settings: { freeRepairBatchesUsed: number; purchasedRepairBatches: number }) {
  return Math.max(0, 5 - settings.freeRepairBatchesUsed) + Math.max(0, settings.purchasedRepairBatches);
}
