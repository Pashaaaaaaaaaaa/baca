Baca Integration Service (local Fase 3 mock)
================================================

This service combines Baca core data with two simulated partner groups. It
binds to 127.0.0.1:8100 by default. Set PORT to use a different local port.

Endpoint
--------
GET /api/composite/child-feed?childId=<id>&mode=ok|empty|error|slow

Optional request header:
  Authorization: Bearer <Baca JWT>

The service forwards this Authorization header to Baca core routes when it is
present. It does not validate or issue JWTs. Without a token, or with an invalid
token, Baca core may return 401; the composite response remains HTTP 200 and
records the upstream result under sourceStatus.baca.endpoints. Upstream 400,
404, and 429 results are recorded with their HTTP status and error code while
the affected data falls back to null or an empty list. Local missing childId
or unsupported mode returns HTTP 400.

Upstreams
---------
Baca core default base URL:
  http://127.0.0.1:8080/api

Optional override:
  BACA_API_BASE_URL

Partner mock hub:
  http://127.0.0.1:8090

Each partner request sends X-API-Key from MOCK_PARTNER_KEY. The default local
mock value is local-mock-key-change-me; this is only a development placeholder.
The service calls these mock contracts:

  GET /partner-a/stories?level=1&theme=animals&mode=<mode>
  GET /partner-b/recommendations?childId=<id>&mode=<mode>

Partner A stories and Partner B recommendations are included in the composite
data when available. For mode=empty their lists are empty. For mode=error the
mock groups return 503 and 502 respectively. For mode=slow they wait 4 seconds.
Every upstream request has a 1500 ms timeout. Timeout, connection failure, or
upstream HTTP error marks that source degraded and does not fail the full feed.

Rate limit and authentication notes
-----------------------------------
This local integration service has no additional rate limiter. Requests to
Baca inherit Baca's auth and rate limits; a Baca 429 is exposed in sourceStatus
and makes degraded true. Partner mock calls require the X-API-Key header. Do
not use real partner credentials in this mock environment.

The service is intended for local server-to-server testing and does not set up
CORS beyond an exact local browser allowlist. By default, browser requests are
allowed from http://localhost:8081 and http://127.0.0.1:8081; configure the
comma-separated MOBILE_ORIGINS variable for another exact Expo web origin.
Preflight allows GET and the Authorization/Accept headers. It does not replace
Baca authentication or partner API contracts.

Start in PowerShell
-------------------
From the repository root, install/start in a terminal:

  Set-Location .\integration-service
  npm.cmd install
  $env:MOCK_PARTNER_KEY = 'local-mock-key-change-me'
  npm.cmd start

Keep Baca core (127.0.0.1:8080) and integration-mock (127.0.0.1:8090) running
in separate terminals. In another PowerShell terminal, smoke-test:

  curl.exe --include "http://127.0.0.1:8100/api/composite/child-feed?childId=child-test-01&mode=ok"
  curl.exe --include "http://127.0.0.1:8100/api/composite/child-feed?childId=child-test-01&mode=error"
  curl.exe --include "http://127.0.0.1:8100/api/composite/child-feed?childId=child-test-01&mode=slow"

To test authenticated Baca data, add:
  -H "Authorization: Bearer <local-test-JWT>"

The two partner groups are simulated mocks only. Their responses are fictional
and marked isMock=true. They do not represent live external APIs and remain
placeholders pending partner API readiness and approved credentials/contracts.
