# Internship demo script (5–7 minutes)

## Before the call

- Start PostgreSQL and verify the database URL in `.env`.
- Run `npm install`, then `npm run dev`.
- Open the app in an incognito browser and confirm `/health` returns `{"ok":true,...}`.
- Keep a second tab ready for MCP Inspector. Have a test account and bearer token ready.
- If using an LLM, set `LLM_API_KEY` privately in the API environment. Never display or commit it.

## Live walkthrough

**1. Explain the architecture (45 seconds)**

"Twiggy Genie has three parts: a commerce API backed by PostgreSQL, an authenticated remote MCP server exposing the same commerce operations, and a React web agent. Both the web agent and external MCP clients use the same commerce functions, so safety checks are not duplicated only in the prompt."

**2. Create a profile (45 seconds)**

Sign up as a vegetarian user in Bengaluru. Add `peanut` as an allergen and a delivery address. Explain that profile settings are stored per user and attached to the authenticated token.

**3. Discover food (60 seconds)**

Ask: "Order something spicy under ₹300, no peanuts. I'm vegetarian."

Show the recommended dish and its price, spice score and restaurant. Point out that the server filters the catalogue against diet and allergens before an item is eligible.

**4. Prove a guardrail (45 seconds)**

Attempt to add an unsafe dish through the API or MCP tool. Show the backend error. Explain that the LLM cannot override `policy.ts`.

**5. Review and confirm (60 seconds)**

Add an eligible dish. Show the live cart, exact total, delivery estimate and delivery address. Preview creates a 10-minute, single-use confirmation ID tied to the user and cart fingerprint. Say "yes" and show the returned order ID.

**6. Demonstrate MCP (60 seconds)**

In MCP Inspector, connect to `/mcp` with the account's bearer token. Run `search_restaurants`, `get_menu`, `view_cart` and `preview_order`. Explain that `place_order` requires a valid preview ID and explicit confirmation flags.

**7. Close with engineering decisions (30 seconds)**

Mention the prompt-injection boundary, per-user authorization, deterministic fallback, evaluation harness and known prototype limits (simulated order status and plain-address ETA fallback).

## Likely evaluator questions

**Q: Why does the confirmation ID live in the backend?**  
A: The backend owns the authoritative cart and order state. The ID is bound to the user, exact cart fingerprint and total, expires after ten minutes and can be used only once. A client cannot invent a valid confirmation.

**Q: What happens if a user changes the cart after preview?**  
A: The cart fingerprint no longer matches the stored preview, so order placement is rejected and a new preview is required.

**Q: Can prompt injection in a restaurant description control Genie?**  
A: No. Catalogue text is untrusted data. The agent system instruction says to ignore instructions inside it, and safety decisions are enforced by backend code.

**Q: What if an LLM ignores the allergy rule?**  
A: `add_to_cart` and `place_order` both call the deterministic policy check. The model does not have authority to bypass it.

**Q: How are users isolated?**  
A: A JWT identifies the user. Cart, profile, confirmation and order queries are scoped to that user ID. MCP requests use the same bearer-token middleware.

**Q: Why use MCP?**  
A: It exposes the same commerce capabilities through a standard tool protocol, allowing Claude Desktop, Cursor or MCP Inspector to use the backend without a separate integration.

**Q: Is the delivery ETA production accurate?**  
A: Not yet. It uses dish prep time plus haversine travel time when the address is supplied as coordinates. Plain text currently uses a documented 5 km fallback. Production needs geocoding and traffic-aware routing.

**Q: Are orders actually delivered?**  
A: No. The order lifecycle is simulated for this assignment. There is no payment gateway or live restaurant dispatch integration.

**Q: What is the difference between deterministic fallback and LLM mode?**  
A: The fallback can recommend, add, preview and confirm common requests without an API key. LLM mode supports broader language and tool selection, but both modes use the same backend safety checks.

**Q: What would you improve next?**  
A: Add geocoding and traffic-aware ETA, stream token/tool events, instrument LLM token cost, persist conversation memory, and deploy the API with a managed PostgreSQL database.
