const BACKEND_ORIGIN = "https://api.vocodeai.com";

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const targetUrl = `${BACKEND_ORIGIN}${url.pathname}${url.search}`;

  const headers = new Headers(context.request.headers);
  headers.set("Host", "api.vocodeai.com");

  const init = {
    method: context.request.method,
    headers,
    redirect: "manual",
  };

  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    init.body = context.request.body;
    init.duplex = "half";
  }

  return fetch(targetUrl, init);
}
