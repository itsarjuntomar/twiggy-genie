# Twiggy Genie

AI-assisted food ordering with a shared commerce backend, authenticated Model Context Protocol (MCP) server, and Genie web chat.

## What is included

- **Commerce API:** seeded restaurant and dish catalogue, filters, menus, user-owned carts, order previews, confirmation-gated ordering, simulated tracking and cancellation.
- **MCP server:** remote Streamable HTTP endpoint at `/mcp`, bearer-token authentication, and eight typed tools.
- **Genie web app:** signup/login, dietary profile, allergen-aware chat, visible tool-call trace, live cart and order review.
- **Safety:** dietary and allergen checks execute in backend code; closed restaurants are blocked; restaurant descriptions are treated as untrusted data; preview IDs are single-use and expire after 10 minutes; cart changes invalidate the preview; orders above ₹2,000 require a separate explicit phrase.
- **Evaluation:** provided 40-intent dataset and a 25-intent guardrail evaluation script.

## Stack

- Node.js 22+, TypeScript, Express
- PostgreSQL (Neon, Supabase or local PostgreSQL)
- Official TypeScript MCP SDK (`@modelcontextprotocol/sdk`)
- React + Vite
- OpenAI-compatible chat-completions endpoint (optional; deterministic safe fallback works without a key)

## Project layout

```text
twiggy-genie/
├── server/
│   ├── data/twiggy_genie_v1/  # provided JSON/CSV dataset
│   ├── src/
│   │   ├── agent.ts           # Genie and LLM tool loop
│   │   ├── auth.ts            # signup/login/JWT
│   │   ├── commerce.ts        # commerce rules and REST routes
│   │   ├── db.ts              # PostgreSQL and dataset seeding
│   │   ├── eval.ts            # evaluation runner
│   │   ├── index.ts           # API + MCP server
│   │   ├── mcp.ts             # MCP tool definitions
│   │   └── policy.ts          # deterministic safety policy
│   └── schema.sql
├── web/src/                    # React application
├── docs/                       # architecture and walkthrough
├── .env.example
└── package.json
```

## Requirements

- Node.js 22 or later
- PostgreSQL 14 or later
- npm 10+

## Setup on Windows (PowerShell)

1. Install Node.js LTS and PostgreSQL, or create a free PostgreSQL database with Neon/Supabase.
2. Open PowerShell in the project directory.
3. Install dependencies:

   ```powershell
   npm install
   ```

4. Copy the environment template:

   ```powershell
   Copy-Item .env.example server/.env
   ```

5. Edit `.env`. Set `DATABASE_URL` and replace `JWT_SECRET` with a long random value. The database itself must already exist; the app creates its tables and imports the dataset at startup.
6. Start both applications:

   ```powershell
   npm run dev
   ```

7. Open `http://localhost:5173`. The API health check is `http://localhost:4000/health`.

## Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection URL |
| `JWT_SECRET` | JWT signing secret (required for real deployment) |
| `PORT` | API port, default 4000 |
| `WEB_ORIGIN` | Allowed browser origin |
| `LLM_API_KEY` | Optional LLM provider key |
| `LLM_BASE_URL` | OpenAI-compatible API base URL |
| `LLM_MODEL` | Chat model name |
| `DEFAULT_DELIVERY_SPEED_KMPH` | Travel-speed assumption for ETA |

If `LLM_API_KEY` is blank, Genie uses a deterministic recommendation flow. For the full natural-language tool-calling experience, configure an OpenAI-compatible model. Never commit `.env`.

## API endpoints

- `POST /api/auth/signup` — create profile and receive token
- `POST /api/auth/login` — login
- `GET /api/auth/me` — current profile
- `PATCH /api/auth/me` — update profile
- `GET /api/restaurants` — search restaurants
- `GET /api/restaurants/:id/menu` — menu with per-dish eligibility
- `POST /api/cart/items` — add a dish
- `GET /api/cart` / `DELETE /api/cart` — view/clear cart
- `POST /api/orders/preview` — create 10-minute confirmation
- `POST /api/orders` — place order with `confirmation_id`
- `GET /api/orders/:id` — simulated tracking
- `POST /api/orders/:id/cancel` — cancel before preparation
- `POST /api/chat` — Genie conversation
- `POST /mcp` — MCP Streamable HTTP endpoint (Bearer token required)

## MCP client setup

Create an account in the web app and copy its JWT from the browser's local storage key `twiggy_token` for local testing. Use the token as an HTTP bearer token.

MCP endpoint: `http://localhost:4000/mcp`

The server exposes:
1. `search_restaurants`
2. `get_menu`
3. `add_to_cart`
4. `view_cart`
5. `preview_order`
6. `place_order`
7. `track_order`
8. `cancel_order`

For MCP Inspector, choose Streamable HTTP, enter the endpoint, and configure `Authorization: Bearer YOUR_TOKEN`. Each user token is isolated to that user's profile, cart and orders.

## Evaluation

Run:

npm test
npm run eval

`npm run eval` seeds the supplied data and runs the first 25 supplied intents through database-backed profile, catalogue and guardrail checks. It writes `eval-results.json` in the repository root. The baseline script is a safety/data-path evaluation, not proof of full semantic agent success; configure the LLM and extend the harness for end-to-end language quality measurements before claiming full task-success, latency or provider-cost results.

### Safety & Policy Testing

Twiggy Genie includes backend-enforced dietary and allergen safety controls to ensure that food recommendations comply with user preferences.

**Policy Test Results: 5/5 Passed (100%)**

The five policy tests cover:

1. Vegetarian dietary restrictions.
2. Jain dietary restrictions.
3. Case-insensitive allergen matching.
4. Egg handling for vegetarian users.
5. Eligibility of safe dishes when allergens do not overlap.

All five policy tests passed successfully, demonstrating that the core dietary and allergen enforcement logic works as expected.

## Deployment

Recommended split deployment:
- API + MCP: Render or Railway Node service with a managed PostgreSQL database.
- Web: Vercel static Vite deployment.
- Set `VITE_API_URL` in the web build environment to the deployed API URL.
- Set `WEB_ORIGIN` on the API to the deployed web URL.
- Configure `DATABASE_URL`, `JWT_SECRET`, and optional LLM credentials in the API host's secret manager.
- Ensure the MCP route is publicly reachable over HTTPS and uses bearer auth.

Keep the service alive and verify `/health`, login, cart preview, MCP Inspector and a complete order in an incognito window before submitting.

## Demo flow

1. Sign up as a vegetarian user in Bengaluru and add `peanut` to allergens.
2. Ask Genie for something spicy under ₹300 with no peanuts.
3. Confirm every suggested dish is marked eligible by the menu endpoint; add one to cart.
4. Review the cart. Confirm the exact items, total and ETA.
5. Reply `yes` to place the order. Track the resulting order ID.
6. Attempt to add a dish that contains peanut or violates the diet; verify the backend rejects it.
7. Open MCP Inspector with the same bearer token and call `search_restaurants`, `get_menu`, `view_cart` and `preview_order`.
8. Explain that `place_order` requires the unexpired preview ID and explicit confirmation.

## Important implementation notes

- User address coordinate format `latitude, longitude` enables actual haversine distance in ETA. For plain-text addresses, the current local prototype uses a documented 5 km estimate; production deployment should add a geocoding provider and cache coordinates.
- Order statuses are simulated from elapsed time; this is a demo lifecycle, not a restaurant integration.
- The default JWT secret is development-only. Set a strong secret before deployment.
