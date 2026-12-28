// Project TOWNHALL, unreleased, CHG-TOWNHALL-20261228-PAYTEST, 28 Dec 2026.
// Purpose: the owner's temporary Rs 1 / US$ 1 payment test at /paytest/. OFF unless PAYTEST_ENABLED is "1"; every step needs the owner's test key.
// It does not touch any existing payment page, price or key. The money goes the same way as the games console's live pay step:
//   this site -> Moneypenny (game_pay quote, start, confirm) -> IT Services by Rajat Agarwal -> Razorpay
// Only the item differs: "rs1_test" (100 credits). This site has no live Moneypenny payment flow of its own, so this is a test-only caller.
// Settings (names only; set by the owner): PAYTEST_ENABLED, PAYTEST_OWNER_KEY, MNP_URL, MNP_KEY, MNP_SECRET.

const PRODUCT = "townhall", PREFIX = "TWNPT", SITE_NAME = "Townhall Records";
const ITEM = "rs1_test", CREDITS = 100, AMOUNT_MINOR = 100;
const PAYFRAME = "https://itservices-rajat-agarwal.pages.dev";
const NAMES = ["Price check (quote)", "Order created", "Payment window", "Credit added", "Credit spent on the test item", "Balance back to 0", "Razorpay webhook received"];

const te = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const rand = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (s) => hex(await crypto.subtle.digest("SHA-256", te.encode(s)));

