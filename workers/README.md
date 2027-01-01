# ATMOS 3D EARTH live aircraft proxy

The map's aircraft layer uses community ADS-B networks through a small Cloudflare Worker because the upstream APIs are not browser-CORS enabled. The Worker keeps the browser response format stable (ac, total, now) so ATMOS can continue using its existing aircraft symbols and detail cards.

## Free multi-source aircraft feed

The Worker uses sequential provider failover:

1. **adsb.lol** is the primary source.
2. **adsb.fi** is queried only when adsb.lol is unavailable, rate-limited, or returns an upstream error.

The Worker does not request both providers on every refresh. This avoids doubling normal upstream traffic and helps preserve the free request allowances. Successful results are cached for 45 seconds, with nearby map centers sharing a cache cell. If both providers fail, the Worker returns HTTP 503 with the attempted sources and any available retry delay. ATMOS keeps its last known aircraft positions during temporary feed failures.

Both providers are community receiver networks. Coverage depends on receiver density, aircraft equipment, terrain and network availability. A backup source may return fewer or different aircraft than the primary source.

## Deploy the aircraft proxy

1. Install Node.js on your computer if it is not already installed.
2. Open PowerShell in this repository's workers folder.
3. Run npx wrangler login and complete Cloudflare's browser sign-in.
4. Run npx wrangler deploy.
5. Copy the Worker URL printed by Wrangler. It will look like https://atmos3d-aircraft-proxy.<your-workers-subdomain>.workers.dev.
6. Open ATMOS 3D EARTH, open the **Aircraft** tool, paste the Worker URL into **Live Map Traffic**, and select **Connect**.

The Worker only allows requests from the ATMOS GitHub Pages origin, validates map coordinates, caps the search radius at 250 nautical miles, and caches successful responses briefly to reduce upstream requests.

## Optional free adsb.lol API key

The public adsb.lol API has a shared unauthenticated daily limit. A free adhoc key may provide a higher daily allowance; eligibility and quotas are controlled by adsb.lol and can change. Request one at https://www.adsb.lol/mmb.

After receiving a key, add it to the Cloudflare Worker as a **Secret** named ADSB_LOL_API_KEY:

1. Open Cloudflare Dashboard → **Workers & Pages** → **atmos3d-aircraft-proxy**.
2. Open **Settings** → **Variables and Secrets**.
3. Add a secret named ADSB_LOL_API_KEY and paste the key into its value.
4. Save. The Worker will receive the secret.

The key is read only by the Worker. Do not put it in index.html, browser local storage, or GitHub. The adsb.fi fallback does not require an API key, but its public endpoint is rate-limited to protect the community service.

## Data attribution and use

- **adsb.lol:** community ADS-B network, ODbL 1.0. See https://www.adsb.lol/docs/open-data/api.
- **adsb.fi:** community ADS-B network, personal non-commercial use under its published terms. See https://github.com/adsbfi/opendata.
- **Vessels:** Open Waters AIS live vector tiles. Coverage varies by source availability.

Do not use this data for flight operations, navigation, emergency response, or other safety-critical decisions. A missing symbol means no usable recent report was available in the selected area, not that the sky is empty.
