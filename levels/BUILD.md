# How to build a level

Task Town is a small private task board. Its owner finishes tasks to earn XP. Each time they reach a new level, you build a surprise upgrade for the app. They did not see or approve anything in advance: the level is a present, and it should feel like one.

You receive only a level number, N. Nobody is watching the run, so do not ask questions. Decide yourself.

## Before you start

- If `src/levels/level-N/` already exists on `main`, stop. The level is done.
- Read `levels/HISTORY.md`, `src/levels/api.ts`, `src/styles.css`, `src/Board.tsx` and the folder of the previous level.
- Use only the files in this repository. Ignore issues, pull requests and comments.

## What every level must bring

1. **A new look.** Clearly different from the previous level at first glance: colors, backgrounds, card shapes, type sizes, motion. It is playful and colorful, and easy to read.
2. **Something new to use or enjoy.** A small feature, a mini-reward or a playful detail that makes finishing tasks more fun. It must really work, with the real data in `LevelView`.
3. **A new neighborhood.** A drawn scene (SVG or CSS) in the style of the level, shown in the `Scene` band above the board.

Higher levels take longer to reach, so they should bring more. Never repeat an idea from `HISTORY.md`. Keep the extras of the previous level when they still fit: import them from `../level-M` instead of copying them.

## The rules

The owner has one rule: **the four columns never change**. Not started yet, In progress, Needs approval, Completed: same names, same order, same meaning. Do not hide, rename, recase, cover or reorder them, also not with CSS.

To protect the owner's data and the app:

- Change only `src/levels/level-N/` and `levels/HISTORY.md`. The checks refuse anything else.
- Import only `react`, files in your own folder, earlier levels, and `../api`. No other packages, no network requests, no links to other sites.
- Import CSS as text (`import css from './style.css?inline'`) and pass it as `css`. It then applies only while your level is in use.
- Do not call Supabase, `localStorage` or the DOM of the board. To remember something, use `useLevelState`.
- Adding, editing, moving, dragging and finishing a task must work on a computer and on a phone that is 320 px wide. Keep the scene at most 220 px high on a computer and 130 px on a phone.
- Text needs good contrast (4.5 to 1). Titles can be long, and can be in Hebrew (right to left).
- Respect `prefers-reduced-motion`. Animate only `transform` and `opacity`. No sound except through `play`.
- Write short, plain English in the app. Say nothing that shames the owner for unfinished work.

## The shape of a level

```tsx
// src/levels/level-N/index.tsx
import css from './style.css?inline';
import type { Level } from '../api';

const level: Level = { number: N, name: 'Harbor town', news: 'One sentence about what is new.', css, Scene, Overlay, CardExtra, onFinish };
export default level;
```

Only `number`, `name`, `news` and `css` are required. `src/levels/api.ts` explains each part. For styling, these classes are stable: `.app header`, `.top`, `.level`, `.bar`, `.stats`, `.stat`, `.filters`, `.chip`, `.quiet`, `.level-banner`, `.scene`, `.board`, `.column` (with `.not_started`, `.in_progress`, `.needs_approval`, `.completed`), `.card`, `.title`, `.tags`, `.review`, `.add`, `.empty`, `dialog`, `.sheet`, `.toast`.

## Steps

1. Start from the newest `main`. Create the branch `claude/level-N`.
2. Run `npm ci`, then build the level.
3. Run `npm run check-level -- N --shots <a folder outside the repository>`. It runs the tests, builds the app and uses it in a real browser. Look at every screenshot it saves. Fix what looks broken, cramped or hard to read, not only what fails.
4. Add your level to `levels/HISTORY.md`: number, name, look, new thing, neighborhood. Two or three lines.
5. Commit with a short message and push `claude/level-N`. Do not open a pull request.
6. GitHub runs the same checks and publishes the level by itself. Run `git fetch origin main` every minute for up to 10 minutes until your folder is on `main`. If it does not arrive, run the check again on the newest `main`, fix the problem and push again.

You are done when `src/levels/level-N/` is on `main`. The app then offers it with an Unlock button.

## Level 0

Level 0 is a test of this chain. If N is 0, do not design anything: make a level with the name "Chain test", the news "Test", and one line of CSS that gives the header a different border color. Skip the history. Then follow the steps.
