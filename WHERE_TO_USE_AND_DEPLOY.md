# Where to use QuickBite and how to deploy it

## Where it fits best
- **Phone, in the kitchen and at the store.** The shopping list and "what can I make with these ingredients" search are most useful on a phone. Ship it as a native app (see below) or as an installable web app.
- **Web link for sharing.** A deployed web build is the easiest way to show friends, family or a portfolio reviewer.
- **Portfolio piece.** It shows API fallbacks, retries, validation, tests and a serverless proxy.

## Recommended deployment

### Web: Vercel (already configured)
1. Push the repo to GitHub (a `.gitignore` is now included, so `.env` and `node_modules` stay out).
2. Import it in Vercel. `vercel.json` already sets the build and output directory.
3. Add environment variables in Vercel (Project > Settings > Environment Variables):
   - `SPOONACULAR_API_KEY` = your key (server-side only, used by `api/spoonacular.ts`)
   - `EXPO_PUBLIC_USE_SPOONACULAR_PROXY` = `true`
4. Remove any old `EXPO_PUBLIC_SPOONACULAR_API_KEY` from Vercel and rotate that key, because `EXPO_PUBLIC_*` values are embedded in the public JavaScript.
5. Every push to `main` deploys; every PR gets a preview URL. GitHub Actions (`.github/workflows/ci.yml`) runs typecheck, tests and the web build on each push and PR.

Without a Spoonacular key the app still works through TheMealDB, so you can deploy with no keys at all.

### Mobile: EAS (Expo Application Services)
1. `npm i -g eas-cli && eas login && eas build:configure`
2. Set `EXPO_PUBLIC_USE_SPOONACULAR_PROXY=true` and `EXPO_PUBLIC_API_BASE_URL=https://<your-vercel-domain>` in the EAS environment so the phone calls your Vercel proxy.
3. Internal testing: `eas build --platform all --profile preview`, then share the install link.
4. Stores: `eas build --profile production` followed by `eas submit`. This needs an Apple Developer account ($99/yr) and a Google Play account ($25 once).
5. Later, `eas update` can push JavaScript-only fixes without a store review.

## Cheap alternatives
- Netlify or Cloudflare Pages work for the static web export, but you would need to port `api/spoonacular.ts` to their function format.
- Skip the stores and just share the Vercel URL; phones can "Add to Home Screen".

## Before you promote it widely
- Accounts are local-only profiles on one device (no sign-in, no sync). Real accounts and cloud sync (Firebase or Supabase) are the main missing piece for multi-device use.
- Spoonacular's free tier is rate-limited; the proxy makes it easy to add caching later.
