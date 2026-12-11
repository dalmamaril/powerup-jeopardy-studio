# ⚡ Power-Up Jeopardy & Trivia Studio

Multi-device party trivia and Jeopardy web studio built with **React**, **TypeScript**, **Tailwind CSS**, and **PeerJS**.

## Quick Start
```bash
npm install
npm run dev
```

## Build for Production
```bash
npm run build
```

## Screen Modes
- **Shared Stage Display (Default):** Main TV/projector view showing categories, clues, timers, and lock-in checkmarks without revealing secret armed powers or answers.
- **Separate Host Companion Window (`?mode=host&room=XXXX` or `🕵️ Host View`):** Join from a separate window or device using the Room Code to privately monitor armed powers, targets, wagers, and submitted answers.
- **Player Phone Controller (`?mode=phone&room=XXXX`):** Lets players submit wagers/answers and stack secret power-ups on their phones.

## Shared Cloud Library (Firebase)
Decks, question categories and saved rounds can be stored in Firestore so every signed-in host shares one library.
Game settings and the lobby player list stay per-device in localStorage. Phones and the host companion need no login.

1. Copy `.env.example` to `.env.local` and fill in the Firebase web config (also add the same keys in Vercel → Settings → Environment Variables).
2. Enable **Authentication → Google** and **Firestore** in the Firebase console, and publish `firestore.rules`.
3. Add each allowed host as a document in the `allowedUsers` collection (document ID = lowercase email).
4. Add your Vercel domain under **Authentication → Settings → Authorized domains**.

5. Seed the shared library from `src/data`: save a service account key as `service-account.json` (Firebase console → Project settings → Service accounts → Generate new private key; gitignored), then run `npm run seed`. Add `--dry-run` to preview, or `--overwrite` to replace existing docs with the versions in `src/data`.

New built-in content: drop a deck JSON (anything with a `stages` array) into `src/data/` or a category JSON into `src/data/categories/`, then run `npm run seed` again.

Without the env vars the app runs in localStorage-only mode as before.

## Question Media Uploads (Firebase Storage)
Clue and answer editors (board tiles, single/final questions, and category questions) have a media picker:
choose Image / Audio / Video, paste a URL (YouTube, any https link, or `/media/...` files in `public/`), or upload a file (max 100 MB).

Uploads go to Firebase Storage under `media/`, limited to the same `allowedUsers` hosts by `storage.rules`.

1. Firebase console → upgrade the project to the **Blaze** plan (required for Storage; normal party-game usage stays within the free allowance).
2. **Build → Storage → Get started**, then open **Rules**, paste `storage.rules` and publish. Accept the prompt to let Storage rules read Firestore (needed for the allowlist check).
3. Make sure `VITE_FIREBASE_STORAGE_BUCKET` is set in `.env.local` and in Vercel.
