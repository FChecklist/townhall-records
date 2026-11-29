// Small crypto helpers. Uses only the built-in node:crypto (works in bun and node).
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

export const sha256 = (data: string | Uint8Array): string =>
  createHash("sha256").update(data).digest("hex");

/** Fingerprint of a document (text or bytes). */
export const fingerprintDocument = (doc: string | Uint8Array): string => sha256(doc);

export const randomToken = (): string => randomBytes(32).toString("base64url");
export const randomSalt = (): string => randomBytes(16).toString("hex");
export const randomCode = (): string => String(randomInt(0, 1_000_000)).padStart(6, "0");
export const randomId = (): string => randomBytes(12).toString("hex");

export const hashCode = (salt: string, code: string): string => sha256(`${salt}:${code}`);

export const safeEqualHex = (a: string, b: string): boolean => {
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  return x.length === y.length && timingSafeEqual(x, y);
};
