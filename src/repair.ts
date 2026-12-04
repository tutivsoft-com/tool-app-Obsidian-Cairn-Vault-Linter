import type { Finding, RepairProposal } from "./types";

export interface TextRepairResult {
  after: string;
  applied: RepairProposal[];
  skipped: RepairProposal[];
}

/** Applies exact offset replacements from right to left without guessing. */
export function applyTextRepairs(before: string, proposals: RepairProposal[]): TextRepairResult {
  let after = before;
  const applied: RepairProposal[] = [];
  const skipped: RepairProposal[] = [];
  let boundary = before.length;
  [...proposals].sort((a, b) => b.start - a.start).forEach((proposal) => {
    if (proposal.start < 0 || proposal.end > boundary || proposal.end < proposal.start || before.slice(proposal.start, proposal.end) !== proposal.before || proposal.before === proposal.after) {
      skipped.push(proposal);
      return;
    }
    after = `${after.slice(0, proposal.start)}${proposal.after}${after.slice(proposal.end)}`;
    boundary = proposal.start;
    applied.push(proposal);
  });
  return { after, applied, skipped };
}

export function canRollback(current: string, recordedAfter: string): boolean {
  return current === recordedAfter;
}

function encoded(value: string) { return encodeURIComponent(value).replace(/\(/g,"%28").replace(/\)/g,"%29"); }
export function relativePath(source: string, path: string) {
  const from = source.split("/").slice(0,-1), to = path.split("/");
  while (from.length && to.length && from[0] === to[0]) { from.shift(); to.shift(); }
  return [...from.map(() => ".."), ...to.map(encoded)].join("/");
}
export function proposal(f: Finding, target: {path:string; heading?:string; excerpt?:string}): RepairProposal | null {
  const link = f.link;
  if (!link || /[#^|[\]\r\n]/.test(target.path) || (target.heading && /[|[\]\r\n]/.test(target.heading))) return null;
  let after: string;
  if (link.markdown) {
    const labelEnd = link.raw.indexOf("](");
    if (labelEnd < 0) return null;
    const original = link.raw.slice(labelEnd + 2, -1);
    const parts = /^(\s*)(?:<([^>]+)>|(.+?))(\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?(\s*)$/.exec(original);
    if (!parts) return null;
    const suffix = target.heading ? "#" + encoded(target.heading) : link.suffix;
    const replacement = relativePath(f.sourcePath, target.path) + suffix;
    after = link.raw.slice(0,labelEnd+2) + parts[1] + (parts[2] ? "<"+replacement+">" : replacement) + (parts[4] || "") + parts[5] + ")";
  } else {
    const alias = link.raw.indexOf("|");
    const dest = target.path.replace(/\.md$/i,"") + (target.heading ? "#" + target.heading : link.suffix);
    after = (link.raw.startsWith("!") ? "![[" : "[[") + dest + (alias < 0 ? "]]" : link.raw.slice(alias));
  }
  return { destinationPath:target.path, label:"Update link destination", before:link.raw, after, start:link.start, end:link.start+link.raw.length };
}
