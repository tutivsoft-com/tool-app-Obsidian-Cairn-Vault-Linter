import { proposal, relativePath } from "./repair";
import { App, FuzzySuggestModal, Modal, Notice, Setting, TFile, TFolder, parseFrontMatterAliases } from "obsidian";
import type CairnPlugin from "./main";
import { isHidden, isIgnoredPath, sourceFolder } from "./core";
import { AiClient, aiTools, defaultModel, matchesCheck, parseCheck, type AiTool, type ReportCheck } from "./ai-options";
import { DEFAULT_CHECKS, type Finding, type RepairProposal } from "./types";

type Candidate = { path: string; heading?: string; excerpt: string; aliases?: string[] };
class DestinationPicker extends FuzzySuggestModal<TFile> {
  constructor(app: App, private files: TFile[], private choose: (file: TFile) => void) {
    super(app); this.setPlaceholder("Find a note by name or folder");
  }
  getItems() { return this.files; }
  getItemText(file: TFile) { return file.path; }
  onChooseItem(file: TFile) { this.choose(file); }
}
type Show = (root: HTMLElement, modal: Panel) => void;
class Panel extends Modal {
  live = false;
  constructor(app: App, private title: string, private draw: Show) { super(app); }
  onOpen() { this.live = true; this.titleEl.setText(this.title); this.draw(this.contentEl, this); }
  onClose() { this.live = false; this.contentEl.empty(); }
}
function button(root: HTMLElement, label: string, action: () => void | Promise<void>, primary = false) {
  const el = root.createEl("button", { text: label, cls: primary ? "mod-cta" : undefined });
  el.onclick = async () => {
    if (el.disabled) return;
    el.disabled = true;
    try { await action(); } catch (err) { new Notice(err instanceof Error ? err.message : "Could not complete this action."); }
    finally { el.disabled = false; }
  };
  return el;
}
function field(root: HTMLElement, label: string, value: string, multi = false) {
  const wrapper = root.createEl("label", {cls:"cairn-ai-field",text:label});
  const input = multi ? wrapper.createEl("textarea") : wrapper.createEl("input");
  input.value = value;
  return input;
}
function toggle(root: HTMLElement, label: string, value: boolean) {
  const wrapper = root.createEl("label", {cls:"cairn-ai-option"});
  const input = wrapper.createEl("input", {type:"checkbox"});
  input.checked = value;
  wrapper.appendText(label);
  return input;
}
function text(value: unknown, limit = 320) { return typeof value === "string" ? value.trim().slice(0,limit) : ""; }
function indexOf(value: unknown, count: number): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < count ? value : -1;
}
function words(value: string) { return new Set(value.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || []); }
function overlap(a: Set<string>, b: Set<string>) { let n = 0; for (const word of a) if (b.has(word)) n++; return n; }
function noteIssue(f: Finding) {
  return !!f.link && ["broken-wikilink","missing-alias","broken-markdown-link"].includes(f.type) &&
    !/\.[a-z0-9]{1,5}$/i.test(f.link.path.replace(/\.md$/i,""));
}
function choiceKey(f: Finding) { return JSON.stringify([sourceFolder(f.sourcePath), f.link?.path.toLowerCase()]); }
function distinct<T>(items: T[]) { return [...new Set(items)]; }
function describe(check: ReportCheck) {
  return [check.types.join(", ") || "All issue types", check.severity.join(", ") || "All severities",
    check.include.length ? "In " + check.include.join(", ") : "All report folders", ...check.exclude.map(f => "Except " + f)].join(" · ");
}

