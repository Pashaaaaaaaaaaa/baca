# Baca API contract

- [`openapi.yaml`](openapi.yaml): OpenAPI 3.0.3 contract for the core and partner APIs.
- [`baca-api.http`](baca-api.http): REST Client examples covering every operation in the contract. All credentials and account data in the file are documentation-only placeholders.
- [`../../docs/api-security-rate-limiting.md`](../../docs/api-security-rate-limiting.md): JWT/API key access rules, child data ownership, rate limits, gateway flow, and safe access logging.

The local base URL is `http://localhost:8080/api`; OpenAPI paths are relative to that base. The contract is the target behavior. See the security document for known gaps between this contract and the current prototype service before integrating a client.
