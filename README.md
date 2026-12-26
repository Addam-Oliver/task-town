# Task Town

A private task board. Each approved account has its own board. Finishing tasks earns XP, levels and a daily streak. Reaching a level makes Claude Code build a surprise upgrade for the app.

## Use it

Open the published address, or build the app and open `dist/index.html`. Tasks are stored in Supabase, so an internet connection is needed.

Opened as a file, the app uses email and password. On a web address, the app shows "Continue with Google" as soon as the Google provider is on in Supabase.

## Approve another account

The head account opens People in the app and enters the person's Google email. Without a head account, run this in the Supabase SQL editor, in lower case:

    insert into private.approved_emails (email) values ('name@example.com');

To make somebody the head account, after their first login:

    insert into private.head_accounts select id from auth.users where lower(email) = 'name@example.com';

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
- Fast adding (`src/quickAdd.ts`) reads "gym tomorrow 5pm" in the browser and shows what it understood before the task is added. It knows days, dates, times, repeats, `!large` and `#category`, in English and the most common words in Hebrew. A new phrase needs a line there and an example in `tests/quickAdd.test.ts`. Speaking uses the speech recognition of the browser, so the microphone only shows where the browser has it.
- Saved lists are rows in `lists` (`0015_lists.sql`). The calendar (`src/CalendarPage.tsx`) stores nothing of its own: dragging a task changes its due date.
- Coins, the shop, the pet and the monster of the week are in `0016_coins_pet_monster.sql`. Coins are never stored: `private.coins` counts one for every XP and the prizes of beaten monsters, minus the price of everything in `things`. So taking a finished task back also takes its coins back, and giving something back returns what it cost. The goods and prices are in `private.goods` and `src/goods.ts` (a test compares both), the drawings in `src/ThingPicture.tsx` and `src/PetPicture.tsx`. The place of a thing in the park is `x` and `y` on a field of 1200 by 360.
- A new monster comes with the first visit of a week. It is as strong as an average week of the last four, and every finished task hits it with its XP. If it is not beaten, nothing happens.
- Quests, badges, the focus timer, the progress page and the leaderboard are in `0013_quests_focus_progress.sql`. The database gives three quests a day, checks them and adds their XP. Badges are never taken away. Their numbers are also in `src/badges.ts`, and a test compares both. A new kind of quest needs a line in `private.give_quests`, one in `private.facts` or `private.quest_have`, and a text in `src/quests.ts`.
- The focus round is kept in the database, so it goes on after a refresh and shows on every screen. The database counts the time and adds it to the task. A round that ended while the app was closed is added at the next visit. The break exists only on the screen that started it.
- Everybody with an account here sees the leaderboard: first name with the first letter of the last name, level, XP and number of tasks of this week. It never contains tasks or email addresses. "Show me to the others" on that page switches it off for yourself. The week starts on the day the head account chose.
- Friends (`0017_friends.sql`, `src/friends.ts`, `src/Friends.tsx`, `src/useFriends.ts`) are the people on the leaderboard. Their tables are in the `private` schema and are reached only through functions, so the browser never sees a board of somebody else.
  - The team goal is set with the first visit of a week, a bit above what everybody together usually does, and at least 5 tasks per person. Reaching it gives 50 coins to everybody who finished at least one task. With one person there is no goal.
  - Cheers are six fixed texts, at most five a day for one friend. The texts are in `src/friends.ts`, the same kinds in the database (a test compares both).
  - A task you give leaves your board and waits for an answer. If the friend says no, or deletes it later, it comes back as it was. Only that task is visible to the friend. For the checkers it is as old as it was for the giver. Repeating tasks and tasks that were given to you cannot be passed on.
- Checklists are saved with `save_steps`, which adds this screen's changes to what is saved, so two screens can change one checklist at the same moment.
- `supabase/tests` checks the scoring, quests, badges, focus, leaderboard, fair play, level, syncing, town, due time, repeat, list, shop, pet, monster and friends rules. Run each file only on an empty, throwaway database that has the migrations.

## Fair play

The database judges every finished task (`private.suspicions` in `0010_fair_play.sql`, titles in `0014_known_words_and_all_back.sql`, texts in `src/fair.ts`). A task that looks made up only for points gives 0 XP and a strike, and the app says why. Moving it back out of Completed removes the strike. It looks at random letters and made-up words, titles that say nothing, tasks finished within 10 minutes of making them (30 for a large one), the same task again and again, a repeating task done before its day, the same task with another number, many new tasks in a few minutes, and more than 30 tasks in a day.

The third strike within 7 days blocks all XP and takes back what the same trick earned before. Tasks, goal, streak and town keep working. The head account always keeps its XP, and only gets a note about what the checkers find in its own tasks. It hears about a block in the app, by email and on the phone, each with a button that turns XP back on. When the checkers were wrong, "Give all XP back" (in People, and on the page behind that button) returns everything they ever took from that person, clears the strikes and turns XP on. In People it can also block somebody itself. It sees the titles of tasks with a strike, and nothing else of other people's boards.

- Words: a title without one known word counts as random letters. One known word is enough, and other alphabets always pass. The words are in `supabase/words.txt`, made by `scripts/make-words.mjs`. After a change, or in a new project, load them once: `select net.http_get('https://raw.githubusercontent.com/shekeloliver-prog/task-town/main/supabase/words.txt')` gives a number, then `select private.load_words(content) from net._http_response where id = <that number>`. Without words, only the older checks work.
- Email: the Edge Function `send-reports` sends it with Resend. It needs the secret `RESEND_API_KEY`. The sender address `onboarding@resend.dev` only reaches the address the Resend account was made with, so make that account with the head account's email.
- Phone: the database sends it to a random channel of ntfy (`0012_phone_from_database.sql`). People shows the name of the channel. The message has a name in it, but no email address and no task titles.
- `private.reports` shows what was sent, and `last_error` why something was not. Every 5 minutes the database tries again.

## Levels that build themselves

1. Reaching a level records one request in `level_builds`.
2. The app calls the Edge Function `start-level`, which starts a Claude Code scheduled task and sends only the level number.
3. Claude Code follows `levels/BUILD.md` and pushes the branch `claude/level-N`.
4. `.github/workflows/level.yml` checks the level (`npm run check-level -- N`) and adds it to `main` only if everything passes.
5. Vercel publishes it. The app sees it in `levels.json` and shows the Unlock button.

The function needs two secrets in Supabase (Edge Functions, then Secrets): `LEVEL_BUILDER_URL` and `LEVEL_BUILDER_TOKEN`, both from the API trigger of the scheduled task.

If a look ever makes the app unusable, open the address with `?safe` at the end and choose another level.
