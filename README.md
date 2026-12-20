# Baca — layanan belajar membaca K01

Baca is a parent/guardian-led reading practice service with an Expo mobile app, a Fastify API, PostgreSQL, an Nginx gateway, and a local integration layer for partner feeds.

## Architecture

```text
Expo mobile/PWAM ── HTTPS / local dev ──> Nginx gateway ──> Fastify core ──> private PostgreSQL
                                               ▲
                                               │ Cloudflare Tunnel (when configured)
Integration service ──> Baca core + Partner A mock + Partner B mock
```

PostgreSQL has no public host port. The integration and partner services are outside `backend/` and run locally for Fase 3 testing. Partner A and Partner B are **simulated mocks**, not live partner APIs.

## Local service addresses

| Service | Local address | Health / check |
| --- | --- | --- |
| Baca API through gateway | `http://127.0.0.1:8080/api` | `GET /health` (checks PostgreSQL with `SELECT 1`) |
| Partner mock hub | `http://127.0.0.1:8090` | `GET /partner-a/health`, `GET /partner-b/health` |
| Composite integration service | `http://127.0.0.1:8100` | `GET /api/composite/child-feed?childId=<id>&mode=ok` |
| Mobile app | Expo dev server | `cd mobile; npm.cmd install; npm.cmd run web` |

Start only local backend services from `backend/` with `docker compose up -d --build database core-service gateway`. Do not start `tunnel` for local-only work. Detailed startup and security notes are in [backend/README.md](backend/README.md).

## API endpoints

All app paths below are prefixed `/api`. Register/login are public; protected app endpoints use a JWT Bearer token. Partner aggregate access uses an API key.

| Method and path | Access | Purpose |
| --- | --- | --- |
| `GET /health` | Public | Service and database health |
| `POST /auth/register` | Public | Parent account; JSON `name`, `email`, `password` |
| `POST /auth/login` | Public | Returns access JWT |
| `GET /children` | Bearer | List owned child profiles |
| `POST /children` | Bearer | JSON `name`, `age`, `pin` |
| `GET /path/{childId}/next` | Bearer | Next learning activity |
| `GET /library` | Bearer | Reading library; optional `level`, `tema`, `limit`, `cursor` |
| `GET /quiz/next` | Bearer | Query `childId`, optional `difficulty` |
| `POST /quiz/answer` | Bearer | JSON `childId`, `questionId`, `selectedOptionId`, optional `letterFocus` |
| `POST /practice/reading` | Bearer | JSON `childId`, `storyId`, `spokenText` |
| `GET /progress/{childId}` | Bearer | Owned child progress |
| `GET /partner/progress-summary` | `X-API-Key` | Aggregate partner summary only |

The composite integration route is `GET /api/composite/child-feed?childId=<id>&mode=ok|empty|error|slow`. It calls the core path/library/progress routes and both partner mocks with per-upstream 1500 ms timeouts. Read [integration-service/README.txt](integration-service/README.txt) for its response and fallback contract.

## Access and smoke checks

Create a fictional local parent account with `POST /api/auth/register`, then log in with `POST /api/auth/login`. Keep the returned JWT in a client session and send `Authorization: Bearer <JWT>` for app routes. The API does not define a fixed demo account; use synthetic `example.invalid` emails for local tests. Child IDs must belong to the signed-in parent.

PowerShell health checks:

```powershell
curl.exe --include http://127.0.0.1:8080/api/health
curl.exe --include http://127.0.0.1:8090/partner-a/health
curl.exe --include http://127.0.0.1:8090/partner-b/health
curl.exe --include "http://127.0.0.1:8100/api/composite/child-feed?childId=<local-child-uuid>&mode=ok"
```

App/auth, user, partner, and gateway rate limits return HTTP `429`; observe `Retry-After` and `RateLimit-*` headers. Never place JWTs, API keys, or passwords in source control or captured reports.

## Public HTTPS and tunnel status

The intended stable hostname is `https://baca.stei.fun`. The named Cloudflare Tunnel `k01-baca` is not currently available. Current public exposure uses a temporary Cloudflare Quick Tunnel (`trycloudflare.com`), whose URL changes after restart. Update the Expo `EXPO_PUBLIC_API_URL` production value whenever that public URL changes, and rebuild the APK. Do not infer that a public service is reachable from local health checks.

## Mobile, testing, and submission

- Mobile setup, environment configuration, tests, branding, and APK prerequisites: [mobile/README.md](mobile/README.md).
- Printable project guide: [README.pdf](README.pdf).
- Fase 3 test results and limitations: [docs/fase3-fase4-verification.md](docs/fase3-fase4-verification.md).
- Edunex readiness and remaining manual actions: [docs/edunex-submission-checklist.md](docs/edunex-submission-checklist.md).
- API auth and rate-limit design: [docs/api-security-rate-limiting.md](docs/api-security-rate-limiting.md).
- Post-access deployment steps: [docs/deployment-verification-runbook.md](docs/deployment-verification-runbook.md).

Partner A and Partner B remain simulated mocks pending external API readiness, agreed partner designs/contracts, and approved credentials.
