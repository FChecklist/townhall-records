// Project P06 (Townhall), app 0.3.9, 13 Dec 2026.
// Officials' names on PUBLIC routes are masked on output (DEC-P06-001; coordinator option A, 13 Dec 2026).
// The stored signed log is NOT changed: the stored chain keeps the original names, and nothing is re-sealed.
// So a public verifier cannot check the official_set hash against the name shown here. Administrators
// keep the original view on the authenticated route (see the notice text below).
import { maskName } from "../../../packages/engine/src/masking";
import type { SignedEntry } from "../../../packages/engine/src/log";

const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** The notice shown on every public page and in public JSON. Plain English; owner approval needed for the wording. */
export const PUBLIC_OFFICIAL_NOTICE =
  "The names of committee members, officers and observers are masked on this public page. The signed record keeps the original names. Someone who already holds a list of possible names could still check a name against the signed record by recomputing its fingerprint. The organizer can see the original names when signed in.";

/** Said on the public report page only. Owner approval needed for the wording. */
export const PUBLIC_VIEW_NOTICE =
  "This is the public view of the report, with names masked. It is not the sealed file, so its fingerprint is not the signed one. The record is checked on the server over the original; to check the sealed file itself, use the original file the organizer holds.";

/** Copies of the entries with the name of every official_set entry masked. Hashes and signatures are left as they were. */
export function maskOfficialEntries(entries: SignedEntry[]): SignedEntry[] {
  return entries.map((se) => {
    const p = se.entry?.payload as Record<string, unknown> | undefined;
    if (se.entry?.type !== "official_set" || !p || typeof p.name !== "string") return se;
    return { ...se, entry: { ...se.entry, payload: { ...p, name: maskName(p.name) } as typeof se.entry.payload } };
  });
}

/** The raw official names in the log (trimmed, at least two characters), longest first. */
export function officialNames(entries: SignedEntry[]): string[] {
  const out = new Set<string>();
  for (const se of entries) {
    const p = se.entry?.payload as Record<string, unknown> | undefined;
    if (se.entry?.type === "official_set" && p && typeof p.name === "string" && p.name.trim().length >= 2) out.add(p.name.trim());
  }
  return [...out].sort((a, b) => b.length - a.length);
}

/** The form a string takes inside the embedded JSON of a report page (engine render.ts jsonForScript): quotes and backslashes escaped by JSON, then < > & written as \\uXXXX. */
const scriptForm = (x: string) => JSON.stringify(x).slice(1, -1).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");

/** Replaces every raw official name in a page (plain and HTML-escaped) with its masked form, and adds the notice after <body>. */
export function maskOfficialNamesInHtml(html: string, names: string[]): string {
  let out = html;
  for (const n of names) {
    const m = maskName(n);
    if (n.length < 4) { // a very short name is replaced only where it stands alone as a whole value, never inside other words or scripts
      for (const [a, b] of [[">" + n + "<", ">" + m + "<"], ['"' + n + '"', '"' + m + '"'], [">" + esc(n) + "<", ">" + m + "<"]] as const) out = out.split(a).join(b);
      continue;
    }
    for (const form of new Set([n, esc(n), scriptForm(n), esc(scriptForm(n))])) out = out.split(form).join(m);
  }
  return out.replace(/<body([^>]*)>/, (whole) => `${whole}<p class="fine" data-testid="official-mask-notice">${esc(PUBLIC_OFFICIAL_NOTICE)}</p><p class="fine" data-testid="public-view-notice">${esc(PUBLIC_VIEW_NOTICE)}</p>`);
}

/** Returns a copy of a report model with officials' names masked (model.officials[].name). */
export function maskOfficialNamesInModel<T>(model: T): T {
  const m = model as unknown as { officials?: Array<{ name?: unknown }> };
  if (!m || !Array.isArray(m.officials)) return model;
  return { ...(model as object), officials: m.officials.map((o) => (typeof o.name === "string" ? { ...o, name: maskName(o.name) } : o)) } as unknown as T;
}

/** Constant-time comparison of a request header with a secret (no early exit on the first differing byte). */
export function sameSecret(given: string | null | undefined, secret: string | undefined): boolean {
  if (typeof given !== "string" || typeof secret !== "string" || !secret) return false;
  const a = new TextEncoder().encode(given), b = new TextEncoder().encode(secret);
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}
