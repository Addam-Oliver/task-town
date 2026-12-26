import type { ReactNode } from 'react';
import { stageOf, type Animal } from './goods';

const INK = '#3b2a52', GOLD = '#ffc93c', RED = '#ff7a59', BLUE = '#4f9be0';
type Look = { main: string; light: string; dark: string; ears: ReactNode; tail: ReactNode; face?: ReactNode; front?: ReactNode; feet?: string };

/** Both sides of the head: what is drawn on the left is mirrored to the right. */
const both = (part: ReactNode) => <>{part}<g transform="matrix(-1 0 0 1 120 0)">{part}</g></>;
const nose = (color: string) => <path d="M56 57h8q0 5-4 6-4-1-4-6Z" fill={color} />;
const smile = <path d="M60 62v3m-7 0q3.500 5 7 0 3.500 5 7 0" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />;

const LOOKS: Record<Animal, Look> = {
  cat: {
    main: '#f7a653', light: '#ffe3c2', dark: '#d97b27',
    ears: both(<><path d="M31 36 32 10 54 24Z" fill="#f7a653" /><path d="M36 31 36.500 17 48 25Z" fill="#ffb3c1" /></>),
    tail: <path d="M82 102q24 0 22-22-1-12-9-10" fill="none" stroke="#d97b27" strokeWidth="9" strokeLinecap="round" />,
    face: <>{nose('#e8617b')}{smile}<path d="M54 21v9M60 19v11M66 21v9" stroke="#d97b27" strokeWidth="3.400" strokeLinecap="round" />{both(<path d="M37 57 24 54M37 61 24 63" stroke={INK} strokeWidth="1.500" strokeLinecap="round" />)}</>,
  },
  dog: {
    main: '#c98f5a', light: '#ffeeda', dark: '#8a5a33',
    ears: both(<path d="M38 24Q20 22 21 46q1 16 9 15 9-2 9-25Z" fill="#8a5a33" />),
    tail: <path d="M84 98q16-4 18-22" fill="none" stroke="#8a5a33" strokeWidth="9" strokeLinecap="round" />,
    face: <><ellipse cx="60" cy="61" rx="14" ry="10.500" fill="#ffeeda" /><ellipse cx="71" cy="46" rx="10" ry="11" fill="#ffeeda" /><path d="M54 54h12q0 7-6 8-6-1-6-8Z" fill={INK} /><path d="M60 61v3m-6 0q3 4 6 0 3 4 6 0" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" /><path d="M58 67h6q0 7-3 7t-3-7Z" fill="#ff8fa3" /></>,
  },
  bunny: {
    main: '#d8cdf0', light: '#fff', dark: '#b3a3d9',
    ears: both(<g transform="rotate(-9 46 26)"><ellipse cx="46" cy="6" rx="9.500" ry="25" fill="#d8cdf0" /><ellipse cx="46" cy="8" rx="4.500" ry="18" fill="#ffb3c1" /></g>),
    tail: <circle cx="86" cy="98" r="9" fill="#fff" />,
    face: <>{nose('#ff8fa3')}{smile}<path d="M57 67h6v5h-6Z" fill="#fff" stroke="#cfc4e6" /></>,
  },
  fox: {
    main: '#f0743a', light: '#fff6ec', dark: '#b84a1b',
    ears: both(<><path d="M28 38 27 7 55 25Z" fill="#f0743a" /><path d="M27.500 20 27 7 38 14Z" fill={INK} /></>),
    tail: <><path d="M80 104q34 2 27-32-2-10-9-8-13 5-12 20 0 8-8 9Z" fill="#f0743a" /><path d="M108 78q-1-21-10-14-7 5-9 11 9-3 19 3Z" fill="#fff6ec" /></>,
    face: <><path d="M31 48q8 26 29 26t29-26q-15 2-29 14Q46 50 31 48Z" fill="#fff6ec" />{nose(INK)}{smile}</>,
  },
  panda: {
    main: '#fff', light: '#fff', dark: '#3f3a4d', feet: '#3f3a4d',
    ears: both(<circle cx="35" cy="22" r="11" fill="#3f3a4d" />), tail: null,
    face: <>{both(<ellipse cx="47.500" cy="48" rx="9" ry="10.500" fill="#3f3a4d" transform="rotate(24 47.500 48)" />)}{nose('#3f3a4d')}{smile}</>,
  },
  penguin: {
    main: '#3f5170', light: '#fff', dark: '#2b3a54', feet: '#ff9f40',
    ears: <path d="M60 18q-6-9 2-12M60 18q2-8 10-8" fill="none" stroke="#2b3a54" strokeWidth="4" strokeLinecap="round" />, tail: null,
    face: <><path d="M60 32q-8-9-18-3-10 8-7 22 5 21 25 21t25-21q3-14-7-22-10-6-18 3Z" fill="#fff" /><path d="M51 55q9-6 18 0-4 9-9 9t-9-9Z" fill="#ff9f40" /></>,
  },
  dragon: {
    main: '#4fbf8b', light: '#e4f7c8', dark: '#2a8a60',
    ears: <>{both(<path d="M38 26Q30 14 34 3q10 7 14 17Z" fill="#ffe08a" />)}<path d="M52 18l8-13 8 13Z" fill="#ff9f66" /></>,
    tail: <><path d="M80 104q26 2 28-20" fill="none" stroke="#4fbf8b" strokeWidth="11" strokeLinecap="round" /><path d="M108 88 97 74l12-14 10 16Z" fill="#ff9f66" />{both(<path d="M40 80Q18 78 10 58q12 0 16 6 0-8-4-14 18 4 22 22Z" fill="#ff9f66" />)}</>,
    face: <><ellipse cx="60" cy="61" rx="16" ry="10" fill="#e4f7c8" /><circle cx="54" cy="58" r="1.800" fill={INK} /><circle cx="66" cy="58" r="1.800" fill={INK} /><path d="M52 64q8 6 16 0" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" /><path d="m55 66 2 4 2-3Z" fill="#fff" /></>,
  },
  unicorn: {
    main: '#fff', light: '#fdf0ff', dark: '#c9b4ef', feet: '#c9b4ef',
    ears: <>{both(<path d="M34 32 32 13 47 23Z" fill="#fff" stroke="#e6dcf7" />)}<path d="M54 20 60-8l6 28Z" fill={GOLD} /><path d="m56 10 7-4M55 17l10-6" stroke="#e0a100" strokeWidth="2" /></>,
    tail: <><path d="M80 98q26 4 26-24" fill="none" stroke="#ff8fc0" strokeWidth="8" strokeLinecap="round" /><path d="M80 103q32 4 34-22" fill="none" stroke="#8fc7ff" strokeWidth="6" strokeLinecap="round" /></>,
    face: <><path d="M38 24q14-12 26-3-6 14-22 13-12 4-13 22-12-18 9-32Z" fill="#ff8fc0" /><path d="M66 21q14-4 19 8 6 12 4 27-6-16-16-20-8-5-7-15Z" fill="#8fc7ff" /><circle cx="56" cy="60" r="1.500" fill={INK} /><circle cx="64" cy="60" r="1.500" fill={INK} /><path d="M54 65q6 5 12 0" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" /></>,
  },
};

