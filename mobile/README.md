# Baca Mobile

Expo / React Native app using the official blank TypeScript template.

```powershell
cd mobile
npm.cmd install
npx.cmd expo start
```

Use the Expo Go app on a device or run `npx.cmd expo start --web`. iOS simulator builds require macOS. The local API gateway URL is `http://localhost:8080`; its public client setting is in `.env.example`.

For API requests in VS Code, install the recommended **REST Client** extension (`humao.rest-client`, configured in `.vscode/extensions.json`) and create a `.http` file for implemented gateway endpoints. No API routes are assumed here.
