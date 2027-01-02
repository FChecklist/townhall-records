// CHG-TOWNHALL-20261231-CHECKINCOUNT (31 Dec 2026): check-in codes sent at the same moment must not get more tries than codes sent one by one.
import { describe, expect, test } from "bun:test";
import { H, OFFP, appointVerified, getLog, setup } from "./harness";

const OFFICER = "device-officer-0000001", VOTER = "device-voter-00000001";

async function start() {
  const h = await H.make(); h.device = OFFICER;
  const e = await setup(h, { flats: 6 });
  const off = await appointVerified(h, e, OFFP, "attendance_officer");
  await e.ok(h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org)); await e.ok(h.call("POST", `/api/events/${e.eid}/start`, {}, e.org));
  const hs = (await e.ok(h.call("POST", `/api/events/${e.eid}/handshakes`, { flatNo: "A-103", attendeeName: "Owner Three" }, off.token))).body;
  h.device = VOTER; const page = (await e.ok(h.call("GET", `/api/h/${hs.token}`))).body;
  const voter = (code: string) => { h.device = VOTER; return h.call("POST", `/api/h/${hs.token}/confirm`, { code }); };
  const officer = (code: string) => { h.device = OFFICER; return h.call("POST", `/api/events/${e.eid}/handshakes/${hs.handshakeId}/confirm`, { code }, off.token); };
  const row = () => h.raw.query("SELECT tries_voter, tries_monitor, voter_confirmed_ms, monitor_confirmed_ms, completed_ms FROM handshakes WHERE id=?").get(hs.handshakeId) as Record<string, number | null>;
  return { h, e, hs, page, voter, officer, row };
}
const other = (code: string) => (code === "0000" ? "0001" : "0000");

describe("check-in codes under overlapping requests", () => {
  for (const side of ["voter", "officer"] as const) {
    test(`${side} side: 25 wrong codes at once get 5 tries, then the check-in is closed`, async () => {
      const s = await start(); const right = side === "voter" ? s.hs.monitorCode : s.page.voterCode;
      const send = side === "voter" ? s.voter : s.officer;
      const all = await Promise.all(Array.from({ length: 25 }, () => send(other(right))));
      expect(all.filter((r) => r.body.error === "wrong_code")).toHaveLength(5);
      expect(all.filter((r) => r.body.error === "dead")).toHaveLength(20);
      expect(s.row()[side === "voter" ? "tries_voter" : "tries_monitor"]).toBe(5);
      expect((await send(right)).body.error).toBe("dead");
      if (side === "voter") expect((await getLog(s.h, s.e.eid)).entries.filter((x) => x.entry.type === "passcode_locked")).toHaveLength(1);
    });
  }
  test("right codes use up no try, and opening the link again does not reset the count", async () => {
    const s = await start();
    for (let i = 0; i < 4; i++) expect((await s.voter(other(s.hs.monitorCode))).body.error).toBe("wrong_code");
    s.h.device = VOTER; await Promise.all([s.h.call("GET", `/api/h/${s.hs.token}`), s.voter(s.hs.monitorCode)]);
    expect(s.row().tries_voter).toBe(4);
    expect(s.row().voter_confirmed_ms).not.toBeNull();
    const done = await s.officer(s.page.voterCode);
    expect(done.body).toMatchObject({ ok: true, complete: true });
    expect(s.row().tries_monitor).toBe(0);
    expect(s.row().completed_ms).not.toBeNull();
  });
});
