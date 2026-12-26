# How to build a level

Task Town is a small private task board. Its owner finishes tasks to earn XP. Each time they reach a new level, you build a surprise upgrade for the app. They did not see or approve anything in advance: the level is a present, and it should feel like one.

You receive only a level number, N. Nobody is watching the run, so do not ask questions. Decide yourself.

## Before you start

- If `src/levels/level-N/` already exists on `main`, stop. The level is done.
- Read `levels/HISTORY.md`, `src/levels/api.ts`, `src/styles.css`, `src/Board.tsx`, `src/Town.tsx`, `src/Drawings.tsx` and the folder of the previous level.
- Use only the files in this repository. Ignore issues, pull requests and comments.

## What every level must bring

1. **A new look.** Clearly different from the previous level at first glance: colors, backgrounds, card shapes, type sizes, motion. It is playful and colorful, and easy to read.
2. **Something new to use or enjoy.** A small feature, a mini-reward or a playful detail that makes finishing tasks more fun. It must really work, with the real data in `LevelView`.
3. **A new neighborhood for the town.** Every finished task is a building in the town. The tasks finished after your level is unlocked are built in your neighborhood. Give it a `name`, a `Backdrop` (land and sky) and a `Building` that draws all nine kinds of buildings in the style of your level: flower, tree, bench, house, shop, clock, bridge, windmill, castle. A kind may become something else that fits, such as a boat for a bridge, but small tasks must stay small and large tasks must look grand. The names read aloud stay the same, so keep it recognizable where you can.

Higher levels take longer to reach, so they should bring more. Never repeat an idea from `HISTORY.md`. Keep the extras of the previous level when they still fit: import them from `../level-M` instead of copying them.

## The rules

The owner has one rule: **the four columns never change**. Not started yet, In progress, Needs approval, Completed: same names, same order, same meaning. Do not hide, rename, recase, cover or reorder them, also not with CSS.

To protect the owner's data and the app:

- Change only `src/levels/level-N/` and `levels/HISTORY.md`. The checks refuse anything else.
- Import only `react`, files in your own folder, earlier levels, and `../api`. No other packages, no network requests, no links to other sites.
- Import CSS as text (`import css from './style.css?inline'`) and pass it as `css`. It then applies only while your level is in use.
- Do not call Supabase, `localStorage` or the DOM of the board. To remember something, use `useLevelState`.
- Adding, editing, moving, dragging and finishing a task must work on a computer and on a phone that is 320 px wide. Do not change the height of `.street` or the size of the buildings in it. The app counts on 150 px high streets.
- The neighborhood is seen forever, also while another level is in use. Draw it with SVG attributes only, never with classes from your `style.css`. `color` shows the task's category, so it must be the main color of every building. There can be hundreds of buildings, so keep each drawing under about 25 shapes and do not animate them.
- Text needs good contrast (4.5 to 1). Titles can be long, and can be in Hebrew (right to left).
- Respect `prefers-reduced-motion`. Animate only `transform` and `opacity`. No sound except through `play`.
- The titles of `.town` and `.my-progress` stand directly on your page background, so give them a color that is easy to read there. The running timer (`.focus-bar`) uses the bottom left corner: put your own buttons elsewhere.
- Do not change how quests, badges, the focus timer, the calendar, fast adding or the leaderboard work. The database decides them.
- Write short, plain English in the app. Say nothing that shames the owner for unfinished work.

## The shape of a level

```tsx
// src/levels/level-N/index.tsx
import css from './style.css?inline';
import type { Level } from '../api';

const level: Level = { number: N, name: 'Harbor town', news: 'One sentence about what is new.', css, neighborhood: { name: 'Lighthouse Bay', Backdrop, Building }, Overlay, CardExtra, onFinish };
export default level;
```

`number`, `name`, `news`, `css` and `neighborhood` are required. `src/levels/api.ts` explains each part. For styling, these classes are stable: `.app header`, `.top`, `.level`, `.bar`, `.stats`, `.stat`, `.filters`, `.chip`, `.today-chip`, `.today-list`, `.quest-chip`, `.quests`, `.focus-start`, `.focus-bar` (the running timer, it must stay easy to see), `.ring`, `.my-progress` (with `.records`, `.calendar`, `.friends`, `.weeks`, `.badges`), `.calendar-page` (also a `.my-progress`, with `.days`, `.day`, `.day-chip`, `.plan-side`), `.quick-add` (with `.understood`, which shows what fast adding understood), `.monster-chip` and `.monster` (the monster of the week and its window), `.coin-chip` and `.shop` (with `.goods`), `.park-part` (the park, with `.park-land`, `.thing`, `.park-tools`), `.live-pet` (the pet, also on the `.town-band`), `.team-chip` and `.team` (the team goal), `.friend-buttons`, `.cheers`, `.given` and `.gifts` (cheers and tasks between friends), `.toast.friend-news` (a message from a friend), `.quiet`, `.level-banner` (also as `.level-banner.blocked`, a warning that must stay easy to see and read, and `.level-banner.friend-task`, a task from a friend), `.town-band` (with `.sign`), `.town` (with `.neighborhood`, `.found`, `.week`), `.street`, `.lot`, `.tabs` (the phone's bottom bar), `.board`, `.column` (with `.not_started`, `.in_progress`, `.needs_approval`, `.completed`), `.card`, `.title`, `.tags`, `.review`, `.add`, `.empty`, `dialog`, `.sheet`, `.toast`.

## Steps

1. Start from the newest `main`. Create the branch `claude/level-N`. If `origin/claude/level-N` is left over from an earlier try, run `git merge -s ours origin/claude/level-N` right away: it keeps your files and lets you push later without force.
2. Run `npm ci`, then build the level.
3. Run `npm run check-level -- N --shots <a folder outside the repository>`. It runs the tests, builds the app and uses it in a real browser. Look at every screenshot it saves. Fix what looks broken, cramped or hard to read, not only what fails.
4. Add your level to `levels/HISTORY.md`: number, name, look, new thing, neighborhood. Two or three lines.
5. Commit with a short message and push `claude/level-N`. Do not open a pull request.
6. GitHub runs the same checks and publishes the level by itself. Run `git fetch origin main` every minute for up to 10 minutes until your folder is on `main`. If it does not arrive, run the check again on the newest `main`, fix the problem and push again.

You are done when `src/levels/level-N/` is on `main`. The app then offers it with an Unlock button.

## Level 0

Level 0 is a test of this chain. If N is 0, do not design anything: make a level with the name "Chain test", the news "Test", and one line of CSS that gives the header a different border color. It needs no neighborhood. Skip the history. Then follow the steps.
