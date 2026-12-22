import type { Level } from './api';

const found = import.meta.glob<Level>('./level-*/index.tsx', { eager: true, import: 'default' });

/** Every level this version of the app contains. Level 1 is the app itself. */
export const LEVELS = new Map(Object.values(found).map((l) => [l.number, l] as const));
