# Baca Mobile

Expo / React Native TypeScript application using Expo Router. Parent/guardian login connects to the Baca core API. The app contains a learning home, child profiles, library, quiz, reading practice, and progress screens.

## API configuration

The client uses `EXPO_PUBLIC_API_URL` as the public API origin and appends `/api` automatically. The built-in fallback is `https://baca.stei.fun`, so requests use HTTPS. The target server is not available yet; requests show a friendly network error until it responds.

For local testing, copy `.env.example` to an ignored `.env` and set:

```dotenv
EXPO_PUBLIC_API_URL=http://localhost:8080
EXPO_PUBLIC_INTEGRATION_API_URL=http://127.0.0.1:8100
```

That address works from a desktop browser on the same laptop. Android emulator users can try `http://10.0.2.2:8080` for the core gateway; the integration service currently binds to loopback, so a native emulator/device needs a separately hosted HTTPS integration-service endpoint. Set reachable HTTPS URLs for non-local devices. The client rejects non-HTTPS remote URLs and allows HTTP only for listed local development hosts.

`EXPO_PUBLIC_*` values are embedded in the app bundle. Keep this variable limited to the public API origin; never put JWT secrets, partner API keys, or database credentials in the mobile app. The partner progress endpoint is server-to-server and is intentionally not called from the client.

The app sends `Authorization: Bearer <token>` on protected requests. On Android/iOS, the one-hour access token is stored with Expo SecureStore. On web preview, it remains in memory and is cleared when the tab reloads.

## Composite child feed demo

The child card on the home screen opens a combined learning feed at `GET /api/composite/child-feed?childId=<id>&mode=<mode>`. Configure its base with `EXPO_PUBLIC_INTEGRATION_API_URL`; the local default is `http://127.0.0.1:8100`. When a JWT session exists, the app forwards `Authorization: Bearer <token>` to Baca core. Without a session, the feed still renders partner mock data and shows Baca's auth failure as degraded source status. No pre-seeded demo account is included; register a fictional local parent account and create a fictional child profile for a demo. The E2E check used generated `@example.invalid` accounts and no fixed reusable credentials.

Run `integration-service` on port 8100, Baca core/gateway on 8080, and `integration-mock` on 8090 in separate terminals. For Expo web, the integration service allows CORS from `http://localhost:8081` and `http://127.0.0.1:8081` by default; set its `MOBILE_ORIGINS` environment variable for a different exact origin. The feed's demo selector offers `ok`, `empty`, `error`, and `slow`. Each upstream has a 1500 ms timeout; unavailable sources show a fallback notice while successful data remains visible. `empty` shows explicit empty messages for the partner lists.

Partner A and Partner B are simulated mock groups with fictional responses. They are not live external services; real partner API readiness, contracts, and approved credentials are still pending. Keep mock credentials out of the mobile app. `EXPO_PUBLIC_*` values are bundled into the app, so use this URL setting only for public service addresses, never secrets.

## Tests and Android APK

Run the API client Jest tests, type check, and lint:

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run lint
```

`eas.json` has a `release-apk` profile. Before building, configure the EAS production environment with `EXPO_PUBLIC_API_URL` set to the current reachable HTTPS API URL and `EXPO_PUBLIC_INTEGRATION_API_URL` set to a reachable HTTPS integration-service URL. Quick Tunnel URLs change after restart; rebuild when that URL changes. The current local integration service binds only to loopback, so the APK cannot reach it yet. Do not ship a build until the integration service is deployed behind HTTPS and both URLs have been verified from a device.

After signing in and linking the project, set the two **public URL** values in the EAS production environment (these are URLs, never credentials):

```powershell
$apiUrl = Read-Host 'Current reachable HTTPS Baca API URL'
$integrationUrl = Read-Host 'Reachable HTTPS integration-service URL'
npx.cmd eas-cli env:set --name EXPO_PUBLIC_API_URL --value $apiUrl --environment production --visibility plaintext
npx.cmd eas-cli env:set --name EXPO_PUBLIC_INTEGRATION_API_URL --value $integrationUrl --environment production --visibility plaintext
npx.cmd eas-cli env:list --environment production
```

Then run `npx.cmd eas-cli build --platform android --profile release-apk`, then download the finished build with `npx.cmd eas-cli build:download --platform android --latest --path .\Aplikasi_Release.apk`. EAS account login, project linking (`npx.cmd eas-cli init`), production environment URLs, and signing-key setup are manual prerequisites.

## Run and verify

```powershell
cd mobile
npm.cmd install
npm.cmd run typecheck
npm.cmd run lint
npx.cmd expo start
```

Use the Expo Go app or `npx.cmd expo start --web`. iOS simulator builds require macOS. Login uses the parent/guardian flow from `POST /auth/login`; the API contract does not define child login.

## Connected API operations

The mobile API module supports `POST /auth/register`, `POST /auth/login`, `GET/POST /children`, `GET /path/{childId}/next`, `GET /library`, `GET /quiz/next`, `POST /quiz/answer`, `POST /practice/reading`, and `GET /progress/{childId}`. Partner `GET /partner/progress-summary` remains backend-only because a partner API key must not ship in a mobile bundle.
