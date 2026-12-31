# 400: scoreboard app (iPhone, Android and web)

Keep score for 400, share a live link to the game, and play with friends.

- **Scoring first:** players enter bids on a number pad, then tap Made or Missed. The server works out totals and the winner with the classic rule: one partner reaches the target (41 by default) while the other is at 0 or more.
- **Live sharing:** every game has a 6-letter code, a link and a QR code. Anyone who opens the link watches the score update by itself, with no account needed. On a phone with the app installed, the link opens the app.
- **Social:** profiles with photo, username and city; follow people; a feed of games; likes and comments; claim your seat in a game a friend scored; stats and a leaderboard.
- **Notifications:** pushes when you're added to a game, when a game you follow gets a new round, when a game ends, when a friend wins, and for new followers, comments and likes. The same events also land in an in-app inbox.
- **Guest-first sign-in:** you just type your name to start. You can save the profile later with an email code (no password), which keeps all your games.

Tech stack: Expo SDK 58 (React Native, Expo Router) talking to Supabase (Postgres with row-level security, Realtime, Auth, Storage, and an Edge Function for push).

## Run it locally

Needs Node 20+ and Docker.

```bash
npm install
npx supabase start            # local backend; the migration runs automatically
cp .env.example .env.local    # then put in the API URL and publishable key from `npx supabase status`
npx expo start                # press i / a for a simulator, w for web, or scan the QR code with Expo Go
```

Local emails (sign-in codes) arrive in Mailpit at http://127.0.0.1:54324.

## Checks

```bash
npm run typecheck && npm run lint
npm test               # scoring rules
npm run test:backend   # database rules, permissions, notifications (needs `supabase start`)
npm run test:e2e       # builds the web app and plays a whole game in Chromium (needs `supabase start`)
```

## Going live

**Own server (aaPanel / any Linux with Docker):** follow [`deploy/server/README.md`](deploy/server/README.md). It installs the backend and the web app with one script.

**Or Supabase cloud:**

1. **Supabase:** create a project at supabase.com, then run:
   ```bash
   npx supabase link --project-ref <ref>
   npx supabase db push
   ```
   - Under Authentication → Sign In / Providers, turn on **anonymous sign-ins** and **email**.
   - Under Email Templates, paste the three templates from `supabase/templates/`. They make the emails contain a 6-digit code instead of a link.
   - Set up a real SMTP sender; Supabase's built-in one is heavily rate-limited.
2. **Push notifications:**
   ```bash
   npx supabase functions deploy push --no-verify-jwt
   npx supabase secrets set PUSH_SECRET=<random string>
   ```
   Then, in the SQL editor:
   ```sql
   insert into private.settings (key, value) values
     ('push_url', 'https://<ref>.supabase.co/functions/v1/push'),
     ('push_secret', '<same random string>');
   ```
3. **Web (where shared links open):** run `npm run build:web` and host `dist/` on any static host. It is a single-page app, so make every path serve `index.html` (EAS Hosting: `npx eas-cli deploy`). Put that address in `EXPO_PUBLIC_WEB_URL`.
4. **App stores:**
   ```bash
   npx eas-cli init                         # put the project id in EAS_PROJECT_ID
   npx eas-cli build -p all --profile production
   npx eas-cli submit -p ios                # needs an Apple Developer account
   npx eas-cli submit -p android            # needs a Google Play account
   ```
   For links to open the app, host `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` on the web domain; EAS prints the values. The bundle id `com.yamenhammoudeh.fourhundred` is set in `app.json` and can be changed there.

## Layout

| Path | What's in it |
| --- | --- |
| `src/app/` | routes (tabs: Games, Feed, Players, Profile; plus game, user, new game, welcome, notifications) |
| `src/screens/` | screen bodies; `screens/game/` is the scoreboard, round entry, history and comments |
| `src/lib/` | scoring rules, Supabase data calls, sharing, push |
| `supabase/migrations/` | the whole schema, with scoring and win checks, permissions, feed and stats queries, and notification triggers |
| `supabase/functions/push/` | sends Expo push notifications |
