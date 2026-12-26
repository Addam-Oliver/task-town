import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import sql from '../supabase/migrations/0016_coins_pet_monster.sql?raw';
import { ANIMALS, GOODS, inPark, monsterName, MONSTERS, moodOf, stageOf, STAGES, tricksOf, type Animal, type Monster } from '../src/goods';
import { MonsterPicture } from '../src/MonsterPicture';
import { PetPicture, WEAR } from '../src/PetPicture';
import { petTalk } from '../src/petTalk';
import { toCelebrate, type Progress } from '../src/progress';
import { sizeOf, ThingPicture } from '../src/ThingPicture';

test('the app and the database agree on the shop', () => {
  const list = /private\.goods\(\)[\s\S]*?\$\$([\s\S]*?)\$\$;/.exec(sql)![1];
  const inDatabase = [...list.matchAll(/\('(\w+)', (\d+), '(\w+)'\)/g)].map((m) => ({ kind: m[1], price: Number(m[2]), place: m[3] }));
  expect(inDatabase).toEqual(GOODS.map(({ kind, price, place }) => ({ kind, price, place })));
  expect(new Set(GOODS.map((g) => g.name)).size).toBe(GOODS.length);
});

test('the app and the database agree on the animals and the monsters', () => {
  const animals = /kind text not null check \(kind in \(([^)]*)\)\)/.exec(sql)![1].match(/\w+/g);
  expect(animals).toEqual(Object.keys(ANIMALS));
  expect(sql).toContain(`kind between 0 and ${MONSTERS.length - 1}`);
  expect(sql).toContain(`% ${MONSTERS.length}) + ${MONSTERS.length}) % ${MONSTERS.length}`);
});

test('everything has its own drawing', () => {
  const pictures = GOODS.map((g) => (g.place === 'park' ? renderToStaticMarkup(<ThingPicture kind={g.kind} />) : WEAR[g.kind] && g.kind));
  expect(pictures.every(Boolean)).toBe(true);
  expect(new Set(pictures).size).toBe(GOODS.length);
  for (const g of GOODS.filter((g) => g.place === 'park')) expect(sizeOf(g.kind)).not.toEqual(sizeOf('unknown'));
  expect(new Set((Object.keys(ANIMALS) as Animal[]).map((kind) => renderToStaticMarkup(<PetPicture kind={kind} grown={0} />))).size).toBe(8);
  expect(new Set(MONSTERS.map((_, kind) => renderToStaticMarkup(<MonsterPicture kind={kind} mood="grumpy" />))).size).toBe(16);
  // A kind that a newer version added does not break an older page.
  expect(renderToStaticMarkup(<ThingPicture kind="spaceship" />)).toContain('<svg');
  expect(monsterName(99)).toBe('A monster');
});

test('a pet grows and learns', () => {
  expect([0, 149, 150, 1499, 1500, 99_999].map(stageOf)).toEqual([0, 0, 1, 2, 3, 4]);
  expect(tricksOf(0)).toEqual(['hop']);
  expect(tricksOf(4000)).toHaveLength(STAGES.length);
});

test('things stay inside the park', () => {
  expect(inPark(-20, 500)).toEqual({ x: 30, y: 360 });
  expect(inPark(1300.4, 3)).toEqual({ x: 1170, y: 40 });
  expect(inPark(100.6, 200.2)).toEqual({ x: 101, y: 200 });
});

const monster = (hit: number, more: Partial<Monster> = {}): Monster => ({ week: '2027-01-03', kind: 0, hp: 200, hit, last_day: '2027-01-09', coins: 90, beaten: hit >= 200, ...more });
test('the face of a monster tells how it is doing', () => {
  expect([0, 79, 80, 149, 150, 200].map((hit) => moodOf(monster(hit)))).toEqual(['grumpy', 'grumpy', 'worried', 'worried', 'dizzy', 'beaten']);
});

const day: Progress = {
  today: '2027-01-06', time_zone: 'UTC', week_start: 0, xp: 100, level: 1, freezes: 2, goal: 3, finished: 1, streak: 0, frozen_unseen: 0, lost_unseen: 0, active: 1, unlocked: 1, build_started_at: null,
  monster: monster(100), pet: { kind: 'cat', name: 'Mimi', grown: 140, wears: [] },
};
test('beating a monster and growing are celebrated once', () => {
  const beaten = { ...day, monster: monster(200) };
  expect(toCelebrate(day, beaten)).toEqual({ monster: monster(200) });
  expect(toCelebrate(beaten, beaten)).toBeNull();
  expect(toCelebrate(beaten, { ...beaten, monster: monster(0, { week: '2027-01-10' }) })).toBeNull();
  const grown = { ...day, pet: { ...day.pet!, grown: 160 } };
  expect(toCelebrate(day, grown)).toEqual({ petStage: 1 });
  expect(toCelebrate(grown, day)).toBeNull();
  expect(toCelebrate({ ...day, pet: null }, grown)).toBeNull(); // it just moved in
});

test('a pet talks about today first', () => {
  expect(petTalk({ ...day, finished: 0 }, 9)[0]).toBe('Good morning! What do we do first?');
  expect(petTalk(day, 15).slice(0, 3)).toEqual(['1 task done. More?', "2 more tasks to today's goal!", 'Laterlump looks tired!']);
  expect(petTalk({ ...day, finished: 3 }, 23)).toEqual(expect.arrayContaining(["We reached today's goal!", 'Yawn... So late already?']));
});
