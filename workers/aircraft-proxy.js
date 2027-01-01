const ALLOWED_ORIGIN = "https://kiv1017-lang.github.io";
const json = (body, status=200, extraHeaders={}) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": ALLOWED_ORIGIN,
    "access-control-allow-methods": "GET, OPTIONS",
    "access-control-allow-headers": "Accept",
    "cache-control": "no-store",
    "vary": "Origin",
    ...extraHeaders
  }
});

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") || "";
    if (origin && origin !== ALLOWED_ORIGIN) return json({ error: "Origin not allowed" }, 403);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: {
      "access-control-allow-origin": ALLOWED_ORIGIN,
      "access-control-allow-methods": "GET, OPTIONS",
      "access-control-allow-headers": "Accept",
      "access-control-max-age": "86400",
      "vary": "Origin"
    }});
    if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);

    const url = new URL(request.url);
    if (url.pathname !== "/api/aircraft") return json({ error: "Not found" }, 404);
    const lat = Number(url.searchParams.get("lat"));
    const lon = Number(url.searchParams.get("lon"));
    const radius = Math.min(250, Math.max(1, Number(url.searchParams.get("radius") || 100)));
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) {
      return json({ error: "Invalid map center" }, 400);
    }

    const cacheKey = new Request("https://atmos-cache.invalid/aircraft?lat=" + lat.toFixed(1) + "&lon=" + lon.toFixed(1) + "&radius=" + radius);
    const cache = caches.default;
    const cached = await cache.match(cacheKey);
    if (cached) return new Response(cached.body, { status: cached.status, headers: cached.headers });

    const upstream = "https://api.adsb.lol/v2/point/" + encodeURIComponent(lat.toFixed(2)) +
      "/" + encodeURIComponent(lon.toFixed(2)) + "/" + radius;
    try {
      const headers = { "accept": "application/json" };
      if (env.ADSB_LOL_API_KEY) headers["x-api-key"] = env.ADSB_LOL_API_KEY;
      const response = await fetch(upstream, { headers });
      if (!response.ok) {
        const retryAfter = response.headers.get("retry-after");
        return json({
          error: "adsb.lol upstream returned " + response.status,
          source: "adsb.lol",
          authenticated: Boolean(env.ADSB_LOL_API_KEY),
          retryAfter
        }, 502, retryAfter ? { "retry-after": retryAfter } : {});
      }
      const data = await response.json();
      const aircraft = Array.isArray(data.ac) ? data.ac : [];
      const result = json({
        ac: aircraft,
        total: Number(data.total ?? aircraft.length),
        now: data.now || Date.now(),
        source: "adsb.lol",
        license: "ODbL-1.0",
        authenticated: Boolean(env.ADSB_LOL_API_KEY)
      });
      const cacheResponse = new Response(result.clone().body, { status: 200, headers: {
        "content-type": "application/json; charset=utf-8",
        "access-control-allow-origin": ALLOWED_ORIGIN,
        "access-control-allow-methods": "GET, OPTIONS",
        "access-control-allow-headers": "Accept",
        "cache-control": "public, max-age=30",
        "vary": "Origin"
      }});
      ctx.waitUntil(cache.put(cacheKey, cacheResponse));
      return result;
    } catch (error) {
      return json({ error: "adsb.lol upstream unavailable", source: "adsb.lol" }, 502);
    }
  }
};
