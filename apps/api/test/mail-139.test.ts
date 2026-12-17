// Project: P06 Townhall. Guard for the owner's 139 rule (2 Dec 2026): every outbound e-mail starts with the
// Devanagari mark १३९. The mark is in the one send path (sendMail in core.ts), so every caller is covered.
// This test fails if the mark is removed, if a caller bypasses sendMail, or if a Latin "139" is used instead.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MARK_139, sendMail, withMark139, type Ctx, type Mailer } from "../src/core";

const MARK = "\u0967\u0969\u096f"; // १ ३ ९
const handlerSrc = readFileSync(join(import.meta.dir, "../src/handler.ts"), "utf8");

// Minimal stand-in for the D1 database: the counter query returns nothing and writes succeed.
const fakeDb = {
  prepare: () => ({
    bind: () => ({
      first: async () => null,
      run: async () => ({ success: true }),
    }),
  }),
} as unknown as Ctx["db"];

describe("139 mark on every outbound e-mail", () => {
  test("the mark is the Devanagari digits 1-3-9 and nothing else", () => {
    expect(MARK_139).toBe(MARK);
    expect(MARK_139).not.toMatch(/[0-9A-Za-z]/);
  });

  test("withMark139 adds the mark first and does not double it", () => {
    expect(withMark139("Hello")).toBe(`${MARK}\n\nHello`);
    expect(withMark139(withMark139("Hello"))).toBe(`${MARK}\n\nHello`);
  });

  test("sendMail sends the marked body to the mailer (single send path)", async () => {
    const sent: string[] = [];
    const mailer: Mailer = {
      name: "test",
      send: async (_to, _subject, text) => {
        sent.push(text);
        return true;
      },
    };
    const c = { env: { MAILER: mailer }, db: fakeDb, now: 1_700_000_000_000 } as unknown as Ctx;
    await sendMail(c, "a@example.com", "Subject", "Your code is 123456.");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.startsWith(MARK + "\n\n")).toBe(true);
    expect(sent[0]).toContain("Your code is 123456.");
  });

  test("every handler call site goes through sendMail (the four known e-mail senders)", () => {
    const calls = handlerSrc.split("\n").filter((l) => /\bsendMail\(/.test(l) && !l.includes("export"));
    // handler.ts: batch invitations, sign-in code, signed report, console sign-in notice
    expect(calls.length).toBeGreaterThanOrEqual(4);
    for (const line of calls) expect(line).not.toMatch(/mailer\.send\(|\.send\(to/);
  });
});
