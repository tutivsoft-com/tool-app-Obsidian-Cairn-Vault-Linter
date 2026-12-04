import { App, FuzzySuggestModal, Modal, Notice, TFile } from "obsidian";
import type CairnPlugin from "./main";
import { addBillingAccountSettings } from "./constance-account";
import { addLivePacks } from "./billing-catalog";
import { syncBalance } from "./billing";
import { nativeCost } from "./native-operations";
import { applyTextRepairs, proposal } from "./repair";
import {
  attachment,
  balance,
  destinationKey,
  reasons,
  type Reason,
  type RepairPlan,
  type Receipt,
} from "./cleanup";
import { isHidden } from "./core";
import type { Finding, RepairProposal } from "./types";

export function action(parent: HTMLElement, label: string, run: () => void | Promise<void>) {
  const el = parent.createEl("button", { text: label });
  el.onclick = async () => {
    if (el.disabled) return;
    el.disabled = true;
    try {
      await run();
    } catch (err) {
      new Notice(err instanceof Error ? err.message : "Cairn could not finish this action.");
    } finally {
      if (el.isConnected) el.disabled = false;
    }
  };
  return el;
}
export class RepairReview extends Modal {
  private selected: Set<RepairProposal>;
  private mode: "review" | "connect" | "buy" = "review";
  private timer?: number;
  private active = true;
  private continuing = false;
  private checkoutCost = 0;
  constructor(
    private plugin: CairnPlugin,
    private plans: RepairPlan[],
    checked?: RepairProposal[],
    private onClosed?: () => void,
    private savedSelection?: CairnPlugin["settings"]["savedRepairReview"],
  ) {
    super(plugin.app);
    this.selected = new Set(checked ?? plans.flatMap((p) => p.proposals));
  }
  onClose() {
    this.active = false;
    this.onClosed?.();
    window.clearInterval(this.timer);
    this.contentEl.empty();
  }
  private selectedPlans() {
    return this.plans.flatMap((plan) => {
      const picks = plan.proposals.filter((p) => this.selected.has(p));
      if (!picks.length) return [];
      const result = applyTextRepairs(plan.before, picks);
      return result.applied.length ? [{ ...plan, proposals: result.applied, after: result.after }] : [];
    });
  }
  private cost(edits: number, files: number) {
    return edits ? nativeCost("cairn-vault-linter", { edits, files }) : 0;
  }
  private async continueIfReady() {
    if (!this.active || this.continuing || this.mode === "review") return;
    const settings = this.plugin.settings;
    if (
      !settings.billingAccountLinked ||
      balance(settings) < this.checkoutCost ||
      (settings as { pendingAccountCheckout?: unknown }).pendingAccountCheckout
    )
      return;
    this.continuing = true;
    try {
      await this.plugin.validateReview(this.selectedPlans());
      if (this.active) {
        this.mode = "review";
        this.onOpen();
      }
    } catch (err) {
      new Notice(err instanceof Error ? err.message : "Refresh your report before applying.");
      this.close();
    } finally {
      this.continuing = false;
    }
  }
  onOpen() {
    window.clearInterval(this.timer);
    const root = this.contentEl;
    root.empty();
    this.titleEl.setText("Review repairs");
    const settings = this.plugin.settings;
    if (this.mode !== "review") {
      root.createEl("p", { text: "Your selection is saved. You’ll return here to confirm the edits." });
      action(root, "Back to edits", () => {
        this.mode = "review";
        this.onOpen();
      });
      const adapter = {
        state: settings,
        appId: this.plugin.manifest.id,
        installationId: settings.constanceDeviceId,
        appVersion: this.plugin.manifest.version,
        persist: () => this.plugin.persistBillingSettings(),
        syncBalance: () => syncBalance(this.plugin),
        refresh: () => {
          if (this.active) {
            this.mode = settings.billingAccountLinked ? "buy" : "connect";
            void this.continueIfReady();
            if (!this.continuing) this.onOpen();
          }
        },
      };
      if (!settings.billingAccountLinked) addBillingAccountSettings(root, adapter);
      else {
        addLivePacks(root, adapter);
        action(root, "Refresh balance", async () => {
          await syncBalance(this.plugin);
          await this.continueIfReady();
        });
      }
      this.timer = window.setInterval(() => void this.continueIfReady(), 750);
      return;
    }
    const summary = root.createEl("p", { attr: { role: "status" } });
    if (settings.billingAccountLinked)
      root.createEl("p", {
        text:
          "Last updated balance: " +
          Math.max(0, 5 - settings.freeRepairBatchesUsed) +
          " free, " +
          settings.purchasedRepairBatches +
          " purchased. Free credits are used first.",
      });
    const details = root.createEl("details");
    details.open = settings.expandEditList ?? settings.reviewBeforeApply;
    details.ontoggle = () => {
      if (settings.expandEditList !== details.open) {
        settings.expandEditList = details.open;
        void this.plugin.persistBillingSettings();
      }
    };
    details.createEl("summary", { text: "Choose edits and see every replacement" });
    const fields = details.createEl("fieldset", { cls: "cairn-edit-list" });
    let chosenCount = 0,
      chosenFiles = 0;
    for (const plan of this.plans) {
      const group = fields.createDiv();
      group.createEl("strong", { text: plan.path });
      let chosen = plan.proposals.filter((p) => this.selected.has(p)).length;
      chosenCount += chosen;
      if (chosen) chosenFiles++;
      let offset = 0,
        line = 1;
      for (const p of [...plan.proposals].sort((a, b) => a.start - b.start)) {
        for (; offset < p.start; offset++) if (plan.before.charCodeAt(offset) === 10) line++;
        const label = group.createEl("label", { cls: "cairn-edit-choice" });
        const box = label.createEl("input", { type: "checkbox" });
        box.checked = this.selected.has(p);
        label.createSpan({ text: "Line " + line + ": " });
        label.createEl("del", { text: p.before || "(empty)" });
        label.appendText(" → ");
        label.createEl("ins", { text: p.after || "(remove)" });
        box.onchange = () => {
          if (box.checked) {
            this.selected.add(p);
            chosenCount++;
            if (!chosen++) chosenFiles++;
          } else {
            this.selected.delete(p);
            chosenCount--;
            if (!--chosen) chosenFiles--;
          }
          update();
        };
      }
    }
    const footer = root.createDiv({ cls: "cairn-actions" });
    const submit = footer.createEl("button", { cls: "mod-cta" });
    action(footer, "Cancel", async () => {
      this.close();
      if (this.savedSelection && this.savedSelection === settings.savedRepairReview)
        await this.plugin.forgetReview();
    });
    const update = () => {
      const credits = this.cost(chosenCount, chosenFiles);
      summary.setText(
        chosenCount +
          " edits in " +
          chosenFiles +
          " files · " +
          credits +
          " repair credit" +
          (credits === 1 ? "" : "s"),
      );
      submit.setText(
        !settings.billingAccountLinked
          ? "Connect and continue"
          : balance(settings) < credits
            ? "Buy credits and continue"
            : "Apply for " + credits + " credit" + (credits === 1 ? "" : "s"),
      );
      submit.disabled = !chosenCount;
    };
    update();
    submit.onclick = async () => {
      if (submit.disabled) return;
      submit.disabled = true;
      fields.disabled = true;
      try {
        const plans = this.selectedPlans();
        await this.plugin.validateReview(plans);
        if (!this.active) return;
        const credits = this.cost(chosenCount, chosenFiles);
        if (settings.billingAccountLinked && balance(settings) < credits) {
          try {
            await syncBalance(this.plugin, undefined, true);
          } catch {
            /* Checkout also offers a manual refresh. */
          }
          if (!this.active) return;
        }
        if (!settings.billingAccountLinked || balance(settings) < credits) {
          await this.plugin.rememberReview(this.plans, this.selected);
          this.savedSelection = settings.savedRepairReview;
          if (!this.active) return;
          this.checkoutCost = credits;
          this.mode = settings.billingAccountLinked ? "buy" : "connect";
          this.onOpen();
          return;
        }
        this.close();
        await this.plugin.applyRepairPlans(plans, this.savedSelection);
      } catch (err) {
        new Notice(err instanceof Error ? err.message : "Could not continue the repair.");
      } finally {
        fields.disabled = false;
        if (this.active) update();
      }
    };
  }
}

