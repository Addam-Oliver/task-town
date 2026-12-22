import type { ComponentType } from 'react';
import { WIDTH, type Building, type Kind } from './town';

/** What a drawing gets. It draws in a box `width` wide and 120 high, standing on the bottom edge. */
export type Drawing = {
  kind: Kind; width: number;
  /** The color of the task's category, and a darker version of it. */
  color: string; dark: string;
  /** A fixed number for this building, for small variations. */
  seed: number;
};

const INK = '#4b3767', GLASS = '#fff3b8', WOOD = '#9a6a43';
const PLAIN = ['#ffcf8a', '#f7b8a4', '#a9cdec', '#c3b5ea'];

export function darker(hex: string): string {
  const part = (i: number) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.62 + [51, 37, 79][(i - 1) / 2] * 0.18);
  return `#${[1, 3, 5].map((i) => part(i).toString(16).padStart(2, '0')).join('')}`;
}

const window_ = (x: number, y: number, w = 11, h = 13) => <rect x={x} y={y} width={w} height={h} rx="2" fill={GLASS} />;

const DRAW: Record<Kind, (d: Drawing) => React.ReactNode> = {
  flower: ({ color, dark, seed }) => [[10, 30], [21, 46], [30, 24]].slice(seed % 5 === 0 ? 1 : 0).map(([x, h], i) => (
    <g key={x}>
      <path d={`M${x} 120V${120 - h}`} stroke="#2f8f55" strokeWidth="3" />
      <path d={`M${x} ${120 - h * 0.35}q7 -9 9 -2q-3 6 -9 2`} fill="#2f8f55" />
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} r="4.6" cx={x} cy={120 - h - 5} fill={i === 1 ? color : dark} transform={`rotate(${a} ${x} ${120 - h})`} />
      ))}
      <circle cx={x} cy={120 - h} r="3.4" fill="#ffe08a" />
    </g>
  )),
  tree: ({ color, dark, seed }) => (seed % 2 ? (
    <>
      <rect x="23" y="78" width="6" height="42" fill={WOOD} />
      <circle cx="26" cy="58" r="22" fill={color} /><circle cx="14" cy="70" r="12" fill={dark} /><circle cx="37" cy="72" r="12" fill={color} />
      <circle cx="20" cy="52" r="3" fill="#fff" opacity=".6" /><circle cx="33" cy="61" r="3" fill="#fff" opacity=".6" />
    </>
  ) : (
    <>
      <rect x="23" y="98" width="6" height="22" fill={WOOD} />
      <path d="M26 30 44 66H8Z" fill={color} /><path d="M26 48 47 84H5Z" fill={dark} /><path d="M26 66 50 104H2Z" fill={color} />
    </>
  )),
  bench: ({ color, dark }) => (
    <>
      <path d="M50 120V58q0 -8 -8 -8" fill="none" stroke={INK} strokeWidth="3" /><circle cx="41" cy="54" r="5.5" fill="#ffd95a" />
      <rect x="4" y="88" width="36" height="6" rx="2" fill={dark} /><rect x="4" y="97" width="36" height="6" rx="2" fill={color} />
      <rect x="2" y="106" width="40" height="5" rx="2" fill={color} /><path d="M8 111V120M36 111V120M7 88V108M37 88V108" stroke={INK} strokeWidth="3" />
    </>
  ),
  house: ({ color, dark, seed }) => {
    const top = 62 + (seed % 3) * 7;
    return (
      <>
        {seed % 2 === 0 && <rect x="50" y={top - 26} width="8" height="22" fill={INK} />}
        <rect x="9" y={top} width="54" height={120 - top} fill={color} />
        <path d={`M2 ${top + 2} 36 ${top - 28} 70 ${top + 2}Z`} fill={dark} />
        <circle cx="36" cy={top - 9} r="5" fill={GLASS} />
        <rect x="29" y="96" width="14" height="24" rx="2" fill={INK} /><circle cx="40" cy="109" r="1.4" fill={GLASS} />
        {window_(14, top + 12)}{window_(47, top + 12)}
      </>
    );
  },
  shop: ({ color, dark, seed }) => (
    <>
      <rect x="6" y="52" width="68" height="68" fill="#fff8ec" /><rect x="3" y="45" width="74" height="9" rx="2" fill={dark} />
      {window_(16, 60, 12, 12)}{window_(34, 60, 12, 12)}{window_(52, 60, 12, 12)}
      {[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M${4 + i * 12} 78h12v10a6 6 0 0 1 -12 0Z`} fill={i % 2 ? '#fff' : color} />)}
      <rect x="12" y="96" width="32" height="18" rx="2" fill="#bfe6ff" /><rect x="52" y="97" width="15" height="23" rx="2" fill={dark} />
      <circle cx={seed % 2 ? 22 : 34} cy="109" r="5" fill={color} /><rect x="6" y="114" width="42" height="6" fill={dark} />
    </>
  ),
  clock: ({ color, dark }) => (
    <>
      <path d="M31 2 52 32H10Z" fill={dark} /><rect x="13" y="32" width="36" height="88" fill={color} />
      <rect x="9" y="66" width="44" height="6" fill={dark} />
      <circle cx="31" cy="49" r="13" fill="#fff" /><path d="M31 41V49L37 52" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
      {window_(26, 78, 10, 14)}<path d="M23 120V108a8 8 0 0 1 16 0V120Z" fill={INK} />
    </>
  ),
  bridge: ({ color, dark }) => (
    <>
      <path d="M0 108H132V120H0Z" fill="#7cc8f0" /><path d="M16 114h16M56 116h18M96 113h16" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <path d="M0 120V92Q66 56 132 92V120H112Q110 94 90 94T70 120H62Q60 94 42 94T20 120Z" fill={color} />
      <path d="M0 92Q66 56 132 92" fill="none" stroke={dark} strokeWidth="6" />
      <path d="M0 78Q66 42 132 78M4 90V77M30 81V66M66 74V60M102 81V66M128 90V77" fill="none" stroke={dark} strokeWidth="3" />
    </>
  ),
  windmill: ({ color, dark }) => (
    <>
      <path d="M28 52H56L64 120H20Z" fill={color} /><path d="M26 54Q42 26 58 54Z" fill={dark} />
      {window_(37, 72, 10, 12)}<path d="M35 120V107a7 7 0 0 1 14 0V120Z" fill={INK} />
      {[20, 110, 200, 290].map((a) => (
        <g key={a} transform={`rotate(${a} 42 48)`}><path d="M42 48V8" stroke={INK} strokeWidth="2.6" /><rect x="43" y="9" width="11" height="28" fill="#fff" stroke={INK} strokeWidth="1.6" /></g>
      ))}
      <circle cx="42" cy="48" r="4" fill={INK} />
    </>
  ),
  castle: ({ color, dark }) => (
    <>
      <path d="M52 16V-0M52 2l15 5l-15 6" fill={color} stroke={dark} strokeWidth="2.4" />
      <path d="M34 120V34h7v6h7v-6h8v6h7v-6h7V120Z" fill={dark} />
      <path d="M8 120V62h7v6h6v-6h7v6h48v-6h7v6h6v-6h7V120Z" fill={color} />
      <path d="M43 120V102a9 9 0 0 1 18 0V120Z" fill={INK} />
      {window_(47, 48, 10, 14)}{window_(17, 80, 8, 12)}{window_(79, 80, 8, 12)}
    </>
  ),
};

const DefaultDrawing = (d: Drawing) => <>{DRAW[d.kind](d)}</>;

export function BuildingPicture({ building, color, Draw = DefaultDrawing }: { building: Building; color?: string; Draw?: ComponentType<Drawing> }) {
  const { kind, seed } = building;
  const main = color ?? PLAIN[seed % PLAIN.length];
  const width = WIDTH[kind];
  return (
    <svg width={width} height="120" viewBox={`0 0 ${width} 120`} aria-hidden="true">
      <Draw kind={kind} width={width} color={main} dark={darker(main)} seed={seed} />
    </svg>
  );
}

/** The land behind the first neighborhood. */
export const Hills = () => (
  <svg viewBox="0 0 1200 150" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <rect width="1200" height="150" fill="#cdeefe" />
    <g fill="#fff"><ellipse cx="330" cy="34" rx="46" ry="13" /><ellipse cx="360" cy="25" rx="26" ry="14" /><ellipse cx="860" cy="42" rx="52" ry="13" /><ellipse cx="832" cy="32" rx="28" ry="14" /></g>
    <path d="M0 112Q150 58 330 104T690 92T1010 98T1200 84V150H0Z" fill="#a5e3b3" />
  </svg>
);