/** Signed call to Moneypenny: the same signing rule as the games console (time, one-time number, method, path, body hash, idempotency key). */
async function mnpCall(env, doFetch, method, path, body) {
  const text = method === "GET" ? "" : JSON.stringify(body);
  const ts = String(Date.now()), nonce = rand(12), idem = method === "GET" ? "" : rand(24);
  const key = await crypto.subtle.importKey("raw", te.encode(env.MNP_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = hex(await crypto.subtle.sign("HMAC", key, te.encode([ts, nonce, method, path, await sha(text), idem].join("\n"))));
  try {
    const r = await doFetch(env.MNP_URL.replace(/\/+$/, "") + path, { method, signal: AbortSignal.timeout(10000), headers: { "content-type": "application/json", "x-mnp-key": env.MNP_KEY, "x-mnp-timestamp": ts, "x-mnp-nonce": nonce, "x-mnp-signature": sig, ...(idem ? { "idempotency-key": idem } : {}) }, ...(method === "GET" ? {} : { body: text }) });
    return { status: r.status, body: await r.json().catch(() => null) };
  } catch { return null; }
}

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const step = (n, pass, detail) => ({ n, result: pass ? "PASS" : "FAIL", detail });
const why = (a) => (a ? `Moneypenny answered ${a.status}${a.body?.error?.code ? ` (${a.body.error.code})` : ""}.` : "Moneypenny did not answer.");
const good = (a) => !!a && a.status === 200 && a.body?.ok === true;
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

/** A new address for every run (name+tag@domain): each test starts with no credits, and mail still reaches the owner. */
function testEmail(owner, run) {
  const s = String(owner ?? "").trim().toLowerCase();
  if (!/^[^\s@+]{1,40}(\+[^\s@]*)?@[^\s@]+\.[^\s@]+$/.test(s) || s.length > 120) return null;
  const at = s.lastIndexOf("@");
  return `${s.slice(0, at).split("+")[0]}+pt-${run}${s.slice(at)}`;
}

export async function handleApi(request, env, path, doFetch = fetch) {
  // Off: nothing here. Then the owner's key (long random text the owner makes up and keeps).
  if (env.PAYTEST_ENABLED !== "1") return json(404, { ok: false, message: "There is nothing at this address." });
  if (!env.MNP_URL || !env.MNP_KEY || !env.MNP_SECRET || String(env.PAYTEST_OWNER_KEY ?? "").length < 16) return json(503, { ok: false, message: "The test is not fully set up: a setting is missing or the test key is shorter than 16 characters." });
  if (request.method !== "POST") return json(404, { ok: false, message: "There is nothing at this address." });
  if (!same(await sha(request.headers.get("x-paytest-key") ?? ""), await sha(String(env.PAYTEST_OWNER_KEY)))) return json(403, { ok: false, message: "Wrong test key." });
  const b = await request.json().catch(() => null);
  if (!b || typeof b !== "object") return json(400, { ok: false, message: "The request is not complete." });

  const m = new RegExp(`^${PREFIX}-(INR|USD)-([0-9a-f]{12})$`).exec(String(b.ref ?? ""));
  const cur = path === "quote" ? (b.currency === "INR" || b.currency === "USD" ? b.currency : null) : m?.[1];
  if (!cur) return json(400, { ok: false, message: "Choose Rs 1 or US$ 1." });
  const run = path === "quote" ? rand(6) : m[2];
  const ref = `${PREFIX}-${cur}-${run}`;
  const email = testEmail(b.email, run);
  if (!email) return json(400, { ok: false, message: "Type your own e-mail address." });
  const quote = () => mnpCall(env, doFetch, "GET", `/v1/game_pay/quote?${new URLSearchParams({ order_ref: ref, product: PRODUCT, item: ITEM, email, currency: cur })}`);
  const quoteStep = (a) => {
    if (!good(a)) return step(1, false, why(a));
    const q = a.body, buy = q.to_buy;
    const pass = q.balance === 0 && q.cost_credits === CREDITS && buy?.credits === CREDITS && buy?.amount_minor === AMOUNT_MINOR && buy?.currency === cur;
    return step(1, pass, pass ? `No credits yet; ${CREDITS} credits to buy for ${cur} 1.00.` : `Expected no credits and ${CREDITS} credits for ${cur} 1.00; got balance ${q.balance}, to buy ${buy?.credits ?? "nothing"} for ${buy?.amount_minor ?? "-"} (minor units).`);
  };

  if (path === "quote") return json(200, { ok: true, ref, steps: [quoteStep(await quote())] });
  if (path === "start") {
    const before = quoteStep(await quote()); // asked again: no order unless the price is exactly the test price
    if (before.result !== "PASS") return json(200, { ok: true, steps: [before] });
    const a = await mnpCall(env, doFetch, "POST", "/v1/game_pay/start", { order_ref: ref, product: PRODUCT, item: ITEM, email, credits: CREDITS, currency: cur });
    const order = good(a) ? a.body.order : null, f = order?.payframe;
    const pass = !!f && typeof f.key === "string" && typeof f.order_id === "string" && f.amount === AMOUNT_MINOR && f.currency === cur;
    if (!pass) return json(200, { ok: true, steps: [step(2, false, good(a) ? "No payment window for the test amount." : why(a))] });
    return json(200, { ok: true, steps: [step(2, true, `Razorpay order for ${cur} 1.00.`)], frame: { url: PAYFRAME + "/payframe/", origin: PAYFRAME, orderId: String(order.order_id || f.order_id), opts: { key: f.key, order_id: f.order_id, amount: f.amount, currency: f.currency, name: SITE_NAME, description: "Payment test", prefill: { email } } } });
  }
  const r = b.resp ?? {};
  const ids = [r.razorpay_order_id, r.razorpay_payment_id, r.razorpay_signature];
  if (!ids.every((x) => typeof x === "string" && x.length > 0 && x.length <= 200)) return json(400, { ok: false, message: "The payment window's answer is incomplete." });
  const resp = { razorpay_order_id: ids[0], razorpay_payment_id: ids[1], razorpay_signature: ids[2] };
  if (path === "confirm") {
    const c = await mnpCall(env, doFetch, "POST", "/v1/game_pay/confirm", { order_ref: ref, order_id: String(b.orderId ?? ""), ...resp });
    const st = await mnpCall(env, doFetch, "GET", `/v1/game_pay/status?order_ref=${ref}`);
    const s = good(st) ? st.body : null, o = s?.order;
    const credited = o?.status === "paid" && o.credits === CREDITS && o.amount_minor === AMOUNT_MINOR && o.currency === cur;
    const spent = credited && s.paid === true && !!s.hold_id;
    const after = await quote();
    const zero = good(after) && after.body.balance === 0;
    return json(200, { ok: true, steps: [
      step(4, credited, credited ? `${CREDITS} credits added.` : s ? `Order ${o?.status ?? "missing"}${s.reason ? ` (${s.reason})` : ""}.` : why(c)),
      step(5, spent, spent ? "Spent; the test item is paid." : "Not spent."),
      step(6, spent && zero, !spent ? "Not counted: an earlier step failed." : zero ? "Balance 0." : good(after) ? `Balance ${after.body.balance}.` : why(after)),
    ] });
  }
  if (path === "webhook") {
    let w = null, status = 0;
    try { const x = await doFetch(PAYFRAME + "/api/pay/webhook-seen", { method: "POST", signal: AbortSignal.timeout(8000), headers: { "content-type": "application/json" }, body: JSON.stringify(resp) }); status = x.status; w = await x.json().catch(() => null); }
    catch { /* reported below */ }
    if (status !== 200 || w?.ok !== true) return json(200, { ok: true, steps: [{ n: 7, result: "CHECK BY HAND", detail: `IT Services could not be asked (${status || "no answer"}). Check the webhook log in the Razorpay dashboard.` }] });
    return json(200, { ok: true, steps: [step(7, w.received === true, w.received ? `Received: ${(w.events ?? []).join(", ")}.` : w.badSignature ? "A webhook arrived but its signature did not match: check the webhook secret." : "No webhook yet. Wait a minute and check again.")] });
  }
  return json(404, { ok: false, message: "There is nothing at this address." });
}

// The screen's own script (served from /paytest/app.js so the page needs no inline script).
function screen(NAMES) {
  const $ = (id) => document.getElementById(id);
  let done = null;
  const items = NAMES.map((n) => { const li = document.createElement("li"); li.textContent = "- " + n; $("steps").append(li); return li; });
  const show = (list) => (list || []).forEach((s) => { items[s.n - 1].textContent = s.result + " " + NAMES[s.n - 1] + ". " + s.detail; });
  const ask = async (path, body) => {
    const r = await fetch("/paytest/" + path, { method: "POST", headers: { "content-type": "application/json", "x-paytest-key": $("key").value }, body: JSON.stringify({ ...body, email: $("mail").value }) });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j) throw new Error((j && j.message) || "No answer (" + r.status + ").");
    show(j.steps);
    return j;
  };
  const win = (frame) => new Promise((ok, no) => {
    const box = document.createElement("div");
    const close = document.createElement("button"); close.type = "button"; close.textContent = "Close payment window";
    const f = document.createElement("iframe"); f.title = "Secure payment"; f.src = frame.url; f.setAttribute("allow", "payment");
    box.id = "overlay"; box.append(close, f); document.body.append(box);
    let sent = false;
    const end = (fn, v) => { box.remove(); window.removeEventListener("message", on); fn(v); };
    const on = (ev) => {
      if (ev.source !== f.contentWindow || ev.origin !== frame.origin || !ev.data) return;
      if (ev.data.t === "ready" && !sent) { sent = true; f.contentWindow.postMessage({ t: "open", opts: frame.opts }, frame.origin); }
      else if (ev.data.t === "paid") end(ok, ev.data.resp);
      else if (ev.data.t === "failed" || ev.data.t === "dismissed") end(no, new Error("The window was " + ev.data.t + "."));
    };
    close.addEventListener("click", () => end(no, new Error("The window was closed.")));
    window.addEventListener("message", on);
  });
  const check = async () => { await ask("confirm", done); await new Promise((r) => setTimeout(r, 5000)); await ask("webhook", done); };
  const guard = async (work) => {
    for (const id of ["inr", "usd", "again"]) $(id).disabled = true;
    $("msg").textContent = "Working...";
    try { await work(); $("msg").textContent = ""; } catch (e) { $("msg").textContent = e.message; }
    for (const id of ["inr", "usd", "again"]) $(id).disabled = false;
    $("again").hidden = !done;
  };
  const run = (currency) => guard(async () => {
    done = null; items.forEach((li, i) => { li.textContent = "- " + NAMES[i]; });
    const q = await ask("quote", { currency });
    if (q.steps[0].result !== "PASS") return;
    const s = await ask("start", { ref: q.ref });
    if (!s.frame) return;
    let resp;
    try { resp = await win(s.frame); } catch (e) { show([{ n: 3, result: "FAIL", detail: e.message }]); return; }
    show([{ n: 3, result: "PASS", detail: "Paid. Payment ID " + resp.razorpay_payment_id + "." }]);
    done = { ref: q.ref, orderId: s.frame.orderId, resp };
    await check();
  });
  $("inr").addEventListener("click", () => run("INR"));
  $("usd").addEventListener("click", () => run("USD"));
  $("again").addEventListener("click", () => guard(check));
}

const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Payment test (owner only)</title>
<style>body{font:16px system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px 16px}input,button{font:inherit;padding:8px 12px;margin:4px 0}input{width:100%;box-sizing:border-box}li{margin:8px 0}#overlay{position:fixed;inset:0;background:#fff;display:flex;flex-direction:column;padding:8px}#overlay iframe{flex:1;border:0}</style>
<script src="/paytest/app.js" defer></script></head><body>
<h1>Payment test (owner only)</h1>
<p>A real payment of Rs 1 or US$ 1 through the live payment services. Keep this tab open until step 7 shows.</p>
<p><label>Test key<input id="key" type="password" autocomplete="off"></label></p>
<p><label>Your e-mail<input id="mail" type="email" autocomplete="email"></label></p>
<p><button type="button" id="inr">Pay Rs 1 (test)</button> <button type="button" id="usd">Pay US$ 1 (test)</button></p>
<ol id="steps"></ol>
<p id="msg" role="status"></p>
<p><button type="button" id="again" hidden>Check steps 4 to 7 again (no new charge)</button></p>
<p><a href="/">Home</a></p>
</body></html>`;

const HEADERS = {
  "cache-control": "no-store", "x-robots-tag": "noindex", "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "no-referrer",
  "content-security-policy": `default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-src ${PAYFRAME}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  "permissions-policy": `camera=(), microphone=(), geolocation=(), payment=(self "${PAYFRAME}")`,
};

export async function onRequest({ request, env, next }) {
  const path = new URL(request.url).pathname.replace(/^\/paytest\/?/, "").replace(/\/+$/, "");
  if (env.PAYTEST_ENABLED !== "1") return new Response("Not found", { status: 404 });
  if (request.method === "GET" && path === "") return new Response(PAGE, { headers: { ...HEADERS, "content-type": "text/html; charset=utf-8" } });
  // __name: the bundler wraps the inner functions of screen() in this helper, which the browser does not have; define it first.
  if (request.method === "GET" && path === "app.js") return new Response(`var __name=(f)=>f;(${screen})(${JSON.stringify(NAMES)});`, { headers: { ...HEADERS, "content-type": "text/javascript; charset=utf-8" } });
  return handleApi(request, env, path);
}
