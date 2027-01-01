const ALLOWED_ORIGIN = "https://kiv1017-lang.github.io";

const json = (body, status = 200, extraHeaders = {}) => new Response(JSON.stringify(body), {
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

function retryAfterSeconds(response) {
  const raw = response.headers.get("retry-after");
  if (!raw) return null;
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) return Math.max(1, Math.min(86400, Math.ceil(seconds)));
  const date = Date.parse(raw);
  return Number.isFinite(date) ? Math.max(1, Math.min(86400, Math.ceil((date - Date.now()) / 1000))) : null;
}

async function readProvider(url, source, headers = {}) {
  try {
    const response = await fetch(url, {
      headers: { "accept": "application/json", ...headers },
      signal: AbortSignal.timeout(9000)
    });
    if (!response.ok) {
      return {
        ok: false,
        source,
        status: response.status,
        retryAfter: retryAfterSeconds(response)
      };
    }
    const data = await response.json();
    if (!data || (data.ac !== undefined && !Array.isArray(data.ac))) {
      return { ok: false, source, status: 502, error: "Invalid aircraft response" };
    }
    const aircraft = Array.isArray(data.ac) ? data.ac : [];
    return {
      ok: true,
      source,
      aircraft,
      total: Number(data.total ?? aircraft.length),
      now: data.now || Date.now()
    };
  } catch (error) {
    return {
      ok: false,
      source,
      status: 502,
      error: error && error.name === "TimeoutError" ? "Provider timed out" : "Provider unavailable"
    };
  }
}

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
    const requestedRadius = Number(url.searchParams.get("radius") || 100);
    const radius = Number.isFinite(requestedRadius) ? Math.min(250, Math.max(1, requestedRadius)) : 100;
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) {
      return json({ error: "Invalid map center" }, 400);
    }

    // Round cache coordinates to 0.2 degrees so nearby pans reuse a recent result.
    // The 250 NM search radius makes this small center adjustment immaterial for coverage.
    const cacheLat = Math.round(lat * 5) / 5;
    const cacheLon = Math.round(lon * 5) / 5;
    const cacheKey = new Request(
      "https://atmos-cache.invalid/aircraft?lat=" + cacheLat.toFixed(1) +
      "&lon=" + cacheLon.toFixed(1) + "&radius=" + radius
    );
    const cache = caches.default;
    const cached = await cache.match(cacheKey);
    if (cached) {
      const headers = new Headers(cached.headers);
      headers.set("x-atmos-cache", "HIT");
      return new Response(cached.body, { status: cached.status, headers });
    }

    const latText = lat.toFixed(2);
    const lonText = lon.toFixed(2);
    const adsbLolUrl = "https://api.adsb.lol/v2/point/" +
      encodeURIComponent(latText) + "/" + encodeURIComponent(lonText) + "/" + radius;
    const adsbFiUrl = "https://opendata.adsb.fi/api/v3/lat/" +
      encodeURIComponent(latText) + "/lon/" + encodeURIComponent(lonText) +
      "/dist/" + radius;

    const attempts = [];
    const providers = [
      {
        name: "adsb.lol",
        url: adsbLolUrl,
        headers: env.ADSB_LOL_API_KEY ? { "x-api-key": env.ADSB_LOL_API_KEY } : {}
      },
      { name: "adsb.fi", url: adsbFiUrl, headers: {} }
    ];

    // Sequential failover avoids doubling normal traffic or exhausting both free quotas.
    for (const provider of providers) {
      const result = await readProvider(provider.url, provider.name, provider.headers);
      attempts.push({
        source: result.source,
        status: result.ok ? 200 : result.status,
        retryAfter: result.retryAfter || undefined
      });
      if (!result.ok) continue;

      const body = {
        ac: result.aircraft,
        total: result.total,
        now: result.now,
        source: result.source,
        sourcesAttempted: attempts.map(item => item.source),
        failover: result.source !== "adsb.lol",
        attribution: result.source === "adsb.lol"
          ? "Aircraft data from adsb.lol community network (ODbL 1.0)"
          : "Aircraft data from adsb.fi community network; personal, non-commercial use",
        authenticated: result.source === "adsb.lol" ? Boolean(env.ADSB_LOL_API_KEY) : false
      };
      const response = json(body, 200, { "cache-control": "public, max-age=45" });
      const cacheResponse = new Response(response.clone().body, {
        status: 200,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "access-control-allow-origin": ALLOWED_ORIGIN,
          "access-control-allow-methods": "GET, OPTIONS",
          "access-control-allow-headers": "Accept",
          "cache-control": "public, max-age=45",
          "vary": "Origin"
        }
      });
      ctx.waitUntil(cache.put(cacheKey, cacheResponse));
      return response;
    }

    const retryAfter = attempts.find(item => item.retryAfter)?.retryAfter;
    return json({
      error: "All free aircraft sources are temporarily unavailable",
      sourcesAttempted: attempts,
      retryAfter
    }, 503, retryAfter ? { "retry-after": String(retryAfter) } : {});
  }
};