export class AiReview {
  private client: AiClient;
  private panels = new Set<Panel>();
  constructor(private plugin: CairnPlugin) { this.client = new AiClient(() => plugin.settings.ai); }
  dispose() { for (const panel of this.panels) panel.close(); }
  private panel(title: string, draw: Show) {
    const modal = new Panel(this.plugin.app,title,draw);
    modal.contentEl.addClass("cairn-ai-panel");
    const close = modal.onClose.bind(modal);
    modal.onClose = () => { this.panels.delete(modal); close(); };
    this.panels.add(modal); modal.open();
  }
  private async save() { await this.plugin.saveData(this.plugin.settings); await this.plugin.refreshDashboard(); }
  private eligible(path: string) { return !isHidden(path) && !isIgnoredPath(path,this.plugin.settings); }
  private current(f: Finding, item?: Finding) {
    return this.eligible(f.sourcePath) && !!item && !item.ignored &&
      item.sourcePath === f.sourcePath && item.link?.start === f.link?.start && item.link?.raw === f.link?.raw;
  }
  private requireCurrent(findings: Finding[]) {
    const current = new Map(this.plugin.lastFindings.map(item => [item.id,item]));
    if (this.plugin.scanAbort || this.plugin.reportIsStale() || !findings.every(f => this.current(f,current.get(f.id)))) throw Error("Rescan this report before continuing.");
  }
  configure() {
    this.panel("AI options",(root,modal) => {
      const prefs = this.plugin.settings.ai;
      root.createEl("p",{text:"Choose the tools you want. Each runs only when you ask. Cairn covers AI requests from a shared allowance. Link repairs show their separate Cairn credit cost before applying."});
      root.createEl("p",{text:"Requests can include note paths, aliases, headings, and short excerpts relevant to the action. Scans stay local."});
      const inputs = Object.entries(aiTools).map(([key,label]) => ({key:key as AiTool,input:toggle(root,label,!!prefs.enabled[key as AiTool])}));
      const advanced = root.createEl("details");
      advanced.createEl("summary",{text:"More options"});
      const model = field(advanced,"OpenRouter model",defaultModel);
      model.readOnly = true;
      const forgetChoices = Object.keys(prefs.choices).length ? toggle(advanced,"Forget remembered link destinations",false) : null;
      const removeChecks = prefs.checks.map(c => ({c,input:toggle(advanced,"Remove saved check: "+c.name,false)}));
      button(root,"Save options",async () => {
        const enabled = Object.fromEntries(inputs.map(x => [x.key,x.input.checked]));
        prefs.enabled = enabled; prefs.model = defaultModel;
        if (forgetChoices?.checked) prefs.choices = {};
        prefs.checks = prefs.checks.filter(c => !removeChecks.some(x => x.input.checked && x.c === c));
        await this.save(); modal.close();
      },true);
    });
  }
  private run(tool: AiTool, work: (root: HTMLElement, modal: Panel) => Promise<void>) {
    if (!this.plugin.settings.ai.enabled[tool]) { this.configure(); return; }
    this.panel(aiTools[tool],(root,modal) => {
      const status = root.createEl("p",{text:"Preparing suggestions…",attr:{role:"status"}});
      void work(root,modal).catch(err => { if (modal.live) root.createEl("p",{text:err instanceof Error ? err.message : "AI request failed.",attr:{role:"alert"}}); }).finally(() => status.remove());
    });
  }
  findingActions(root: HTMLElement, f: Finding) {
    if (f.ignored || !this.eligible(f.sourcePath) || this.plugin.reportIsStale()) return;
    const prefs = this.plugin.settings.ai;
    if (noteIssue(f)) {
      if (prefs.enabled.links) button(root,"Suggest destination",() => this.match("links",f));
      if (prefs.enabled.clarify) button(root,"Clarify link",() => this.match("clarify",f));
      if (prefs.enabled.draft) button(root,"Draft from mentions",() => this.draft(f));
    } else if (f.type === "missing-heading" && f.link && prefs.enabled.headings) button(root,"Find moved heading",() => this.match("headings",f));
  }
  reportActions(root: HTMLElement, visible: Finding[], apply: (check: ReportCheck | null, ids?: Set<string>) => void) {
    const details = root.createEl("details");
    details.createEl("summary",{text:"AI tools"});
    const prefs = this.plugin.settings.ai;
    const issues = visible.filter(f => !f.ignored && this.eligible(f.sourcePath));
    if (prefs.enabled.priority && issues.length) button(details,aiTools.priority,() => this.prioritize(issues,apply));
    if (prefs.enabled.groups && issues.filter(noteIssue).length >= 2) button(details,aiTools.groups,() => this.group(issues.filter(noteIssue)));
    if (prefs.enabled.check && this.plugin.lastScan) {
      button(details,aiTools.check,() => this.check(apply));
      for (const c of prefs.checks) button(details,c.name,() => apply(c));
    }
    button(details,"Choose AI tools",() => this.configure());
  }

