# ATMOS 3D EARTH live aircraft proxy

The map's vessel overlay uses Open Waters AIS vector tiles directly. Aircraft positions use the adsb.lol open ADS-B API through a small Cloudflare Worker because the upstream API is not browser-CORS enabled.

## Deploy the aircraft proxy

1. Install Node.js on your computer if it is not already installed.
2. Open PowerShell in this repository's `workers` folder.
3. Run `npx wrangler login` and complete Cloudflare's browser sign-in.
4. Run `npx wrangler deploy`.
5. Copy the Worker URL printed by Wrangler. It will look like `https://atmos3d-aircraft-proxy.<your-workers-subdomain>.workers.dev`.
6. Open ATMOS 3D EARTH, open the **Aircraft** tool, paste the Worker URL into **Live Map Traffic**, and select **Connect**.

The Worker only allows requests from the ATMOS GitHub Pages origin, validates map coordinates, caps the search radius at 250 nautical miles, and caches upstream responses briefly to reduce requests.

## Optional free ADS-B API key

The public adsb.lol API has a shared unauthenticated daily limit. If the Worker receives HTTP 429 responses, request a free adhoc API key from [adsb.lol's key page](https://www.adsb.lol/mmb). The current documentation lists a free adhoc tier with a higher daily request allowance; no paid plan is required.

After receiving a key, add it to the Cloudflare Worker as a **Secret** named `ADSB_LOL_API_KEY`:

1. Open Cloudflare Dashboard → **Workers & Pages** → **atmos3d-aircraft-proxy**.
2. Open **Settings** → **Variables and Secrets**.
3. Add a secret named `ADSB_LOL_API_KEY` and paste the key into its value.
4. Save. Cloudflare will redeploy the Worker with the secret available to it.

The key is read only by the Worker. Do not put it in `index.html`, browser local storage, or GitHub.

## Data notes

- Aircraft: adsb.lol community ADS-B network. Coverage varies with receiver locations. Data is licensed ODbL 1.0.
- Vessels: Open Waters AIS live vector tiles. Coverage varies with receiver locations and source availability; tile refresh is approximately every 15 seconds.
- Neither source is certified for flight operations, navigation, emergency response, or other safety-critical use.
- A missing symbol means no usable recent report was available in the selected area, not that the sky or water is empty.
