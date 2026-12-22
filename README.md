# Task Town

A private task board. Each approved account has its own board. Finishing tasks earns XP, levels and a daily streak. Reaching a level makes Claude Code build a surprise upgrade for the app.

## Use it

Open the published address, or build the app and open `dist/index.html`. Tasks are stored in Supabase, so an internet connection is needed.

Opened as a file, the app uses email and password. On a web address, the app shows "Continue with Google" as soon as the Google provider is on in Supabase.

## Approve another account

Run this in the Supabase SQL editor, in lower case:

    insert into private.approved_emails (email) values ('name@example.com');

## Switch on Google login

1. In Google Cloud, create an OAuth client of type "Web application" with this redirect URI:
   `https://nnazdgnsjneucruuebww.supabase.co/auth/v1/callback`
2. In Supabase, open Authentication, then Sign In / Providers, then Google. Turn it on and paste the client ID and secret.
3. In Supabase, open Authentication, then URL Configuration. Set the Site URL to the app's web address and add it to the redirect URLs. For local work also add `http://localhost:3000/`.

## Change it

Needs Node.js 22 or newer.

    npm install
    npm run dev      # opens on http://localhost:3000
    npm test
    npm run build    # creates dist/index.html, the same single file

- `src/columns.ts` holds the four columns. No level may change them, and `tests/columns.test.ts` enforces it.
- `supabase/migrations` holds the database setup. It is already applied to the project named in `.env`.
- The database keeps the score (`0003_motivation.sql`), so the numbers are the same on every device and the browser cannot change them. Days that ended are settled the next time the app opens, so there is no nightly job.
- Every finished task is a building in the town (`0006_town.sql`, `src/town.ts`, `src/Town.tsx`, `src/Drawings.tsx`). Its row in `rewards` holds the XP, the neighborhood and the date. Tasks finished before this week are hidden from the board and shown only in the town. Nothing is moved or deleted for this.
- Open screens stay in step (`0005_sync.sql`, `src/useSync.ts`). After a saved change the database sends "something changed", without any task text, to that account's private channel. Each screen then loads the newest data, but never while you drag or while something is being saved.
- Finishing a repeating task makes the database add the next one (`0008_repeat_and_steps.sql`). `src/repeat.ts` has the same date rule, so the app can say when it is due. Change both together: their tests share the same examples.
- Checklists are saved with `save_steps`, which adds this screen's changes to what is saved, so two screens can change one checklist at the same moment.
- `supabase/tests` checks the scoring, level, syncing, town, due time and repeat rules. Run each file only on an empty, throwaway database that has the migrations.

## Levels that build themselves

1. Reaching a level records one request in `level_builds`.
2. The app calls the Edge Function `start-level`, which starts a Claude Code scheduled task and sends only the level number.
3. Claude Code follows `levels/BUILD.md` and pushes the branch `claude/level-N`.
4. `.github/workflows/level.yml` checks the level (`npm run check-level -- N`) and adds it to `main` only if everything passes.
5. Vercel publishes it. The app sees it in `levels.json` and shows the Unlock button.

The function needs two secrets in Supabase (Edge Functions, then Secrets): `LEVEL_BUILDER_URL` and `LEVEL_BUILDER_TOKEN`, both from the API trigger of the scheduled task.

If a look ever makes the app unusable, open the address with `?safe` at the end and choose another level.