  private candidates(f: Finding): Candidate[] {
    const vault = this.plugin.app.vault, metadata = this.plugin.app.metadataCache;
    const name = words(f.link?.path || f.target), context = words(f.context);
    if (f.type === "missing-heading") {
      const file = vault.getAbstractFileByPath(f.link?.destination || "");
      if (!(file instanceof TFile) || !this.eligible(file.path)) return [];
      const lines = (this.plugin.scanText(file.path) || "").split(/\r?\n/);
      const missing = words(f.link?.suffix || f.target);
      return (metadata.getFileCache(file)?.headings || []).map(h => {
        const excerpt = lines.slice(h.position.start.line+1,h.position.start.line+4).join(" ").slice(0,260);
        return {path:file.path,heading:h.heading,excerpt,score:overlap(missing,words(h.heading))*4+overlap(context,words(excerpt))};
      }).sort((a,b) => b.score-a.score).slice(0,32);
    }
    return vault.getMarkdownFiles().filter(file => this.eligible(file.path) && file.path !== f.sourcePath).map(file => {
      const cache = metadata.getFileCache(file);
      const aliases = (parseFrontMatterAliases(cache?.frontmatter) || []).slice(0,6).map(a => a.slice(0,90));
      const terms = words([file.basename,...aliases].join(" "));
      const body = (this.plugin.scanText(file.path) || "").slice(0,3500).replace(/^---\r?\n[\s\S]*?\r?\n---\s*/,"");
      const passages = body.split(/\r?\n/).map(s => s.trim().slice(0,240)).filter(Boolean);
      const excerpt = passages.map(s => ({s, score:overlap(words(s),context)})).sort((a,b) => b.score-a.score)[0];
      const prefix = file.basename.toLowerCase().slice(0,4);
      const score = overlap(name,terms)*10 + overlap(context,terms)*3 + (excerpt?.score || 0) +
        (prefix && f.target.toLowerCase().includes(prefix) ? 3 : 0) + (file.parent?.path === sourceFolder(f.sourcePath) ? 1 : 0);
      return {path:file.path,aliases,excerpt:excerpt?.s || "",score};
    }).sort((a,b) => b.score-a.score || a.path.localeCompare(b.path)).slice(0,16);
  }
  private matches(f: Finding, candidates: Candidate[]) {
    return { link:f.target.slice(0,260), source:f.sourcePath, context:f.context.slice(0,600),
      candidates:candidates.map(({path,heading,excerpt,aliases},id) => ({id,path,heading,excerpt,aliases})) };
  }
  private offer(root: HTMLElement, modal: Panel, target: Candidate, findings: Finding[], remember?: HTMLInputElement) {
    button(root, "Review " + (target.heading || target.path),async () => {
      this.requireCurrent(findings);
      const dest = this.plugin.app.vault.getAbstractFileByPath(target.path);
      if (!(dest instanceof TFile) || !this.eligible(dest.path) || (target.heading && !this.plugin.app.metadataCache.getFileCache(dest)?.headings?.some(h => h.heading === target.heading)))
        throw Error("That destination has changed. Choose a fresh suggestion.");
      const edits = findings.map(f => ({...f,repair:proposal(f,target) || undefined}));
      if (edits.some(f => !f.repair)) throw Error("This destination needs a manual link edit.");
      if (remember?.checked) {
        this.plugin.settings.ai.choices[choiceKey(findings[0])] = target.path;
        await this.save();
      }
      modal.close(); await this.plugin.reviewRepairs(edits);
    });
  }
  private match(tool: "links" | "headings" | "clarify", f: Finding, bypass = false) {
    this.run(tool,async (root,modal) => {
      this.requireCurrent([f]);
      const remembered = this.plugin.settings.ai.choices[choiceKey(f)];
      const file = remembered && this.plugin.app.vault.getAbstractFileByPath(remembered);
      if (tool !== "headings" && !bypass && file instanceof TFile && this.eligible(file.path)) {
        root.createEl("p",{text:"Remembered for this folder: " + remembered});
        this.offer(root,modal,{path:file.path,excerpt:""},[f]);
        button(root,"Get other suggestions",() => { modal.close(); this.match(tool,f,true); }); return;
      }
      const candidates = this.candidates(f);
      if (!candidates.length) throw Error("No eligible destinations were found.");
      const reply = await this.client.ask(tool,'Rank up to three plausible candidates. Return {"question":"one short clarifying question if ambiguous","matches":[{"id":0,"reason":"specific evidence"}]}. Return an empty list when unsupported.',this.matches(f,candidates));
      if (!modal.live) return;
      const matches = Array.isArray(reply.matches) ? reply.matches.filter(m => m && indexOf(m.id,candidates.length) >= 0).slice(0,3) : [];
      if (!matches.length) throw Error("No convincing match. Open the source note to review the link.");
      if (tool === "clarify") root.createEl("p",{text:text(reply.question) || "Which note did you mean?"});
      const remember = tool === "clarify" ? toggle(root,"Remember my choice for this link text in this folder",false) : undefined;
      for (const m of matches) {
        const c = candidates[m.id]; root.createEl("strong",{text:c.path + (c.heading ? " #"+c.heading : "")});
        root.createEl("p",{text:text(m.reason)}); if (c.excerpt) root.createEl("blockquote",{text:c.excerpt});
        this.offer(root,modal,c,[f],remember);
      }
    });
  }