export class AttachmentPicker extends FuzzySuggestModal<TFile> {
  private files: TFile[];
  constructor(
    private plugin: CairnPlugin,
    private issue: Finding,
  ) {
    super(plugin.app);
    const name = attachment(issue).toLowerCase(),
      ext = name.split(".").pop();
    this.files = plugin.app.vault
      .getFiles()
      .filter((f) => !isHidden(f.path) && f.extension.toLowerCase() === ext)
      .sort(
        (a, b) =>
          Number(b.name.toLowerCase() === name) - Number(a.name.toLowerCase() === name) ||
          a.path.localeCompare(b.path),
      );
    this.setPlaceholder("Find replacement for " + name);
  }
  getItems() {
    return this.files;
  }
  getItemText(file: TFile) {
    return file.path;
  }
  renderSuggestion(match: import("obsidian").FuzzyMatch<TFile>, el: HTMLElement) {
    const file = match.item;
    if (file.extension.toLowerCase() !== "pdf")
      el.createEl("img", {
        cls: "cairn-attachment-thumb",
        attr: { src: this.app.vault.getResourcePath(file), alt: "", loading: "lazy" },
      });
    el.createSpan({ text: file.path });
  }
  onChooseItem(file: TFile) {
    const group = this.plugin.lastFindings.filter(
      (f) => !f.ignored && attachment(f) && destinationKey(f) === destinationKey(this.issue),
    );
    const edits = group.map((f) => ({ ...f, repair: proposal(f, { path: file.path }) || undefined }));
    if (!edits.length || edits.some((f) => !f.repair)) {
      new Notice("These links need manual review.");
      return;
    }
    void this.plugin.reviewRepairs(edits);
  }
}
export function renderReceipt(root: HTMLElement, plugin: CairnPlugin, r: Receipt) {
  const box = root.createDiv();
  if (!r.finished) {
    box.createEl("p", { text: "Repair verification is incomplete. Original text is saved for recovery." });
    box.createEl("p", { text: r.credits + " credits " + (r.status === "committed" ? "used" : r.status === "released" ? "released" : "pending confirmation") });
    action(box, "Check receipt", () => plugin.confirmPendingReceipts());
    return;
  }
  const edits = r.files.reduce((n, f) => n + f.edits, 0);
  box.createEl("p", {
    text:
      edits +
      " edits in " +
      r.files.length +
      " files · " +
      r.credits +
      " credits " +
      (r.status === "committed" ? "used" : r.status === "released" ? "released" : "pending confirmation") +
      " · " +
      r.skipped.length +
      " skipped" +
      (r.failed.length ? " · " + r.failed.length + " unverified" : ""),
  });
  if (r.status === "pending") action(box, "Check receipt", () => plugin.confirmPendingReceipts());
  for (const entry of r.files) {
    const row = box.createDiv();
    action(row, entry.path, async () => {
      const f = plugin.app.vault.getAbstractFileByPath(entry.path);
      if (f instanceof TFile) await plugin.app.workspace.getLeaf("tab").openFile(f);
      else new Notice("This note has moved or was removed.");
    });
    if (entry.undone) row.appendText(" Restored");
    else if (r.status !== "pending")
      action(row, "Undo this file", () => plugin.rollbackLastRepair(r.id, entry.path));
  }
  for (const path of r.skipped) box.createEl("p", { text: "Skipped: " + path });
  for (const error of r.failed) box.createEl("p", { text: "Unverified: " + error });
}
export function renderFeedback(root: HTMLElement, plugin: CairnPlugin) {
  const box = root.createDiv();
  box.createEl("p", { text: "What were you trying to fix today?" });
  box.createEl("small", { text: "Tap to share one category with Cairn." });
  for (const [reason, label] of Object.entries(reasons))
    action(box, label, () => plugin.finishFeedback(reason as Reason));
  action(box, "Dismiss", () => plugin.finishFeedback());
}
