import type { ReactNode } from 'react';
import type { Mood } from './goods';

const INK = '#33254f';
type Shape = 'blob' | 'tall' | 'fur' | 'ghost' | 'square' | 'pear';
type Look = { shape: Shape; main: string; dark: string; light: string; eyes: 1 | 2 | 3; top: Top; extra?: ReactNode };
type Top = 'horns' | 'ears' | 'antennas' | 'spikes' | 'tuft' | 'hat' | 'bow';

const SHAPES: Record<Shape, string> = {
  blob: 'M20 132Q8 40 80 36T140 132Q132 146 116 138 100 148 80 140 60 148 44 138 28 146 20 132Z',
  tall: 'M38 140V70Q38 28 80 28T122 70V140Q101 148 80 142 59 148 38 140Z',
  fur: 'M22 136l8-14-14-4 12-14-13-8 14-10-9-12 16-4-3-14 15 3 3-15 13 8 8-13 8 12 13-8 5 14 15-3-2 14 16 5-9 11 14 10-13 9 12 14-14 4 8 14Q80 150 22 136Z',
  ghost: 'M24 142V86Q24 32 80 32T136 86V142L122 128 108 142 94 128 80 142 66 128 52 142 38 128Z',
  square: 'M22 60Q22 38 44 38H116Q138 38 138 60V122Q138 142 116 142H44Q22 142 22 122Z',
  pear: 'M80 30Q112 30 112 62 112 78 128 96 146 142 80 142T32 96Q48 78 48 62 48 30 80 30Z',
};
const TOPS: Record<Top, (l: Look) => ReactNode> = {
  horns: () => <><path d="M46 52Q26 40 30 16 48 24 60 40ZM114 52Q134 40 130 16 112 24 100 40Z" fill="#fff3d6" stroke={INK} strokeWidth="2.500" /></>,
  ears: (l) => <><ellipse cx="34" cy="42" rx="15" ry="21" fill={l.main} transform="rotate(-24 34 42)" /><ellipse cx="126" cy="42" rx="15" ry="21" fill={l.main} transform="rotate(24 126 42)" /><ellipse cx="35" cy="43" rx="7" ry="12" fill={l.light} transform="rotate(-24 35 43)" /><ellipse cx="125" cy="43" rx="7" ry="12" fill={l.light} transform="rotate(24 125 43)" /></>,
  antennas: (l) => <><path d="M62 42Q56 18 40 14M98 42q6-24 22-28" fill="none" stroke={l.dark} strokeWidth="5" strokeLinecap="round" /><circle cx="38" cy="13" r="8" fill={l.light} stroke={l.dark} strokeWidth="3" /><circle cx="122" cy="13" r="8" fill={l.light} stroke={l.dark} strokeWidth="3" /></>,
  spikes: (l) => <path d="M44 48 46 22l14 14L66 12l14 18L94 12l6 24 14-14 2 26Z" fill={l.dark} />,
  tuft: (l) => <path d="M66 38Q58 16 72 8q0 12 8 14 0-14 14-18-4 14 4 22 6-4 12-2-8 6-14 16Z" fill={l.dark} />,
  hat: () => <><path d="M46 40h68v8H46Z" fill={INK} /><path d="M58 8h44v34H58Z" fill={INK} /><path d="M58 30h44v7H58Z" fill="#e8415c" /></>,
  bow: () => <><path d="M80 32 54 18v28ZM80 32l26-14v28Z" fill="#ff6b9a" stroke="#c22f63" strokeWidth="2.500" strokeLinejoin="round" /><circle cx="80" cy="32" r="6" fill="#c22f63" /></>,
};

