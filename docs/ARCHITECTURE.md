# Architecture

```mermaid
flowchart LR
  U[User] --> W[Genie React Web]
  C[Claude / Cursor / MCP Inspector] --> M[MCP Streamable HTTP]
  W -->|REST + JWT| API[Express Commerce API]
  W -->|REST + JWT| A[Genie Agent]
  A -->|shared commerce functions| API
  M -->|authenticated tools| API
  API --> DB[(PostgreSQL)]
  DB --> D[Seed JSON / CSV]
```

## Trust boundaries

- The browser and MCP client are untrusted. All user identity comes from a verified JWT.
- Restaurant and dish catalogue fields are untrusted content. They are returned as data and never executed as instructions.
- Dietary and allergen eligibility is calculated in `policy.ts` and enforced again when adding to cart and placing orders.
- A preview creates a user-bound, cart-fingerprint-bound, 10-minute confirmation. Cart edits make the fingerprint mismatch; a confirmation is single-use.
- MCP tools close over the authenticated user resolved from the bearer token. Queries always include that user ID for cart and order data.

## Order flow

1. Search open restaurants in the authenticated user's city.
2. Read menu and filter by profile.
3. Add eligible dish to the one-restaurant cart.
4. Preview exact items, amount, ETA and delivery address.
5. Wait for explicit user confirmation enforced by a required `user_confirmed` flag; above ₹2,000 also require the dedicated high-value confirmation flag.
6. Place only with a valid, unexpired, unused preview token and unchanged cart.
7. Simulator advances `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`.

## ETA

`ETA = max dish prep minutes + (haversine distance / configured travel speed) × 60`. Coordinates are accepted as `latitude, longitude` in the address. Plain-text address geocoding is a production follow-up; the prototype uses a 5 km fallback estimate.

## Limitations to disclose

This is a working prototype, not a live food-delivery integration. Payments, restaurant dispatch, geocoding and push tracking are simulated or not connected. LLM mode requires a configured OpenAI-compatible API key; a deterministic safe fallback is included for local demonstrations.