/** What a pet can wear, drawn on a head around (60, 46) and a neck at y = 74. The cape goes behind it. */
export const WEAR: Record<string, ReactNode> = {
  partyhat: <><path d="M44 24 62-10 77 22Q60 30 44 24Z" fill="#7a5cf0" /><path d="m51 12 14 7M57 1l11 6" stroke={GOLD} strokeWidth="4" /><circle cx="62" cy="-10" r="5" fill={RED} /></>,
  cap: <><path d="M35 27Q35 4 60 4t25 23Z" fill={BLUE} /><path d="M58 21h38q2 9-8 9H56Z" fill="#2f73b5" /><circle cx="60" cy="5" r="3.500" fill="#2f73b5" /></>,
  flowercrown: <><path d="M34 25q26-16 52 0" fill="none" stroke="#35b36b" strokeWidth="5" />{[[36, 24, '#ff8fb3'], [48, 18, '#ffe08a'], [60, 15, '#a48bf5'], [72, 18, '#ff7a59'], [84, 24, '#8fc7ff']].map(([x, y, c]) => <g key={x}><circle cx={x} cy={y} r="6" fill={String(c)} /><circle cx={x} cy={y} r="2.200" fill="#fff" /></g>)}</>,
  wizardhat: <><ellipse cx="60" cy="24" rx="36" ry="7" fill="#3b2a86" /><path d="M38 23Q52 4 50-14 74-18 82 23Q60 30 38 23Z" fill="#5a43c9" /><path d="m57 0 2 4 5 .6-3.600 3.200 1 4.600-4.400-2.200-4.400 2.200 1-4.600L50 4.600l5-.6ZM71 10a5 5 0 1 0 4 7 5 5 0 0 1-4-7Z" fill="#ffe08a" /></>,
  crown: <><path d="M38 24 34 0l14 11L60-6l12 17L86 0l-4 24Q60 30 38 24Z" fill={GOLD} stroke="#e0a100" strokeWidth="2" strokeLinejoin="round" /><circle cx="60" cy="16" r="4" fill="#e8415c" /><circle cx="47" cy="17" r="3" fill={BLUE} /><circle cx="73" cy="17" r="3" fill={BLUE} /></>,
  glasses: <g fill="#fff" fillOpacity=".35" stroke={INK} strokeWidth="3"><circle cx="48" cy="46" r="10" /><circle cx="72" cy="46" r="10" /><path d="M58 46h4M38 44l-7-3M82 44l7-3" fill="none" /></g>,
  sunglasses: <><path d="M36 39h22v6q0 11-11 11T36 45ZM62 39h22v6q0 11-11 11T62 45Z" fill="#241a35" /><path d="M31 41h58" stroke="#241a35" strokeWidth="4" /><path d="m41 43 5 6M67 43l5 6" stroke="#fff" strokeWidth="2" opacity=".7" strokeLinecap="round" /></>,
  starglasses: <>{[48, 72].map((x) => <path key={x} d={`m${x} 33 4 8.500 9.300 1.100-6.900 6.300 1.800 9.200-8.200-4.600-8.200 4.600 1.800-9.200-6.900-6.300 9.300-1.100Z`} fill="#ff6b9a" stroke={INK} strokeWidth="2" strokeLinejoin="round" />)}</>,
  bowtie: <path d="m60 78-15-8v16ZM60 78l15-8v16Z" fill="#e8415c" stroke="#a82339" strokeWidth="2" strokeLinejoin="round" />,
  scarf: <><path d="M37 69q23 13 46 0v10q-23 12-46 0Z" fill={BLUE} /><path d="M68 78h12l3 22H70Z" fill="#2f73b5" /><path d="M46 74v9M56 77v9M70 88h12" stroke="#fff" strokeWidth="3" /></>,
  medal: <><path d="M46 70 60 92 74 70" fill="none" stroke={RED} strokeWidth="5" /><circle cx="60" cy="95" r="9" fill={GOLD} stroke="#e0a100" strokeWidth="2.500" /><path d="m60 89 1.800 3.700 4 .5-3 2.700.8 4-3.600-2-3.600 2 .8-4-3-2.700 4-.5Z" fill="#fff" /></>,
  cape: <><path d="M38 71q22 12 44 0l3 8q-25 13-50 0Z" fill="#e8415c" /><circle cx="60" cy="80" r="5" fill={GOLD} /></>,
};
const CapeBack = <path d="M40 70h40q22 24 26 44-24 8-46 4-22 4-46-4 4-20 26-44Z" fill="#b3263a" />;

