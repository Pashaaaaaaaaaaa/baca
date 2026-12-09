# Baca backend

## Local Docker setup

1. Keep `backend/.env` out of Git. If `.env` does not exist, copy `.env.example`; if it already exists, merge any missing variable names into it and preserve existing local values such as `TUNNEL_TOKEN`. Set unique values for `DB_PASSWORD`, `DATABASE_URL`, `JWT_SECRET`, and `PARTNER_API_KEY`. The database password in `DATABASE_URL` must match `DB_PASSWORD`.
2. Start only the local API stack:

   ```powershell
   cd backend
   docker compose up -d --build database core-service gateway
   ```

   The gateway binds to `127.0.0.1:8080`. PostgreSQL has no published host port and is reachable only over the internal Docker data network. The tunnel service is not part of this local command.
3. Check `curl.exe http://localhost:8080/api/health` and use [`api/baca-api.http`](api/baca-api.http) for endpoint examples.

The database seed contains only generic example stories and quiz questions. Schema and seed SQL run automatically only when the `baca-db-data` volume is first initialized; use migrations for changes to an existing volume. To reset local data, stop the stack and intentionally remove the local `baca-db-data` volume.

## Container resource budget

Compose starts four containers with bounded resources. These are conservative initial ceilings for a small K01 service on a resource-limited STB, not measured production consumption; monitor the target hardware and adjust before rollout. The combined ceiling is 704 MiB and 1.5 CPU cores.

| Container | Memory | CPU | Rationale |
| --- | ---: | ---: | --- |
| `core-service` | 256 MiB | 0.50 | Node API, auth hashing, and small request payloads. |
| `database` | 256 MiB | 0.50 | Small internal PostgreSQL dataset and transactional counters. |
| `gateway` | 64 MiB | 0.25 | Nginx reverse proxy and edge request limiting. |
| `tunnel` | 128 MiB | 0.25 | Cloudflare tunnel client with no application workload. |

All containers restart with `unless-stopped`. The gateway is published only on loopback (`127.0.0.1:8080`); external ingress is expected through the tunnel. The database has no published or host-mapped port.

`backend/.env.example` documents the complete Compose/runtime environment: `NODE_ENV`, `DATABASE_URL`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`, `PARTNER_API_KEY`, `PARTNER_ID`, `APP_ORIGINS`, and `TUNNEL_TOKEN`. Values there are placeholders; replace them in the ignored `backend/.env`. Keep the password in `DATABASE_URL` synchronized with `DB_PASSWORD`. The core port is fixed at `8000` to match the Nginx upstream.

Validate the Compose structure without printing resolved environment values with:

```powershell
docker compose --env-file .env.example config --quiet
```

## Verification scripts

With the API running, execute `node scripts/smoke-test.cjs` for endpoint, authorization, and app rate-limit checks. Execute `node scripts/gateway-rate-smoke.cjs` for a burst against the gateway's edge limit. Both scripts call `curl.exe`; set `BACA_API_BASE_URL` when testing a non-default local port. The smoke test creates a random `@example.invalid` test account and one fictional child profile.

The core service is Node.js/TypeScript under [`core-service/`](core-service/); PostgreSQL schema/seed files are under [`database/init/`](database/init/), and Nginx routing is configured in [`gateway/nginx.conf`](gateway/nginx.conf).