  private group(issues: Finding[]) {
    this.run("groups",async (root,modal) => {
      const sample = issues.slice(0,36);
      this.requireCurrent(sample);
      const reply = await this.client.ask("groups",'Group links only if the surrounding text supports a shared intended destination, even with different names. Return {"groups":[{"ids":[0,1],"title":"intended note","reason":"evidence"}]}. Omit singletons and uncertain groups.',
        sample.map((f,id) => ({id,target:f.target.slice(0,200),context:f.context.slice(0,350),source:f.sourcePath})));
      if (!modal.live) return;
      root.createEl("p",{text:"Reviewed " + sample.length + " of " + issues.length + " visible broken links."});
      let shown = 0;
      const assigned = new Set<number>();
      for (const g of Array.isArray(reply.groups) ? reply.groups : []) {
        if (!g || !Array.isArray(g.ids)) continue;
        const ids = distinct<number>(g.ids.map((v: unknown) => indexOf(v,sample.length))).filter(i => i >= 0 && !assigned.has(i));
        if (ids.length < 2) continue;
        ids.forEach(i => assigned.add(i)); shown++;
        const members = ids.map(i => sample[i]);
        const group = root.createEl("section");
        group.createEl("h3",{text:text(g.title) || "Related links"});
        group.createEl("p",{text:text(g.reason)});
        const boxes = members.map(f => toggle(group,f.sourcePath+" · line "+f.line+"\n"+f.context,true));
        const candidates = this.candidates({...members[0],target:text(g.title) || members[0].target,
          link:{...members[0].link!,path:text(g.title) || members[0].link!.path},context:members.map(f => f.context).join(" ").slice(0,2000)});
        const picker = group.createEl("select",{attr:{"aria-label":"Shared destination"}});
        picker.createEl("option",{value:"",text:"Choose a destination"});
        const options = candidates.map(c => c.path);
        options.forEach(path => picker.createEl("option",{value:path,text:path}));
        const exact = candidates.find(c => c.path.split("/").pop()?.replace(/\.md$/i,"").toLowerCase() === text(g.title).toLowerCase());
        if (exact) picker.value = exact.path;
        button(group,"Find another note",() => {
          new DestinationPicker(this.plugin.app,this.plugin.app.vault.getMarkdownFiles().filter(f => this.eligible(f.path)),file => {
            if (!Array.from(picker.options).some(o => o.value === file.path)) picker.createEl("option",{value:file.path,text:file.path});
            picker.value = file.path;
          }).open();
        });
        button(group,"Review selected links",async () => {
          const selected = members.filter((_,i) => boxes[i].checked);
          if (!selected.length || !picker.value) throw Error("Choose a destination and at least one link.");
          this.requireCurrent(selected);
          const dest = this.plugin.app.vault.getAbstractFileByPath(picker.value);
          if (!(dest instanceof TFile) || !this.eligible(dest.path)) throw Error("The destination is no longer available.");
          const edits = selected.map(f => ({...f,repair:proposal(f,{path:dest.path,excerpt:""}) || undefined}));
          if (edits.some(e => !e.repair)) throw Error("One selected link needs a manual edit.");
          modal.close(); await this.plugin.reviewRepairs(edits);
        });
      }
      if (!shown) root.createEl("p",{text:"No links in this set clearly share a destination."});
    });
  }

