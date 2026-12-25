import type { Task } from '../api';

export type Species = { id: string; name: string; size: Task['size']; art: () => React.ReactNode };

const INK = '#0c2b45';
const eye = (x: number, y: number) => <><circle cx={x} cy={y} r="4" fill="#fff" /><circle cx={x + 1} cy={y} r="2.2" fill={INK} /></>;

export const SPECIES: Species[] = [
  { id: 'minnow', name: 'Minnow', size: 'small', art: () => <>
    <path d="M44 30 58 19V41Z" fill="#2f7fc4" /><ellipse cx="29" cy="30" rx="20" ry="11" fill="#56b6e8" />{eye(17, 28)}</> },
  { id: 'shrimp', name: 'Shrimp', size: 'small', art: () => <>
    <path d="M14 26C24 8 52 14 50 34C49 46 36 50 30 44C40 42 40 28 30 28Q22 30 14 26Z" fill="#ff8a70" />
    <path d="M14 26Q8 14 2 14M15 24Q14 8 8 4" fill="none" stroke="#d9573d" strokeWidth="2" />{eye(21, 22)}</> },
  { id: 'snail', name: 'Sea snail', size: 'small', art: () => <>
    <path d="M6 48Q6 36 14 36L48 44V48Z" fill="#ffcf8a" /><circle cx="36" cy="30" r="18" fill="#b77ad6" />
    <path d="M36 30a4 4 0 1 1 4 4a9 9 0 1 1 -9-12a14 14 0 0 1 16 16" fill="none" stroke="#fff" strokeWidth="2.5" />
    <path d="M10 38 8 24" stroke="#c98d3f" strokeWidth="2.5" />{eye(8, 22)}</> },
  { id: 'starfish', name: 'Starfish', size: 'small', art: () => <>
    <path d="M30 4 37 22 57 23 41 36 47 55 30 44 13 55 19 36 3 23 23 22Z" fill="#ffb02e" stroke="#ffb02e" strokeWidth="4" strokeLinejoin="round" />{eye(24, 30)}{eye(36, 30)}</> },
  { id: 'clownfish', name: 'Clownfish', size: 'small', art: () => <>
    <path d="M42 30 58 17V43Z" fill="#e8611c" /><ellipse cx="28" cy="30" rx="22" ry="15" fill="#ff7a2e" />
    <path d="M24 16q8 14 0 28M39 20q6 10 0 20" fill="none" stroke="#fff" strokeWidth="5" />{eye(15, 27)}</> },
  { id: 'puffer', name: 'Pufferfish', size: 'medium', art: () => <>
    <path d="M30 4v8M30 48v8M4 30h8M48 30h8M11 11l6 6M49 11l-6 6M11 49l6-6M49 49l-6-6" stroke="#b98a12" strokeWidth="3" strokeLinecap="round" />
    <circle cx="30" cy="30" r="20" fill="#ffd54a" />{eye(22, 25)}{eye(38, 25)}<ellipse cx="30" cy="38" rx="5" ry="4" fill="#c4572f" /></> },
  { id: 'seahorse', name: 'Seahorse', size: 'medium', art: () => <>
    <path d="M14 18 28 10Q46 8 42 28Q38 38 40 44Q42 56 30 54Q22 52 28 46Q30 50 33 48Q24 40 30 28Q30 22 26 21Z" fill="#20b7a2" />
    <path d="M42 26q12 2 6 14l-9-4Z" fill="#8ee3d3" />{eye(31, 17)}</> },
  { id: 'crab', name: 'Crab', size: 'medium', art: () => <>
    <path d="M14 42 6 52M22 46l-4 10M46 42l8 10M38 46l4 10M15 30 8 18M45 30l7-12" stroke="#c9372c" strokeWidth="4" strokeLinecap="round" />
    <circle cx="8" cy="14" r="8" fill="#f0564a" /><circle cx="52" cy="14" r="8" fill="#f0564a" /><ellipse cx="30" cy="38" rx="20" ry="13" fill="#f0564a" />{eye(23, 34)}{eye(37, 34)}</> },
  { id: 'jelly', name: 'Jellyfish', size: 'medium', art: () => <>
    <path d="M16 30q-5 10 1 24M26 30q5 12 0 26M36 30q-5 12 0 26M45 30q5 10-1 24" fill="none" stroke="#d65aa0" strokeWidth="3" strokeLinecap="round" />
    <path d="M7 32Q8 5 30 5T53 32Q30 40 7 32Z" fill="#ff8cc6" />{eye(22, 22)}{eye(38, 22)}</> },
  { id: 'turtle', name: 'Sea turtle', size: 'large', art: () => <>
    <path d="M18 36 4 50 22 46M42 36 56 50 38 46" fill="#6cbb5a" /><circle cx="50" cy="27" r="9" fill="#8fd47a" />
    <path d="M6 40Q8 10 28 12T48 40Z" fill="#2e8b57" /><path d="M18 24h18l6 12H12Z" fill="#7fc98f" />{eye(52, 25)}</> },
  { id: 'octopus', name: 'Octopus', size: 'large', art: () => <>
    <path d="M16 34Q14 50 4 48M24 38Q24 56 14 55M36 38Q36 56 46 55M44 34Q46 50 56 48M30 38v17" fill="none" stroke="#8256d0" strokeWidth="6" strokeLinecap="round" />
    <ellipse cx="30" cy="23" rx="21" ry="20" fill="#9b6ee8" />{eye(22, 25)}{eye(38, 25)}<path d="M25 34q5 4 10 0" fill="none" stroke={INK} strokeWidth="2" /></> },
  { id: 'whale', name: 'Whale', size: 'large', art: () => <>
    <path d="M44 34Q50 30 50 20L44 12Q52 12 54 18Q56 12 60 14L54 24Q56 44 42 48Z" fill="#2f66b8" />
    <path d="M3 36Q4 18 25 18T48 38Q46 50 26 50T3 36Z" fill="#3f7fd6" /><path d="M5 40Q24 46 44 42Q38 50 26 50T5 40Z" fill="#cfe4ff" />
    <path d="M22 16q-2-10-10-8M22 16q2-10 10-8" fill="none" stroke="#56b6e8" strokeWidth="3" strokeLinecap="round" />{eye(14, 32)}</> },
];

/** The same task always hides the same creature. Bigger tasks hide rarer ones. */
export function creatureOf(task: Pick<Task, 'id' | 'size'>): Species {
  let h = 7;
  for (const c of task.id) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
  const pool = SPECIES.filter((s) => s.size === task.size);
  return pool[((h ^ (h >>> 11)) >>> 0) % pool.length];
}

export const Creature = ({ species, size, shadow }: { species: Species; size: number; shadow?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 60 60" aria-hidden="true" style={shadow ? { filter: 'brightness(0)', opacity: 0.22 } : undefined}>
    {species.art()}
  </svg>
);
