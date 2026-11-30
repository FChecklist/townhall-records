import { MAX_HOSTS, ROLES, type Role, type SigninStore } from "./types";
import { normaliseEmail, validSociety } from "./util";

export type RoleAnswer =
  | { ok: true }
  | { ok: false; reason: "bad_input" | "not_allowed" | "already" | "organizer_exists" | "host_limit" | "organizer_stays" };

export const ROLE_TEXT: Record<Exclude<RoleAnswer, { ok: true }>["reason"], string> = {
  bad_input: "The society, e-mail ID or role was not understood.",
  not_allowed: "Only the Organizer of this society can change roles.",
  already: "This person already has this role.",
  organizer_exists: "This society already has an Organizer. There is room for one.",
  host_limit: `This society already has ${MAX_HOSTS} hosts, which is the most there can be.`,
  organizer_stays: "The Organizer role cannot be removed here. A hand-over to someone else is not built yet.",
};

const ok = (society: unknown, person: string | undefined, role: unknown): role is Role =>
  validSociety(society) && !!person && (ROLES as readonly unknown[]).includes(role);

/**
 * First Organizer of a society. The CALLER must have decided that this person may claim it
 * (for example, whoever created the society). The store allows only one Organizer.
 */
export async function bootstrapOrganizer(p: { store: SigninStore; society: string; person: string }): Promise<RoleAnswer> {
  const person = normaliseEmail(p.person);
  if (!ok(p.society, person, "organizer")) return { ok: false, reason: "bad_input" };
  const r = await p.store.assignRole(p.society, person!, "organizer");
  return r === "ok" ? { ok: true } : { ok: false, reason: r };
}

/** Give a role. The actor must be the society's Organizer right now (live check). */
export async function grantRole(p: { store: SigninStore; society: string; actor: string; person: string; role: Role }): Promise<RoleAnswer> {
  const person = normaliseEmail(p.person), actor = normaliseEmail(p.actor);
  if (!ok(p.society, person, p.role) || !actor) return { ok: false, reason: "bad_input" };
  if (!(await p.store.getRoles(p.society, actor)).includes("organizer")) return { ok: false, reason: "not_allowed" };
  const r = await p.store.assignRole(p.society, person!, p.role);
  return r === "ok" ? { ok: true } : { ok: false, reason: r };
}

/** Take a role away. Sessions that carry it stop working at their next live check. */
export async function removeRole(p: { store: SigninStore; society: string; actor: string; person: string; role: Role }): Promise<RoleAnswer> {
  const person = normaliseEmail(p.person), actor = normaliseEmail(p.actor);
  if (!ok(p.society, person, p.role) || !actor) return { ok: false, reason: "bad_input" };
  if (!(await p.store.getRoles(p.society, actor)).includes("organizer")) return { ok: false, reason: "not_allowed" };
  if (p.role === "organizer") return { ok: false, reason: "organizer_stays" };
  return (await p.store.removeRole(p.society, person!, p.role)) ? { ok: true } : { ok: false, reason: "bad_input" };
}
