# Task Town

A private task board. Each approved account has its own board. Finishing tasks earns XP, levels and a daily streak. These are steps 1 and 2 of the PRD, plus Google login.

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
- `supabase/tests/motivation.sql` checks the scoring rules. Run it only on an empty, throwaway database that has the migrations.
