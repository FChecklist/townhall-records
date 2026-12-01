import { DEFAULT_CONFIG, type MailSender, type SigninConfig, type SigninStore } from "./types";
import { hashCode, normaliseEmail, randomCode, randomSalt, safeEqualHex } from "./util";

export const ACCEPTED_TEXT = "If this e-mail ID can sign in, a code has been sent. It works for a short time.";
export const NOT_ACCEPTED_TEXT = "This code was not accepted. Please check it, or ask for a new one.";
export const SLOW_DOWN_TEXT = "Too many tries just now. Please wait a few minutes and try again.";

export type RequestAnswer =
  | { ok: true; message: string } // the SAME answer for known and unknown e-mail IDs
  | { ok: false; reason: "bad_email" | "slow_down"; message: string };

const cfgOf = (c?: Partial<SigninConfig>): SigninConfig => {
  const m = { ...DEFAULT_CONFIG, ...c };
  // Every number must be a real, finite number: NaN, Infinity or a string would switch a limit off.
  const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  if (!(num(m.codeTtlMs) && m.codeTtlMs > 0 && m.codeTtlMs <= 15 * 60_000)) throw new Error("codeTtlMs must be above 0 and at most 15 minutes");
  if (!(num(m.maxAttempts) && m.maxAttempts >= 1)) throw new Error("maxAttempts must be a finite number, at least 1");
  if (!(num(m.windowMs) && m.windowMs > 0)) throw new Error("windowMs must be a finite number above 0");
  for (const k of ["requestPerEmail", "requestPerAddress", "checkPerEmail", "checkPerAddress"] as const) {
    if (!(num(m[k]) && m[k] >= 0)) throw new Error(`${k} must be a finite number, 0 or more`);
  }
  return m;
};
const addrOf = (a: unknown) => (typeof a === "string" && a.length > 0 && a.length <= 100 ? a : "unknown");

/**
 * Ask for a 6-digit code. The code is hashed with its own salt, works for a short time, and is
 * mailed through the caller's sender. A code goes out only if `isKnown` (when given) says yes, but
 * the answer, the stored state and the work done are the same either way.
 */
export async function requestCode(p: {
  store: SigninStore; mail: MailSender; email: string; address: string; now: number;
  isKnown?: (email: string) => Promise<boolean>;
  config?: Partial<SigninConfig>;
  onSendError?: (e: unknown) => void;
}): Promise<RequestAnswer> {
  const cfg = cfgOf(p.config);
  if (!Number.isFinite(p.now)) throw new Error("now must be a finite number");
  const email = normaliseEmail(p.email);
  if (!email) return { ok: false, reason: "bad_email", message: "Please type an e-mail ID such as name@example.org." };
  const a = await p.store.hit(`req:addr:${addrOf(p.address)}`, p.now, cfg.windowMs);
  const e = await p.store.hit(`req:email:${email}`, p.now, cfg.windowMs);
  if (a > cfg.requestPerAddress || e > cfg.requestPerEmail) return { ok: false, reason: "slow_down", message: SLOW_DOWN_TEXT };

  const known = p.isKnown ? await p.isKnown(email) : true;
  const code = randomCode();
  const salt = randomSalt();
  await p.store.putChallenge({
    email, salt, hash: await hashCode(salt, code), expiresAt: p.now + cfg.codeTtlMs, attempts: 0, maxAttempts: cfg.maxAttempts,
  });
  if (known) {
    const minutes = Math.max(1, Math.round(cfg.codeTtlMs / 60_000));
    try {
      await p.mail.send({
        to: email,
        subject: "Sign-in code",
        body: `The sign-in code is ${code}. It works for about ${minutes} minutes and only once.\nIf nobody asked for it, please ignore this message.`,
      });
    } catch (err) { p.onSendError?.(err); } // a failure must not change the answer
  }
  return { ok: true, message: ACCEPTED_TEXT };
}

export type CheckAnswer =
  | { ok: true; email: string }
  | { ok: false; reason: "not_accepted" | "slow_down"; message: string }; // one reason for wrong, expired, used, locked, unknown

/**
 * Check a code. Order matters: rate limits, then the attempt is counted (atomic), then the code
 * is compared, then the challenge is consumed (atomic, so a code works once).
 */
export async function verifyCode(p: {
  store: SigninStore; email: string; code: string; address: string; now: number; config?: Partial<SigninConfig>;
}): Promise<CheckAnswer> {
  const cfg = cfgOf(p.config);
  if (!Number.isFinite(p.now)) throw new Error("now must be a finite number");
  const no: CheckAnswer = { ok: false, reason: "not_accepted", message: NOT_ACCEPTED_TEXT };
  const email = normaliseEmail(p.email);
  const a = await p.store.hit(`chk:addr:${addrOf(p.address)}`, p.now, cfg.windowMs);
  if (!email) return no;
  const e = await p.store.hit(`chk:email:${email}`, p.now, cfg.windowMs);
  if (a > cfg.checkPerAddress || e > cfg.checkPerEmail) return { ok: false, reason: "slow_down", message: SLOW_DOWN_TEXT };
  if (typeof p.code !== "string" || !/^\d{6}$/.test(p.code)) return no;

  const claim = await p.store.claimAttempt(email); // counted BEFORE the check
  if (!claim.granted) {
    await hashCode(randomSalt(), p.code); // similar work whether or not a code exists
    return no;
  }
  const c = claim.challenge;
  const mine = await hashCode(c.salt, p.code);
  const match = safeEqualHex(mine, c.hash);
  const fresh = p.now < c.expiresAt;
  if (!match || !fresh) return no;
  if (!(await p.store.consumeChallenge(email, c.hash))) return no; // already used, or replaced meanwhile
  return { ok: true, email };
}
