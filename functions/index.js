// Temporary (CHG-TOWNHALL-20261228-PAYTEST): adds the "Rs 1 payment test" link to the foot of the home page, only while PAYTEST_ENABLED is "1".
// When the test is off the home page is passed on exactly as it is.
export async function onRequest({ request, env, next }) {
  const res = await next();
  if (env.PAYTEST_ENABLED !== "1" || request.method !== "GET" || !(res.headers.get("content-type") ?? "").includes("text/html")) return res;
  // added at the very end of the page, outside the site's own footer, so nothing the site renders there is disturbed
  return new HTMLRewriter().on("body", { element(el) { el.append('<p style="text-align:center"><a href="/paytest/">Rs 1 payment test</a></p>', { html: true }); } }).transform(res);
}
