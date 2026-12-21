# Phase 1 — Swiggy Food MCP Connectivity Report

> **Scope:** Independently testable Swiggy Food MCP connector built inside `server/integrations/swiggy/`. No Tiffin Wala UI has been built yet, and all existing CampusBite features remain unchanged.

---

## 1. Official Swiggy Documentation Alignment

Aligned with Swiggy Builders Club MCP documentation:
- **MCP Base URL:** `https://mcp.swiggy.com`
- **Swiggy Food Endpoint:** `https://mcp.swiggy.com/food` (Streamable HTTP, stateless JSON mode)
- **Authentication:** OAuth 2.1 + PKCE (`S256`) + Dynamic Client Registration (RFC 7591) — no static API keys
  - `GET /.well-known/oauth-authorization-server` (RFC 8414 metadata discovery)
  - `POST /auth/register` (RFC 7591 DCR)
  - `GET /auth/authorize` (PKCE S256 + phone/OTP browser login)
  - `POST /auth/token` (authorization code + verifier → JWT `access_token`)
  - `POST /auth/logout` (session revocation)
- **Documented Food Tool Names (resolved dynamically via `tools/list`):**
  - Addresses: `get_addresses`
  - Discovery: `search_restaurants`
  - Menus: `search_menu`, `get_restaurant_menu`
  - Cart: `get_food_cart`, `update_food_cart`, `flush_food_cart`
  - Coupons: `fetch_food_coupons`, `apply_food_coupon`
  - Order placement: `place_food_order`
  - Order tracking: **discovered dynamically** via `tools/list` (no unverified tracking name hardcoded)

---

## 2. Files Added / Modified

| File | Purpose |
| --- | --- |
| `server/integrations/swiggy/types.ts` | Connector modes (`MOCK` \| `SWIGGY_MCP`), OAuth & tool catalogue types |
| `server/integrations/swiggy/config.ts` | Environment configuration loader |
| `server/integrations/swiggy/tokenStore.ts` | AES-256-GCM encrypted server-side token store + one-time PKCE state store |
| `server/integrations/swiggy/oauth.ts` | RFC 8414 discovery, RFC 7591 DCR, PKCE S256, `/auth/authorize`, `/auth/token`, refresh, logout |
| `server/integrations/swiggy/mcpClient.ts` | Official `@modelcontextprotocol/sdk` `Client` + `StreamableHTTPClientTransport` wrapper |
| `server/integrations/swiggy/mockFoodTools.ts` | Explicit `MOCK`-mode synthetic tool catalogue & deterministic responses |
| `server/integrations/swiggy/foodTools.ts` | Dynamic `tools/list` mapping & schema-aware `search_menu` arg builder |
| `server/integrations/swiggy/swiggyIntegration.ts` | Mode coordinator enforcing **no silent mock fallback** in `SWIGGY_MCP` mode |
| `server/integrations/swiggy/routes.ts` | Express router mounted at `/api/integrations/swiggy` |
| `server/app.ts` | Minimal mount of `/api/integrations/swiggy` (existing routes untouched) |
| `.env.example` | Clean placeholders for `SWIGGY_INTEGRATION_MODE`, OAuth, token store & timeouts |
| `.gitignore` | Ignores `data/*.enc.json` and `data/swiggy-*` |
| `server/tests/swiggyMcp.test.ts` | Automated tests for `MOCK`, strict `SWIGGY_MCP`, OAuth PKCE/DCR, encryption, schema mapping |

---

