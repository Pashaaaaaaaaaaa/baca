# Baca API: authentication, authorization, and rate limiting

Related contract: [`backend/api/openapi.yaml`](../backend/api/openapi.yaml). REST Client examples: [`backend/api/baca-api.http`](../backend/api/baca-api.http).

## Request routing and contract status

OpenAPI paths are relative to `http://localhost:8080/api`, matching the Nginx gateway and Node.js core service routes. The PostgreSQL starter schema and seeded stories/questions are in `backend/database/init/`. The current service applies the JWT, ownership, partner API key, and route rate-limit rules described below. The schema-init SQL runs when the database volume is first created; use a migration process for later schema changes.

## Authentication

### App users

- `POST /auth/register` and `POST /auth/login` are public and rate-limited. Registration creates a parent/guardian account; it does not issue a token. The client logs in to receive a short-lived JWT access token.
- Send the token on all app routes, including children, learning path, library, quiz, reading practice, and individual progress: `Authorization: Bearer <JWT>`.
- Validate signature, an explicit allowed algorithm, `iss`, `aud`, `sub`, and `exp`. Reject expired or malformed tokens with `401`. The starter reads its HS256 signing secret from `JWT_SECRET` and issues one-hour tokens. Keep the key in a secret manager or environment injection; a production key-ring/`kid` rotation workflow should be added before routine key rotation. Never use a development fallback in production. Passwords and child PINs are bcrypt-hashed; plaintext is never persisted or logged.
- Derive the parent account ID from the verified `sub` claim. Do not accept a parent/user ID from request bodies or query parameters as authority. For every child resource, check ownership in the same database query/transaction as the read or write. Return `404` for a missing or non-owned child to reduce ID enumeration; use `403` for a separately identifiable role/permission denial.
- A child PIN, if used by a child-facing flow, is never returned after creation, stored in plaintext, or included in logs. It is not a substitute for the parent's JWT on parent endpoints.

### Partners

- `GET /partner/progress-summary` uses a partner credential only: `X-API-Key: <partner-key>`. It does not accept a user JWT as a substitute.
- The starter reads its integration key from `PARTNER_API_KEY` and internal identifier from `PARTNER_ID`. Issue a distinct, high-entropy key per partner and environment in production; store only a keyed hash or managed secret reference, support rotation/revocation, and assign minimum scopes such as `progress-summary:read`.
- Return aggregate data only. Do not include child names, identifiers, individual progress, raw reading transcripts, or other identifying information in this integration response.
- Never put a real API key in source control, examples, query strings, or logs. The `.http` key and token are conspicuously documentation-only dummy values.

## Rate limiting design

Every route has an `x-rate-limit-policy` in OpenAPI. Initial production values below are proposed defaults; tune them from observed traffic and product needs. The starter applies these policies with atomic PostgreSQL counters shared by all core-service replicas; Redis is a scaling option at higher request volumes.

| Policy | Initial limit | Counter key |
| --- | --- | --- |
| `edge` | 10 requests/second, burst 20 | trusted client IP at gateway |
| `auth` | 5 requests/minute for register and login; additionally 10 failed logins per account per 15 minutes | IP plus normalized account identifier for login failures |
| `authenticated` | 60 requests/minute per account; write operations additionally 30/minute | verified JWT `sub` and client IP as layered keys |
| `partner` | 120 requests/minute per partner key, burst 30 | internal partner ID, never the raw key |

Apply limits before expensive work. The starter stores atomic fixed-window counters in its private PostgreSQL database using `INSERT ... ON CONFLICT`, keyed by HMAC digests so raw IPs, emails, user IDs, and API keys are not stored in the rate-limit table. On limit exhaustion return `429` with `Retry-After`, `RateLimit-Limit`, `RateLimit-Remaining`, and `RateLimit-Reset`; use the common `ApiError` response and include a request ID. Do not silently drop requests. Exempt only the orchestration health check, not application endpoints. For higher request volumes, move counters to a shared Redis store and retain the same fail-closed behavior for auth/partner routes.

The current Nginx gateway applies a coarse client-IP limit (`10r/s`, burst `20`) for all routes. It is only an edge flood guard: it cannot enforce per-account or per-partner quotas. The service middleware/shared database counter applies the differentiated policies above. `limit_req_status 429` is configured so the Nginx edge limit uses the contract's status code as well. The Compose database has no published host port and is attached only to the internal data network; the core service is its only client.

## Middleware and gateway flow

1. Nginx assigns/forwards a request ID, applies the coarse IP limit, and proxies only the intended API routes.
2. Application middleware normalizes the route/method, enforces body-size and request time limits, and selects the route's policy.
3. Public auth requests use IP and normalized account counters. User routes validate JWT before deriving account counters. Partner routes validate the API key, map it to an internal partner ID, then apply that partner's quota.
4. Route handler verifies child ownership for every child ID and emits only the response defined by OpenAPI.
5. Response middleware adds rate-limit and request-ID headers consistently, including on `429` responses. Nginx access logs omit request paths, query strings, client IP, and headers; application logs use route templates and do not include request bodies or principal identifiers.

Keep CORS allowlists, proxy trusted-IP configuration, TLS termination, and forwarded headers explicit in deployment configuration. Do not trust client-supplied `X-Forwarded-For` except from the known gateway.

## Access logging and audit trail

Log one structured record per request with timestamp, request ID, method, route template (not an unbounded raw URL), response status, latency, rate-limit policy/result, and a pseudonymous account/partner identifier when authenticated. Record denied auth and authorization events with reason codes and request IDs; apply retention and access controls to these audit records.

Never log `Authorization`, `X-API-Key`, cookies, passwords, PINs, request bodies, or raw `spokenText`. Avoid query-string logging. Restrict IP retention and mask or pseudonymize IPs where operationally practical. Logs must not contain child names, email addresses, or partner secrets. Alert on repeated login failures, invalid partner keys, unusual `429`/`401` spikes, and access to another account's child resource.

## Operational notes

The starter SQL seed includes generic sample stories and quiz questions only. It creates no user accounts or personal data. Never use production data in local seed files. The API currently uses a single configured partner key, compared without logging or persisting its value; production deployments should manage separate keys/scopes per partner through a secret manager.
