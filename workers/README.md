# ATMOS 3D EARTH live aircraft proxy

The map's vessel overlay uses Open Waters AIS vector tiles directly. Aircraft positions use the adsb.lol open ADS-B API through a small Cloudflare Worker because the upstream API is not browser-CORS enabled.

## Deploy the aircraft proxy

1. Install Node.js on your computer if it is not already installed.
2. Open PowerShell in this repository's `workers` folder.
3. Run `npx wrangler login` and complete Cloudflare's browser sign-in.
4. Run `npx wrangler deploy`.
5. Copy the Worker URL printed by Wrangler. It will look like `https://atmos3d-aircraft-proxy.<your-workers-subdomain>.workers.dev`.
6. Open ATMOS 3D EARTH, open the **Aircraft** tool, paste the Worker URL into **Live Map Traffic**, and select **Connect**.

The Worker only allows requests from the ATMOS GitHub Pages origin, validates map coordinates, caps the search radius at 250 nautical miles, and caches upstream responses briefly to reduce requests. It does not require an ADS-B API key.

## Data notes

- Aircraft: adsb.lol community ADS-B network. Coverage varies with receiver locations. Data is licensed ODbL 1.0.
- Vessels: Open Waters AIS live vector tiles. Coverage varies with receiver locations and source availability; tile refresh is approximately every 15 seconds.
- Neither source is certified for flight operations, navigation, emergency response, or other safety-critical use.
- A missing symbol means no usable recent report was available in the selected area, not that the sky or water is empty.