  private draft(f: Finding) {
    this.run("draft",async (root,modal) => {
      this.requireCurrent([f]);
      const link = f.link!;
      let name = link.path;
      if (link.markdown) { try { name = decodeURIComponent(name); } catch { throw Error("The link path could not be decoded."); } }
      const vault = this.plugin.app.vault;
      let parent = "";
      if (link.markdown || /^\.\.?\//.test(name)) parent = sourceFolder(f.sourcePath);
      else if (!name.includes("/")) parent = this.plugin.app.fileManager.getNewFileParent(f.sourcePath,name).path;
      const parts = (name.startsWith("/") ? [] : parent.split("/")).filter(Boolean);
      for (const part of name.split("/")) {
        if (part === "..") { if (!parts.length) throw Error("The link points outside the vault."); parts.pop(); }
        else if (part && part !== ".") parts.push(part);
      }
      const path = parts.join("/").replace(/\.md$/i,"")+".md";
      const folder = sourceFolder(path);
      if (!parts.length || /[\\:*?"<>|#[\]^]/.test(path) || !this.eligible(path) || (folder && !(vault.getAbstractFileByPath(folder) instanceof TFolder)))
        throw Error("Choose a link to a Markdown note in an existing, included folder.");
      if (vault.getAbstractFileByPath(path) || this.plugin.app.metadataCache.getFirstLinkpathDest(name,f.sourcePath)) throw Error("This note already exists. Rescan the report.");
      const mentions = [f,...this.plugin.lastFindings.filter(m => m !== f && !m.ignored && this.eligible(m.sourcePath) &&
        noteIssue(m) && m.link!.path.toLowerCase() === link.path.toLowerCase() &&
        (!(link.markdown || name.startsWith(".")) || sourceFolder(m.sourcePath) === sourceFolder(f.sourcePath)))].slice(0,18);
      const result = await this.client.ask("draft",'Write a concise draft using only facts in the supplied mentions. Return {"paragraphs":[{"text":"plain text with no markup","sources":[0]}]}. Cite supporting mention IDs for each paragraph. Omit unsupported facts.',
        {title:name,mentions:mentions.map((m,id) => ({id,source:m.sourcePath,context:m.context.slice(0,700)}))});
      if (!modal.live) return;
      const paragraphs: string[] = [];
      for (const p of Array.isArray(result.paragraphs) ? result.paragraphs : []) {
        if (!p || !text(p.text) || !Array.isArray(p.sources)) continue;
        const sources = distinct<number>(p.sources.map((id:unknown) => indexOf(id,mentions.length))).filter(i => i >= 0);
        if (!sources.length) continue;
        const references = distinct(sources.map(i => mentions[i].sourcePath)).map(source =>
          "[" + source.split("/").pop()!.replace(/[[\]\\]/g,"\\$&") + "](" + relativePath(path,source) + ")");
        const plain = text(p.text,1500).replace(/\s+/g," ").replace(/[\\\x60*_{}\[\]<>#!|~$%=]/g,"\\$&");
        paragraphs.push(plain + "\n\nSources: " + references.join(", "));
      }
      if (!paragraphs.length) throw Error("The mentions did not support a sourced draft.");
      const editor = field(root,"Review draft for "+path,paragraphs.join("\n\n"),true);
      button(root,"Create note",async () => {
        this.requireCurrent([f]);
        if (!editor.value.trim()) throw Error("Enter some text before creating the note.");
        if (!this.eligible(path) || vault.getAbstractFileByPath(path) || this.plugin.app.metadataCache.getFirstLinkpathDest(name,f.sourcePath)) throw Error("The destination changed. Rescan this report.");
        const note = await vault.create(path,editor.value);
        modal.close(); this.plugin.reportNeedsScan = true; await this.plugin.refreshDashboard();
        await this.plugin.app.workspace.getLeaf("tab").openFile(note);
      },true);
    });
  }

  private check(apply: (check: ReportCheck) => void) {
    this.run("check",async (root,modal) => {
      const input = field(root,"What should this report show?","");
      input.placeholder = "Broken links in Projects, except Projects/Archive";
      const output = root.createDiv();
      button(root,"Translate check",async () => {
        const name = input.value.trim().slice(0,500);
        if (!name) { input.focus(); return; }
        const folders = new Set<string>(["/"]);
        this.plugin.app.vault.getMarkdownFiles().filter(file => this.eligible(file.path)).forEach(file => {
          let path = sourceFolder(file.path);
          while (path) { folders.add(path); path = sourceFolder(path); }
        });
        const queryWords = words(name);
        const available = [...folders].sort((a,b) => overlap(queryWords,words(b))-overlap(queryWords,words(a))).slice(0,180);
        const reply = await this.client.ask("check",'Translate the requested report filter. Return {"types":[],"severity":[],"include":[],"exclude":[]} using only supplied exact values. Empty arrays mean unrestricted. For unsupported criteria return {"unsupported":"explanation"} instead of broadening the check.',
          {request:name,types:Object.keys(DEFAULT_CHECKS),severity:["high","medium","low","info"],folders:available});
        if (!modal.live) return;
        output.empty();
        if (reply.unsupported) throw Error(text(reply.unsupported));
        const check = parseCheck(reply,name,available);
        const count = this.plugin.lastFindings.filter(f => !f.ignored && matchesCheck(f,check)).length;
        output.createEl("p",{text:describe(check)+" · "+count+" unresolved in this report"});
        button(output,"Show results",() => { modal.close(); apply(check); },true);
        button(output,"Save and show results",async () => {
          const prefs = this.plugin.settings.ai;
          prefs.checks = [...prefs.checks.filter(c => c.name !== name),check];
          await this.save(); modal.close(); apply(check);
        });
      },true);
    });
  }

  private prioritize(issues: Finding[],apply: (check: null, ids: Set<string>) => void) {
    this.run("priority",async (root,modal) => {
      const map = new Map<string,Finding[]>();
      for (const f of issues) {
        const key = JSON.stringify([f.type,f.link?.destination || "",f.target.toLowerCase() || f.sourcePath]);
        const group = map.get(key);
        if (group) group.push(f); else map.set(key,[f]);
      }
      const weight = {high:4,medium:3,low:2,info:1};
      const groups = [...map.values()].sort((a,b) => weight[b[0].severity]-weight[a[0].severity] || b.length-a.length).slice(0,45);
      const result = await this.client.ask("priority",'Pick the single highest impact issue group. Prefer broken navigation affecting multiple notes over cosmetic findings. Return {"id":0}. The app will show the selected group counts and severity from the scan.',
        groups.map((g,id) => ({id,type:g[0].type,target:g[0].target.slice(0,180),severity:g[0].severity,links:g.length,notes:new Set(g.map(f => f.sourcePath)).size})));
      if (!modal.live) return;
      const selected = groups[indexOf(result.id,groups.length)];
      if (!selected) throw Error("The model did not identify a group in this report.");
      root.createEl("strong",{text:selected[0].target || selected[0].sourcePath});
      const notes = new Set(selected.map(f => f.sourcePath)).size;
      root.createEl("p",{text:selected.length+" finding"+(selected.length===1?"":"s")+" in "+notes+" note"+(notes===1?"":"s")+" · "+selected[0].severity+" severity"});
      button(root,"Show "+selected.length+" matching finding"+(selected.length === 1 ? "" : "s"),() => {
        this.requireCurrent(selected); modal.close(); apply(null,new Set(selected.map(f => f.id)));
      },true);
    });
  }
}
