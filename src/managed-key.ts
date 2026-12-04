import { requestUrl } from "obsidian";

// Uses the same versioned envelope as Culebra. Only the inference credential is delivered.
const manifestUrl = "https://raw.githubusercontent.com/tutivsoft-com/Resources/main/tool-app-Obsidian-Cairn-Vault-Linter.txt";
const passphrase = "Cairn.RemoteKeyManifest.v1.2026";
interface Envelope { x: string; w: string; n: number; a: string; b: string; c: string; d: string }
interface Slot { ii: string; s: string; v: Envelope }
function bytes(value: string) { return Uint8Array.from(atob(value), ch => ch.charCodeAt(0)); }
async function decrypt(e: Envelope) {
  if (e.x !== "AES-256-GCM" || e.w !== "PBKDF2-HMAC-SHA256" || e.n !== 210000) throw Error("Unsupported envelope");
  const base = await crypto.subtle.importKey("raw",new TextEncoder().encode(passphrase),"PBKDF2",false,["deriveKey"]);
  const key = await crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",salt:bytes(e.a),iterations:e.n},base,{name:"AES-GCM",length:256},false,["decrypt"]);
  const body = bytes(e.c), tag = bytes(e.d);
  const ciphertext = new Uint8Array(body.length+tag.length);
  ciphertext.set(body); ciphertext.set(tag,body.length);
  const plain = await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes(e.b)},key,ciphertext);
  return new TextDecoder().decode(plain).trim();
}
export class ManagedKey {
  private value = "";
  private expires = 0;
  clear() { this.value = ""; this.expires = 0; }
  async get() {
    if (this.value && Date.now() < this.expires) return this.value;
    this.clear();
    try {
      const {json} = await requestUrl({url:manifestUrl});
      const slots: Slot[] = json.r;
      for (const state of ["active","next"]) {
        const slot = slots.find(s => s.ii === state);
        if (!slot) continue;
        try {
          const value = await decrypt(slot.v);
          if (!value.startsWith("sk-or-")) continue;
          this.value = value; this.expires = Date.now()+300000;
          return value;
        } catch { /* Rotation may already have a usable next slot. */ }
      }
    } catch { /* Surface a connection error without logging credential material. */ }
    throw Error("Cairn’s AI connection is unavailable. Try again later.");
  }
}
