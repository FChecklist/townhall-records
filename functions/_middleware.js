// Cloudflare Pages Function: host routing for the one Pages project `townhall-site` (website 0.7.0).
// Runs in front of every request. Deploy from the repository root so `functions/` is found:
//   wrangler pages deploy site --project-name townhall-site --branch main
//
//   townhall-records.com, www.townhall-records.com  -> 301 to https://home.townhall-records.com + same path + query
//   hoa.townhall-records.com                        -> the frozen 0.4.0 HOA pages in site/hoa/ (same addresses as before)
//   strata.townhall-records.com                     -> the strata pages in site/strata/ (home, /new-south-wales, /victoria, /queensland, /singapore), served like hoa.
//   rwa.townhall-records.com                        -> 404 "not live yet" (nothing is served)
//   anything else (home., *.pages.dev, previews)    -> the home site in site/ as it is
const HOME = "home.townhall-records.com";
const HOA = "hoa.townhall-records.com";
const REDIRECT_HOSTS = ["townhall-records.com", "www.townhall-records.com"];
const STRATA = "strata.townhall-records.com";
const NOT_LIVE_HOSTS = ["rwa.townhall-records.com"];

// What the hoa host serves from site/hoa/ (clean addresses, as before). Everything else (css, js, logos, /health, /version.json) is shared.
const HOA_OWN = ["", "voter-list", "attendance", "meetings", "elections", "how-it-works", "for-hoa-boards", "pricing", "contact", "privacy", "terms", "california", "florida", "texas", "arizona", "colorado", "robots.txt", "sitemap.xml", "llms.txt"];

// What the strata host serves from site/strata/ (clean addresses). Pricing, contact, privacy and terms are on the home site; the strata pages link there.
const STRATA_OWN = ["", "new-south-wales", "victoria", "queensland", "singapore", "robots.txt", "sitemap.xml", "llms.txt"];

// Same as the global block of site/_headers; applied only if the asset layer did not already send them. A test keeps the two in step.
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
};

const withSecurity = (res, extra = {}) => {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries({ ...SECURITY_HEADERS, ...extra })) if (!out.headers.has(k)) out.headers.set(k, v);
  return out;
};

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase();

  if (REDIRECT_HOSTS.includes(host)) {
    return Response.redirect(`https://${HOME}${url.pathname}${url.search}`, 301);
  }

  if (NOT_LIVE_HOSTS.includes(host)) {
    return new Response("This address is not live yet.\n", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  }

  if ((host === HOA || host === STRATA) && (request.method === "GET" || request.method === "HEAD")) {
    const dir = host === HOA ? "hoa" : "strata", own = host === HOA ? HOA_OWN : STRATA_OWN;
    let key = url.pathname.replace(/^\/+/, "").replace(/\/+$/, "");
    const dotHtml = key.endsWith(".html");
    if (dotHtml) key = key.slice(0, -5);
    if (own.includes(key)) {
      if (dotHtml) return Response.redirect(`${url.origin}/${key}${url.search}`, 308); // as Pages does for the home site
      const res = await env.ASSETS.fetch(new Request(new URL(`/${dir}/${key}`, url), request));
      const loc = res.headers.get("Location");
      if (res.status >= 300 && res.status < 400 && loc) { // never show the /hoa or /strata folder
        const out = new Response(null, res);
        out.headers.set("Location", loc.replace(new RegExp(`^(https?://[^/]+)?/${dir}(?=/|$)`), "$1") || "/");
        return out;
      }
      return withSecurity(res, key === "llms.txt" ? { "Content-Type": "text/plain; charset=utf-8" } : {});
    }
    const res = await next();
    if (res.status === 404) { // the 404 page of that site, with status 404
      const nf = await env.ASSETS.fetch(new Request(new URL(`/${dir}/404`, url), request));
      return withSecurity(new Response(nf.body, { status: 404, headers: nf.headers }), { "X-Robots-Tag": "noindex" });
    }
    return res;
  }

  return next();
}

export { HOA_OWN, STRATA_OWN, SECURITY_HEADERS, HOME, HOA, STRATA, REDIRECT_HOSTS, NOT_LIVE_HOSTS }; // read by apps/api/test/site-middleware.test.ts; Pages only looks for onRequest*
