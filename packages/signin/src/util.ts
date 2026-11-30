import { randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";

export const randomCode = (): string => String(randomInt(0, 1_000_000)).padStart(6, "0");
export const randomSalt = (): string => randomBytes(16).toString("hex");
export const randomId = (): string => randomBytes(16).toString("hex");

/** scrypt over the code with the challenge's own salt. A 6-digit code is small, so a fast hash would be undone offline. */
export const hashCode = (salt: string, code: string): Promise<string> =>
  new Promise((resolve, reject) =>
    scrypt(code, Buffer.from(salt, "hex"), 32, (err, key) => (err ? reject(err) : resolve(key.toString("hex")))));

export const safeEqualHex = (a: string, b: string): boolean => {
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  return x.length === y.length && timingSafeEqual(x, y);
};

const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]+$/;
/** Trim and lower-case; undefined if it does not look like an e-mail ID. */
export function normaliseEmail(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const e = raw.trim().toLowerCase();
  return e.length <= 254 && EMAIL.test(e) ? e : undefined;
}

export const validSociety = (s: unknown): s is string =>
  typeof s === "string" && s.length >= 1 && s.length <= 100 && !/[\u0000-\u001f\u007f]/.test(s);