const spots = (c: string) => <g fill={c} opacity=".7"><circle cx="46" cy="116" r="8" /><circle cx="62" cy="128" r="5" /><circle cx="116" cy="112" r="7" /></g>;
const stripes = (c: string) => <path d="M30 108q10-6 18 0M112 108q10-6 18 0M32 122q8-5 15 0M113 122q8-5 15 0" fill="none" stroke={c} strokeWidth="5" strokeLinecap="round" />;
const LOOKS: Look[] = [
  { shape: 'blob', main: '#8f7ae6', dark: '#5f49bd', light: '#d6cbff', eyes: 2, top: 'horns', extra: spots('#6d56cc') },
  { shape: 'pear', main: '#6cc48e', dark: '#35875a', light: '#c9f2d6', eyes: 2, top: 'spikes', extra: stripes('#35875a') },
  { shape: 'fur', main: '#a9d8f0', dark: '#4d93b8', light: '#e8f7ff', eyes: 2, top: 'horns' },
  { shape: 'tall', main: '#d98fc0', dark: '#96477c', light: '#ffd9ef', eyes: 1, top: 'hat' },
  { shape: 'fur', main: '#ffb066', dark: '#c26a17', light: '#ffe3c2', eyes: 2, top: 'ears' },
  { shape: 'square', main: '#7fb5f0', dark: '#3a6fae', light: '#d6e9ff', eyes: 2, top: 'hat', extra: <path d="M34 112h20M34 122h14M112 112h16" stroke="#3a6fae" strokeWidth="4" strokeLinecap="round" /> },
  { shape: 'blob', main: '#cdbfa6', dark: '#85745a', light: '#f3ead8', eyes: 3, top: 'bow', extra: spots('#a89878') },
  { shape: 'fur', main: '#f08aa0', dark: '#b03d58', light: '#ffd9e1', eyes: 3, top: 'antennas' },
  { shape: 'pear', main: '#b7a3e8', dark: '#6d55ab', light: '#ece4ff', eyes: 2, top: 'tuft', extra: <path d="M52 100q28 44 56 0-4 40-28 44-24-4-28-44Z" fill="#fff3e0" /> },
  { shape: 'square', main: '#5fc7c0', dark: '#1f7d77', light: '#cdf5f1', eyes: 1, top: 'spikes' },
  { shape: 'ghost', main: '#8ab868', dark: '#4d7a30', light: '#dcefc8', eyes: 2, top: 'tuft', extra: spots('#5f8f3f') },
  { shape: 'blob', main: '#f2c14e', dark: '#a87708', light: '#fff0c4', eyes: 1, top: 'ears', extra: stripes('#c9940f') },
  { shape: 'ghost', main: '#c9c3dc', dark: '#6f6790', light: '#f1eefa', eyes: 2, top: 'hat', extra: <path d="M26 74 46 60M24 90l30-14M30 60l14 28" stroke="#fff" strokeWidth="2.500" /> },
  { shape: 'tall', main: '#ff8f6b', dark: '#b8431f', light: '#ffdccf', eyes: 3, top: 'antennas', extra: spots('#d9613a') },
  { shape: 'square', main: '#b48be8', dark: '#6b3fa8', light: '#eadcff', eyes: 2, top: 'horns', extra: <path d="M36 114l10-8 6 12 10-8M108 118l8-12 8 10" fill="none" stroke="#6b3fa8" strokeWidth="4" strokeLinejoin="round" /> },
  { shape: 'pear', main: '#f29ac0', dark: '#a8406e', light: '#ffe0ee', eyes: 2, top: 'bow', extra: spots('#d9699a') },
];
const EYES: Record<1 | 2 | 3, [x: number, y: number, r: number][]> = {
  1: [[80, 76, 21]], 2: [[61, 76, 14.500], [99, 76, 14.500]], 3: [[52, 80, 11.500], [80, 68, 13.500], [108, 80, 11.500]],
};

