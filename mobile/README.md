# Baca Mobile

Expo / React Native TypeScript application using Expo Router. Parent/guardian login connects to the Baca core API. The app contains a learning home, child profiles, library, quiz, reading practice, and progress screens.

## API configuration

The client uses `EXPO_PUBLIC_API_URL` as the public API origin and appends `/api` automatically. The built-in fallback is `https://baca.stei.fun`, so requests use HTTPS. The target server is not available yet; requests show a friendly network error until it responds.

For local testing, copy `.env.example` to an ignored `.env` and set:

```dotenv
EXPO_PUBLIC_API_URL=http://localhost:8080
```

That address works from a desktop browser or simulator that can reach the laptop's loopback gateway. Android emulator users can try `http://10.0.2.2:8080` if the gateway is reachable from the emulator. Set a reachable URL for any other device. The client rejects non-HTTPS remote URLs and allows HTTP only for the listed local development hosts.

`EXPO_PUBLIC_*` values are embedded in the app bundle. Keep this variable limited to the public API origin; never put JWT secrets, partner API keys, or database credentials in the mobile app. The partner progress endpoint is server-to-server and is intentionally not called from the client.

The app sends `Authorization: Bearer <token>` on protected requests. On Android/iOS, the one-hour access token is stored with Expo SecureStore. On web preview, it remains in memory and is cleared when the tab reloads.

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
