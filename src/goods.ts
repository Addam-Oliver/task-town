/** What the shop sells. The database has the same prices (`private.goods`), a test compares them. */
export type Place = 'park' | 'head' | 'eyes' | 'neck';
export type Good = { kind: string; name: string; price: number; place: Place };

const list = (place: Place, goods: [kind: string, name: string, price: number][]): Good[] => goods.map(([kind, name, price]) => ({ kind, name, price, place }));
export const GOODS: Good[] = [
  ...list('park', [
    ['flowers', 'Flower bed', 40], ['bush', 'Berry bush', 40], ['mushrooms', 'Mushrooms', 50], ['fence', 'Fence', 50],
    ['mailbox', 'Mailbox', 70], ['lantern', 'Lantern', 80], ['gnome', 'Garden gnome', 90], ['picnic', 'Picnic table', 100],
    ['campfire', 'Campfire', 110], ['appletree', 'Apple tree', 120], ['balloons', 'Balloons', 130], ['snowman', 'Snowman', 140],
    ['blossom', 'Blossom tree', 150], ['lights', 'Party lights', 160], ['pond', 'Duck pond', 200], ['swing', 'Swing', 220],
    ['tent', 'Tent', 240], ['slide', 'Slide', 280], ['fountain', 'Fountain', 400], ['statue', 'Golden star', 500],
    ['treehouse', 'Tree house', 700], ['carousel', 'Carousel', 1000], ['wheel', 'Ferris wheel', 1300], ['airballoon', 'Hot-air balloon', 1600],
    ['rainbow', 'Rainbow', 2000], ['rocket', 'Rocket', 2500],
  ]),
  ...list('head', [['partyhat', 'Party hat', 80], ['cap', 'Cap', 100], ['flowercrown', 'Flower crown', 140], ['wizardhat', 'Wizard hat', 300], ['crown', 'Crown', 900]]),
  ...list('eyes', [['glasses', 'Glasses', 100], ['sunglasses', 'Sunglasses', 180], ['starglasses', 'Star glasses', 260]]),
  ...list('neck', [['bowtie', 'Bow tie', 80], ['scarf', 'Scarf', 120], ['medal', 'Medal', 350], ['cape', 'Cape', 600]]),
];
const byKind = new Map(GOODS.map((g) => [g.kind, g]));
export const findGood = (kind: string) => byKind.get(kind);

/** Something you bought. In the box, it has no place yet. */
export type Thing = { id: string; kind: string; price: number; x: number | null; y: number | null; flipped: boolean; worn: boolean };

/** The park: things stand on their lower edge, and what stands lower is in front. */
export const PARK = { width: 1200, height: 360, top: 40, side: 30 };
export const inPark = (x: number, y: number) => ({
  x: Math.round(Math.min(PARK.width - PARK.side, Math.max(PARK.side, x))), y: Math.round(Math.min(PARK.height, Math.max(PARK.top, y))),
});

export type Animal = 'cat' | 'dog' | 'bunny' | 'fox' | 'panda' | 'penguin' | 'dragon' | 'unicorn';
export const ANIMALS: Record<Animal, string> = {
  cat: 'Cat', dog: 'Dog', bunny: 'Bunny', fox: 'Fox', panda: 'Panda', penguin: 'Penguin', dragon: 'Dragon', unicorn: 'Unicorn',
};
export type Pet = { kind: Animal; name: string; grown: number; wears: string[] };

/** How a pet grows. `from` is the XP you earned since it moved in. */
export const STAGES = [
  { name: 'Baby', from: 0, trick: 'hop' }, { name: 'Little', from: 150, trick: 'spin' }, { name: 'Big', from: 600, trick: 'flip' },
  { name: 'Grown-up', from: 1500, trick: 'dance' }, { name: 'Legendary', from: 4000, trick: 'fly' },
] as const;
export const stageOf = (grown: number) => Math.max(0, STAGES.filter((s) => grown >= s.from).length - 1);
export type Trick = (typeof STAGES)[number]['trick'];
/** It learns one more trick every time it grows. */
export const tricksOf = (grown: number): Trick[] => STAGES.slice(0, stageOf(grown) + 1).map((s) => s.trick);

/** This week's monster. `hit` is what you already took, out of `hp`. */
export type Monster = { week: string; kind: number; hp: number; hit: number; last_day: string; coins: number; beaten: boolean };
export const MONSTERS = [
  'Laterlump', 'Snoozosaurus', 'Couch Yeti', 'Count Clutter', 'Grumblepuff', 'Professor Tomorrow', 'Dusty Dora', 'The Tangler',
  'Yawnbeard', 'Sir Spillalot', 'Mumblemoss', 'Sockeater', 'Captain Cobweb', 'Wobblegob', 'Doodlefang', 'Lady Lazybones',
];
export const monsterName = (kind: number) => MONSTERS[kind] ?? 'A monster';
export type Mood = 'grumpy' | 'worried' | 'dizzy' | 'beaten';
export function moodOf({ hp, hit, beaten }: Pick<Monster, 'hp' | 'hit' | 'beaten'>): Mood {
  return beaten ? 'beaten' : hit >= hp * 0.75 ? 'dizzy' : hit >= hp * 0.4 ? 'worried' : 'grumpy';
}
