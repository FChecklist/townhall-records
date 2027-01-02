// P2-TWN-03 (31 Dec 2026): the answer to a code request must not wait for the mail, or its timing would show which e-mail IDs are known.
import { expect, test } from "bun:test";
import { MemoryStore, requestCode, type MailSender } from "../src";

test("a mail that never finishes does not delay the answer, and known and unknown IDs both hand one job to defer", async () => {
  let mails = 0;
  const mail: MailSender = { send: () => { mails++; return new Promise<void>(() => {}); } };
  for (const known of [true, false]) {
    const jobs: Promise<void>[] = [];
    const a = await requestCode({ store: new MemoryStore(), mail, email: "ann@example.org", address: "a", now: 1_000_000, isKnown: async () => known, defer: (p) => { jobs.push(p); } });
    expect(a.ok).toBe(true);
    expect(jobs).toHaveLength(1);
  }
  expect(mails).toBe(1); // only the known ID is mailed
});
