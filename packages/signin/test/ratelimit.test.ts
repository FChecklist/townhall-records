import { describe, expect, test } from "bun:test";
import { MemoryStore, requestCode, verifyCode, type MailMessage, type MailSender } from "../src/index";

const NOW = Date.UTC(2026, 0, 1, 10, 0, 0);
const EMAIL = "ann@example.org";
class Outbox implements MailSender {
  sent: MailMessage[] = [];
  async send(m: MailMessage) { this.sent.push(m); }
}
const breakHit = (s: MemoryStore, answer: unknown) => {
  (s as unknown as { hit: () => Promise<unknown> }).hit = async () => answer;
};
const BAD: [string, unknown][] = [
  ["undefined", undefined], ["NaN", NaN], ["numeric string", "1"], ["empty string", ""], ["null", null],
  ["object", {}], ["array", [1]], ["negative", -1], ["-Infinity", -Infinity], ["Infinity", Infinity],
  ["fraction", 0.5], ["boolean", false],
];

describe("rate-limit store answers fail closed", () => {
  for (const [name, bad] of BAD) {
    test(`requestCode rejects and sends no mail when hit() answers ${name}`, async () => {
      const mail = new Outbox();
      const store = new MemoryStore();
      breakHit(store, bad);
      await expect(requestCode({ defer: () => {}, store, mail, email: EMAIL, address: "1.2.3.4", now: NOW })).rejects.toThrow();
      expect(mail.sent.length).toBe(0);
    });
    test(`verifyCode rejects when hit() answers ${name}`, async () => {
      const store = new MemoryStore();
      const mail = new Outbox();
      await requestCode({ defer: () => {}, store, mail, email: EMAIL, address: "1.2.3.4", now: NOW });
      const code = /\b(\d{6})\b/.exec(mail.sent[0]!.body)![1]!;
      breakHit(store, bad);
      await expect(verifyCode({ store, email: EMAIL, code, address: "1.2.3.4", now: NOW + 1000 })).rejects.toThrow();
    });
  }
  test("a real count still works (control)", async () => {
    const mail = new Outbox();
    const store = new MemoryStore();
    expect((await requestCode({ defer: () => {}, store, mail, email: EMAIL, address: "1.2.3.4", now: NOW })).ok).toBe(true);
    const code = /\b(\d{6})\b/.exec(mail.sent[0]!.body)![1]!;
    expect((await verifyCode({ store, email: EMAIL, code, address: "1.2.3.4", now: NOW + 1000 })).ok).toBe(true);
  });
});
