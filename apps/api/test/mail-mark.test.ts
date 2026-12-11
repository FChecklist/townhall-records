// Project: TOWNHALL (Townhall Records app)
// Version: 0.3.4 (change id CHG-TOWNHALL-20261211-001)
// Date: 11 Dec 2026
// Purpose: every outgoing mail starts with the small mark १३९ on its first line (owner step 71).
// The test sends real mail through sendMail, once via a stub provider and once via the local
// outbox, and reads the body that was actually handed over or stored.
import { describe, expect, test } from "bun:test";
import { H, ORG } from "./harness";
import { sendMail, MAIL_MARK, markedMailBody, type Ctx, type Mailer } from "../src/core";

const MARK_TEXT = "१३९"; // १३९ written as code points

describe("mail mark 139", () => {
  test("the mark is the Devanagari digits 1, 3, 9", () => {
    expect(MAIL_MARK).toBe(MARK_TEXT);
    expect(MAIL_MARK).toBe("१३९");
  });

  test("markedMailBody puts the mark first, on its own line", () => {
    const body = markedMailBody("Hello\n");
    expect(body.split("\n")[0]).toBe(MARK_TEXT);
    expect(body).toBe(MARK_TEXT + "\nHello\n");
  });

  test("a mail sent through a provider has the mark as the first element of its body", async () => {
    // A holder object is used so TypeScript does not narrow the captured value to "null" after the await.
    const seen: { body: string | null } = { body: null };
    const stub: Mailer = { name: "stub-mark-test", send: async (_to, _subject, text) => { seen.body = text; return true; } };
    const h = await H.make({ MAILER: stub });
    const c = { env: h.env, db: h.env.DB, now: h.now } as unknown as Ctx;
    await sendMail(c, ORG.email, "Test subject", "Your code is 123456.\n");
    expect(seen.body).not.toBeNull();
    expect(seen.body!.split("\n")[0]).toBe(MARK_TEXT);
    expect(seen.body!.startsWith(MARK_TEXT + "\n")).toBe(true);
    expect(seen.body!).toContain("Your code is 123456.");
  });

  test("a mail stored in the local outbox has the mark as the first element of its body", async () => {
    const h = await H.make({ MAILER: undefined, RESEND_API_KEY: undefined });
    const c = { env: h.env, db: h.env.DB, now: h.now } as unknown as Ctx;
    await sendMail(c, ORG.email, "Test subject", "Outbox check.\n");
    const row = h.raw.query("SELECT body FROM mail_outbox WHERE to_addr=? ORDER BY id DESC").get(ORG.email) as { body: string };
    expect(row.body.split("\n")[0]).toBe(MARK_TEXT);
  });
});
