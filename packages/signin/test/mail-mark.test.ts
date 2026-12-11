// Project: TOWNHALL (Townhall Records shared sign-in package)
// Version: 0.1.3 (change id CHG-TOWNHALL-20261211-001)
// Date: 11 Dec 2026
// Purpose: the sign-in code e-mail starts with the small mark on its first line, the same mark
// the app puts on every outgoing mail. The mail stays plain text (no HTML tags).
import { describe, expect, test } from "bun:test";
import { MemoryStore, requestCode, MAIL_MARK, type MailMessage, type MailSender } from "../src/index";
// The app's own mark. The signin package keeps a copy, and this line fails if the two ever differ.
import { MAIL_MARK as APP_MAIL_MARK } from "../../../apps/api/src/core";

const NOW = Date.UTC(2026, 0, 1, 10, 0, 0);
const EMAIL = "ann@example.org";
const MARK_TEXT = "१३९"; // the mark written as code points

class Outbox implements MailSender {
  sent: MailMessage[] = [];
  async send(m: MailMessage) { this.sent.push(m); }
}

describe("sign-in mail carries the mark", () => {
  test("the signin copy of the mark matches the app's mark", () => {
    expect(MAIL_MARK).toBe(MARK_TEXT);
    expect(MAIL_MARK).toBe(APP_MAIL_MARK);
  });

  test("the code e-mail body starts with the mark on its own line", async () => {
    const mail = new Outbox();
    await requestCode({ store: new MemoryStore(), mail, email: EMAIL, address: "1.2.3.4", now: NOW });
    expect(mail.sent.length).toBe(1);
    const body = mail.sent[0]!.body;
    expect(body.split("\n")[0]).toBe(MARK_TEXT);
    expect(body.startsWith(MARK_TEXT + "\n")).toBe(true);
  });

  test("the mark is followed by the code text, still plain text (no HTML tags)", async () => {
    const mail = new Outbox();
    await requestCode({ store: new MemoryStore(), mail, email: EMAIL, address: "1.2.3.4", now: NOW });
    const body = mail.sent[0]!.body;
    expect(body).toContain("The sign-in code is ");
    expect(body).not.toMatch(/<[a-zA-Z/!][^>]*>/);
  });
});