/** A monster of the week. Its face shows how much is left of it. */
export function MonsterPicture({ kind, mood, size = 160 }: { kind: number; mood: Mood; size?: number }) {
  const look = LOOKS[kind] ?? LOOKS[0];
  const out = mood === 'beaten';
  return (
    <svg className="monster-picture" width={size} height={size} viewBox="0 0 160 160" aria-hidden="true">
      <ellipse cx="80" cy="150" rx="58" ry="6" fill="#33254f" opacity=".15" />
      <path d={out ? 'M30 112Q8 122 10 142M130 112q22 10 20 30' : mood === 'grumpy' ? 'M30 104Q4 96 10 72M130 104q26-8 20-32' : 'M30 108Q8 108 6 126M130 108q22 0 24 18'} fill="none" stroke={look.dark} strokeWidth="11" strokeLinecap="round" />
      <path d="M52 138v12M108 138v12" stroke={look.dark} strokeWidth="13" strokeLinecap="round" />
      {TOPS[look.top](look)}
      <path d={SHAPES[look.shape]} fill={look.main} stroke={look.dark} strokeWidth="3" strokeLinejoin="round" />
      {look.extra}
      {EYES[look.eyes].map(([x, y, r]) => (out
        ? <path key={x} d={`M${x - r * 0.6} ${y - r * 0.6}l${r * 1.2} ${r * 1.2}m0 ${-r * 1.2}l${-r * 1.2} ${r * 1.2}`} stroke={INK} strokeWidth="5" strokeLinecap="round" />
        : <g key={x}>
            <circle cx={x} cy={y} r={r} fill="#fff" stroke={look.dark} strokeWidth="2.500" />
            {mood === 'dizzy'
              ? <path d={`M${x} ${y}q${r * 0.3} ${-r * 0.3} 0 ${-r * 0.35}q${-r * 0.55} 0 ${-r * 0.5} ${r * 0.45}q${r * 0.1} ${r * 0.55} ${r * 0.65} ${r * 0.4}q${r * 0.6} ${-r * 0.3} ${r * 0.4} ${-r * 0.9}`} fill="none" stroke={INK} strokeWidth="2.600" strokeLinecap="round" />
              : <><circle cx={x} cy={y + (mood === 'worried' ? -r * 0.15 : r * 0.1)} r={r * 0.45} fill={INK} /><circle cx={x + r * 0.16} cy={y - r * 0.1} r={r * 0.15} fill="#fff" /></>}
          </g>))}
      {mood === 'grumpy' && <path d="M44 58 70 65M116 58 90 65" stroke={INK} strokeWidth="6" strokeLinecap="round" />}
      {mood === 'worried' && <><path d="M46 63 66 55M114 63 94 55" stroke={INK} strokeWidth="5" strokeLinecap="round" /><path d="M128 62q9 13 0 17-9-4 0-17Z" fill="#7cc8f0" /></>}
      {mood === 'grumpy' ? <><path d="M56 108Q80 98 104 108 100 124 80 124T56 108Z" fill={INK} /><path d="m62 106 5 8 5-10ZM98 106l-5 8-5-10Z" fill="#fff" /></>
        : mood === 'worried' ? <path d="M62 114q6-8 12 0t12 0 12 0" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
          : mood === 'dizzy' ? <><ellipse cx="80" cy="112" rx="11" ry="9" fill={INK} /><path d="M80 114h9v10q0 5-4.500 5t-4.500-5Z" fill="#ff8fa3" /></>
            : <path d="M62 112q18 14 36 0" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />}
      {(out || mood === 'dizzy') && <g fill="#ffd34d" stroke="#e0a100" strokeWidth="1.500">{[[34, 24], [80, 6], [126, 24]].map(([x, y]) => <path key={x} d={`m${x} ${y - 8} 2.500 5.500 6 .7-4.500 4 1.200 6-5.200-3-5.200 3 1.200-6-4.500-4 6-.7Z`} />)}</g>}
      {out && <path d="M128 142V108h26l-6 8 6 8h-22" fill="#fff" stroke={INK} strokeWidth="3" strokeLinejoin="round" />}
    </svg>
  );
}