export const SCALE = [0.62, 0.74, 0.86, 0.95, 1];

/** Your pet, standing on the lower edge. It gets bigger with every stage. */
export function PetPicture({ kind, grown, wears = [], size = 120, asleep }: { kind: Animal; grown: number; wears?: string[]; size?: number; asleep?: boolean }) {
  const look = LOOKS[kind] ?? LOOKS.cat;
  const stage = stageOf(grown);
  const has = (w: string) => wears.includes(w);
  const eye = asleep
    ? <path d="M42 47q6 5 12 0" fill="none" stroke={kind === 'panda' ? '#fff' : INK} strokeWidth="2.600" strokeLinecap="round" />
    : <><circle cx="48" cy="46" r={stage ? 5 : 5.800} fill={INK} stroke={kind === 'panda' ? '#fff' : 'none'} strokeWidth="1.200" /><circle cx="50" cy="44" r="1.900" fill="#fff" /></>;
  return (
    <svg className="pet-picture" width={size} height={size} viewBox="-8 -28 136 146" aria-hidden="true">
      <g transform={`translate(60 118) scale(${SCALE[stage]}) translate(-60 -118)`}>
        {stage === 4 && <g fill="#ffe08a"><path d="m6 20 3 7 7 3-7 3-3 7-3-7-7-3 7-3ZM112 6l2.500 6 6 2.500-6 2.500-2.500 6-2.500-6-6-2.500 6-2.500ZM116 46l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" /></g>}
        {has('cape') && CapeBack}
        {look.tail}
        <ellipse cx="60" cy="93" rx={stage ? 26 : 23} ry="25" fill={look.main} stroke={look.main === '#fff' ? '#e2dbef' : 'none'} />
        <ellipse cx="60" cy="98" rx="16" ry="18" fill={look.light} />
        {both(<><ellipse cx="46" cy="113" rx="11" ry="6.500" fill={look.feet ?? look.dark} /><ellipse cx="37" cy="91" rx="6.500" ry="12" fill={look.feet && kind !== 'unicorn' && kind !== 'penguin' ? look.feet : look.dark} transform="rotate(18 37 91)" /></>)}
        {stage >= 3 && <path d="M42 72q18 14 36 0-2 14-9 13-4 6-9 1-5 5-9-1-7 1-9-13Z" fill={look.light} stroke={look.dark} strokeOpacity=".25" />}
        {look.ears}
        <ellipse cx="60" cy="46" rx="33" ry="29" fill={look.main} stroke={look.main === '#fff' ? '#e2dbef' : 'none'} />
        {look.face}
        {both(<>{eye}<ellipse cx="38" cy="57" rx="5" ry="3.200" fill="#ff8fa3" opacity=".55" /></>)}
        {['scarf', 'bowtie', 'medal', 'cape'].filter(has).map((w) => <g key={w}>{WEAR[w]}</g>)}
        {['glasses', 'sunglasses', 'starglasses'].filter(has).map((w) => <g key={w}>{WEAR[w]}</g>)}
        {['partyhat', 'cap', 'flowercrown', 'wizardhat', 'crown'].filter(has).map((w) => <g key={w}>{WEAR[w]}</g>)}
        {asleep && <text x="92" y="18" fontSize="20" fontWeight="800" fill="#7a6b94">z<tspan fontSize="14" dy="-10">z</tspan></text>}
      </g>
    </svg>
  );
}

/** Something to wear, alone, for the shop. */
export function WearPicture({ kind, size = 72 }: { kind: string; size?: number }) {
  const [x, y, w] = { partyhat: [36, -20, 50], cap: [30, -6, 70], flowercrown: [26, -14, 68], wizardhat: [20, -34, 80], crown: [28, -18, 64], bowtie: [40, 58, 40], scarf: [32, 54, 56], medal: [38, 62, 46], cape: [8, 56, 104] }[kind] ?? [28, 14, 64];
  return <svg width={size} height={size} viewBox={`${x} ${y} ${w} ${w}`} aria-hidden="true">{kind === 'cape' && CapeBack}{WEAR[kind]}</svg>;
}