## 3. Backend Routes Added

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/integrations/swiggy/status` | Mode, auth state, endpoint, connection health (never returns tokens) |
| `GET` | `/api/integrations/swiggy/tools` | Lists tools via `tools/list` (or explicit mock list in `MOCK` mode) |
| `GET` | `/api/integrations/swiggy/auth/start` | Runs metadata discovery + DCR + PKCE S256 and returns `authorizeUrl` |
| `GET` | `/api/integrations/swiggy/auth/callback` | Validates PKCE `state`, exchanges `code`, encrypts & stores token server-side |
| `POST` | `/api/integrations/swiggy/auth/logout` | Revokes remote Swiggy session (best effort) & clears local store |
| `GET` | `/api/integrations/swiggy/food/addresses` | Calls `get_addresses` |
| `POST` | `/api/integrations/swiggy/food/search` | Calls `search_restaurants` (auto-resolves `defaultAddressId` via `get_addresses` if omitted) |
| `POST` | `/api/integrations/swiggy/food/menu` | Calls discovered `search_menu` / `get_restaurant_menu` using `inputSchema` |

---

## 4. Verification Status Matrix (Updated After Live OAuth Test)

| Capability | Status | Details |
| --- | --- | --- |
| TypeScript MCP SDK integration (`StreamableHTTPClientTransport`) | **LIVE VERIFIED** | Connected to `https://mcp.swiggy.com/food` |
| OAuth 2.1 + PKCE (`S256`) + DCR (`client_id=swiggy-mcp`) | **LIVE VERIFIED** | Completed real phone + OTP browser flow; encrypted token valid until `2026-12-26T12:36:35.424Z` |
| `tools/list` discovery | **LIVE VERIFIED** | Discovered **20 live tools** |
| `GET /api/integrations/swiggy/food/addresses` (`get_addresses`) | **LIVE VERIFIED** | HTTP 200 — returned 3 saved addresses (`addresses`, `total`, `pagination`, `resolution`) |
| `POST /api/integrations/swiggy/food/search` (`search_restaurants`) | **LIVE VERIFIED** | HTTP 200 — returned 10 real restaurants (`restaurants`, `dishes`, `total`, `hasMore`, `nextOffset`) |
| `POST /api/integrations/swiggy/food/menu` (`search_menu`) | **LIVE VERIFIED** | HTTP 200 — returned 10 live items (`items`, `total`, `directAddEnabled`); fixed live `addressId` auto-resolution |
| `POST /api/integrations/swiggy/food/menu` (`get_restaurant_menu`) | **LIVE VERIFIED** | HTTP 200 — returned `{ restaurant, categories, totalCategories, page, pageSize, hasMore }` |
| `MOCK` mode & strict `SWIGGY_MCP` no-fallback tests | **Mock-tested** | Verified via Vitest + Supertest |
| AES-256-GCM encrypted token store at rest | **Verified** | Stored at `./data/swiggy-mcp-credentials.enc.json` (gitignored) |
| Cart / coupons / checkout / order tracking routes | **Schemas discovered — not yet wired to REST routes** | Ready to wire cleanly in next step |
| Production deployment / Swiggy Builders Club approval | **Not tested** | Requires production access approval & HTTPS redirect URI |

### Live Discovered Food MCP Tools (20 Tools)
- `get_addresses`, `create_address`, `delete_address`
- `search_restaurants`, `search_menu`, `get_restaurant_menu`
- `get_food_cart`, `update_food_cart`, `flush_food_cart`
- `fetch_food_coupons`, `apply_food_coupon`
- `place_food_order`, `confirm_order`, `get_payment_options`, `check_payment_status`
- `get_food_orders`, `get_food_order_details`, `track_food_order`, `get_food_delivery_status`
- `report_error`

*(Zero secrets or personal address details are logged in this doc.)*

---

## 5. Local Setup Instructions

### Option A — Uninterrupted Local Development (`MOCK` mode, default)
```bash
npm run dev
# Test:
curl http://localhost:4000/api/integrations/swiggy/status
curl http://localhost:4000/api/integrations/swiggy/tools
curl -X POST http://localhost:4000/api/integrations/swiggy/food/search -H "Content-Type: application/json" -d "{\"query\":\"biryani\"}"
```

### Option B — Live Swiggy Food MCP (`SWIGGY_MCP` mode)
1. Copy `.env.example` to `.env` and set:
   ```env
   AUTH_SECRET=<your-strong-random-secret>
   SWIGGY_INTEGRATION_MODE=SWIGGY_MCP
   SWIGGY_OAUTH_REDIRECT_URI=http://localhost:4000/api/integrations/swiggy/auth/callback
   ```
2. Start the server (`npm run dev`).
3. Visit `http://localhost:4000/api/integrations/swiggy/auth/start` and open the returned `authorizeUrl` in your browser.
4. Complete Swiggy phone + OTP authentication; Swiggy redirects back to `/api/integrations/swiggy/auth/callback`, which stores your encrypted JWT server-side.
5. Verify live connectivity and exact discovered tool schemas:
   ```bash
   curl http://localhost:4000/api/integrations/swiggy/status
   curl http://localhost:4000/api/integrations/swiggy/tools
   ```

---

## 6. Exact Manual Actions Required From You

1. Set a strong `AUTH_SECRET` in your local `.env` (used to encrypt stored OAuth tokens at rest).
2. Switch `SWIGGY_INTEGRATION_MODE=SWIGGY_MCP` in `.env` when ready to test against live Swiggy.
3. Open the `authorizeUrl` from `GET /api/integrations/swiggy/auth/start` in your browser and complete **phone + OTP login** (cannot be automated by the agent).
4. Inspect the real `GET /api/integrations/swiggy/tools` output and share the discovered tool names/schemas for cart, order placement, and order tracking before we wire those extra routes or begin Tiffin Wala UI.
5. **Before any deployed/production launch:** apply for **Swiggy Builders Club production access** (requires a short demo video) and register your exact HTTPS production redirect URI.
