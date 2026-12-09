# Baca backend

## Local Docker setup

1. Keep `backend/.env` out of Git. If you need a starting file, copy `.env.example` only when `.env` does not already exist, then set unique local values for `DB_PASSWORD`, `DATABASE_URL`, `JWT_SECRET`, and `PARTNER_API_KEY`. The database password in `DATABASE_URL` must match `DB_PASSWORD`.
2. Start only the local API stack:

   ```powershell
   cd backend
   docker compose up -d --build database core-service gateway
   ```

   The gateway binds to `127.0.0.1:8080`. PostgreSQL has no published host port and is reachable only over the internal Docker data network. The tunnel service is not part of this local command.
3. Check `curl.exe http://localhost:8080/api/health` and use [`api/baca-api.http`](api/baca-api.http) for endpoint examples.

The database seed contains only generic example stories and quiz questions. Schema and seed SQL run automatically only when the `baca-db-data` volume is first initialized; use migrations for changes to an existing volume. To reset local data, stop the stack and intentionally remove the local `baca-db-data` volume.

## Verification scripts

With the API running, execute `node scripts/smoke-test.cjs` for endpoint, authorization, and app rate-limit checks. Execute `node scripts/gateway-rate-smoke.cjs` for a burst against the gateway's edge limit. Both scripts call `curl.exe`; set `BACA_API_BASE_URL` when testing a non-default local port. The smoke test creates a random `@example.invalid` test account and one fictional child profile.

The core service is Node.js/TypeScript under [`core-service/`](core-service/); PostgreSQL schema/seed files are under [`database/init/`](database/init/), and Nginx routing is configured in [`gateway/nginx.conf`](gateway/nginx.conf).
