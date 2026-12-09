# Baca API: authentication, authorization, and rate limiting

Related contract: [`backend/api/openapi.yaml`](../backend/api/openapi.yaml). REST Client examples: [`backend/api/baca-api.http`](../backend/api/baca-api.http).

## Request routing and contract status

OpenAPI paths are relative to `http://localhost:8080/api`, matching the current Nginx gateway and FastAPI `/api/...` routes. The OpenAPI file describes the target contract. The current in-memory FastAPI service does not yet implement every contract route or all of the security checks below; in particular, `GET /children` is absent and several existing child/learning routes currently lack JWT and child ownership checks. Align the service implementation before exposing these endpoints to clients. Do not treat an undocumented or unguarded implementation route as authorization.

## Authentication

### App users

- `POST /auth/register` and `POST /auth/login` are public and rate-limited. Registration creates a parent/guardian account; it does not issue a token. The client logs in to receive a short-lived JWT access token.
- Send the token on all app routes, including children, learning path, library, quiz, reading practice, and individual progress: `Authorization: Bearer <JWT>`.
- Validate signature, an explicit allowed algorithm, `iss`, `aud`, `sub`, `iat`, and `exp`. Reject expired or malformed tokens with `401`. Keep signing keys in a secret manager or environment injection, rotate with a key identifier (`kid`), and never use a development fallback in production. Store passwords with a modern password hash (Argon2id or bcrypt); never store or log plaintext.
- Derive the parent account ID from the verified `sub` claim. Do not accept a parent/user ID from request bodies or query parameters as authority. For every child resource, check ownership in the same database query/transaction as the read or write. Return `404` for a missing or non-owned child to reduce ID enumeration; use `403` for a separately identifiable role/permission denial.
- A child PIN, if used by a child-facing flow, is never returned after creation, stored in plaintext, or included in logs. It is not a substitute for the parent's JWT on parent endpoints.

### Partners

- `GET /partner/progress-summary` uses a partner credential only: `X-API-Key: <partner-key>`. It does not accept a user JWT as a substitute.
- Issue a distinct, high-entropy key per partner and environment. Store only a keyed hash or managed secret reference, support rotation/revocation, and assign minimum scopes such as `progress-summary:read`.
- Return aggregate data only. Do not include child names, identifiers, individual progress, raw reading transcripts, or other identifying information in this integration response.
- Never put a real API key in source control, examples, query strings, or logs. The `.http` key and token are conspicuously documentation-only dummy values.

## Rate limiting design

Every route has an `x-rate-limit-policy` in OpenAPI. Initial production values below are proposed defaults; tune them from observed traffic and product needs. Enforce limits with a shared atomic store such as Redis so limits remain consistent across multiple API workers.

| Policy | Initial limit | Counter key |
| --- | --- | --- |
| `edge` | 10 requests/second, burst 20 | trusted client IP at gateway |
| `auth` | 5 requests/minute for register and login; additionally 10 failed logins per account per 15 minutes | IP plus normalized account identifier for login failures |
| `authenticated` | 60 requests/minute per account; write operations additionally 30/minute | verified JWT `sub` and client IP as layered keys |
| `partner` | 120 requests/minute per partner key, burst 30 | internal partner ID, never the raw key |

Apply limits before expensive work. On limit exhaustion return `429` with `Retry-After`, `RateLimit-Limit`, `RateLimit-Remaining`, and `RateLimit-Reset`; use the common `ApiError` response and include a request ID. Do not silently drop requests. Exempt only health checks needed by orchestration, not application endpoints. If Redis is unavailable, use an explicitly chosen fail-closed policy for auth and partner routes and alert operators; do not accidentally bypass limits.

The current Nginx gateway already has a coarse IP limit (`10r/s`, burst `20`) for all routes. It is only an edge flood guard: it cannot enforce per-account or per-partner quotas. The service middleware/shared store must apply the differentiated policies above. `limit_req_status 429` is configured so the Nginx edge limit uses the contract's status code as well.

## Middleware and gateway flow

1. Nginx assigns/forwards a request ID, applies the coarse IP limit, and proxies only the intended API routes.
2. Application middleware normalizes the route/method, enforces body-size and request time limits, and selects the route's policy.
3. Public auth requests use IP and normalized account counters. User routes validate JWT before deriving account counters. Partner routes validate the API key, map it to an internal partner ID, then apply that partner's quota.
4. Route handler verifies child ownership for every child ID and emits only the response defined by OpenAPI.
5. Response middleware adds rate-limit and request-ID headers consistently, including on `429` responses.

Keep CORS allowlists, proxy trusted-IP configuration, TLS termination, and forwarded headers explicit in deployment configuration. Do not trust client-supplied `X-Forwarded-For` except from the known gateway.

## Access logging and audit trail

Log one structured record per request with timestamp, request ID, method, route template (not an unbounded raw URL), response status, latency, rate-limit policy/result, and a pseudonymous account/partner identifier when authenticated. Record denied auth and authorization events with reason codes and request IDs; apply retention and access controls to these audit records.

Never log `Authorization`, `X-API-Key`, cookies, passwords, PINs, request bodies, or raw `spokenText`. Avoid query-string logging. Restrict IP retention and mask or pseudonymize IPs where operationally practical. Logs must not contain child names, email addresses, or partner secrets. Alert on repeated login failures, invalid partner keys, unusual `429`/`401` spikes, and access to another account's child resource.

## Compatibility work before implementation release

The existing FastAPI service has prototype/demo behavior and does not yet satisfy this contract: route coverage is incomplete, request/response names differ in places, quiz output currently includes an answer, and authentication/ownership checks are not consistently applied. Update implementation and persistence/security configuration to match OpenAPI, then validate the contract and exercise the requests against the service before calling the API ready for client integration.
