// Townhall scheduler (Cloudflare Worker, cron trigger). Pages cannot run cron jobs, so this tiny worker calls the site's internal endpoints:
//   every minute: POST /api/internal/tick   (closes live events at their scheduled end and publishes the report; the 120-second promise depends on it)
//   daily 03:00 UTC: POST /api/internal/anchor
// The shared secret INTERNAL_SECRET is a Worker secret (set with `wrangler secret put`), never in this file.
// A failed tick is reported to ALERT_URL (a monitor or a webhook the owner sets as a Worker variable); with no ALERT_URL it is only in the Worker log, so the owner must watch it (deploy plan, monitoring step).
async function tell(env, path, what) { if (env.ALERT_URL) { try { await fetch(env.ALERT_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ app: "townhall", job: path, failed: what.slice(0, 200) }) }); } catch { /* nothing more to do */ } } }
export default {
  async scheduled(event, env, ctx) {
    const path = event.cron === "0 3 * * *" ? "/api/internal/anchor" : "/api/internal/tick";
    ctx.waitUntil(
      fetch(env.TARGET + path, { method: "POST", headers: { "x-internal-secret": env.INTERNAL_SECRET, "x-device-id": "cronworker00000001", "content-type": "application/json" }, body: "{}" })
        .then(async (r) => { if (!r.ok) { console.error("townhall cron", path, r.status, (await r.text()).slice(0, 200)); await tell(env, path, "status " + r.status); } })
        .catch(async (e) => { console.error("townhall cron failed", path, String(e)); await tell(env, path, String(e)); }),
    );
  },
  async fetch() { return new Response("Townhall scheduler. Nothing to see here.", { status: 200 }); },
};
