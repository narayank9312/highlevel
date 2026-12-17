# Genesis — AI-powered HighLevel app builder

Genesis is a Vue 3 workspace for generating marketplace-oriented apps that integrate with HighLevel. It includes a three-panel chat/editor/preview workspace, Firebase Authentication and Firestore project storage, server-side Claude generation over SSE, HighLevel OAuth and token refresh, a secure API proxy, and restorable project snapshots.

## Status

- **Frontend:** Vue 3 + TypeScript + Vite, shadcn-vue-style primitives, Monaco editor.
- **Backend:** Firebase Auth, Firestore, and deployed Cloud Functions v2 (Node.js 22).
- **AI:** Claude streaming endpoint is deployed but intentionally disabled until an Anthropic API key is configured; the hosted demo uses simulated responses.
- **HighLevel:** OAuth callback and the server-side Contacts, Conversations, and Calendars proxy are deployed. Marketplace OAuth settings and live sandbox calls still need end-to-end verification.
- **Firebase Hosting:** https://genesis-builder-narayan-2026.web.app (demo deployment)
- **Cloud Functions base URL:** https://us-central1-genesis-builder-narayan-2026.cloudfunctions.net
- **OAuth callback:** https://us-central1-genesis-builder-narayan-2026.cloudfunctions.net/oauthCallback
- **Loom:** Add your walkthrough URL here when available.

The hosted demo uses Firebase Hosting and Firestore; enable Email/Password in the new Firebase project before testing sign-up. Prompt responses use a local demo simulation. Live Claude generation needs an Anthropic API key; HighLevel data needs the Marketplace redirect/scopes saved and a sandbox location connected.

## Local setup

1. Install Node.js 22+ and the Firebase CLI: `npm install -g firebase-tools`.
2. Create a Firebase project and a Firebase web app. Enable **Email/Password** under Authentication and create the default Firestore database.
3. Set the Firebase project in `.firebaserc`.
4. Copy the `VITE_*` settings from `.env.example` to `frontend/.env.local`, then fill in the Firebase web app settings and deployed Functions base URL. Set `VITE_AI_GENERATION_ENABLED=true` only after configuring the Anthropic key. For emulator usage set `VITE_USE_EMULATORS=true`.
5. Start the frontend:

   ```sh
   cd frontend
   npm install
   npm run dev
   ```

6. Install backend dependencies and run Firebase emulators in another terminal:

   ```sh
   cd functions
   npm install
   cd ..
   firebase emulators:start
   ```

   Configure the Functions emulator secrets in `functions/.secret.local` (do not commit it), and set `FRONTEND_URL=http://localhost:5173` in `functions/.env.local`:

   ```dotenv
   ANTHROPIC_API_KEY=...
   HL_CLIENT_ID=...
   HL_CLIENT_SECRET=...
   HL_REDIRECT_URI=http://127.0.0.1:5001/YOUR_FIREBASE_PROJECT_ID/us-central1/oauthCallback
   ```

   Point `VITE_FUNCTIONS_BASE_URL` to `http://127.0.0.1:5001/YOUR_FIREBASE_PROJECT_ID/us-central1` when using emulators.

## HighLevel setup

1. In the HighLevel developer portal, create a marketplace app and enable OAuth 2.0.
2. Request only the required Contacts, Conversations, Calendars, and Locations scopes. The current OAuth request includes read scopes and contact/conversation write scopes.
3. Set the redirect URI to the deployed `oauthCallback` Function URL. For local emulator testing, use the callback URL above and register it in the app settings if HighLevel permits it.
4. Configure Firebase Function secrets without committing them:

   ```sh
   firebase functions:secrets:set ANTHROPIC_API_KEY
   firebase functions:secrets:set HL_CLIENT_ID
   firebase functions:secrets:set HL_CLIENT_SECRET
   firebase functions:secrets:set HL_REDIRECT_URI
   ```

5. Put `FRONTEND_URL=https://YOUR_FIREBASE_PROJECT_ID.web.app` and `HL_APP_VERSION_ID=YOUR_HIGHLEVEL_DRAFT_VERSION_ID` in `functions/.env.YOUR_FIREBASE_PROJECT_ID`. Use the version ID from the Marketplace app's generated install link.

OAuth tokens are stored in a server-only Firestore subcollection and are never available through client Firestore rules. Generated apps call the authenticated Functions proxy rather than embedding credentials.

## Deploy

The current demo can be redeployed to Firebase Hosting on Spark:

```sh
cd frontend && npm install && npm run build
cd ..
firebase deploy --only hosting
```

Deploying Cloud Functions requires the Blaze plan and configured secrets:

```sh
firebase login
firebase use YOUR_FIREBASE_PROJECT_ID
cd frontend && npm install && npm run build && cd ..
cd functions && npm install && npm run build && cd ..
firebase deploy
```

After deploy, set `VITE_FUNCTIONS_BASE_URL` to `https://us-central1-YOUR_FIREBASE_PROJECT_ID.cloudfunctions.net`, rebuild/redeploy Hosting, and register:

```text
https://us-central1-YOUR_FIREBASE_PROJECT_ID.cloudfunctions.net/oauthCallback
```

as the OAuth redirect URI in the HighLevel marketplace app. Replace the deployment placeholders above with the real Hosting and Functions URLs after deployment.

## Architecture decisions

1. Firebase Auth ID tokens authenticate every HTTP Function; project ownership is checked again server-side.
2. Firestore rules scope project reads/writes to `ownerId`; OAuth tokens are denied to all client SDK access.
3. Cloud Functions own token exchange and refresh so HighLevel secrets never enter the frontend bundle.
4. Generation uses an SSE protocol: `token`, `file`, `complete`, and `error`.
5. The model returns a bounded JSON file-operation envelope; paths and sizes are validated before writing.
6. Each generation stores before/after snapshots; restore writes a safety snapshot first.
7. Generated projects include a standalone `preview.html` rendered in a sandboxed iframe. The host passes only bounded, display-safe CRM data via `postMessage`; OAuth tokens never enter the iframe.
8. The app remains navigable in local preview mode without Firebase configuration.

## What I would improve

- Bundle the generated Vue source into the standalone preview artifact so the Vue and iframe implementations cannot drift.
- Add per-user quotas, generation cancellation, and stronger prompt/output abuse controls.
- Add pagination and broader HighLevel API error normalization.
- Add richer diffs, snapshot labels, and project soft-delete management.
- Add CI tests and deploy to a dedicated Firebase staging project.

## Repository layout

- `frontend/` — Vue 3 SPA and shadcn-vue-style components.
- `functions/` — Firebase Cloud Functions.
- `firestore.rules` — Firestore security rules.
- `.env.example` — required frontend configuration and server secret names.
